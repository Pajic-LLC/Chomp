"""Train a tiny synthetic fixture, export, and run real ONNX inference.
Not a photo quality benchmark; generated weights never enter product packaging."""
import json, os, subprocess, sys, tempfile
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
def main():
    root=Path(__file__).resolve().parent
    with tempfile.TemporaryDirectory() as td:
        work=Path(td); records=[]
        for i,split in enumerate(["train","train","validation","test"]):
            w,h=96+i*8,80+i*4
            labels=Image.new("L",(w,h)); d=ImageDraw.Draw(labels)
            d.ellipse((6+i,10,36+i,65),fill=1);d.rectangle((42,30,60,55),fill=2);d.polygon([(65,10),(85,10),(80,55)],fill=3)
            lab=np.asarray(labels);rgb=np.zeros((h,w,3),np.uint8);rgb[:]=[50+i,90,120];rgb[lab==1]=[190,120,90];rgb[lab==2]=[90,170,60];rgb[lab==3]=[220,210,80]
            alpha=np.where(lab>0,255,0).astype(np.uint8);alpha[10,10:24]=90
            instances=Image.fromarray(np.where(lab==1,1,0).astype(np.uint8))
            for name,im in (("photo",Image.fromarray(rgb)),("mask",labels),("alpha",Image.fromarray(alpha)),("people",instances)): im.save(work/f"{name}{i}.png")
            records.append({"image":f"photo{i}.png","mask":f"mask{i}.png","alpha":f"alpha{i}.png","alpha_review":"approved","people_instances":f"people{i}.png","instances_review":"approved","group":str(i),"split":split,"rights":"synthetic CI fixture","source":"generated fixture"})
        manifest=work/"manifest.json";manifest.write_text(json.dumps(records))
        out=work/"candidate";env={**os.environ,"OMP_NUM_THREADS":"2","MKL_NUM_THREADS":"2"}
        subprocess.run([sys.executable,str(root/"train.py"),str(manifest),str(out),"--size","128","--epochs","1","--batch","2"],check=True,env=env,timeout=300)
        spec=json.loads((out/"manifest.json").read_text());assert spec["commercialReview"]=="pending"
        report=work/"report.json"
        subprocess.run([sys.executable,str(root/"benchmark.py"),str(manifest),str(report),"--model",str(out)],check=True,env=env,timeout=120)
        scores=json.loads(report.read_text());assert scores["count"]==1 and "alphaMAE" in scores["metrics"] and "fractionalAlphaMAE" in scores["metrics"] and "worstPersonInstanceRecall" in scores["metrics"]
        print("PASS real training, soft-alpha loss, ONNX export parity, and inference benchmark; synthetic data only")
if __name__=="__main__": main()
