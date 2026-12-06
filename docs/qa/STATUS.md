# Q0 Audit Status (`docs/qa/STATUS.md`)

**Date:** 2026-12-06  
**Workspace:** `C:\Users\abhin\OneDrive\Desktop\projects\Alzheimers prediction\project`  
**Baseline pytest:** `14 passed, 10 warnings in 90.55s` (`backend/tests/test_api.py` + `backend/tests/test_golden.py`)

---

## 1. Unfinished-Work Scan (`backend/app`, `frontend/src`)

Searched for `TODO`, `FIXME`, `XXX`, `NotImplementedError`, `mock`, `fake`, `placeholder`, `lorem`, and bare `pass` lines:
- **0 hits** for `TODO`, `FIXME`, `XXX`, `NotImplementedError`, `mock`, `fake`, `placeholder`, `lorem`.
- **10 bare `pass` hits** (exception classes and cleanup `except Exception: pass` blocks):
  - `backend/app/jobs/manager.py`: lines 74, 78, 319, 331, 379
  - `backend/app/xai/gradcam.py`: line 30
  - `backend/app/xai/lime_explainer.py`: line 36
  - `backend/app/xai/occlusion.py`: line 28
  - `backend/app/xai/shap_explainer.py`: lines 33, 37

---

## 2. Phase-by-Phase Audit (Part 1)

| Phase | Status | Evidence & Notes |
| --- | --- | --- |
| Phase 0: Recon | **DONE** | `docs/PHASE0_NOTES.md`, `docs/model_inspection.txt`, `backend/requirements.txt`, `.gitignore`, `venv` (Python 3.11.9, TF 2.20.0, antspyx 0.6.3, antspynet 0.3.2). Notebooks diffed against Ground Truth A–E; no discrepancies in core logic. |
| Phase 1: Predictor + golden test | **DONE** | `backend/tests/test_golden.py` passes (label direction `AD < 0.5 < CN`, slice parity pixel-identical, prediction parity, 0..255 float32 input). |
| Phase 2: 3D preprocessing | **DONE** | `backend/app/pipeline/preprocessing.py` implements Ground Truth A with per-stage callbacks and bundled `backend/assets/mni152_template.nii.gz`. Stage timings recorded in `docs/verification_preprocess.json`. |
| Phase 3: XAI | **DONE** | `backend/app/xai/{gradcam.py, lime_explainer.py, occlusion.py, shap_explainer.py, common.py}`. All 4 methods implemented; Grad-CAM++ uses verified last conv layers; occlusion is batched; SHAP has hard timeout. |
| Phase 4: Job API | **PARTIAL** | Core job API works (`POST /api/inspect`, `POST /api/jobs`, `GET /api/jobs/{id}`, `DELETE /api/jobs/{id}`, `GET /api/health`). **Gaps:** (1) raw NIfTI runs preprocessing → slicing → prediction in one shot without pausing for the Choice screen / `POST /api/jobs/{id}/predict`; (2) missing `/preprocessed.nii.gz`, `/slice.png`, `/prediction`, and `GET /api/jobs/{id}/xai/{method}` route aliases; (3) `unhandled_exception_handler` in `main.py` includes `str(exc)` in 500 JSON; (4) `inspect` returns `is_probably_preprocessed` while `POST /api/jobs` did not return `detected_type` + `is_probably_preprocessed` in all responses. |
| Phase 5: Frontend | **PARTIAL** | Light theme, Upload, Processing stepper, Results, Model Card, Disclaimer exist. **Gaps:** (1) No Choice screen after raw 3D preprocessing ("Download preprocessed 3D MRI" vs "Use this result for AD prediction" + orthogonal preview); (2) `ResultsPage.tsx` uses `rose-*` (red) instead of `amber-*` for AD; (3) `XaiPanel.tsx` lacks tabbed layout, opacity slider, side-by-side original/overlay toggle, and per-image download button; (4) No URL deep-linking / history routing (`window.location.pathname` + `popstate`); (5) No `< 768px` "best viewed on a larger screen" banner; (6) No subtle animated neuron/synapse network respecting `prefers-reduced-motion`; (7) No self-hosted serif/humanist display font. |
| Phase 6: Integration, docs, hardening | **PARTIAL** | `README.md`, `start.ps1`, `start.bat`, `docs/verification.md` exist. **Gaps:** `docs/MODEL_CARD.md` is missing; `scripts/qa_all.ps1` and `scripts/qa_all.sh` are missing; `docs/qa/` evidence, coverage, ruff/mypy, vitest, playwright, axe, Lighthouse, and `QA_REPORT.md` are missing. |

---

## 3. Feature Checklist Audit (Q2: F1–F41)

