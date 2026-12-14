"""Offline import of reviewed COCO images for Chomp training only.
COCO instance labels are not automatically intended-subject annotations.
An explicit reviewer chooses the primary instances; never auto-approve rights.
"""
import argparse
import hashlib
import json
import shutil
from pathlib import Path

ANIMALS={"bird","cat","dog","horse","sheep","cow","elephant","bear","zebra","giraffe"}
# Restrictive default: no non-commercial, no derivatives, or unknown licenses.
LICENSES={"https://creativecommons.org/licenses/by/2.0/",
          "https://creativecommons.org/licenses/by/4.0/",
          "https://creativecommons.org/publicdomain/zero/1.0/"}

def import_records(coco, reviews, source, destination):
    import numpy as np
    from PIL import Image
    images={v["id"]:v for v in coco.dataset["images"]}
    licenses={v["id"]:v for v in coco.dataset.get("licenses",[])}
    seen=set()
    rows=[]
    for review in reviews:
        key=review["image_id"]
        if key in seen or key not in images: raise ValueError("Duplicate or unknown image ID")
        seen.add(key)
        image=images[key]
        license=licenses.get(image.get("license"),{})
        url=license.get("url","").replace("http://","https://",1).rstrip("/")+"/"
        if url not in LICENSES or review.get("rights_review")!="approved" or not review.get("rights_evidence") or not review.get("group") or not review.get("attribution"):
            raise ValueError("Individual photo rights or attribution not approved: "+str(key))
        if review.get("annotation_review")!="approved": raise ValueError("Review intended foreground and mask completeness first")
        selected=review.get("subject_instances")
        if not isinstance(selected,list) or len(selected)!=len(set(selected)): raise ValueError("Explicit unique subject instance IDs required")
        if not selected and review.get("negative_scene") is not True: raise ValueError("Empty subject must be explicitly reviewed as negative")
        src=(source/image["file_name"]).resolve()
        if not src.is_relative_to(source) or not src.is_file(): raise ValueError("Invalid source image")
        with Image.open(src) as photo:
            if photo.size!=(image["width"],image["height"]) or photo.getexif().get(274,1)!=1: raise ValueError("Source geometry or orientation differs from annotations")
        annotations={v["id"]:v for v in coco.loadAnns(coco.getAnnIds(imgIds=[key]))}
        if any(i not in annotations or annotations[i].get("iscrowd") for i in selected): raise ValueError("Unknown or crowd primary instance")
        labels=np.zeros((image["height"],image["width"]),dtype=np.uint8)
        # Crowd regions are unknown unless explicitly covered by a reviewed primary.
        for ann in annotations.values():
            if ann.get("iscrowd"): labels[coco.annToMask(ann)>0]=255
        for aid in selected:
            ann=annotations[aid]
            name=coco.cats[ann["category_id"]]["name"]
            cls=1 if name=="person" else 2 if name in ANIMALS else 3
            region=coco.annToMask(ann)>0
            conflicts=region&(labels!=0)&(labels!=255)&(labels!=cls)
            labels[region]=cls;labels[conflicts]=255
        dst=destination/"images"/(str(key)+src.suffix.lower())
        mask=destination/"masks"/(str(key)+".png")
        shutil.copyfile(src,dst);Image.fromarray(labels).save(mask)
        rows.append({"image":str(dst.relative_to(destination)),"mask":str(mask.relative_to(destination)),
                     "group":review["group"],"split":"train",
                     "rights":url+" | "+review["rights_evidence"],
                     "source":"COCO image "+str(key)+" | "+review["attribution"],
                     "annotationLicense":"https://creativecommons.org/licenses/by/4.0/",
                     "imageSha256":hashlib.sha256(dst.read_bytes()).hexdigest(),
                     "annotationReview":"approved","subjectInstances":selected,
                     "photoUrl":image.get("flickr_url",image.get("coco_url",""))})
    return rows

def main():
    from pycocotools.coco import COCO
    ap=argparse.ArgumentParser()
    ap.add_argument("annotations",type=Path);ap.add_argument("images",type=Path)
    ap.add_argument("review",type=Path);ap.add_argument("destination",type=Path)
    args=ap.parse_args()
    reviews=json.loads(args.review.read_text())
    if not isinstance(reviews,list) or not reviews: raise ValueError("No reviewed images")
    dest=args.destination.resolve();dest.mkdir(parents=True,exist_ok=False)
    (dest/"images").mkdir();(dest/"masks").mkdir()
    rows=import_records(COCO(str(args.annotations)),reviews,args.images.resolve(),dest)
    (dest/"train-records.json").write_text(json.dumps(rows,indent=2)+"\n")
    print("Imported",len(rows),"reviewed training images. Separate manually annotated validation/test photos still required.")
if __name__=="__main__": main()
