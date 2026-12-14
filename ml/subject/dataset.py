"""Chomp subject corpus: explicit intended-subject class masks and rights."""
import hashlib
import json
from pathlib import Path

CLASSES = ("background", "person", "animal", "object")
IGNORE = 255

def read_manifest(path):
    path = Path(path).resolve()
    records = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(records, list) or not records:
        raise ValueError("Expected a nonempty list of annotated images")
    groups, hashes, counts = {}, {}, {"train": 0, "validation": 0, "test": 0}
    def local(name):
        p = (path.parent / name).resolve()
        if not p.is_relative_to(path.parent) or not p.is_file():
            raise ValueError("Missing or nonlocal dataset file: " + str(name))
        return p
    for item in records:
        if not isinstance(item, dict) or any(not isinstance(item.get(k), str) or not item[k].strip() for k in ("image", "mask", "group", "split", "rights", "source")):
            raise ValueError("Every record needs image, mask, group, split, rights and source")
        split, group = item["split"], item["group"]
        if split not in counts:
            raise ValueError("Unknown split")
        if groups.setdefault(group, split) != split:
            raise ValueError("Related images appear across train/validation/test: " + group)
        img, mask = local(item["image"]), local(item["mask"])
        digest = hashlib.sha256(img.read_bytes()).hexdigest()
        if digest in hashes:
            raise ValueError("Duplicate image bytes in manifest: " + str(img))
        hashes[digest] = split
        counts[split] += 1
        item["image"], item["mask"] = img, mask
        if item.get("alpha") is not None:
            if not item.get("alpha_review") or item["alpha_review"]!="approved": raise ValueError("Soft alpha annotation requires separate review")
            item["alpha"]=local(item["alpha"])
        if item.get("people_instances") is not None:
            if item.get("instances_review")!="approved": raise ValueError("Person instance annotations require review")
            item["people_instances"]=local(item["people_instances"])
    if not all(counts.values()):
        raise ValueError("Require separate nonempty train, validation and test splits")
    return records

def geometry(w, h, side):
    scale = min(side / w, side / h)
    W, H = max(1, int(w * scale + .5)), max(1, int(h * scale + .5))
    return (side - W) // 2, (side - H) // 2, W, H

def load_pair(item):
    import numpy as np
    from PIL import Image, ImageOps
    with Image.open(item["image"]) as image:
        image = ImageOps.exif_transpose(image).convert("RGB")
    with Image.open(item["mask"]) as mask:
        # Indexed PNG annotations are class IDs, not palette colors.
        if mask.mode not in ("L", "P"):
            raise ValueError("Annotation must be an indexed or grayscale PNG")
        if mask.format != "PNG":
            raise ValueError("Annotation must use lossless PNG")
        labels = np.array(mask, dtype=np.uint8)
    if labels.shape != (image.height, image.width) or not np.isin(labels, [0, 1, 2, 3, IGNORE]).all():
        raise ValueError("Annotation dimensions or class IDs invalid: " + str(item["mask"]))
    return image, labels

def letterbox(image, labels, side):
    import numpy as np
    from PIL import Image
    x, y, w, h = geometry(image.width, image.height, side)
    canvas = Image.new("RGB", (side, side), (128, 128, 128))
    canvas.paste(image.resize((w, h), Image.Resampling.BILINEAR), (x, y))
    target = np.full((side, side), IGNORE, dtype=np.uint8)
    target[y:y+h, x:x+w] = np.array(Image.fromarray(labels).resize((w, h), Image.Resampling.NEAREST))
    rgb = (np.asarray(canvas, dtype=np.float32) / 255 - .5) / .5
    return rgb.transpose(2, 0, 1).copy(), target, (x, y, w, h)

def load_alpha(item, size):
    """A reviewed grayscale alpha matte, not a fabricated blur of class labels."""
    import numpy as np
    from PIL import Image
    if not item.get("alpha"): return None
    with Image.open(item["alpha"]) as image:
        if image.mode!="L" or image.format!="PNG" or image.size!=size:
            raise ValueError("Soft matte must be an original-resolution grayscale PNG")
        return np.asarray(image,dtype=np.float32).copy()/255

def letterbox_alpha(alpha, box, side):
    import numpy as np
    from PIL import Image
    x,y,w,h=box
    out=np.full((side,side),-1,dtype=np.float32)
    if alpha is not None:
        out[y:y+h,x:x+w]=np.asarray(Image.fromarray(alpha).resize((w,h),Image.Resampling.BILINEAR))
    return out

def corpus_digest(records):
    # Bind evaluation to image and annotation bytes, not merely paths in JSON.
    digest=hashlib.sha256()
    for row in records:
        digest.update(json.dumps({k:v for k,v in row.items() if k not in ("image","mask","alpha","people_instances")},sort_keys=True,ensure_ascii=False).encode())
        for key in ("image","mask","alpha","people_instances"):
            digest.update(key.encode())
            if row.get(key): digest.update(hashlib.sha256(row[key].read_bytes()).digest())
    return digest.hexdigest()

def load_people_instances(item,labels):
    """Positive integer IDs identify individual reviewed people, zero is background."""
    import numpy as np
    from PIL import Image
    if not item.get("people_instances"): return None
    with Image.open(item["people_instances"]) as im:
        if im.format!="PNG" or im.mode not in ("L","I","I;16","I;16B","I;16L"):
            raise ValueError("Person instances must be an integer PNG")
        ids=np.asarray(im,dtype=np.int32).copy()
    if ids.shape!=labels.shape or ids.min()<0 or np.any((ids>0)&(labels!=1)) or np.any((labels==1)&(ids==0)):
        raise ValueError("Person IDs must cover the complete labeled person class only")
    return ids
