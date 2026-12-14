# Chomp-owned semantic subject model (development)

The encoder/decoder in model.py is our own trainable architecture, with semantic supervision for people, animals, and intended objects. Its exported ONNX output is a single foreground logit compatible with the Chomp adapter. The model is **not trained or distributed yet**. No third-party model weights are represented as ours.

## Dataset contract

Use photographs and pixel-level annotations whose collection, training and commercial model distribution rights are documented. Each annotation is a grayscale or indexed PNG, same dimensions as the EXIF-normalized image: 0 background, 1 person, 2 animal, 3 other intended subject, 255 ignore/unlabeled. Annotate the intended foreground, not every incidental object. Include people in groups, full-body, tight crops, hair, limbs, occlusion, clutter, difficult lighting, similar foreground/background colors, animals, objects and negative scenes.

Create a JSON manifest within a local corpus folder, with records containing image, mask, group, split (train, validation, test), rights and source. Related photos belong in the same split; duplicate exact images are rejected. Keep real photos and checkpoints outside Git. Rights fields are evidence references, not automatic legal approval.

## Train and evaluate

Use a dedicated Python environment with PyTorch, NumPy, Pillow, ONNX and ONNX Runtime. Resolve and lock the environment on the training workstation; do not add it to the desktop product runtime. Example:

```sh
cd ml/subject
python train.py /local/corpus/manifest.json /local/chomp-subject-run --device mps --epochs 60 --batch 2
python benchmark.py /local/corpus/manifest.json /local/heldout-report.json --model /local/chomp-subject-run
python benchmark.py /local/corpus/manifest.json /local/native-report.json --native-helper ../../build/chomp-subject
```

Benchmark computes original-resolution mask IoU, boundary F1 and per-class recall on the untouched test split. Compare against manually generated Pixelmator Pro masks on the same photos (evaluate their exported masks independently). Report per-category and difficult-case failures, not just average accuracy. Suggested internal targets, not claimed results: mean IoU >= .85, person recall >= .92 and boundary F1 >= .75 with no systematic omitted limbs or entire people. Use a separate final test corpus after model selection.

## Shipping gate

Training writes commercialReview: pending. The existing adapter deliberately rejects this until rights, metrics, weights digest, native-runtime packaging, actual inference, memory/latency and license notices are reviewed. No automatic network downloads or user-image uploads. Add an approved checkpoint and pinned ONNX runtime to both platforms only after review. Apple Vision's people/instance fusion is the current macOS runtime; Windows still has the classical fallback until a reviewed model ships.

## v2: scene understanding + detail recovery
A five-stage residual encoder with multiscale dilated context and whole-image descriptor recognizes subjects globally. Auxiliary semantic supervision reinforces recognition; a full-resolution RGB detail branch learns boundary confidence and bounded residuals. Tversky loss emphasizes omitted foreground. The export still uses the existing single-channel foreground ONNX contract. Training now verifies actual ONNX/PyTorch numerical parity before producing candidate metadata. The held-out benchmark accepts aligned external masks (e.g. Pixelmator Pro) by group/image filename; these are evaluation-only, not training targets. Compare results against human ground truth, not against each other alone.

## Corpus intake and quality gate
COCO is an optional source of instance annotations, not an automatically approved photographic corpus. The importer requires locally obtained files, explicit image-by-image rights evidence and attribution, and human-reviewed intended primary instance IDs. It allows only a conservative subset of image licenses and writes training-only records; separate manually annotated held-out images are mandatory. The rights evidence still needs actual legal review. Open Images V7 is a second potential source (https://storage.googleapis.com/openimages/web/factsfigures_v7.html); verify individual photo rights separately from its annotation license. No dataset is downloaded by the importer. Use `python import_coco.py ANNOTATIONS.json IMAGES REVIEW.json OUTPUT` with pycocotools installed. Each review record contains image_id, group, rights_review, rights_evidence, attribution, annotation_review, subject_instances and optional negative_scene. Merge train-records.json with separately reviewed validation/test records in a common corpus root.

Export Pixelmator Pro selection masks manually for the exact held-out photos, map group/filename to relative PNG paths in a JSON file, and run `python benchmark.py MANIFEST BASELINE.json --external-masks MASK_MAP.json`. Then run `python quality_gate.py CANDIDATE.json BASELINE.json`. The provisional gate requires paired results on at least 200 photos by default, class coverage, minimum accuracy, near-parity with the baseline and no major human omissions. It reports worst cases. This is a development gate, not a claim of measured parity; alpha matting quality, latency and real device tests remain separate.

## v3: fractional alpha and difficult-scene gates
Optional separately reviewed original-resolution grayscale PNG mattes (record fields `alpha` and `alpha_review: "approved"`) teach transparency explicitly, including hair and mixed edge pixels. A separate alpha head uses semantic logits and bounded residuals, supervised by soft coverage and local alpha-gradient loss. Hard-only records retain a low-weight binary loss and do not manufacture soft ground truth. The training report records corpus byte hashes and the number of true alpha training records. Benchmark reports are tied to actual image/mask bytes; compare alpha MAE, fractional-edge MAE, and false positives on negative photos, not just IoU. Provisional limits are 0.06 overall alpha MAE, 0.18 fractional-edge MAE and 0.02 negative false-positive fraction, with adequate held-out coverage. Runtime mask cleanup rejects low-level disconnected neural haze that otherwise turns into an almost full-image selection. These are implementation and evaluation improvements, not trained photographic weights.

### Individual person omissions
Optionally provide a reviewed integer PNG in `people_instances` with `instances_review: "approved"`. Each person has a unique positive ID, zero everywhere else; all class-1 pixels must belong to one ID. This measures worst-person recall independently of overall foreground size. The gate requires at least 40 instance-annotated photos and 20 groups, and rejects major individual omissions even if average pixel recall is excellent. Negative scenes may contain ignored regions; these are not foreground.
