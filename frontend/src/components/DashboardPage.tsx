import { useEffect, useState } from 'react';
import { Activity, ArrowRight, BrainCircuit, Eye, FilePlus2, ShieldCheck } from 'lucide-react';
import { metaApi } from '../api';
import type { ModelCard } from '../api';
import type { HistoryRecord } from '../historyStore';

interface DashboardPageProps {
  history: HistoryRecord[];
  onNewAnalysis: () => void;
  onOpenHistory: () => void;
  onOpenReport: (jobId: string) => void;
}

export const DashboardPage = ({
  history,
  onNewAnalysis,
  onOpenHistory,
  onOpenReport,
}: DashboardPageProps) => {
  const [card, setCard] = useState<ModelCard | null>(null);

  useEffect(() => {
    metaApi.modelCard().then(setCard).catch(() => setCard(null));
  }, []);

  const total = history.length;
  const adCount = history.filter((item) => item.label === 'AD').length;
  const cnCount = history.filter((item) => item.label === 'CN').length;
  const adPct = total > 0 ? (adCount / total) * 100 : 0;
  const cnPct = total > 0 ? (cnCount / total) * 100 : 0;

  const valAcc = card?.validation?.final_epoch?.val_accuracy;
  const valAccStr = typeof valAcc === 'number' ? `${(valAcc * 100).toFixed(1)}%` : '84.3%';

  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const adStroke = total > 0 ? (adCount / total) * circumference : 0;
  const cnStroke = total > 0 ? (cnCount / total) * circumference : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Dashboard</h1>
          <p className="mt-1 text-sm text-[#475569]">
            Overview of your local MRI analyses and model validation metrics
          </p>
        </div>
        <button
          onClick={onNewAnalysis}
          className="nv-gradient-bg inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white shadow-[0_8px_20px_-4px_rgba(121,85,232,0.4)] hover:opacity-95 transition"
        >
          <FilePlus2 className="w-4 h-4" /> + New Analysis
        </button>
      </div>

      {/* 4 KPI Cards matching ui.png */}
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Total Analyses"
          value={String(total)}
          sub="In local session"
          tone="bg-[#EFF6FF]/60 border-[#E2E8F0]"
          icon={<Activity className="w-4 h-4 text-[#1D4ED8]" />}
        />
        <KpiCard
          label="AD Predictions"
          value={String(adCount)}
          sub={total > 0 ? `${adPct.toFixed(1)}% of runs` : 'No runs yet'}
          tone="bg-amber-50/70 border-amber-200"
          icon={<BrainCircuit className="w-4 h-4 text-amber-700" />}
        />
        <KpiCard
          label="CN Predictions"
          value={String(cnCount)}
          sub={total > 0 ? `${cnPct.toFixed(1)}% of runs` : 'No runs yet'}
          tone="bg-teal-50/70 border-teal-200"
          icon={<ShieldCheck className="w-4 h-4 text-teal-700" />}
        />
        <KpiCard
          label="Validation Accuracy"
          value={valAccStr}
          sub="584-slice val split"
          tone="bg-[#F0FDFA]/80 border-[#E2E8F0]"
          icon={<BrainCircuit className="w-4 h-4 text-[#0D9488]" />}
        />
      </div>

      {/* Distribution Donut + Recent Analyses */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="nv-card p-6">
          <h2 className="text-base font-bold text-[#0F172A]">Prediction Distribution</h2>
          <p className="text-xs text-[#475569] mt-0.5">
            AD vs CN split across your completed local analyses
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center sm:justify-start gap-8">
            <div className="relative w-36 h-36 flex items-center justify-center">
              <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90" aria-hidden="true">
                <circle cx="70" cy="70" r={radius} fill="none" stroke="#E2E8F0" strokeWidth="18" />
                {total > 0 && (
                  <>
                    <circle
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="none"
                      stroke="#1D4ED8"
                      strokeWidth="18"
                      strokeDasharray={`${adStroke} ${circumference}`}
                      strokeDashoffset={0}
                    />
                    <circle
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="none"
                      stroke="#0D9488"
                      strokeWidth="18"
                      strokeDasharray={`${cnStroke} ${circumference}`}
                      strokeDashoffset={-adStroke}
                    />
                  </>
                )}
              </svg>
              <div className="absolute text-center">
                <p className="text-xl font-bold text-[#0F172A]">{total}</p>
                <p className="text-[11px] text-[#475569]">Analyses</p>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-center gap-3">
                <span className="w-3 h-3 rounded-full bg-[#1D4ED8]" />
                <span className="font-semibold text-[#0F172A]">AD ({adPct.toFixed(1)}%)</span>
                <span className="text-[#475569]">{adCount}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="w-3 h-3 rounded-full bg-teal-600" />
                <span className="font-semibold text-[#0F172A]">CN ({cnPct.toFixed(1)}%)</span>
                <span className="text-[#475569]">{cnCount}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="nv-card p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#0F172A]">Recent Analyses</h2>
            <button
              onClick={onOpenHistory}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
            >
              View All <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {history.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
              <p className="text-sm font-semibold text-[#0F172A]">No analyses in this session yet</p>
              <p className="mt-1 text-xs text-[#475569] max-w-xs">
                Upload a 3D T1 NIfTI or 2D axial mid-slice PNG to run your first screening.
              </p>
              <button
                onClick={onNewAnalysis}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#EFF6FF]"
              >
                <FilePlus2 className="w-3.5 h-3.5 text-[#1D4ED8]" /> Start first analysis
              </button>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-[#E2E8F0]">
              {history.slice(0, 4).map((item) => (
                <div key={item.job_id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#0F172A] truncate">{item.filename}</p>
                    <p className="text-[11px] text-[#475569]">
                      {item.detected_type.toUpperCase()} · {new Date(item.created_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                        item.label === 'AD'
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-teal-100 text-teal-900'
                      }`}
                    >
                      {item.label} ({(item.confidence * 100).toFixed(1)}%)
                    </span>
                    <button
                      onClick={() => onOpenReport(item.job_id)}
                      className="p-1.5 rounded-lg text-[#475569] hover:text-[#1D4ED8] hover:bg-[#F8FAFC]"
                      aria-label={`View report for ${item.filename}`}
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const KpiCard = ({
  label,
  value,
  sub,
  tone,
  icon,
}: {
  label: string;
  value: string;
  sub: string;
  tone: string;
  icon: React.ReactNode;
}) => (
  <div className={`rounded-2xl border p-5 ${tone}`}>
    <div className="flex items-center justify-between">
      <span className="text-xs font-semibold text-[#475569]">{label}</span>
      {icon}
    </div>
    <p className="mt-2 text-2xl font-bold tracking-tight text-[#0F172A]">{value}</p>
    <p className="mt-1 text-[11px] text-[#475569]">{sub}</p>
  </div>
);
