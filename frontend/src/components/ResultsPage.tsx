import {
  Activity,
  ArrowRight,
  BrainCircuit,
  Download,
  FileCheck2,
  FileImage,
  Info,
  RotateCcw,
  ScanLine,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { JobStatus, XaiMethod, XaiQuality } from '../api';
import { jobsApi } from '../api';
import MedicalDisclaimer from './MedicalDisclaimer';
import { XaiPanel } from './XaiPanel';

interface ResultsPageProps {
  job: JobStatus;
  onNewScan: () => void;
  onDelete: () => void;
  onOpenModelCard: () => void;
  onOpenReport?: () => void;
  onStartXai: (method: XaiMethod, quality: XaiQuality) => void;
}

function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

export const ResultsPage = ({
  job,
  onNewScan,
  onDelete,
  onOpenModelCard,
  onOpenReport,
  onStartXai,
}: ResultsPageProps) => {
  const prediction = job.prediction;
  if (!prediction) return null;

  const isAd = prediction.label === 'AD';
  const labelText = isAd ? "Alzheimer's Disease (AD)" : 'Cognitively Normal (CN)';

  const scrollToXai = () => {
    document.getElementById('xai-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202D4D]">Screening result</h1>
          <p className="mt-1 text-sm text-[#5A6582] truncate">
            {job.filename} · {job.detected_type.toUpperCase()} · job {job.job_id.slice(0, 8)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={onDelete}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E5E9F5] bg-white px-3.5 py-2 text-xs font-semibold text-[#202D4D] hover:bg-[#F5F7FF]"
          >
            <Trash2 className="w-4 h-4 text-[#5A6582]" /> Delete my data
          </button>
          <button
            onClick={onNewScan}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E5E9F5] bg-white px-3.5 py-2 text-xs font-semibold text-[#202D4D] hover:bg-[#F5F7FF]"
          >
            <RotateCcw className="w-4 h-4 text-[#5A6582]" /> New scan
          </button>
          {onOpenReport && (
            <button
              onClick={onOpenReport}
              className="inline-flex items-center gap-2 rounded-xl border border-[#E5E9F5] bg-white px-3.5 py-2 text-xs font-semibold text-[#202D4D] hover:bg-[#F0EDFF]"
            >
              <FileCheck2 className="w-4 h-4 text-[#7955E8]" /> View report
            </button>
          )}
          <button
            onClick={onOpenModelCard}
            className="nv-gradient-bg inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-[0_6px_16px_-4px_rgba(121,85,232,0.4)] hover:opacity-95"
          >
            Model card <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Prominent Predicted Class Banner matching ui.png */}
      <div
        className={`rounded-2xl border p-6 flex flex-wrap items-center justify-between gap-4 ${
          isAd
            ? 'border-amber-200 bg-gradient-to-r from-[#F0EDFF] via-amber-50/70 to-white'
            : 'border-teal-200 bg-gradient-to-r from-[#EAF2FF] via-teal-50/70 to-white'
        }`}
      >
        <div className="flex items-center gap-4">
          <div
            className={`w-14 h-14 rounded-2xl flex items-center justify-center flex-shrink-0 ${
              isAd ? 'bg-amber-100 text-amber-800' : 'bg-teal-100 text-teal-800'
            }`}
          >
            <BrainCircuit className="w-7 h-7" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-[#5A6582]">
              Predicted Class
            </p>
            <p
              className={`mt-1 text-2xl sm:text-3xl font-bold tracking-tight ${
                isAd ? 'text-amber-900' : 'text-teal-900'
              }`}
            >
              {labelText}
            </p>
            <p className="text-xs text-[#5A6582] mt-1">
              Label: <strong className="text-[#202D4D]">{prediction.label}</strong>
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E5E9F5] bg-white px-6 py-4 text-center shadow-xs">
          <p className="text-xs font-semibold text-[#5A6582]">
            {prediction.low_confidence ? 'Low confidence (0.40–0.60)' : 'Confidence'}
          </p>
          <p className="mt-1 text-3xl font-bold text-[#7955E8]">{percent(prediction.confidence)}</p>
        </div>
      </div>

      {/* Input MRI + Class Probabilities matching ui.png */}
      <div className="grid lg:grid-cols-[0.95fr_1.05fr] gap-5">
        <div className="nv-card p-6">
          <div className="flex items-center gap-2 text-sm font-bold text-[#202D4D]">
            <ScanLine className="w-4 h-4 text-[#7955E8]" /> Input MRI (2D Slice)
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <figure>
              <img
                src={jobsApi.sliceUrl(job.job_id)}
                alt="Axial mid-slice used for inference"
                width={224}
                height={224}
                className="w-full aspect-square object-contain rounded-xl border border-[#E5E9F5] bg-[#0F172A]"
              />
              <figcaption className="mt-1.5 text-[11px] text-[#5A6582] text-center">
                Axial mid-slice · 224×224
              </figcaption>
            </figure>
            {job.has_orthogonal_preview ? (
              <figure>
                <img
                  src={jobsApi.orthogonalUrl(job.job_id)}
                  alt="Axial, coronal and sagittal previews"
                  width={224}
                  height={224}
                  className="w-full aspect-square object-contain rounded-xl border border-[#E5E9F5] bg-[#0F172A]"
                />
                <figcaption className="mt-1.5 text-[11px] text-[#5A6582] text-center">
                  Axial · coronal · sagittal
                </figcaption>
              </figure>
            ) : (
              <div className="rounded-xl border border-dashed border-[#E5E9F5] bg-[#F5F7FF] flex flex-col items-center justify-center text-center p-4">
                <FileImage className="w-5 h-5 text-[#5A6582]" />
                <p className="mt-1.5 text-[11px] text-[#5A6582]">
                  Three-plane preview is only available for 3D NIfTI inputs.
                </p>
              </div>
            )}
          </div>
          {job.can_download_preprocessed && (
            <a
              href={jobsApi.preprocessedUrl(job.job_id)}
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#7955E8] hover:underline"
            >
              <Download className="w-3.5 h-3.5" /> Download preprocessed NIfTI
            </a>
          )}
        </div>

        <div className="nv-card p-6 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <h2 className="text-base font-bold text-[#202D4D]">Class Probabilities</h2>
            <ProbabilityBar
              label="AD (Alzheimer's Disease)"
              value={prediction.p_ad}
              tone={isAd ? 'violet' : 'slate'}
            />
            <ProbabilityBar
              label="CN (Cognitively Normal)"
              value={prediction.p_cn}
              tone={isAd ? 'slate' : 'teal'}
            />
            <p className="text-xs leading-5 text-[#5A6582] bg-[#F5F7FF] border border-[#E5E9F5] rounded-xl p-3.5">
              <strong className="text-[#202D4D]">What this means:</strong> This is a model score
              comparing the single axial mid-slice against patterns seen in the training dataset—not
              a clinical diagnosis. Sigmoid output is P(CN) and P(AD) = 1 − P(CN) (threshold{' '}
              {prediction.threshold}).
              {prediction.low_confidence
                ? ' Because the score falls in the 0.40–0.60 uncertain band, treat it as inconclusive.'
                : ''}
            </p>
          </div>

          <button
            onClick={scrollToXai}
            className="nv-gradient-bg w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white shadow-[0_6px_16px_-4px_rgba(121,85,232,0.4)] hover:opacity-95"
          >
            View Explainable AI <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <MetricCard
          icon={<Info className="w-4 h-4" />}
          label="Input path"
          value={
            job.already_preprocessed
              ? 'Marked already preprocessed'
              : job.detected_type === 'png'
                ? 'PNG slice'
                : 'Brain extraction + SyN to MNI152'
          }
        />
        <MetricCard
          icon={<Activity className="w-4 h-4" />}
          label="Inference time"
          value={job.timings.prediction !== undefined ? `${job.timings.prediction.toFixed(2)} s` : '—'}
        />
        <MetricCard
          icon={<Sparkles className="w-4 h-4" />}
          label="Model input"
          value="224×224×3 float32, raw 0..255, no /255"
        />
      </div>

      <MedicalDisclaimer context="Prediction result" />

      <div id="xai-section">
        <XaiPanel jobId={job.job_id} prediction={prediction} xai={job.xai} onStart={onStartXai} />
      </div>
    </div>
  );
};

const ProbabilityBar = ({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: 'violet' | 'teal' | 'slate';
}) => {
  const colour =
    tone === 'violet'
      ? 'nv-gradient-bg'
      : tone === 'teal'
        ? 'bg-teal-600'
        : 'bg-[#94A3B8]';
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1.5">
        <span className="font-semibold text-[#202D4D]">{label}</span>
        <span className="text-[#202D4D] font-bold">{percent(value)}</span>
      </div>
      <div className="h-3 rounded-full bg-[#F0EDFF] overflow-hidden">
        <div
          className={`h-full rounded-full ${colour} transition-all duration-500`}
          style={{ width: `${Math.max(0, Math.min(100, value * 100))}%` }}
        />
      </div>
    </div>
  );
};

const MetricCard = ({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) => (
  <div className="nv-card p-4">
    <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide font-semibold text-[#5A6582]">
      <span className="text-[#7955E8]">{icon}</span>
      {label}
    </div>
    <p className="mt-1.5 text-xs font-semibold text-[#202D4D] leading-5">{value}</p>
  </div>
);
