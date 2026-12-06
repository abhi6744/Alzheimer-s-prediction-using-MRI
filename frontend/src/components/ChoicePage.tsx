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
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center flex-shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#202D4D]">
              Preprocessing Complete
            </h1>
            <p className="mt-1 text-sm text-[#5A6582]">
              The 3D MRI has been brain-extracted, MNI152-registered, and normalized.
            </p>
          </div>
        </div>
        <button
          onClick={() => void onDelete()}
          className="inline-flex items-center gap-2 rounded-xl border border-[#E5E9F5] bg-white px-3.5 py-2 text-xs font-semibold text-[#5A6582] hover:text-[#202D4D] hover:bg-[#F5F7FF]"
        >
          <Trash2 className="w-4 h-4" /> Delete my data
        </button>
      </div>

      {/* Preview + Processing Summary matching ui.png */}
      <div className="grid lg:grid-cols-[1.2fr_0.8fr] gap-5">
        <div className="nv-card p-6">
          <div className="flex items-center gap-2 text-sm font-bold text-[#202D4D]">
            <ScanLine className="w-4 h-4 text-[#7955E8]" /> Preprocessed Orthogonal Preview
          </div>
          <p className="mt-1 text-xs text-[#5A6582]">
            Axial, coronal, and sagittal views of the registered volume. The axial mid-slice is used next.
          </p>
          {job.has_orthogonal_preview ? (
            <div className="mt-4 rounded-xl overflow-hidden border border-[#E5E9F5] bg-[#0F172A]">
              <img
                src={jobsApi.orthogonalUrl(job.job_id)}
                alt="Orthogonal preview of preprocessed 3D MRI with axial mid-slice marked"
                width={672}
                height={224}
                className="w-full h-auto object-contain"
              />
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-dashed border-[#E5E9F5] bg-[#F5F7FF] p-8 text-center text-xs text-[#5A6582]">
              Volume ready for download or prediction.
            </div>
          )}
        </div>

        <div className="nv-card p-6 space-y-4">
          <h2 className="text-sm font-bold text-[#202D4D]">Processing Summary</h2>
          <dl className="divide-y divide-[#E5E9F5] text-xs">
            <div className="py-2.5 flex justify-between gap-3">
              <dt className="text-[#5A6582]">Input File</dt>
              <dd className="font-semibold text-[#202D4D] truncate max-w-[180px]">{job.filename}</dd>
            </div>
            <div className="py-2.5 flex justify-between gap-3">
              <dt className="text-[#5A6582]">Template Space</dt>
              <dd className="font-semibold text-[#202D4D]">MNI152 (182×218×182)</dd>
            </div>
            <div className="py-2.5 flex justify-between gap-3">
              <dt className="text-[#5A6582]">Intensity Range</dt>
              <dd className="font-semibold text-[#202D4D]">0.0 .. 1.0</dd>
            </div>
            <div className="py-2.5 flex justify-between gap-3">
              <dt className="text-[#5A6582]">Status</dt>
              <dd className="font-semibold text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-full">
                Completed
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Two prominent action buttons matching ui.png */}
      <div className="grid sm:grid-cols-2 gap-4">
        <a
          href={jobsApi.preprocessedUrl(job.job_id)}
          download={`preprocessed_${job.filename.replace(/\.nii(\.gz)?$/i, '')}.nii.gz`}
          className="nv-card p-5 flex items-center justify-center gap-2.5 text-sm font-semibold text-[#202D4D] hover:bg-[#F0EDFF]/50 transition"
        >
          <Download className="w-4 h-4 text-[#7955E8]" /> Download Preprocessed 3D MRI (.nii.gz)
        </a>

        <button
          onClick={() => void handlePredict()}
          disabled={submitting}
          className="nv-gradient-bg rounded-2xl p-5 flex items-center justify-center gap-2.5 text-sm font-semibold text-white shadow-[0_10px_24px_-4px_rgba(121,85,232,0.45)] hover:opacity-95 disabled:opacity-60 transition"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" /> Starting prediction…
            </>
          ) : (
            <>
              Use This Result for AD Prediction <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </div>

      <MedicalDisclaimer context="3D preprocessing" />
    </div>
  );
};
