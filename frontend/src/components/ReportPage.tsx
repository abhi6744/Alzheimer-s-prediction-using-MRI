import { useEffect, useState } from 'react';
import { ArrowLeft, Download, Info, Printer } from 'lucide-react';
import { jobsApi, resolveApiUrl } from '../api';
import type { JobStatus, XaiMethod } from '../api';
import type { HistoryRecord } from '../historyStore';
import MedicalDisclaimer from './MedicalDisclaimer';

interface ReportPageProps {
  record: HistoryRecord | null;
  onBackToHistory: () => void;
  onNewAnalysis: () => void;
}

export const ReportPage = ({ record, onBackToHistory, onNewAnalysis }: ReportPageProps) => {
  const [liveJob, setLiveJob] = useState<JobStatus | null>(null);

  useEffect(() => {
    if (!record) return;
    jobsApi
      .get(record.job_id)
      .then(setLiveJob)
      .catch(() => setLiveJob(null));
  }, [record]);

  if (!record) {
    return (
      <div className="nv-card p-10 text-center max-w-xl mx-auto space-y-3">
        <h1 className="text-xl font-bold text-[#0F172A]">Analysis Report</h1>
        <p className="text-sm text-[#475569]">
          Select a completed analysis from History or run a new MRI scan to generate a report.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <button
            onClick={onBackToHistory}
            className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            Go to History
          </button>
          <button
            onClick={onNewAnalysis}
            className="nv-gradient-bg rounded-xl px-4 py-2 text-xs font-semibold text-white"
          >
            New Analysis
          </button>
        </div>
      </div>
    );
  }

  const labelText =
    record.label === 'AD' ? "Alzheimer's Disease (AD)" : 'Cognitively Normal (CN)';
  const xaiMethods: XaiMethod[] = ['gradcampp', 'shap', 'lime', 'occlusion'];

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <button
            onClick={onBackToHistory}
            className="no-print inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:underline mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to History
          </button>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Analysis Report</h1>
          <p className="mt-1 text-sm text-[#475569]">
            Detailed summary of the local MRI screening and available XAI visualizations
          </p>
        </div>

        <div className="no-print flex flex-wrap gap-2">
          <button
            onClick={() => window.print()}
            className="nv-gradient-bg inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-[0_6px_16px_-4px_rgba(121,85,232,0.4)]"
          >
            <Printer className="w-4 h-4" /> Download PDF / Print
          </button>
          {liveJob?.slice_ready && (
            <a
              href={jobsApi.sliceUrl(record.job_id)}
              download={`${record.filename}_slice_224.png`}
              className="inline-flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
            >
              <Download className="w-4 h-4 text-[#1D4ED8]" /> Download Slice
            </a>
          )}
        </div>
      </div>

      {/* Report Summary + Visual Explanations matching ui.png */}
      <div className="grid lg:grid-cols-[0.9fr_1.1fr] gap-5">
        <div className="nv-card p-6 space-y-4">
          <h2 className="text-base font-bold text-[#0F172A]">Report Summary</h2>
          <dl className="divide-y divide-[#E2E8F0] text-xs">
            <div className="py-2.5 flex justify-between gap-3">
              <dt className="text-[#475569]">Filename</dt>
              <dd className="font-semibold text-[#0F172A] truncate max-w-[200px]">
                {record.filename}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-3">
              <dt className="text-[#475569]">Input Type</dt>
              <dd className="font-semibold text-[#0F172A]">
                {record.detected_type === 'nifti' ? '3D (NIfTI)' : '2D (PNG)'}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-3">
              <dt className="text-[#475569]">Prediction</dt>
              <dd
                className={`font-semibold px-2.5 py-0.5 rounded-full ${
                  record.label === 'AD'
                    ? 'bg-amber-100 text-amber-900'
                    : 'bg-teal-100 text-teal-900'
                }`}
              >
                {labelText}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-3">
              <dt className="text-[#475569]">Confidence</dt>
              <dd className="font-semibold text-[#0F172A]">
                {(record.confidence * 100).toFixed(1)}%
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-3">
              <dt className="text-[#475569]">P(AD) / P(CN)</dt>
              <dd className="font-semibold text-[#0F172A]">
                {(record.p_ad * 100).toFixed(1)}% / {(record.p_cn * 100).toFixed(1)}%
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-3">
              <dt className="text-[#475569]">Date &amp; Time</dt>
              <dd className="font-semibold text-[#0F172A]">
                {new Date(record.created_at).toLocaleString()}
              </dd>
            </div>
          </dl>
        </div>

        <div className="nv-card p-6 space-y-4">
          <h2 className="text-base font-bold text-[#0F172A]">Visual Explanations</h2>
          {liveJob?.slice_ready ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <figure className="rounded-xl border border-[#E2E8F0] bg-[#0F172A] overflow-hidden">
                <img
                  src={jobsApi.sliceUrl(record.job_id)}
                  alt="Original 224x224 axial slice"
                  width={224}
                  height={224}
                  className="w-full aspect-square object-contain"
                />
                <figcaption className="py-1.5 text-[11px] text-white text-center bg-[#0F172A]">
                  Original
                </figcaption>
              </figure>
              {xaiMethods.map((m) => {
                const x = liveJob.xai[m];
                const keys = x ? Object.keys(x.images) : [];
                const key = keys.find((k) => k.includes('fused')) ?? keys[0] ?? '';
                const imgUrl = resolveApiUrl(x?.images[key] || x?.image_url);
                if (x?.status !== 'complete' || !imgUrl) return null;
                return (
                  <figure
                    key={m}
                    className="rounded-xl border border-[#E2E8F0] bg-[#0F172A] overflow-hidden"
                  >
                    <img
                      src={imgUrl}
                      alt={`${m} explanation`}
                      width={224}
                      height={224}
                      className="w-full aspect-square object-contain"
                    />
                    <figcaption className="py-1.5 text-[11px] text-white text-center bg-[#0F172A] uppercase">
                      {m}
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4">
              Live slice &amp; XAI images are no longer cached on disk for this job (jobs expire
              automatically after 1 hour or when deleted). Run the scan again to regenerate maps.
            </p>
          )}
        </div>
      </div>

      {/* Conclusion card matching ui.png */}
      <div className="nv-card p-6 bg-[#F0FDFA]/50 flex items-start gap-3">
        <Info className="w-5 h-5 text-[#0D9488] flex-shrink-0 mt-0.5" />
        <div className="text-xs leading-5 text-[#0F172A]">
          <p className="font-bold">Conclusion</p>
          <p className="mt-1 text-[#475569]">
            The model scored this single axial mid-slice as <strong className="text-[#0F172A]">{labelText}</strong>{' '}
            with confidence <strong className="text-[#0F172A]">{(record.confidence * 100).toFixed(1)}%</strong>.
            {record.low_confidence
              ? ' Note: the score lies in the 0.40–0.60 low-confidence band.'
              : ''}{' '}
            This output is for research and decision-support only, not a clinical diagnosis.
          </p>
        </div>
      </div>

      <MedicalDisclaimer context="Analysis Report" />
    </div>
  );
};
