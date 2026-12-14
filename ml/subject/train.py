"""Train and export a candidate, not an approved shipping checkpoint."""
import argparse
import hashlib
import json
import random
from pathlib import Path
import numpy as np
import torch
from torch.utils.data import Dataset, DataLoader
from dataset import read_manifest, load_pair, letterbox, load_alpha, load_people_instances, letterbox_alpha, corpus_digest
from model import ChompSubject, ExportSubject, loss_fn, subject_logit

class Corpus(Dataset):
    def __init__(self,items,side,augment=False):
        self.items,self.side,self.augment=items,side,augment
    def __len__(self): return len(self.items)
    def __getitem__(self,index):
        item=self.items[index]; image,labels=load_pair(item)
        alpha=load_alpha(item,image.size)
        rgb,labels,box=letterbox(image,labels,self.side)
        alpha=letterbox_alpha(alpha,box,self.side)
        if self.augment:
            if random.random()<.5:
                rgb,labels,alpha=rgb[:,:,::-1].copy(),labels[:,::-1].copy(),alpha[:,::-1].copy()
            # Occlusion and compression-like noise are image-only: never modify labels.
            if random.random()<.35: rgb=rgb+np.random.normal(0,.025,rgb.shape).astype(np.float32)
            if random.random()<.25: rgb=rgb*np.random.uniform(.85,1.15,(3,1,1)).astype(np.float32)
            rgb=np.clip(rgb*random.uniform(.8,1.2)+random.uniform(-.15,.15),-1,1)
        return torch.from_numpy(rgb),torch.from_numpy(labels.astype(np.int64)),torch.from_numpy(alpha)

def validate(model,loader,device):
    model.eval()
    iou=[]; people=[]; mattes=[]
    with torch.no_grad():
        for x,y,alpha in loader:
            x,y,alpha=x.to(device),y.to(device),alpha.to(device)
            coverage=model.stages(x)[3][:,0].sigmoid()
            pred=coverage>=.5
            for estimate,truth in zip(coverage,alpha):
                valid=truth>=0
                if valid.any(): mattes.append((estimate[valid]-truth[valid]).abs().mean().item())
            valid=y!=255; true=(y>0)&valid
            for p,t,v,labels in zip(pred,true,valid,y):
                union=((p|t)&v).sum().item()
                iou.append(((p&t)&v).sum().item()/union if union else 1.)
                human=labels==1
                if human.any(): people.append((p&human).sum().item()/human.sum().item())
    return {"iou":float(np.mean(iou)), "personRecall":float(np.mean(people)) if people else None,"alphaMAE":float(np.mean(mattes)) if mattes else None}

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("manifest"); ap.add_argument("output",type=Path); ap.add_argument("--size",type=int,default=512)
    ap.add_argument("--epochs",type=int,default=60); ap.add_argument("--batch",type=int,default=4)
    ap.add_argument("--device",choices=["cpu","cuda","mps"],default="cpu"); ap.add_argument("--seed",type=int,default=12012)
    args=ap.parse_args()
    if args.size<128 or args.size>1024 or args.size%32 or args.epochs<1 or args.batch<1: ap.error("Invalid training size/epochs/batch")
    random.seed(args.seed); np.random.seed(args.seed); torch.manual_seed(args.seed)
    records=read_manifest(args.manifest)
    # Validate all rights declarations and annotation shape/class contract before training.
    classes=set()
    for item in records:
        image,labels=load_pair(item)
        load_alpha(item,image.size)
        load_people_instances(item,labels)
        if item["split"]=="train": classes.update(np.unique(labels).tolist())
    if not {0,1,2,3}.issubset(classes): raise ValueError("Training split must contain background, people, animals and objects")
    args.output.mkdir(parents=True,exist_ok=False)
    train=DataLoader(Corpus([i for i in records if i["split"]=="train"],args.size,True),batch_size=args.batch,shuffle=True)
    val=DataLoader(Corpus([i for i in records if i["split"]=="validation"],args.size),batch_size=1)
    device=torch.device(args.device); model=ChompSubject().to(device)
    opt=torch.optim.AdamW(model.parameters(),lr=3e-4,weight_decay=1e-4)
    schedule=torch.optim.lr_scheduler.CosineAnnealingLR(opt,args.epochs)
    best=-1; history=[]
    for epoch in range(args.epochs):
        model.train(); losses=[]
        for x,y,alpha in train:
            opt.zero_grad(set_to_none=True); loss=loss_fn(model.stages(x.to(device)),y.to(device),alpha.to(device))
            if not torch.isfinite(loss): raise RuntimeError("Nonfinite training loss")
            loss.backward(); torch.nn.utils.clip_grad_norm_(model.parameters(),5.); opt.step(); losses.append(loss.item())
        schedule.step(); score=validate(model,val,device)
        history.append({"epoch":epoch+1,"loss":float(np.mean(losses)),**score}); print(json.dumps(history[-1]),flush=True)
        rank=score["iou"] if score["personRecall"] is None else .7*score["iou"]+.3*score["personRecall"]
        if score["alphaMAE"] is not None: rank=.8*rank+.2*(1-score["alphaMAE"])
        if rank>best:
            best=rank; torch.save(model.state_dict(),args.output/"checkpoint.pt")
    model=ChompSubject()
    model.load_state_dict(torch.load(args.output/"checkpoint.pt",map_location="cpu",weights_only=True))
    wrapper=ExportSubject(model).eval()
    artifact=args.output/"model.onnx"
    torch.onnx.export(wrapper,torch.zeros(1,3,args.size,args.size),str(artifact),input_names=["rgb"],output_names=["alpha"],opset_version=17,dynamo=False)
    import onnx
    onnx.checker.check_model(str(artifact))
    import onnxruntime as ort
    # The exporter restores the wrapper's original mode. Keep every nested
    # BatchNorm layer in eval mode for the parity reference.
    wrapper.eval()
    probe=torch.randn(1,3,args.size,args.size)
    with torch.no_grad(): expected=wrapper(probe).numpy()
    actual=ort.InferenceSession(str(artifact),providers=["CPUExecutionProvider"]).run(["alpha"],{"rgb":probe.numpy()})[0]
    np.testing.assert_allclose(actual,expected,rtol=1e-3,atol=1e-4)
    digest=hashlib.sha256(artifact.read_bytes()).hexdigest()
    manifest={"schema":1,"id":"pajic-chomp-subject-v3","license":"Pajic proprietary; training-data rights review pending","provenance":"Chomp-owned architecture, locally trained; corpus manifest SHA-256 "+corpus_digest(records),"commercialReview":"pending","sha256":digest,"width":args.size,"height":args.size,"input":"rgb","output":"alpha","activation":"logit","mean":[.5]*3,"std":[.5]*3,"resizeMode":"letterbox"}
    (args.output/"manifest.json").write_text(json.dumps(manifest,indent=2)+"\n")
    (args.output/"training-report.json").write_text(json.dumps({"seed":args.seed,"device":args.device,"history":history,"corpusSha256":corpus_digest(records),"softAlphaTrainCount":sum(bool(i.get("alpha")) for i in records if i["split"]=="train")},indent=2)+"\n")
    print("Candidate only. Run the held-out photo benchmark and review rights before approval.")
if __name__=="__main__": main()
