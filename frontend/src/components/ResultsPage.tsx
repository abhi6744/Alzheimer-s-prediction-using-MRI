import { useState } from 'react';
import {
  Activity,
  ArrowRight,
  BrainCircuit,
  Check,
  Copy,
  Download,
  FileCheck2,
  FileImage,
  Info,
  Maximize2,
  RotateCcw,
  ScanLine,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { JobStatus, XaiMethod, XaiQuality } from '../api';
import { jobsApi } from '../api';
import { triggerHaptic } from '../utils/haptics';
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
  const [lightbox, setLightbox] = useState<{ title: string; src: string; alt: string } | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const prediction = job.prediction;
  if (!prediction) return null;

  const isAd = prediction.label === 'AD';
  const labelText = isAd ? "Alzheimer's Disease (AD)" : 'Cognitively Normal (CN)';

  const scrollToXai = () => {
    triggerHaptic('tap');
    document.getElementById('xai-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  const copyJobId = async () => {
    triggerHaptic('select');
    try {
      await navigator.clipboard?.writeText(job.job_id);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // Ignore clipboard errors in restricted contexts
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Screening Result</h1>
          <p className="mt-1 text-sm text-slate-600 flex flex-wrap items-center gap-1.5">
            <span className="truncate">{job.filename} · {job.detected_type.toUpperCase()}</span>
            <button
              type="button"
              onClick={() => void copyJobId()}
              className="inline-flex items-center gap-1 rounded-md bg-slate-100 hover:bg-blue-50 border border-slate-200 px-2 py-0.5 text-[11px] font-mono text-slate-700 active:scale-95 transition"
              title="Copy full job ID"
            >
              {copiedId ? <Check className="w-3 h-3 text-teal-600" /> : <Copy className="w-3 h-3 text-slate-400" />}
              {copiedId ? 'Copied!' : `job ${job.job_id.slice(0, 8)}`}
            </button>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onDelete}
            className="btn-secondary text-xs py-2 px-3.5 inline-flex items-center gap-1.5"
          >
            <Trash2 className="w-4 h-4 text-slate-500" /> Delete my data
          </button>
          <button
            type="button"
            onClick={onNewScan}
            className="btn-secondary text-xs py-2 px-3.5 inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4 text-slate-500" /> New scan
          </button>
          {onOpenReport && (
            <button
              type="button"
              onClick={onOpenReport}
              className="btn-secondary text-xs py-2 px-3.5 inline-flex items-center gap-1.5"
            >
              <FileCheck2 className="w-4 h-4 text-blue-700" /> View report
            </button>
          )}
          <button
            type="button"
            onClick={onOpenModelCard}
            className="btn-primary text-xs py-2 px-4 inline-flex items-center gap-1.5"
          >
            Model card <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Prominent Predicted Class Banner */}
      <div
        className={`rounded-2xl border p-6 flex flex-wrap items-center justify-between gap-4 shadow-xs ${
          isAd
            ? 'border-amber-200 bg-gradient-to-r from-amber-50/90 via-white to-blue-50/40'
            : 'border-teal-200 bg-gradient-to-r from-teal-50/90 via-white to-blue-50/40'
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
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Predicted Class
            </p>
            <p
              className={`mt-1 text-2xl sm:text-3xl font-bold tracking-tight ${
                isAd ? 'text-amber-900' : 'text-teal-900'
              }`}
            >
              {labelText}
            </p>
            <p className="text-xs text-slate-600 mt-1">
              Label: <strong className="text-slate-900">{prediction.label}</strong>
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white px-6 py-4 text-center shadow-xs">
          <p className="text-xs font-semibold text-slate-500">
            {prediction.low_confidence ? 'Low confidence (0.40–0.60)' : 'Confidence'}
          </p>
          <p className="mt-1 text-3xl font-bold text-blue-700">{percent(prediction.confidence)}</p>
        </div>
      </div>

      {/* Input MRI + Class Probabilities */}
      <div className="grid lg:grid-cols-[0.95fr_1.05fr] gap-5">
        <div className="card p-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <ScanLine className="w-4 h-4 text-blue-700" /> Input MRI (2D Slice)
            </div>
            <span className="text-[11px] text-slate-400">Click image to enlarge</span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <figure className="group relative">
              <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-950">
                <img
                  src={jobsApi.sliceUrl(job.job_id)}
                  alt="Axial mid-slice used for inference"
                  width={224}
                  height={224}
                  className="w-full aspect-square object-contain cursor-zoom-in"
                  onClick={() =>
                    setLightbox({
                      title: 'Axial Mid-Slice (224×224)',
                      src: jobsApi.sliceUrl(job.job_id),
                      alt: 'Axial mid-slice used for inference',
                    })
                  }
                />
                <button
                  type="button"
                  onClick={() =>
                    setLightbox({
                      title: 'Axial Mid-Slice (224×224)',
                      src: jobsApi.sliceUrl(job.job_id),
                      alt: 'Axial mid-slice used for inference',
                    })
                  }
                  className="absolute top-2 right-2 p-1.5 rounded-lg bg-slate-900/70 text-white opacity-0 group-hover:opacity-100 transition"
                  aria-label="Enlarge axial mid-slice"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <figcaption className="mt-1.5 text-[11px] text-slate-500 text-center">
                Axial mid-slice · 224×224
              </figcaption>
            </figure>

            {job.has_orthogonal_preview ? (
              <figure className="group relative">
                <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-950">
                  <img
                    src={jobsApi.orthogonalUrl(job.job_id)}
                    alt="Axial, coronal and sagittal previews"
                    width={224}
                    height={224}
                    className="w-full aspect-square object-contain cursor-zoom-in"
                    onClick={() =>
                      setLightbox({
                        title: 'Orthogonal Preview (Axial · Coronal · Sagittal)',
                        src: jobsApi.orthogonalUrl(job.job_id),
                        alt: 'Axial, coronal and sagittal previews',
                      })
                    }
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setLightbox({
                        title: 'Orthogonal Preview (Axial · Coronal · Sagittal)',
                        src: jobsApi.orthogonalUrl(job.job_id),
                        alt: 'Axial, coronal and sagittal previews',
                      })
                    }
                    className="absolute top-2 right-2 p-1.5 rounded-lg bg-slate-900/70 text-white opacity-0 group-hover:opacity-100 transition"
                    aria-label="Enlarge orthogonal preview"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <figcaption className="mt-1.5 text-[11px] text-slate-500 text-center">
                  Axial · coronal · sagittal
                </figcaption>
              </figure>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 flex flex-col items-center justify-center text-center p-4">
                <FileImage className="w-5 h-5 text-slate-400" />
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Three-plane preview is only available for 3D NIfTI inputs.
                </p>
              </div>
            )}
          </div>

          {job.can_download_preprocessed && (
            <a
              href={jobsApi.preprocessedUrl(job.job_id)}
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline"
            >
              <Download className="w-3.5 h-3.5" /> Download preprocessed NIfTI
            </a>
          )}
        </div>

        <div className="card p-6 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <h2 className="text-base font-bold text-slate-900">Class Probabilities</h2>
            <ProbabilityBar
              label="AD (Alzheimer's Disease)"
              value={prediction.p_ad}
              tone={isAd ? 'blue' : 'slate'}
            />
            <ProbabilityBar
              label="CN (Cognitively Normal)"
              value={prediction.p_cn}
              tone={isAd ? 'slate' : 'teal'}
            />
            <p className="text-xs leading-5 text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
              <strong className="text-slate-900">What this means:</strong> This is a model score
              comparing the single axial mid-slice against patterns seen in the training dataset—not
              a clinical diagnosis. Sigmoid output is P(CN) and P(AD) = 1 − P(CN) (threshold{' '}
              {prediction.threshold}).
              {prediction.low_confidence
                ? ' Because the score falls in the 0.40–0.60 uncertain band, treat it as inconclusive.'
                : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={scrollToXai}
            className="btn-primary w-full inline-flex items-center justify-center gap-2 text-xs py-2.5"
          >
            View Explainable AI <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* KPI / Technical Metadata Strip */}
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

      {/* Fullscreen Lightbox Modal (matching GreenLens) */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.title}
        >
          <div className="relative max-w-3xl w-full" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <p className="text-white text-sm font-semibold">{lightbox.title}</p>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="p-2 bg-white/15 rounded-lg text-white hover:bg-white/25 transition"
                aria-label="Close fullscreen preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={lightbox.src}
              alt={lightbox.alt}
              className="w-full rounded-xl object-contain max-h-[80vh] bg-slate-900 border border-slate-800"
            />
          </div>
        </div>
      )}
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
  tone: 'blue' | 'teal' | 'slate';
}) => {
  const colour =
    tone === 'blue'
      ? 'nv-gradient-bg'
      : tone === 'teal'
        ? 'bg-teal-600'
        : 'bg-slate-400';
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1.5">
        <span className="font-semibold text-slate-900">{label}</span>
        <span className="text-slate-900 font-bold">{percent(value)}</span>
      </div>
      <div className="h-3 rounded-full bg-slate-100 overflow-hidden">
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
  <div className="card p-4">
    <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide font-semibold text-slate-500">
      <span className="text-blue-700">{icon}</span>
      {label}
    </div>
    <p className="mt-1.5 text-xs font-semibold text-slate-900 leading-5">{value}</p>
  </div>
);
