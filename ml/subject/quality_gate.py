"""Compare two held-out runs with identical photos. Reports are evidence, not rights approval."""
import argparse
import json
from pathlib import Path
from statistics import mean
import math

def evaluate(candidate,baseline,minimum):
    if not candidate.get("manifestSha256") or candidate["manifestSha256"]!=baseline.get("manifestSha256"):
        raise ValueError("Both runs must use the exact same held-out manifest")
    def keyed(report):
        rows={(r["group"],r["image"]):r for r in report["images"]}
        if len(rows)!=len(report["images"]): raise ValueError("Duplicate benchmark photo")
        for row in rows.values():
            for k,v in row.items():
                if k not in ("group","image","source") and (not isinstance(v,(int,float)) or not math.isfinite(v) or not 0<=v<=1): raise ValueError("Invalid benchmark metric: "+k)
        return rows
    a,b=keyed(candidate),keyed(baseline)
    if a.keys()!=b.keys() or len(a)<minimum: raise ValueError("Missing or insufficient paired held-out photos")
    failures=[]
    result={}
    for k in ("iou","boundaryF1","personRecall","animalRecall","objectRecall"):
        keys=[i for i in a if k in a[i]]
        if set(keys)!={i for i in b if k in b[i]}: raise ValueError("Metric coverage differs")
        if len(keys)<(minimum if k in ("iou","boundaryF1") else max(20,minimum//10)):
            failures.append("Insufficient examples: "+k)
            continue
        x,y=mean(a[i][k] for i in keys),mean(b[i][k] for i in keys)
        result[k]={"candidate":x,"baseline":y,"delta":x-y,"count":len(keys)}
        floor={"iou":.85,"boundaryF1":.75,"personRecall":.92,"animalRecall":.85,"objectRecall":.85}[k]
        if x<floor or x<y-.02: failures.append("Target missed: "+k)
    # Accuracy on fractional edges and negative photos must not be hidden in
    # the average IoU. A hard binary mask cannot pass the alpha gate alone.
    for k,limit,count in (("alphaMAE",.06,30),("fractionalAlphaMAE",.18,30),("negativeFalsePositive",.02,20)):
        keys=[i for i in a if k in a[i]]
        if set(keys)!={i for i in b if k in b[i]}: raise ValueError("Metric coverage differs")
        if len(keys)<count:
            failures.append("Insufficient examples: "+k); continue
        x,y=mean(a[i][k] for i in keys),mean(b[i][k] for i in keys)
        result[k]={"candidate":x,"baseline":y,"delta":x-y,"count":len(keys)}
        if x>limit or x>y+.02: failures.append("Target missed: "+k)
    people=[i for i in a if "personRecall" in a[i]]
    missed=[i for i in people if a[i]["personRecall"]<.70]
    if missed: failures.append("Major person omission in "+str(len(missed))+" images")
    for k,floor,count in (("worstPersonInstanceRecall",.90,40),("groupWorstPersonRecall",.88,20)):
        keys=[i for i in a if k in a[i]]
        if set(keys)!={i for i in b if k in b[i]}: raise ValueError("Person instance coverage differs")
        if len(keys)<count:
            failures.append("Insufficient examples: "+k); continue
        x,y=mean(a[i][k] for i in keys),mean(b[i][k] for i in keys)
        result[k]={"candidate":x,"baseline":y,"delta":x-y,"count":len(keys)}
        if x<floor or x<y-.02: failures.append("Target missed: "+k)
        if any(a[i][k]<.70 for i in keys): failures.append("Entire or partial person missed: "+k)
    worst=sorted(a,key=lambda i:a[i]["iou"])[:20]
    return {"passed":not failures,"failures":failures,"metrics":result,
            "worst":[{"group":i[0],"image":i[1],"candidate":a[i]["iou"],"baseline":b[i]["iou"]} for i in worst]}
def main():
    ap=argparse.ArgumentParser();ap.add_argument("candidate",type=Path);ap.add_argument("baseline",type=Path);ap.add_argument("--minimum",type=int,default=200)
    args=ap.parse_args()
    if args.minimum<100: ap.error("At least 100 held-out photos required")
    report=evaluate(json.loads(args.candidate.read_text()),json.loads(args.baseline.read_text()),args.minimum)
    print(json.dumps(report,indent=2))
    if not report["passed"]: raise SystemExit(1)
if __name__=="__main__": main()
