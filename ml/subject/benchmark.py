"""Score actual held-out annotated photographs; never fabricate model quality."""
import argparse
import hashlib
import json
import subprocess
import tempfile
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
from dataset import read_manifest, load_pair, letterbox, load_alpha, load_people_instances, corpus_digest

def edge(mask, radius=1):
    im=Image.fromarray(mask.astype(np.uint8)*255)
    return (np.asarray(im.filter(ImageFilter.MaxFilter(2*radius+1)))!=np.asarray(im.filter(ImageFilter.MinFilter(2*radius+1))))

def metrics(pred,labels):
    valid=labels!=255
    truth=(labels>0)&valid; pred=pred&valid
    union=(pred|truth).sum()
    pe,te=edge(pred)&valid,edge(truth)&valid
    pd=np.asarray(Image.fromarray(pe.astype(np.uint8)*255).filter(ImageFilter.MaxFilter(5)))>0
    td=np.asarray(Image.fromarray(te.astype(np.uint8)*255).filter(ImageFilter.MaxFilter(5)))>0
    precision=(pe&td).sum()/max(1,pe.sum()); recall=(te&pd).sum()/max(1,te.sum())
    return {"iou":float((pred&truth).sum()/union if union else 1),"boundaryF1":float(2*precision*recall/max(1e-8,precision+recall)) if (pe|te).any() else 1.0,
            **{name+"Recall":float((pred&(labels==k)).sum()/(labels==k).sum()) for k,name in [(1,"person"),(2,"animal"),(3,"object")] if (labels==k).any()}}

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("manifest"); ap.add_argument("report",type=Path); group=ap.add_mutually_exclusive_group(required=True)
    group.add_argument("--model",type=Path); group.add_argument("--native-helper",type=Path); group.add_argument("--external-masks",type=Path,help="JSON mapping image IDs to reference application PNG masks")
    args=ap.parse_args(); records=[i for i in read_manifest(args.manifest) if i["split"]=="test"]
    if args.model:
        import onnxruntime as ort
        spec=json.loads((args.model/"manifest.json").read_text())
        model=args.model/"model.onnx"
        if hashlib.sha256(model.read_bytes()).hexdigest()!=spec["sha256"]: raise ValueError("Model hash mismatch")
        if spec["width"]!=spec["height"] or spec["resizeMode"]!="letterbox": raise ValueError("Unsupported benchmark model geometry")
        session=ort.InferenceSession(str(model),providers=["CPUExecutionProvider"])
    external=json.loads(args.external_masks.read_text()) if args.external_masks else None
    rows=[]
    for item in records:
        image,labels=load_pair(item)
        true_alpha=load_alpha(item,image.size)
        if args.model:
            rgb,_,(x,y,w,h)=letterbox(image,labels,spec["width"])
            logits=session.run([spec["output"]],{spec["input"]:rgb[None]})[0].reshape(spec["height"],spec["width"])
            if not np.isfinite(logits).all(): raise ValueError("Nonfinite model output")
            alpha=1/(1+np.exp(-np.clip(logits,-80,80)))
            cropped=Image.fromarray(alpha[y:y+h,x:x+w].astype(np.float32))
            coverage=np.asarray(cropped.resize(image.size,Image.Resampling.BILINEAR)).clip(0,1)
        elif external is not None:
            key=item["group"]+"/"+item["image"].name
            if key not in external: raise ValueError("Missing external mask: "+key)
            maskpath=(args.external_masks.resolve().parent/external[key]).resolve()
            if not maskpath.is_relative_to(args.external_masks.resolve().parent): raise ValueError("External mask path escapes benchmark directory")
            with Image.open(maskpath) as mask:
                if mask.size!=image.size: raise ValueError("External mask must match original photo resolution")
                coverage=np.asarray(mask.convert("L"),dtype=np.float32)/255
        else:
            with tempfile.TemporaryDirectory() as tmp:
                inp,out=Path(tmp)/"photo.png",Path(tmp)/"mask.png"
                # Match the bounded native editor input, without changing ground truth.
                image.thumbnail((2048,2048),Image.Resampling.LANCZOS); image.save(inp)
                subprocess.run([str(args.native_helper.resolve()),str(inp),str(out)],check=True,timeout=120)
                with Image.open(out) as mask:
                    coverage=np.asarray(mask.convert("L").resize((labels.shape[1],labels.shape[0]),Image.Resampling.BILINEAR),dtype=np.float32)/255
        row={"group":item["group"],"source":item["source"],"image":item["image"].name,**metrics(coverage>=.5,labels)}
        if true_alpha is not None:
            row["alphaMAE"]=float(np.abs(coverage-true_alpha).mean())
            band=(true_alpha>.01)&(true_alpha<.99)
            if band.any(): row["fractionalAlphaMAE"]=float(np.abs(coverage[band]-true_alpha[band]).mean())
        if not ((labels>0)&(labels!=255)).any(): row["negativeFalsePositive"]=float(((coverage>=.5)&(labels!=255)).sum()/max(1,(labels!=255).sum()))
        instances=load_people_instances(item,labels)
        if instances is not None:
            ids=np.unique(instances); ids=ids[ids>0]
            if len(ids):
                pred=coverage>=.5
                recalls=[float((pred&(instances==i)).sum()/(instances==i).sum()) for i in ids]
                row["worstPersonInstanceRecall"]=min(recalls)
                row["meanPersonInstanceRecall"]=float(np.mean(recalls))
                if len(ids)>1: row["groupWorstPersonRecall"]=min(recalls)
        rows.append(row)
    keys={k for row in rows for k in row if k not in ("group","source","image")}
    report={"count":len(rows),"metrics":{k:float(np.mean([r[k] for r in rows if k in r])) for k in sorted(keys)},"images":rows,"manifestSha256":corpus_digest(records),"modelSha256":spec["sha256"] if args.model else None,"worstIou":min(r["iou"] for r in rows)}
    args.report.write_text(json.dumps(report,indent=2)+"\n")
    print(json.dumps(report["metrics"],indent=2))
if __name__=="__main__": main()
