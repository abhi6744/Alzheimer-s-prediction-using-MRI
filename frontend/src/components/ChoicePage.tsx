import { useState } from 'react';
import { ArrowRight, CheckCircle2, Download, Loader2, ScanLine, Trash2 } from 'lucide-react';
import type { JobStatus } from '../api';
import { jobsApi } from '../api';
import MedicalDisclaimer from './MedicalDisclaimer';

interface ChoicePageProps {
  job: JobStatus;
  onContinueToPredict: () => Promise<void>;
  onDelete: () => Promise<void>;
}

export const ChoicePage = ({ job, onContinueToPredict, onDelete }: ChoicePageProps) => {
  const [submitting, setSubmitting] = useState(false);

  const handlePredict = async () => {
    setSubmitting(true);
    try {
      await onContinueToPredict();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center flex-shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Preprocessing Complete
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              The 3D MRI has been brain-extracted, MNI152-registered, and normalized.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void onDelete()}
          className="btn-secondary text-xs py-2 px-3.5 inline-flex items-center gap-1.5"
        >
          <Trash2 className="w-4 h-4" /> Delete my data
        </button>
      </div>

      <div className="grid lg:grid-cols-[1.2fr_0.8fr] gap-5">
        <div className="card p-6">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <ScanLine className="w-4 h-4 text-blue-700" /> Preprocessed Orthogonal Preview
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Axial, coronal, and sagittal views of the registered volume. The axial mid-slice is used next.
          </p>
          {job.has_orthogonal_preview ? (
            <div className="mt-4 rounded-xl overflow-hidden border border-slate-200 bg-slate-950">
              <img
                src={jobsApi.orthogonalUrl(job.job_id)}
                alt="Orthogonal preview of preprocessed 3D MRI with axial mid-slice marked"
                width={672}
                height={224}
                className="w-full h-auto object-contain"
              />
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-500">
              Volume ready for download or prediction.
            </div>
          )}
        </div>

        <div className="card p-6 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">Processing Summary</h2>
          <dl className="divide-y divide-slate-100 text-xs">
            <div className="py-2.5 flex justify-between gap-3">
              <dt className="text-slate-500">Input File</dt>
              <dd className="font-semibold text-slate-900 truncate max-w-[180px]">{job.filename}</dd>
            </div>
            <div className="py-2.5 flex justify-between gap-3">
              <dt className="text-slate-500">Template Space</dt>
              <dd className="font-semibold text-slate-900">MNI152 (182×218×182)</dd>
            </div>
            <div className="py-2.5 flex justify-between gap-3">
              <dt className="text-slate-500">Intensity Range</dt>
              <dd className="font-semibold text-slate-900">0.0 .. 1.0</dd>
            </div>
            <div className="py-2.5 flex justify-between gap-3">
              <dt className="text-slate-500">Status</dt>
              <dd className="font-semibold text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-full">
                Completed
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <a
          href={jobsApi.preprocessedUrl(job.job_id)}
          download={`preprocessed_${job.filename.replace(/\.nii(\.gz)?$/i, '')}.nii.gz`}
          className="card p-5 flex items-center justify-center gap-2.5 text-sm font-semibold text-slate-900 hover:bg-blue-50/50 hover:border-blue-200 transition"
        >
          <Download className="w-4 h-4 text-blue-700" /> Download Preprocessed 3D MRI (.nii.gz)
        </a>

        <button
          type="button"
          onClick={() => void handlePredict()}
          disabled={submitting}
          className="nv-gradient-bg rounded-2xl p-5 flex items-center justify-center gap-2.5 text-sm font-semibold text-white shadow-md hover:opacity-95 disabled:opacity-60 transition"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" /> Starting prediction…
            </>
          ) : (
            <>
              Run AD vs CN Screening <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </div>

      <MedicalDisclaimer context="Preprocessed volume" />
    </div>
  );
};
