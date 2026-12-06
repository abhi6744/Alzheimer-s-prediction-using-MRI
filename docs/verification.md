# Verification record

This file records what was actually measured on this machine. It is a research prototype
verification record, not a clinical validation. Raw measurements are kept alongside it:

- `docs/model_inspection.txt` — inspected model architecture and weights
- `docs/PHASE0_NOTES.md` — environment and source-of-truth notes
- `docs/architecture.md` — design decisions
- `docs/verification_e2e.json` — three end-to-end input flows and quick XAI
- `docs/verification_preprocess.json` — per-stage raw NIfTI preprocessing timings
- `docs/verification_xai.json` — standard XAI timings and settings

## Environment

| Item | Value |
| --- | --- |
| OS | Windows, AMD64 |
| CPU | AMD Ryzen 5 5500U, 12 logical CPUs, no GPU used |
| Python | 3.11.9 (`project/venv`) |
| TensorFlow / Keras | 2.20.0 / 3.15.1, matching the model's training stack |
| numpy / nibabel / Pillow | 2.3.5 / 5.4.2 / 12.3.0 |
| antspyx / antspynet | 0.6.3 / 0.3.2, native Windows wheels |
| Frontend | React + Vite + TypeScript + Tailwind, Node 22 |
| Browser smoke | headless Chrome driven over CDP |

Model and template hashes:

```
models/best_ensemble_model (1).keras   205.6 MB
SHA256 47BAB1B8B4C5F3FB8CD4DD2B83F6C8ED3E086B0F75D73D5EA7F5F52F4E2F8377
backend/assets/mni152_template.nii.gz
SHA256 FC3B241DD4E6B187E1D85EB4DA688CF823DC1C950C1A8ED28EAB446E33CBA64D
```

The bundled template hash matches the local antspy cache, so no template is downloaded at
runtime. `docs/model_inspection.txt` was captured with TensorFlow 2.21.0 before the runtime was
pinned to 2.20.0; the architecture and shapes are unchanged.

## Model and label parity

- Input `(None, 224, 224, 3)`, output `(None, 1)`.
- Backbones: ResNet50, EfficientNetB0, DenseNet121, VGG16, equal-weight fusion. Each backbone
  applies its own `preprocess_input`; the app passes float32 RGB in 0..255 and does **not**
  divide by 255.
- Training class order `['AD', 'CN']` (AD = index 0, CN = index 1) is defined once in
  `backend/app/config.py` and imported everywhere else.
- The sigmoid output is empirically **P(CN)**, verified on two labelled fixtures:
  - `I10867878`: P(CN) = 0.0196 → AD
  - `I7783`: P(CN) = 0.9638 → CN
- AD is predicted when P(CN) < 0.5; P(AD) = 1 − P(CN). Some project notes print the class
  report with CN before AD, which is why the direction was checked empirically rather than
  assumed. `I7783` sits in a research AD folder yet scores CN; that is a dataset-label caveat,
  not an app defect.
- Reported held-out metrics (epoch 20): accuracy 0.8425, AUC 0.9309, loss 0.3353; best AUC
  0.9321 at epoch 19. Single 80/20 split, no external validation.
- Phase-1 tests assert slice parity with an independent notebook reimplementation, raw 0..255
  tensor construction, min–max parity, and the label direction.

## Preprocessing (raw NIfTI)

Ground truth: T1 brain extraction → SyN registration to the bundled MNI152 template → min–max
0..1 → `ants.from_numpy` → `ants.image_write`. Measured on `raw_AD.nii.gz`:

| Stage | Seconds |
| --- | ---: |
| Read | 2.307 |
| Brain extraction (T1) | 35.017 |
| SyN registration | 344.577 |
| Normalise | 0.550 |
| Save | 4.663 |
| **Total (stages)** | **388.074** |

Source shape `[208, 240, 256]` → registered `[182, 218, 182]`, min 0.0, max 1.0. The job-level
preprocessing time was 413.694 s including wrapper overhead; `config.PREPROCESS_ESTIMATE_SECONDS`
is set from the measured stage total (414 s rounded). The UI heuristic pre-fills the
"already preprocessed" checkbox but allows the user to override it.

Slicing is identical for all inputs: nibabel load, axial mid-slice `shape[2] // 2`, `rot90`,
min–max to uint8, PIL resize to 224×224 grayscale, then RGB float32 in 0..255 (no `/255`).
The PNG upload path uses the same method.

## End-to-end flows

`backend/scripts/verify_e2e.py` drives the real API (inspect → draft → job → poll → result)
and writes `docs/verification_e2e.json`. All three reached `stage=ready` with no error.

| Flow | Wall (s) | Pipeline total (s) | Label | P(AD) |
| --- | ---: | ---: | --- | ---: |
| PNG slice | 4.2 | 3.322 (validate 0.044, slicing 0.262, predict 3.030) | AD | 0.9804 |
| Preprocessed NIfTI | 10.8 | 7.082 (validate 1.449, preprocessing 0.000, slicing 4.262, predict 2.801) | AD | 0.9532 |
| Raw NIfTI | 436.9 | 425.073 (validate 5.124, preprocessing 413.694, slicing 3.930, predict 7.416) | AD | 0.9358 |

