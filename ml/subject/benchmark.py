"""Score actual held-out annotated photographs; never fabricate model quality."""
import argparse
import hashlib
import json
import subprocess
import tempfile
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
from dataset import read_manifest, load_pair, letterbox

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
    group.add_argument("--model",type=Path); group.add_argument("--native-helper",type=Path)
    args=ap.parse_args(); records=[i for i in read_manifest(args.manifest) if i["split"]=="test"]
    if args.model:
        import onnxruntime as ort
        spec=json.loads((args.model/"manifest.json").read_text())
        model=args.model/"model.onnx"
        if hashlib.sha256(model.read_bytes()).hexdigest()!=spec["sha256"]: raise ValueError("Model hash mismatch")
        if spec["width"]!=spec["height"] or spec["resizeMode"]!="letterbox": raise ValueError("Unsupported benchmark model geometry")
        session=ort.InferenceSession(str(model),providers=["CPUExecutionProvider"])
    rows=[]
    for item in records:
        image,labels=load_pair(item)
        if args.model:
            rgb,_,(x,y,w,h)=letterbox(image,labels,spec["width"])
            logits=session.run([spec["output"]],{spec["input"]:rgb[None]})[0].reshape(spec["height"],spec["width"])
            if not np.isfinite(logits).all(): raise ValueError("Nonfinite model output")
            alpha=1/(1+np.exp(-np.clip(logits,-80,80)))
            cropped=Image.fromarray(alpha[y:y+h,x:x+w].astype(np.float32))
            pred=np.asarray(cropped.resize(image.size,Image.Resampling.BILINEAR))>=.5
        else:
            with tempfile.TemporaryDirectory() as tmp:
                inp,out=Path(tmp)/"photo.png",Path(tmp)/"mask.png"
                # Match the bounded native editor input, without changing ground truth.
                image.thumbnail((2048,2048),Image.Resampling.LANCZOS); image.save(inp)
                subprocess.run([str(args.native_helper.resolve()),str(inp),str(out)],check=True,timeout=120)
                with Image.open(out) as mask:
                    pred=np.asarray(mask.convert("L").resize((labels.shape[1],labels.shape[0]),Image.Resampling.BILINEAR))>=128
        rows.append({"group":item["group"],"source":item["source"],**metrics(pred,labels)})
    keys={k for row in rows for k in row if k not in ("group","source")}
    report={"count":len(rows),"metrics":{k:float(np.mean([r[k] for r in rows if k in r])) for k in sorted(keys)},"images":rows}
    args.report.write_text(json.dumps(report,indent=2)+"\n")
    print(json.dumps(report["metrics"],indent=2))
if __name__=="__main__": main()
