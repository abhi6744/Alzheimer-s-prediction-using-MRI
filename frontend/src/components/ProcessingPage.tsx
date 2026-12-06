import { AlertTriangle, CheckCircle2, Circle, Layers, Loader2, Trash2 } from 'lucide-react';
import type { JobStatus } from '../api';
import MedicalDisclaimer from './MedicalDisclaimer';

interface ProcessingPageProps {
  job: JobStatus;
  onCancel: () => void;
}

const order = ['queued', 'preprocessing', 'preprocessed', 'slicing', 'predicting', 'ready'] as const;

export const ProcessingPage = ({ job, onCancel }: ProcessingPageProps) => {
  const currentIndex = order.indexOf(job.stage as (typeof order)[number]);

  const topSteps = [
    { label: 'Upload', done: true, active: false },
    {
      label: 'Processing',
      done: job.preprocessed_ready || job.slice_ready,
      active: job.stage === 'queued' || job.stage === 'preprocessing',
    },
    {
      label: 'Preview',
      done: job.prediction_ready,
      active: job.stage === 'preprocessed' || job.stage === 'slicing',
    },
    {
      label: 'Next',
      done: job.stage === 'ready',
      active: job.stage === 'predicting',
    },
  ];

  const pipelineSteps = [
    {
      key: 'validate',
      title: 'Content Validation',
      detail: 'Header, dimensions and file bytes checked locally.',
    },
    {
      key: 'preprocessing',
      title: 'Skull Stripping & Registration',
      detail: job.already_preprocessed
        ? 'Skipped: upload marked as already preprocessed.'
        : 'T1 brain extraction, SyN registration to MNI152, intensity normalization.',
    },
    {
      key: 'slicing',
      title: 'Middle-Slice Extraction',
      detail: 'shape[2]//2 → rot90 → min–max → 224×224 grayscale.',
    },
    {
      key: 'predicting',
      title: 'Four-Backbone Ensemble',
      detail: 'ResNet50 + EfficientNetB0 + DenseNet121 + VGG16 → sigmoid.',
    },
  ];

  const done = (key: string) => {
    if (job.stage === 'error') return false;
    if (key === 'validate') return true;
    if (key === 'preprocessing') return job.preprocessed_ready;
    if (key === 'slicing') return job.slice_ready;
    if (key === 'predicting') return job.prediction_ready;
    return false;
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202D4D]">MRI Preprocessing</h1>
          <p className="mt-1 text-sm text-[#5A6582] truncate">
            Running pipeline for <span className="font-semibold text-[#202D4D]">{job.filename}</span>
          </p>
        </div>
        <button
          onClick={onCancel}
          className="inline-flex items-center gap-2 rounded-xl border border-[#E5E9F5] bg-white px-3.5 py-2 text-xs font-semibold text-[#5A6582] hover:text-[#202D4D] hover:bg-[#F5F7FF] transition"
        >
          <Trash2 className="w-4 h-4" /> Discard
        </button>
      </div>

      {/* Horizontal 4-step indicator matching ui.png */}
      <div className="nv-card p-5">
        <div className="grid grid-cols-4 gap-2">
          {topSteps.map((step, idx) => (
            <div key={step.label} className="flex flex-col items-center text-center">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                  step.done
                    ? 'nv-gradient-bg text-white'
                    : step.active
                      ? 'bg-[#F0EDFF] text-[#7955E8] border-2 border-[#7955E8]'
                      : 'bg-[#F5F7FF] text-[#5A6582] border border-[#E5E9F5]'
                }`}
              >
                {step.done ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
              </div>
              <span className="mt-1.5 text-xs font-semibold text-[#202D4D]">{step.label}</span>
            </div>
          ))}
        </div>
      </div>

      {job.stage === 'error' && (
        <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5 text-amber-700" />
          <div>
            <p className="font-bold">Processing failed</p>
            <p className="mt-1">{job.error ?? 'Unknown error.'}</p>
          </div>
        </div>
      )}

      {/* Visual MRI Stack + Processing Pipeline Checklist matching ui.png */}
      <div className="grid lg:grid-cols-[0.85fr_1.15fr] gap-5">
        <div className="nv-card p-6 flex flex-col items-center justify-center bg-gradient-to-br from-[#F5F7FF] to-[#F0EDFF]/60">
          <div className="w-44 h-44 rounded-2xl bg-[#202D4D] border-4 border-white shadow-xl flex flex-col items-center justify-center text-white relative overflow-hidden">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(121,85,232,0.35),transparent_70%)]" />
            <Layers className="w-12 h-12 text-[#C4B5FD] motion-safe:animate-pulse relative z-10" />
            <p className="mt-3 text-xs font-semibold text-[#E0E7FF] relative z-10">
              {job.detected_type === 'nifti' ? '3D Volume Pipeline' : '2D Slice Pipeline'}
            </p>
          </div>
          {!job.already_preprocessed && job.detected_type === 'nifti' && (
            <p className="mt-4 text-xs text-center text-[#5A6582] max-w-xs">
              SyN registration takes ~6–7 minutes on CPU. You can keep this tab open or discard to cancel.
            </p>
          )}
        </div>

        <div className="nv-card p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-[#202D4D]">Processing Pipeline</h2>
            <p className="text-xs text-[#5A6582] mt-0.5">{job.message}</p>
          </div>

          <div className="space-y-4">
            {pipelineSteps.map((step, index) => {
              const isDone = done(step.key);
              const isActive =
                job.stage !== 'error' &&
                ((step.key === 'validate' && job.stage === 'queued') ||
                  (step.key === 'preprocessing' && job.stage === 'preprocessing') ||
                  (step.key === 'slicing' && job.stage === 'slicing') ||
                  (step.key === 'predicting' && job.stage === 'predicting'));
              return (
                <div key={step.key} className="flex items-start gap-3">
                  <div className="mt-0.5">
                    {isDone ? (
                      <CheckCircle2 className="w-5 h-5 text-teal-600" />
                    ) : isActive ? (
                      <Loader2 className="w-5 h-5 text-[#7955E8] animate-spin" />
                    ) : (
                      <Circle
                        className={`w-5 h-5 ${index <= currentIndex ? 'text-[#75819B]' : 'text-[#CDD5E8]'}`}
                      />
                    )}
                  </div>
                  <div className="flex-1">
                    <p
                      className={`text-sm font-semibold ${
                        isDone || isActive ? 'text-[#202D4D]' : 'text-[#5A6582]'
                      }`}
                    >
                      {step.title}
                    </p>
                    <p className="text-xs text-[#5A6582] mt-0.5">{step.detail}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {job.stage !== 'error' && (
            <div className="pt-2">
              <div className="flex items-center justify-between text-xs font-semibold text-[#202D4D] mb-2">
                <span>Overall progress</span>
                <span>{job.progress}%</span>
              </div>
              <div className="h-2.5 rounded-full bg-[#F0EDFF] overflow-hidden">
                <div
                  className="h-full rounded-full nv-gradient-bg transition-all duration-500"
                  style={{ width: `${job.progress}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      <MedicalDisclaimer context="Preprocessing" />
    </div>
  );
};