Preprocessed and raw NIfTI jobs also produced an orthogonal preview and a downloadable
preprocessed volume. Every result view carried the research-only disclaimer. Model startup in
that run was 232.6 s; a later browser-smoke launch took 351.6 s, likely OneDrive hydration.
The full E2E run took 1414.7 s.

`docs/verification_e2e.json` was captured before the SHAP target-class fix: its SHAP metadata
still says `explained_output=P(CN)` and `timeout_seconds=240`. Current SHAP behaviour and
timings are in `docs/verification_xai.json` and below.

## XAI

Explanations target the predicted class and use the same tensor and AD/CN mapping as the
prediction. Run times are CPU-only, measured after warmup.

**Quick (UI default)** — from the E2E run:

| Method | Settings | Seconds |
| --- | --- | ---: |
| Grad-CAM++ | 4 backbones + equal-weight fused map | 24.94 |
| Occlusion | 32 px patch, step 16, 169 positions, batch 64 | 342.513 |
| LIME | 120 samples, batch 32, seed 42 | 141.202 |
| SHAP (experimental) | blur(32,32), 60 evals, 600 s timeout | 219.71 |

All four returned `status=complete`, produced a 200 image response, and carried the XAI
disclaimer. Grad-CAM++ gradients flow through the frozen feature maps and classification head
only; this keeps the same quantity as backpropagating through every backbone weight while
cutting warm runtime from roughly 90 s to about 2 s.

**Standard / notebook settings** — `docs/verification_xai.json`:

| Method | Settings | Seconds |
| --- | --- | ---: |
| LIME | 500 samples, top 2 labels, `hide_color=0`, 5 features | 140.9 |
| Occlusion | 32 px patch, step 8, 625 positions, batch 64 | 1140.9 |
| SHAP (experimental) | blur(32,32), 60 evals, 600 s timeout | 359.0 |

SHAP now explains the predicted class (`1 − P(CN)` for AD, `P(CN)` for CN) and reports it as
`explained_output`. Its timeout was raised from 240 s to 600 s because 60 evaluations take
220–360 s; the standard 120-evaluation setting has not been measured and may approach that
limit.

LIME's local weights are tiny and nearly symmetric on this saturated AD slice (positive sum
0.0089 vs negative sum −0.0243 in one diagnostic), so the sign of the selected superpixels can
flip between otherwise identical runs. One 500-sample run produced zero positive superpixels.
`run_lime` now falls back to the five largest absolute-weight superpixels only when the
notebook's `positive_only` mask is empty, records `selection=absolute_weight_fallback` and a
`selection_note`, and the UI shows that note on the card. The final measured run used the
normal `positive_only` path (385 mask pixels); no blank overlay can reach the UI.

Timing caveats: an earlier contaminated 500-sample LIME run took 2500.7 s while heavy shell
and OneDrive I/O were running, and two earlier clean-ish runs took 602.3 s and ~623 s under
different load. The 140.9 s figure is from the final run with no other workload. All timings
are machine-specific and should be treated as orders of magnitude, not guarantees.

## Browser smoke

The built frontend served by FastAPI was exercised in headless Chrome over CDP
(`temp/cdp_smoke.mjs`):

- Home DOM contained Overview, MRI Scan, Model Card, Methods & Limits, hero, workflow, and
  the disclaimer.
- Upload `slice_AD.png` → inspect showed "detected PNG" and the same-slicing-method note →
  "Run screening" → "Screening result": label, probabilities, disclaimer, XAI panel, and
  class mapping all present.
- "Run Grad-CAM++" completed with `target: AD`, a loaded 224×224 image, XAI disclaimer, no
  console exceptions or log errors. Screenshot: `temp/ui_results.png` (299,378 bytes).
- Server log confirmed `POST /api/inspect 200`, `POST /api/jobs 202`, `GET /slice 200`,
  `POST /api/xai/gradcampp 200`.

## Tests and audits

Full suite: `cd backend; ..\venv\Scripts\python.exe -m pytest tests -q` — 14 passed in 63.32 s.
`test_golden.py` covers slicing parity, tensor format, min–max, label direction, preprocessed
heuristic, Grad-CAM targets, and the LIME empty-mask guard. `test_api.py` covers validation,
inspect→draft→job for PNG and NIfTI, both ready flows, downloads/deletion, and Grad-CAM++.

Frontend build: `npm run build` — 1889 modules, `index-Bdvd57tp.js` 289.60 kB,
`index-D9gC3J7a.css` 32.21 kB, built in 28.34 s.

Static audits:

- Class-order literals appear only in `config.py`, a `Literal["AD","CN"]` type in `schemas.py`,
  and a parity assertion in `test_golden.py`.
- The only HTTP URLs in the backend are the two local CORS dev origins in `config.py`; the
  frontend's only `http://` string is an SVG XML namespace. No runtime analytics, cloud
  inference, or external API calls.
- No TODO/FIXME/NotImplemented/stub markers in backend or frontend source.

## Limits carried into production use

- One axial mid-slice is scored; disease outside that slice cannot affect the score.
- Single-site 80/20 split, no external/multi-site validation, small dataset.
- Dataset and acquisition artefacts may inflate performance.
- XAI maps show model sensitivity, not pathology; maps can reflect acquisition or
  preprocessing artefacts.
- Research and decision-support only. Not a diagnostic device, not a medical opinion, and
  must not be used to make clinical decisions.
