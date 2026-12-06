# Phase 0 — Reconnaissance

All facts below were read from the local project or verified on this machine. Nothing was
assumed from a summary.

## Paths

- Working copy: `C:\Users\abhin\OneDrive\Desktop\projects\Alzheimers prediction\project`
- Preprocessing notebook: `..\antigravity\actual_1 (1).ipynb`
- Slicing/model/XAI notebook: `..\antigravity\ml_project_AD (1).ipynb`
- Trained artifact: `project\models\best_ensemble_model (1).keras` (215,583,540 bytes)
- Bundled template: `project\backend\assets\mni152_template.nii.gz` (182×218×182, 1 mm)

Notebook copies can be older than the local code. Local files win; discrepancies are noted
below rather than silently copied.

## Environment

| Item | Value |
| --- | --- |
| OS | Windows (win32) |
| Python | 3.11 in `project\venv` |
| TensorFlow | 2.20.0 |
| Keras | 3.15.1 |
| NumPy | 2.3.5 |
| nibabel | 5.4.2 |
| antspyx | 0.6.3 |
| antspynet | 0.3.2 |
| FastAPI | 0.141.1 |
| Node | modern Node 20+ with Vite 8 |
| RAM | 7.33 GB visible; under memory pressure the first model load can be slow |

`tensorflow==2.20.0` was chosen because it matches the Keras 3 stack that loads the saved
artifact without legacy deserialization errors. antspyx/antspynet install natively on
Windows; no WSL2 or Docker is required.

## Model facts (`docs/model_inspection.txt`)

- Input: `(None, 224, 224, 3)`
- Output: `(None, 1)` sigmoid
- Backbones: `resnet50`, `efficientnetb0`, `densenet121`, `vgg16`
- Head: `dense_4` (256) → `dropout_3` → `dense_5` (1, sigmoid)
- Total parameters: 50,635,172; trainable: 1,245,697
- Backbones are frozen; only the head is trainable

The saved graph routes the outer input through `GetItem`/split/arithmetic ops before each
nested backbone. A naive `Model(inputs=model.input, outputs=conv_layer.output)` fails. The
working reconstruction uses `backbone._inbound_nodes[0].input_tensors[0]` as each branch
feeder, then rebuilds the head from the real `dense_4`/`dropout_3`/`dense_5` layers.

## Grad-CAM target layers (verified)

| Backbone | Layer | Feature shape |
| --- | --- | --- |
| ResNet50 | `conv5_block3_out` | 7×7×2048 |
| EfficientNetB0 | `top_activation` | 7×7×1280 |
| DenseNet121 | `relu` | 7×7×1024 |
| VGG16 | `block5_conv3` | 14×14×512 |

## Label direction

Notebook training used `class_names=['AD','CN']`, so the single sigmoid is P(CN). The saved
classification report prints CN first, which may be stale or reversed. The runtime mapping
was therefore verified empirically on two local slices through the real artifact:

- `I10867878` (AD folder) → P(CN)=0.0196 → AD
- `I7783` (AD folder, but predicted CN by the model) → P(CN)=0.9638 → CN

The second example is exactly why the app does not derive class order from folder names.
The confirmed mapping is stored once in `backend/app/config.py`:

```python
CLASSES = ["AD", "CN"]
SIGMOID_IS_PROBABILITY_OF = "CN"
AD_PREDICTION_THRESHOLD = 0.5
```

## Template

The exact MNI template used by the notebook was copied from the local ANTsPy cache
(`C:\Users\abhin\.antspy\mni.nii.gz`) to `backend/assets/mni152_template.nii.gz`. It is
bundled and never downloaded at runtime.

## Obsolete code removed

The previous project contained an upload → preprocess → predict chain, simulated frontend
timers, and older XAI modules. These were deleted or replaced because they did not match the
job-based API, the exact tensor, or the confirmed label mapping. The trained model was never
modified.