| ID | Feature | Current Status | Notes |
| --- | --- | --- | --- |
| F1 | Accept `.nii.gz` raw T1 | **DONE** | `validators.py`, `test_api.py` |
| F2 | Accept `.nii` | **PARTIAL** | Supported in `validators.py`; needs explicit test |
| F3 | Accept `.png` | **DONE** | `validators.py`, `test_api.py` |
| F4 | Reject other types clearly | **DONE** | 400 in `jobs.py` & `validators.py` |
| F5 | Content validation (fake gzip, empty, 4D, magic) | **PARTIAL** | Implemented in `validators.py`; needs full negative test coverage |
| F6 | 300 MB limit streaming + gzip-bomb protection | **PARTIAL** | 300 MB streaming in `jobs.py`; gzip-bomb decompressed cap needs verification/test |
| F7 | "Already preprocessed" checkbox skips A; hint only | **DONE** | `UploadPage.tsx`, `manager.py` |
| F8 | PNG validation (grayscale, reject RGB screenshot, alpha, tiny/huge, resize) | **PARTIAL** | Implemented in `validators.py` & `slicing.py`; needs dedicated boundary tests |
| F9 | Filenames (spaces, parens, unicode, double ext, traversal) | **PARTIAL** | `Path(...).name` used; needs explicit security tests |
| F10 | 3D preprocessing matches Ground Truth A | **DONE** | `preprocessing.py` |
| F11 | Progress stages & monotonic 0..100 | **PARTIAL** | Implemented; needs assertion test |
| F12 | Preprocessed download (409 before ready, 404 unknown, valid NIfTI) | **PARTIAL** | `/preprocessed` exists; add `/preprocessed.nii.gz` alias & 409/404 tests |
| F13 | Slice extraction matches Ground Truth B (pixel-identical) | **DONE** | `test_golden.py` |
| F14 | Model loads once at startup; `/api/health` | **DONE** | `main.py`, `meta.py` |
| F15 | Prediction parity within 1e-5 | **DONE** | `test_golden.py` |
| F16 | Label mapping confirmed & single-sourced in `config.py` | **DONE** | `config.py` |
| F17 | `low_confidence` band 0.40..0.60 boundaries | **PARTIAL** | Defined in `config.py`; needs boundary unit tests |
| F18 | Model input 0..255 float32 RGB | **DONE** | `test_golden.py` |
| F19 | Grad-CAM++ per-backbone + fused sanity | **DONE** | `gradcam.py`, `test_golden.py` |
| F20 | LIME settings & deterministic seed | **PARTIAL** | `lime_explainer.py`; needs seed determinism test |
| F21 | Occlusion batched vs single-image loop (< 1e-4) | **PARTIAL** | `occlusion.py`; needs parity test against notebook loop |
| F22 | SHAP bounded timeout & friendly message | **PARTIAL** | `shap_explainer.py`; needs timeout test |
| F23 | XAI independent status/progress & failure isolation | **PARTIAL** | `manager.py`; add `GET /api/jobs/{id}/xai/{method}` |
| F24 | XAI overlay coloring, opacity slider, side-by-side, backbone selector, download | **PARTIAL** | Backbone selector exists; **missing** opacity slider, side-by-side toggle, download button, tabbed view |
| F25 | Job lifecycle + 1h TTL auto-expiry | **PARTIAL** | Implemented in `manager.py`; needs shortened-TTL test |
| F26 | `DELETE /api/jobs/{id}` removes all files | **DONE** | `manager.py`, `test_api.py` |
| F27 | Concurrency lock/queue & bounded memory | **PARTIAL** | Single-worker pools + TF lock; needs concurrency test |
| F28 | Error handling (no stack trace in UI) | **PARTIAL** | `main.py` leaks `str(exc)` in 500 `detail`; fix & test |
| F29 | Privacy (no outbound calls, no file contents in logs, UUID4) | **PARTIAL** | Needs verification test |
| F30 | All screens + Choice screen + deep linking (refresh works) | **PARTIAL** | Missing Choice screen & URL deep-link routing |
| F31 | Loading, empty, error states on every screen | **PARTIAL** | Needs audit & E2E verification |
| F32 | Choice screen download & continue to predict | **MISSING** | Needs implementation |
| F33 | Results disclaimer + independent XAI | **DONE** | `ResultsPage.tsx`, `MedicalDisclaimer.tsx` |
| F34 | Light theme tokens & amber AD / teal CN | **PARTIAL** | `ResultsPage.tsx` uses `rose-*` for AD; update to `amber-*` |
| F35 | Responsive 1440/1024/768 + <768 banner + CLS | **PARTIAL** | Missing <768 banner; needs Playwright layout/CLS check |
| F36 | Accessibility (keyboard, focus, alt, AA, reduced-motion, axe) | **PARTIAL** | Needs audit + `@axe-core/playwright` |
| F37 | Zero console errors/warnings & failed network requests | **MISSING** | Needs Playwright verification |
| F38 | Self-hosted fonts & offline assets | **PARTIAL** | System fonts currently; bundle self-hosted WOFF2 fonts |
| F39 | Fresh-machine test from README | **MISSING** | Needs execution |
| F40 | `npm run build` + static serving | **PARTIAL** | `npm run build` worked previously; needs re-verify after fixes |
| F41 | Windows PowerShell, spaces/parens paths, non-OneDrive storage | **DONE** | `STORAGE_ROOT` in `%TEMP%\alzheimers-mri-app` |
