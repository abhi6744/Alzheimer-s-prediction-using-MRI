import { Cpu, HardDrive, Lock, ScanLine, Workflow } from 'lucide-react';
import MedicalDisclaimer from './MedicalDisclaimer';

const sections = [
  {
    icon: <Workflow className="w-5 h-5" />,
    title: '3D preprocessing (NIfTI only)',
    body: [
      'Brain extraction with ANTsPyNet robust T1 extraction.',
      'SyN registration to the bundled MNI152 template (182×218×182, 1 mm).',
      'Min–max scaling to 0..1, then written back as a NIfTI.',
      'A volume that is already brain-extracted, MNI-registered and 0..1 can skip this step; the checkbox is pre-filled from a shape/spacing/range heuristic and remains user-editable.',
    ],
  },
  {
    icon: <ScanLine className="w-5 h-5" />,
    title: '2D slice and model input',
    body: [
      'Load the volume, take data[:, :, shape[2] // 2], rotate 90°.',
      'Min–max to 0..255, convert to uint8, resize to 224×224 with Pillow.',
      'Read the PNG as RGB float32 in 0..255 — no division by 255.',
      'Each backbone applies its own preprocess_input. PNG uploads are resized with the same code path, so they must already be the canonical slice to be comparable.',
    ],
  },
  {
    icon: <Cpu className="w-5 h-5" />,
    title: 'Ensemble and label mapping',
    body: [
      'Frozen ResNet50, EfficientNetB0, DenseNet121 and VGG16 feature extractors are concatenated and passed to Dense(256) → Dropout → Dense(1, sigmoid).',
      'The single sigmoid is P(CN); P(AD) = 1 − P(CN). AD is predicted when P(CN) < 0.5.',
      'This mapping was confirmed on two local fixtures: an AD slice gave P(CN)=0.0196 and a CN slice gave P(CN)=0.9638.',
    ],
  },
  {
    icon: <Lock className="w-5 h-5" />,
    title: 'Privacy and runtime',
    body: [
      'No runtime analytics, external APIs, or cloud inference. The only network traffic is the local browser ↔ FastAPI connection.',
      'Uploads and artifacts live in a temp app-data folder outside the synced project directory and expire after one hour by default.',
      'The MNI template and ANTsPyNet weights are bundled or cached locally; nothing is downloaded per request.',
    ],
  },
  {
    icon: <HardDrive className="w-5 h-5" />,
    title: 'Explainability',
    body: [
      'Grad-CAM++ is computed for each backbone at its last convolutional feature map, plus an equal-weight fused map.',
      'LIME uses the notebook settings in standard mode (500 samples, top 2 labels, hide_color 0, 5 positive superpixels); quick mode uses 120 samples.',
      'Occlusion uses 32 px patches and |ΔP(CN)|. Quick uses step 16; standard uses step 8, batched for speed.',
      'SHAP is optional and experimental, with a blur masker and a hard timeout. It is not required for a result.',
    ],
  },
];

export const AboutPage = () => (
  <div className="space-y-6 max-w-4xl">
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Methods and limits</h1>
      <p className="mt-1 text-sm text-slate-600">
        A short, inspectable description of what the app does and what it does not do.
      </p>
    </div>

    <MedicalDisclaimer context="Methods" />

    <div className="space-y-3">
      {sections.map((section) => (
        <section key={section.title} className="rounded-xl border border-[#e2eaf4] bg-white p-5">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
              {section.icon}
            </span>
            {section.title}
          </h2>
          <ul className="mt-3 space-y-2 text-xs leading-5 text-slate-600">
            {section.body.map((line) => (
              <li key={line} className="flex gap-2">
                <span className="text-blue-400">•</span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>

    <section className="rounded-xl border border-[#e2eaf4] bg-white p-5">
      <h2 className="text-sm font-bold text-slate-900">Reproducibility notes</h2>
      <ul className="mt-3 space-y-2 text-xs leading-5 text-slate-600">
        <li>• The trained artifact is loaded as-is with compile=False; nothing is retrained.</li>
        <li>• The notebook copies on disk can be older than the local project; local code and the artifact win.</li>
        <li>• The saved classification report prints CN before AD even though training used [&apos;AD&apos;, &apos;CN&apos;]; that saved output may be stale or reversed. The runtime mapping above is the one used by every endpoint and XAI method.</li>
        <li>• Reported metrics come from a single 80/20 split of the source dataset, not external validation.</li>
      </ul>
    </section>

    <MedicalDisclaimer context="Methods footer" />
  </div>
);
