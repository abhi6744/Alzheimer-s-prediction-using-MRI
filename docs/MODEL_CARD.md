# Model Card — Ensemble_MRI_Classifier (AD vs CN)

**Research and decision-support prototype only. Not a diagnostic device.**

## Model Overview
- **Name:** `Ensemble_MRI_Classifier` (`models/best_ensemble_model (1).keras`)
- **Framework:** TensorFlow 2.20.0 / Keras 3.15.1
- **Input:** `(None, 224, 224, 3)` `float32` RGB, raw pixel range `0..255` (no `/255`; each backbone applies its own `preprocess_input` inside the graph)
- **Architecture:** Four parallel frozen ImageNet backbones (`include_top=False`, `pooling='avg'`): `ResNet50`, `EfficientNetB0`, `DenseNet121`, `VGG16` → `Concatenate` → `Dense(256, relu)` → `Dropout(0.4)` → `Dense(1, sigmoid)`
- **Parameters:** `50,635,172` total (`1,245,697` trainable in head)
- **Label Mapping (verified empirically in Phase 1):**
  - `class_names = ['AD', 'CN']` (`AD = 0`, `CN = 1`)
  - Single sigmoid output = `P(CN)`
  - `P(AD) = 1.0 - P(CN)`
  - Predicted `AD` when `P(CN) < 0.5`; low-confidence band when `0.40 <= P(CN) <= 0.60`

## Training & Validation Data
- **Dataset:** 2,924 axial mid-slices (`1,469` AD + `1,455` CN)
- **Split:** 80/20 random file-level split (`2,340` train / `584` validation, `seed=42`, `batch=16`)
- **Optimization:** Adam (`lr=1e-3`), up to 20 epochs, early stopping patience 5, checkpoint on best `val_loss`

## Reported Validation Performance (584 slices)
- **Epoch 20 (final):** Validation accuracy `0.8425`, Validation AUC `0.9309`, Validation loss `0.3353`
- **Best Validation AUC (Epoch 19):** `0.9321`
- **Classification Report (overall accuracy `0.84`):**
  - `CN`: precision `0.87`, recall `0.80` (`n = 285`)
  - `AD`: precision `0.82`, recall `0.88` (`n = 299`)

## Known Caveats & Limitations
1. **Single 2D slice per subject:** Only the axial mid-slice (`shape[2] // 2`, rotated 90°) is scored; pathology outside that slice is invisible to the model.
2. **No separate held-out test set:** The 584-slice validation split was also used for checkpoint selection.
3. **File-level random split:** Multiple scans from the same subject may appear in both training and validation splits.
4. **Single-dataset origin:** Results are from one dataset and may not generalize to other MRI scanners, protocols, or clinical populations.
5. **Not for clinical use:** Do not present `84%` as clinical accuracy. Output is a model score for research/educational exploration only.
