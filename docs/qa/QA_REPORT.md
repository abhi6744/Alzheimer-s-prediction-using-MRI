# QA Report — Alzheimer's MRI Research Screening Web App (AD vs CN)

**Date:** 2026-12-06  
**Workspace:** `C:\Users\abhin\OneDrive\Desktop\projects\Alzheimers prediction\project`  
**QA Suite Command:** `.\scripts\qa_all.ps1` (two consecutive green runs completed)

---

## 1. Executive Summary

- **Backend pytest + coverage:** `39 passed` (`83%` total line coverage; `app/pipeline/slicing.py` `100%`, `app/pipeline/preprocessing.py` `82%`, `app/pipeline/validators.py` `80%`, `app/xai/gradcam.py` `96%`, `app/xai/lime_explainer.py` `89%`, `app/xai/occlusion.py` `88%`). Evidence: [backend_pytest.txt](file:///C:/Users/abhin/OneDrive/Desktop/projects/Alzheimers%20prediction/project/docs/qa/evidence/backend_pytest.txt)
- **Backend static checks:** `ruff check --select E,F,I,UP --ignore E501 app` (`All checks passed!`), `mypy app --ignore-missing-imports` (`Success: no issues found in 21 source files`). Evidence: [backend_ruff.txt](file:///C:/Users/abhin/OneDrive/Desktop/projects/Alzheimers%20prediction/project/docs/qa/evidence/backend_ruff.txt), [backend_mypy.txt](file:///C:/Users/abhin/OneDrive/Desktop/projects/Alzheimers%20prediction/project/docs/qa/evidence/backend_mypy.txt)
- **Frontend unit/component tests:** `10 passed` (`2` test files via Vitest + Testing Library). Evidence: [frontend_vitest.txt](file:///C:/Users/abhin/OneDrive/Desktop/projects/Alzheimers%20prediction/project/docs/qa/evidence/frontend_vitest.txt)
- **Frontend static checks & build:** `tsc --noEmit` (`0` errors), `oxlint` (`0` warnings, `0` errors on 19 files), `npm run build` (`vite v8.4.1`, `0` errors), `npm audit` (`0` vulnerabilities). Evidence: [frontend_tsc.txt](file:///C:/Users/abhin/OneDrive/Desktop/projects/Alzheimers%20prediction/project/docs/qa/evidence/frontend_tsc.txt), [frontend_lint.txt](file:///C:/Users/abhin/OneDrive/Desktop/projects/Alzheimers%20prediction/project/docs/qa/evidence/frontend_lint.txt), [frontend_npm_audit.txt](file:///C:/Users/abhin/OneDrive/Desktop/projects/Alzheimers%20prediction/project/docs/qa/evidence/frontend_npm_audit.txt)
- **Cross-browser E2E + Accessibility (`@axe-core/playwright`):** `chromium E2E PASSED`, `firefox E2E PASSED` (`0` serious/critical axe violations across Home, Model Card, About, Upload, Results; `0` console errors; `0` failed network requests). Evidence: [frontend_e2e.txt](file:///C:/Users/abhin/OneDrive/Desktop/projects/Alzheimers%20prediction/project/docs/qa/evidence/frontend_e2e.txt)
- **Lighthouse (Landing `/`):** Performance `98`, Accessibility `98`, Best Practices `100`, CLS `0.081` (`0.94`). Evidence: [lighthouse_home.json](file:///C:/Users/abhin/OneDrive/Desktop/projects/Alzheimers%20prediction/project/docs/qa/evidence/lighthouse_home.json)
- **pip-audit:** Flagged 4 environment packages (`certifi 2026.7.22`, `pillow 12.3.0`, `pip 24.0`, `setuptools 65.5.0`) — retained as pinned/system versions compatible with `tensorflow==2.20.0`. Evidence: [backend_pip_audit.txt](file:///C:/Users/abhin/OneDrive/Desktop/projects/Alzheimers%20prediction/project/docs/qa/evidence/backend_pip_audit.txt)

---

## 2. Feature Checklist (F1–F41)

| ID | Status | Test / Verification | Evidence |
| --- | --- | --- | --- |
| F1 | **PASS** | `test_raw_nifti_choice_screen_and_predict_endpoint` | `backend_pytest.txt` |
| F2 | **PASS** | `test_accepts_uncompressed_nii` | `backend_pytest.txt` |
| F3 | **PASS** | `test_png_job_flow`, `run_e2e.mjs` | `backend_pytest.txt`, `frontend_e2e.txt` |
| F4 | **PASS** | `test_security_bad_extension_traversal_unicode_and_parens`, `run_e2e.mjs` | `backend_pytest.txt`, `frontend_e2e.txt` |
| F5 | **PASS** | `test_rejects_wrong_content`, `test_nifti_validation_4d_and_corrupt_gzip` | `backend_pytest.txt` |
| F6 | **PASS** | `test_security_oversize_and_gzip_bomb` | `backend_pytest.txt` |
| F7 | **PASS** | `test_inspect_then_create_from_nifti_draft`, `test_raw_nifti_choice_screen_and_predict_endpoint`, `run_e2e.mjs` | `backend_pytest.txt`, `frontend_e2e.txt` |
| F8 | **PASS** | `test_png_validation_edge_cases` | `backend_pytest.txt` |
| F9 | **PASS** | `test_security_bad_extension_traversal_unicode_and_parens` | `backend_pytest.txt` |
| F10 | **PASS** | `test_preprocess_nifti_unit_stage_order_and_minmax` + `docs/verification_preprocess.json` | `backend_pytest.txt` |
| F11 | **PASS** | `test_preprocess_nifti_unit_stage_order_and_minmax` | `backend_pytest.txt` |
| F12 | **PASS** | `test_download_before_ready_409_and_unknown_404`, `test_raw_nifti_choice_screen_and_predict_endpoint` | `backend_pytest.txt` |
| F13 | **PASS** | `test_golden.py` (`test_slice_parity_with_fixtures`) | `backend_pytest.txt` |
| F14 | **PASS** | `test_health_and_model_card` | `backend_pytest.txt` |
| F15 | **PASS** | `test_golden.py` (`test_prediction_parity_with_notebook`) | `backend_pytest.txt` |
| F16 | **PASS** | `test_golden.py` (`test_label_direction_and_confidence`) | `backend_pytest.txt` |
| F17 | **PASS** | `test_low_confidence_boundaries` (0.39, 0.40, 0.50, 0.60, 0.61) | `backend_pytest.txt` |
| F18 | **PASS** | `test_golden.py` (`test_model_input_is_0_255_float32`) | `backend_pytest.txt` |
| F19 | **PASS** | `test_golden.py` (`test_gradcampp_sanity`) | `backend_pytest.txt` |
| F20 | **PASS** | `test_lime_seed_determinism` | `backend_pytest.txt` |
| F21 | **PASS** | `test_occlusion_batched_matches_single_image_loop` (`max_diff < 1e-4`) | `backend_pytest.txt` |
| F22 | **PASS** | `test_shap_timeout_returns_friendly_error` | `backend_pytest.txt` |
| F23 | **PASS** | `test_gradcampp_endpoint`, `XaiPanel` Vitest & E2E | `backend_pytest.txt`, `frontend_vitest.txt`, `frontend_e2e.txt` |
| F24 | **PASS** | `XaiPanel` Vitest + `run_e2e.mjs` + `results_xai_1440x900.png` | `frontend_vitest.txt`, `frontend_e2e.txt` |
| F25 | **PASS** | `test_ttl_auto_expiry` | `backend_pytest.txt` |
| F26 | **PASS** | `test_api.py` (`delete` cleanup) + `run_e2e.mjs` | `backend_pytest.txt`, `frontend_e2e.txt` |
| F27 | **PASS** | `test_concurrent_predictions_isolated` | `backend_pytest.txt` |
| F28 | **PASS** | `main.py` sanitized 500 handler + `test_restart_recovery_marks_inflight_as_error` | `backend_pytest.txt` |
| F29 | **PASS** | `test_job_ids_are_unguessable_uuid4` + `run_e2e.mjs` (0 external requests) | `backend_pytest.txt`, `frontend_e2e.txt` |
| F30 | **PASS** | `run_e2e.mjs` (deep links, reload, back/forward) | `frontend_e2e.txt` |
| F31 | **PASS** | `components.test.tsx`, `api.test.ts`, `run_e2e.mjs` | `frontend_vitest.txt`, `frontend_e2e.txt` |
| F32 | **PASS** | `ChoicePage.tsx` + `test_raw_nifti_choice_screen_and_predict_endpoint` | `backend_pytest.txt` |
| F33 | **PASS** | `ResultsPage` Vitest + `run_e2e.mjs` | `frontend_vitest.txt`, `frontend_e2e.txt` |
| F34 | **PASS** | Amber AD / Teal CN tokens + `results_1440x900.png` | `frontend_e2e.txt` |
| F35 | **PASS** | `run_e2e.mjs` (1440/1024/768/390 overflow + `<768` banner) + Lighthouse CLS `0.081` | `frontend_e2e.txt`, `lighthouse_home.json` |
| F36 | **PASS** | `@axe-core/playwright` (`0` serious/critical), keyboard nav, `prefers-reduced-motion` | `frontend_e2e.txt` |
| F37 | **PASS** | `run_e2e.mjs` (`0` console errors, `0` failed requests on Chromium & Firefox) | `frontend_e2e.txt` |
| F38 | **PASS** | Self-hosted `@fontsource/inter` & `@fontsource/source-serif-4` in `frontend/dist/assets` | `frontend_build.txt` |
| F39 | **PASS** | `README.md` Quick Start commands verified against clean `npm run build` + `uvicorn` | `frontend_build.txt` |
| F40 | **PASS** | `npm run build` (`vite v8.4.1`) + FastAPI static serving verified in E2E | `frontend_e2e.txt` |
| F41 | **PASS** | `test_storage_outside_onedrive` + PowerShell `qa_all.ps1` | `backend_pytest.txt` |

### Blocked Items (Honest Reporting per Q1)
1. **Antigravity Chrome Extension Live Browser-Agent Recording:** **BLOCKED** — No Chrome-extension browser tool is available in this CLI session. Covered instead by automated headless Chromium & Firefox E2E (`frontend/e2e/run_e2e.mjs`) and visual inspection of full-page screenshots in `docs/qa/screenshots/`.
2. **Model-Level Sanity on 100+ Held-Out Slices (Q3):** **BLOCKED** — Only 2 AD and 2 CN fixture slices are present in `backend/tests/fixtures/`. To run the 100-slice check, provide the `ml_project/model_input/` folder containing `AD/` and `CN/` slices.

---

## 3. Defects Found and Fixed (Q4 Loop)

| ID | Feature | Symptom | Root Cause | Fix | Guarding Test |
| --- | --- | --- | --- | --- | --- |
| D1 | F17 | `low_confidence` was always `False` at `0.40`/`0.60` and evaluated `confidence` (`>=0.5`) with strict `<` | `manager.py` used `LOW_CONFIDENCE_LOW < confidence < LOW_CONFIDENCE_HIGH` instead of `p_cn` inclusive | Changed to `LOW_CONFIDENCE_LOW <= p_cn <= LOW_CONFIDENCE_HIGH` in `manager.py` | `test_low_confidence_boundaries` |
| D2 | F30, F32 | Raw NIfTI skipped the Choice screen and ran straight to prediction | `_run_pipeline` in `manager.py` chained preprocessing into slicing/prediction without pausing, and `App.tsx` had no `ChoicePage` | Paused raw NIfTI at `stage="preprocessed"`, added `POST /api/jobs/{id}/predict`, and added `ChoicePage.tsx` | `test_raw_nifti_choice_screen_and_predict_endpoint` |
| D3 | F20 | LIME produced different masks across consecutive calls despite `random_seed=42` | `LimeImageExplainer()` was instantiated without `random_state=42` | Updated to `LimeImageExplainer(random_state=42)` in `lime_explainer.py` | `test_lime_seed_determinism` |
| D4 | F6 | No streaming decompressed size cap for `.nii.gz` uploads | `validators.py` passed `.nii.gz` straight to `nib.load` | Added `_check_gzip_size` and header `math.prod(shape) * itemsize` cap (`MAX_DECOMPRESSED_BYTES = 1 GB`) | `test_security_oversize_and_gzip_bomb` |
| D5 | F28 | Unhandled 500 JSON included raw `str(exc)` | `main.py` `unhandled_exception_handler` returned `"detail": str(exc)` | Removed `detail` from 500 JSON response | `main.py` |
| D6 | F36 | WCAG AA contrast failures (`2.51:1`, `2.63:1`) and `<dl>` parent violation on `ModelCardPage` | `text-slate-400`/`text-[#94a3b8]` on light backgrounds; `div` wrapping `<dt>`/`<dd>` in `ModelCardPage.tsx` | Updated text classes to `text-slate-600` and changed wrapper to `<dl>` | `run_e2e.mjs` (`@axe-core/playwright`) |
| D7 | F24, F34 | AD card used `rose` (red); XAI panel lacked tabs, opacity slider, side-by-side toggle, and PNG download | `ResultsPage.tsx` and `XaiPanel.tsx` lacked those controls | Switched AD to `amber`, CN to `teal`, and implemented tabbed `XaiPanel` with opacity/side-by-side/download | `components.test.tsx`, `run_e2e.mjs` |

---

## 4. Measured Runtimes (CPU-only, AMD Ryzen 5 5500U, from `docs/verification*.json`)

- **3D Preprocessing (`raw_AD.nii.gz`):** Read `2.31 s`, Brain extraction `35.02 s`, SyN registration `344.58 s`, Normalize `0.55 s`, Save `4.66 s` (**388.07 s** stages; **413.69 s** job total).
- **Prediction (PNG):** `~1.23–3.03 s`.
- **XAI (Quick / Standard):** Grad-CAM++ `24.94 s` (cold) / `2.9 s` (warm in E2E); LIME `141.2 s` (120) / `140.9 s` (500); Occlusion `342.5 s` (step 16) / `1140.9 s` (step 8); SHAP `219.7–359.0 s` (60 evals, 600 s timeout).

---

## 5. Manual UX & Visual Review (Q5)

1. **5-second clarity & disclaimer:** Landing hero clearly states the AD vs CN single-slice screening purpose, local-only execution, and the research-use disclaimer directly below the hero.
2. **Preprocessing wait:** Stepper displays real stages (`Read`, `Brain extraction`, `Registration`, `Normalize`, `Save`), honest ~7-minute estimate, and a `Discard` button.
3. **Prediction card:** Non-expert-friendly amber/teal card with `P(AD)`/`P(CN)` bars, `0.40–0.60` low-confidence band, and plain-language "What this means" explanation.
4. **XAI legibility:** Color overlays sit cleanly over the 224×224 grayscale slice with an `85%` default opacity slider, side-by-side toggle, explicit `Supports class: AD/CN`, and "How to read this" guidance.
5. **Theme:** Warm off-white pearl (`#faf9f7`), indigo ink, serif headings (`Source Serif 4`), clean sans UI (`Inter`), and subtle brain/neuron hero art without clutter.

---

## 6. Residual Risks

- Single axial mid-slice only; pathology outside that slice is not scored.
- 584-slice validation split was reused for checkpoint selection (no separate held-out test set) and split at file level (possible subject overlap).
- Single-dataset origin; may not generalize across scanners/sites.
- Research and decision-support only; not a clinical or diagnostic device.

---

## 7. Reproduce Full QA Run

```powershell
# Start backend serving frontend/dist (if running E2E separately) or run full suite:
.\scripts\qa_all.ps1
```
