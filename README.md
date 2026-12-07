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


---

# NeuroVision AI — Split Deployment Guide

This guide describes how to deploy the **React/Vite frontend** on **Vercel** and the **FastAPI + TensorFlow/ANTsPyNet backend** on a separate server with sufficient CPU and RAM. MRI uploads go **directly** from the browser to the backend over HTTPS (never proxied through Vercel serverless functions).

### A. GitHub Preparation

1. Verify `.gitignore` excludes `.env`, `.env.*` (except `.env.example`), `models/`, `*.keras`, `temp/`, `venv/`, and `node_modules/`.
2. Confirm no secrets, credentials, or private MRI files are staged (`git status`).
3. Commit and push the repository to GitHub.

### B. Frontend Deployment on Vercel

1. In Vercel, click **Add New → Project** and import your GitHub repository.
2. Set **Root Directory** to `frontend`.
3. Set **Framework Preset** to **Vite**:
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Add the environment variable:
   - `VITE_API_BASE` = `https://YOUR-BACKEND-DOMAIN` (no trailing slash; you can set a placeholder initially and update it after deploying the backend).
5. Deploy and record the generated Vercel origin (for example, `https://your-project.vercel.app`).
6. `frontend/vercel.json` is already configured with the SPA rewrite (`/(.*) -> /index.html`) so refreshing `/dashboard`, `/history`, `/reports`, `/scan`, `/model-card`, `/settings`, and `/about` works without 404 errors.

### C. Backend Deployment (Separate Server)

> **RAM & CPU Note:** TensorFlow 2.20 + the 4-backbone Keras ensemble (~50.6M parameters) + ANTsPyNet T1 brain extraction + SyN MNI152 registration are memory- and CPU-intensive. Do **not** deploy the backend to low-RAM serverless or 512 MB free tiers. Measure peak RSS on your target machine using `backend/scripts/verify_e2e.py` (an 8 GB+ RAM instance is recommended for full 3D NIfTI SyN registration).

1. Provision a Linux/Windows VM or container with Python 3.11 and sufficient RAM/disk.
2. Install Python dependencies:
   ```bash
   cd backend
   python -m venv ../venv
   source ../venv/bin/activate   # Windows: ..\venv\Scripts\activate
   pip install -r requirements.txt
   ```
3. Place the trained model at `models/best_ensemble_model (1).keras` (or set `ALZ_MODEL_PATH` to its location). Ensure `backend/assets/mni152_template.nii.gz` and `backend/assets/model_metrics.json` are present.
4. Configure environment variables (see `backend/.env.example`):
   ```bash
   export FRONTEND_ORIGINS="https://your-project.vercel.app"
   export ALZ_MODEL_PATH="/path/to/best_ensemble_model (1).keras"
   export ALZ_STORAGE_DIR="/tmp/alzheimers-mri-app"
   export ALZ_JOB_TTL_SECONDS=3600
   export ALZ_SHAP_TIMEOUT_SECONDS=600
   ```
5. Start the production ASGI server behind an **HTTPS** reverse proxy (Nginx, Caddy, Cloudflare, or cloud load balancer):
   ```bash
   cd backend
   uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1
   ```
   *(Use `--workers 1` so the ~50.6M-parameter TensorFlow model and in-memory job manager are loaded once at startup rather than duplicated per worker.)*

### D. Connect Both Services

1. On the backend, set `FRONTEND_ORIGINS` to your exact Vercel HTTPS origin (e.g. `https://your-project.vercel.app`) and restart `uvicorn`.
2. In Vercel **Project Settings → Environment Variables**, set `VITE_API_BASE` to your backend's HTTPS URL (e.g. `https://api.yourdomain.com`, no trailing slash).
3. Trigger a **Redeploy** in Vercel so Vite bakes `VITE_API_BASE` into the static bundle.
4. Verify the backend health endpoint directly:
   ```bash
   curl https://api.yourdomain.com/api/health
   ```
   Confirm `"status": "ok"`, `"service": "NeuroVision AI"`, and `"model_loaded": true`.

### E. End-to-End Verification Checklist

- [ ] Frontend loads on Vercel and navbar shows **AI Backend Connected**
- [ ] Refreshing `/dashboard`, `/history`, `/reports`, `/model-card`, and `/about` returns HTTP 200 (no 404)
- [ ] Uploading a `.png` slice or `.nii` / `.nii.gz` volume shows upload progress and reaches `/api/inspect` directly on the backend
- [ ] 3D NIfTI preprocessing completes and orthogonal preview + `.nii.gz` download work
- [ ] AD/CN prediction renders with probabilities and confidence
- [ ] Grad-CAM++, LIME, Occlusion, and (optional) SHAP heatmaps load from the backend URL
- [ ] Printable report and PNG slice download work
- [ ] Disconnecting the backend displays *"AI services are currently unavailable. Please try again later."* with a working **Retry Connection** button without blocking the UI
