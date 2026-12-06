# Alzheimer's MRI Research Screening App

A locally-runnable research and decision-support prototype that classifies Alzheimer's
disease (AD) versus cognitively normal (CN) from a single axial MRI mid-slice, then explains
the score with Grad-CAM++, LIME, occlusion sensitivity, and optional experimental SHAP.

> **Not a medical device.** This is not a diagnosis, not a medical opinion, and must not be
> used for clinical decisions. The model was not retrained or re-evaluated by this app.

## What it accepts

- **3D T1 NIfTI** (`.nii`, `.nii.gz`): optionally brain-extracted and SyN-registered to the
  bundled MNI152 template, min–max scaled to 0..1, then sliced.
- **A canonical slice PNG** (`.png`): resized with the same Pillow path as the NIfTI slice
  (`224×224`, grayscale, then RGB 0..255). It must be the same mid-slice to be comparable.
- Content is validated, not just the extension. Maximum upload is 300 MB.

## Pipeline (exact ground truth)

1. **3D preprocessing** (`backend/app/pipeline/preprocessing.py`)
   - ANTsPyNet robust T1 brain extraction.
   - SyN registration to `backend/assets/mni152_template.nii.gz` (182×218×182, 1 mm).
   - Min–max scaling to 0..1; write NIfTI.
   - An already-preprocessed checkbox can skip this step. It is pre-filled by a
     shape/spacing/range heuristic and remains user-editable.
2. **Slicing** (`backend/app/pipeline/slicing.py`)
   - `data[:, :, shape[2] // 2]`, `np.rot90`, min–max to uint8, Pillow resize to 224×224.
   - Read back as RGB `float32` in `0..255`; **no division by 255**.
3. **Inference** (`backend/app/models/service.py`)
   - Frozen ResNet50, EfficientNetB0, DenseNet121 and VGG16 → concat → Dense(256) →
     Dropout → Dense(1, sigmoid).
   - Sigmoid is **P(CN)**. `P(AD) = 1 − P(CN)`. AD when `P(CN) < 0.5`.
   - This mapping is centralised in `backend/app/config.py` and verified empirically.

## Quick start

Requires Python 3.11 and Node 20+.

```powershell
# Backend
cd backend
..\venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000

# Frontend (development, separate terminal)
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. The dev server proxies `/api` to `127.0.0.1:8000`.

For a single local server, build the frontend once and let FastAPI serve it:

```powershell
cd frontend
npm run build
cd ..\backend
..\venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Then open `http://127.0.0.1:8000`.

`start.ps1` / `start.bat` bind to `127.0.0.1` and serve the built frontend when
`frontend/dist` exists. They only install backend requirements when a core package is
missing, so normal launches make no network calls.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/inspect` | Validate a file, return type/metadata and the preprocessed heuristic, keep a short-lived draft |
| `POST` | `/api/jobs` | Start a job from `draft_id` or a new `file`; `already_preprocessed=true/false/null` |
| `GET` | `/api/jobs/{id}` | Poll stage, progress, timings, prediction, XAI states |
| `GET` | `/api/jobs/{id}/slice` | Canonical 224×224 slice |
| `GET` | `/api/jobs/{id}/preview/orthogonal` | Three-plane preview (NIfTI only) |
| `GET` | `/api/jobs/{id}/preprocessed` | Download the preprocessed NIfTI |
| `POST` | `/api/jobs/{id}/xai/{method}` | Start `gradcampp`, `lime`, `occlusion`, or `shap` with `{"quality":"quick"|"standard"}` |
| `GET` | `/api/jobs/{id}/xai/{method}/image?key=...` | Rendered XAI image |
| `DELETE` | `/api/jobs/{id}` | Delete the job and its files |
| `GET` | `/api/health` | Model/template/runtime status |
| `GET` | `/api/model-card` | Metrics, architecture, label mapping, caveats |

XAI settings:

- **Grad-CAM++**: last conv feature map of each backbone, plus equal-weight fused map.
- **LIME**: standard = 500 samples, top 2 labels, `hide_color=0`, 5 positive superpixels;
  quick = 120 samples. If no superpixel has a positive weight on a saturated score, the five
  largest absolute weights are shown and the card says so.
- **Occlusion**: 32 px patches, `|ΔP(CN)|`; standard step 8, quick step 16, batched.
- **SHAP**: optional/experimental blur masker, 60/120 max evaluations, 600 s timeout.

Measured wall-clock runtimes for preprocessing, inference, and each XAI method are recorded in
`docs/verification.md`. On this CPU-only machine, raw 3D preprocessing is the long step
(~7 minutes), and quick occlusion and quick SHAP are the slowest explanations (~5–6 minutes).

## Tests

```powershell
cd backend
..\venv\Scripts\python.exe -m pytest tests -q
```

`tests/test_golden.py` checks slicing against an independent notebook reimplementation,
raw 0..255 tensor construction, min–max parity, the label direction on two labelled fixture
slices, the preprocessed heuristic, and Grad-CAM target config.

`tests/test_api.py` covers validation failures, inspect→draft→job, the PNG flow, the
preprocessed NIfTI flow, downloads/deletion, and the Grad-CAM++ endpoint.

`backend/scripts/verify_e2e.py` runs all three input paths (PNG, preprocessed NIfTI, raw
NIfTI) and (optionally) quick XAI, writing `docs/verification_e2e.json`.

## Privacy and storage

- No runtime analytics, cloud inference, or external API calls.
- Uploads and artifacts are stored under `<system temp>/alzheimers-mri-app`, not inside the
  OneDrive-synced project folder. Jobs expire after one hour by default.
- The MNI template is bundled; ANTsPyNet weights are cached locally after the first install.

## Repository layout

```
backend/app/config.py              every model/path/threshold constant
backend/app/jobs/manager.py        background job manager and cleanup
backend/app/pipeline/              validation, ANTs preprocessing, slicing
backend/app/models/service.py      thread-safe model singleton
backend/app/xai/                   Grad-CAM++, LIME, occlusion, SHAP, rendering
backend/app/routers/               job and metadata endpoints
frontend/src/api.ts                typed API client
frontend/src/components/           upload, processing, results, XAI, model card
docs/                              model inspection, phase notes, architecture, verification
```

## Known limits

- Only the axial mid-slice is scored; lesions outside it cannot influence the score.
- Validation is a single 80/20 split of the source dataset, not external/multi-site.
- The saved classification report prints CN before AD while training used `['AD','CN']`.
  The runtime mapping was verified empirically and is the only one used by the app.
- XAI maps show model sensitivity, not proven pathology.
- Dataset or acquisition artefacts may inflate performance.
- First model load can take minutes on a memory-constrained 8 GB machine; subsequent
  inferences are much faster. See `docs/verification.md` for measured values.
