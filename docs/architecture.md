# Architecture

## Runtime shape

```
Browser (React + Vite + Tailwind)
  │  fetch /api/*
  ▼
FastAPI (127.0.0.1:8000)
  ├─ POST /api/inspect          validate + keep a short-lived draft
  ├─ POST /api/jobs             create a job, return 202
  ├─ GET  /api/jobs/{id}        poll status / timings / XAI states
  ├─ POST /api/jobs/{id}/xai/*  queue one explanation
  └─ GET  /api/jobs/{id}/...    slice, orthogonal preview, preprocessed NIfTI, XAI PNG
        │
        ▼
JobManager (in-process, thread pools)
  ├─ pipeline pool (1 worker)   ANTs preprocessing → slicing → prediction
  ├─ XAI pool (1 worker)        Grad-CAM++ / LIME / occlusion / SHAP
  └─ cleanup thread             delete expired jobs and stale drafts
        │
        ▼
ModelService (one lazily loaded Keras model, inference lock)
```

The single-worker pools are intentional. Two concurrent SyN registrations on an 8 GB CPU
machine make both slower and risk memory pressure. All Keras calls are also serialised in
`ModelService`, so XAI and prediction never share a model concurrently.

## Job lifecycle

```
queued → preprocessing (NIfTI unless already preprocessed)
       → slicing
       → predicting
       → ready | error
```

Every transition writes `job.json` inside the job folder. On server restart, completed jobs
are reloaded; interrupted ones are marked `error` so the UI does not poll forever.

A job folder contains:

```
<input>
preprocessed.nii.gz      when preprocessing ran (or the original when skipped)
slice.png                canonical 224×224 grayscale slice
orthogonal.png           axial/coronal/sagittal preview (NIfTI only)
xai/                     rendered overlays and raw heatmaps
job.json                 persisted status
```

Folders live under `%TEMP%\alzheimers-mri-app\jobs` by default (`ALZ_STORAGE_DIR`
overrides). They are outside the OneDrive-synced project folder on purpose and expire after
`ALZ_JOB_TTL_SECONDS` (default 3600).

## Request/response contract

`POST /api/inspect` (multipart):

- validates bytes, extension/content match, 3D shape, finite values, PNG signature/size/
  aspect/channel content;
- returns `detected_type`, structural metadata, `is_probably_preprocessed`, and a
  `draft_id`;
- keeps the draft in `%TEMP%\alzheimers-mri-app\incoming` so the user can confirm the
  checkbox without uploading the file a second time.

`POST /api/jobs` accepts either a new `file` or `draft_id` + `filename`, plus
`already_preprocessed=true|false|auto`. `auto` uses the heuristic.

`GET /api/jobs/{id}` returns the full state, including:

- `prediction`: label, P(AD), P(CN), confidence, low-confidence flag, threshold, tensor
  description, disclaimer;
- `timings`: validation, preprocessing, slicing, prediction, total;
- `xai`: per-method status, progress, duration, images, metadata.

The disclaimer string is generated server-side and included in every job and model-card
response. The frontend also renders a local disclaimer on every result/explanation view.

## Label handling

`config.py` is the only place that defines the mapping:

```python
CLASSES = ["AD", "CN"]                 # training order
SIGMOID_IS_PROBABILITY_OF = "CN"
AD_PREDICTION_THRESHOLD = 0.5
```

- predictor: `label = "AD" if p_cn < 0.5 else "CN"`
- Grad-CAM++: differentiates `P(CN)` for a CN explanation and `1 - P(CN)` for AD
- LIME: `predict_fn` returns `[P(AD), P(CN)]`, so class indices match `CLASSES`
- occlusion: importance is `|original P(CN) - occluded P(CN)|`, independent of the label
  direction
- SHAP: explains the predicted class exactly like Grad-CAM++ (`P(CN)` for CN,
  `1 - P(CN)` for AD); the rendered map takes absolute values

No module hardcodes a different class order.

## XAI implementation notes

### Grad-CAM++

A naive implementation backpropagates through all 50M backbone weights for first-, second-,
and third-order derivatives and took ~90 s per slice. The shipped version runs the four
backbones forward once, freezes their final conv feature maps, and takes all derivatives
through the small GAP + Dense head. This is the same quantity (gradient of the class score
with respect to the feature map), keeps every gradient on the trained weights, and runs in
~2 s after warmup. If the third-order term is degenerate, it falls back to Grad-CAM for that
branch and records `method: "gradcam"` in the metadata.

Fusion resizes each branch to 224×224 first, then takes an equal-weight mean. VGG16 is
14×14 while the others are 7×7, so fusing before resize would fail.

### LIME

Settings follow the notebook: `top_labels=2`, `hide_color=0`, `num_features=5`,
`positive_only=True`, `random_seed=42`. Summary images are rendered with
`mark_boundaries`; the raw map is the binary superpixel mask.

`batch_size=32` is passed to LIME (the library default of 10 made CPU inference much
slower). Quick mode uses 120 samples; standard uses the notebook's 500.

On a saturated score (P(AD) ≈ 0.98) the local ridge fit is nearly flat, and identical runs
can return no positive superpixel at all, which renders a blank overlay. When that happens
the backend falls back to the five superpixels with the largest absolute weight and records
`selection="absolute_weight_fallback"` plus a human-readable `selection_note`; the UI shows
that note on the LIME card. The normal `positive_only=True` path is unchanged.

### Occlusion

32 px patch, stride 16 in quick mode and the notebook's 8 in standard mode, batched
predictions (64 by default). The notebook's metric is unchanged: mean absolute drop in
P(CN), then min–max normalisation.

### SHAP

Optional dependency, blur masker `blur(32,32)`, 60/120 evaluations, 600 s wall-clock
timeout enforced with a daemon thread. A timeout is reported as `status="timeout"` and does
not affect the prediction or other methods. It is clearly labelled experimental.

## Frontend

- Four pages: Overview, MRI Scan, Model Card, Methods & Limits.
- The scan page is a state machine: select → processing → results.
- Upload inspects first, shows the detected type/shape/range and a pre-filled preprocessed
  checkbox for NIfTI, and a PNG note explaining the shared slice method.
- Results show the predicted class, both probabilities, confidence, the exact slice, a
  three-plane preview when available, timings, and the preprocessed download.
- XAI cards show per-method runtime, status, target class, image selector, and metadata.
- Every result, XAI, model-card, and methods view includes a medical disclaimer.
- No external fonts, analytics, or API calls are made at runtime.

## Error handling

- Validation errors return 400 with a human-readable `detail`; oversize returns 413.
- Missing/expired jobs return 404.
- Requests that need a finished prediction return 409.
- Unexpected server errors return a generic 500 body and are logged locally.
- The job pipeline catches its own exceptions, records the message, and moves to `error` so
  the client always has a terminal state.
