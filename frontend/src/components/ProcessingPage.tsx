import { AlertTriangle, CheckCircle2, Circle, Layers, Lightbulb, Loader2, Settings, Trash2 } from 'lucide-react';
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
      label: 'Results',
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
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="card p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 bg-blue-50 border border-blue-100 rounded-xl flex items-center justify-center flex-shrink-0">
              <Settings
                className="w-6 h-6 text-blue-700"
                style={{
                  animation: job.stage === 'error' ? undefined : 'spin 3s linear infinite',
                }}
              />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Processing Your MRI Scan
              </h1>
              <p className="mt-0.5 text-sm text-slate-600 truncate">
                Running local pipeline for <span className="font-semibold text-slate-900">{job.filename}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            className="btn-secondary text-xs py-2 px-3.5 inline-flex items-center gap-1.5"
          >
            <Trash2 className="w-4 h-4" /> Discard
          </button>
        </div>

        {/* Horizontal 4-step indicator */}
        <div className="mt-6 pt-6 border-t border-slate-100 grid grid-cols-4 gap-2">
          {topSteps.map((step, idx) => (
            <div key={step.label} className="flex flex-col items-center text-center">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                  step.done
                    ? 'nv-gradient-bg text-white shadow-xs'
                    : step.active
                      ? 'bg-blue-50 text-blue-700 border-2 border-blue-600'
                      : 'bg-slate-100 text-slate-500 border border-slate-200'
                }`}
              >
                {step.done ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
              </div>
              <span className="mt-1.5 text-xs font-semibold text-slate-800">{step.label}</span>
            </div>
          ))}
        </div>

        {job.stage === 'error' && (
          <div role="alert" className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5 text-amber-700" />
            <div>
              <p className="font-bold">Processing failed</p>
              <p className="mt-1">{job.error ?? 'Unknown error.'}</p>
            </div>
          </div>
        )}

        {/* 2-Column Pipeline View matching GreenLens */}
        <div className="mt-8 grid lg:grid-cols-[0.85fr_1.15fr] gap-6">
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-900 p-6 flex flex-col items-center justify-center text-white min-h-[210px] relative overflow-hidden">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(37,99,235,0.28),transparent_70%)]" />
              <Layers className="w-11 h-11 text-blue-300 motion-safe:animate-pulse relative z-10" />
              <p className="mt-3 text-xs font-semibold text-slate-100 relative z-10">
                {job.detected_type === 'nifti' ? '3D Volume Pipeline' : '2D Slice Pipeline'}
              </p>
              <p className="mt-1 text-[11px] text-slate-400 relative z-10 truncate max-w-full">
                {job.detected_type.toUpperCase()} · {job.job_id.slice(0, 8)}
              </p>
            </div>

            <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-4 text-xs text-blue-900 flex items-start gap-2.5">
              <Lightbulb className="w-4 h-4 text-blue-700 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">What&apos;s happening now?</p>
                <p className="mt-1 text-blue-800/90 leading-relaxed">
                  {!job.already_preprocessed && job.detected_type === 'nifti'
                    ? 'SyN registration aligns the brain to the MNI152 template (~6–7 min on CPU). You can keep this tab open or discard to cancel.'
                    : 'Extracting the canonical axial mid-slice and evaluating the four-backbone CNN ensemble.'}
                </p>
              </div>
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl p-6 space-y-5 bg-slate-50/50">
            <div>
              <h2 className="text-base font-bold text-slate-900">Processing Pipeline</h2>
              <p className="text-xs text-slate-600 mt-0.5">{job.message}</p>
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
                        <Loader2 className="w-5 h-5 text-blue-700 animate-spin" />
                      ) : (
                        <Circle
                          className={`w-5 h-5 ${index <= currentIndex ? 'text-slate-500' : 'text-slate-300'}`}
                        />
                      )}
                    </div>
                    <div className="flex-1">
                      <p
                        className={`text-sm font-semibold ${
                          isDone || isActive ? 'text-slate-900' : 'text-slate-500'
                        }`}
                      >
                        {step.title}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">{step.detail}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            {job.stage !== 'error' && (
              <div className="pt-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-800 mb-2">
                  <span>Overall progress</span>
                  <span>{job.progress}%</span>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={job.progress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="MRI processing progress"
                  className="h-2.5 rounded-full bg-slate-200 overflow-hidden"
                >
                  <div
                    className="h-full rounded-full nv-gradient-bg transition-all duration-500 progress-animate"
                    style={{ width: `${job.progress}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <MedicalDisclaimer context="Preprocessing" />
    </div>
  );
};
