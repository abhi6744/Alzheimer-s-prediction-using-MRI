import { useMemo, useState } from 'react';
import { Eye, FilePlus2, Search, Trash2 } from 'lucide-react';
import type { HistoryRecord } from '../historyStore';

interface HistoryPageProps {
  history: HistoryRecord[];
  onNewAnalysis: () => void;
  onOpenReport: (jobId: string) => void;
  onOpenJob: (jobId: string) => void;
  onRemove: (jobId: string) => void;
}

export const HistoryPage = ({
  history,
  onNewAnalysis,
  onOpenReport,
  onOpenJob,
  onRemove,
}: HistoryPageProps) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'AD' | 'CN'>('ALL');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return history.filter((item) => {
      if (filter !== 'ALL' && item.label !== filter) return false;
      if (q && !item.filename.toLowerCase().includes(q) && !item.job_id.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [history, query, filter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202D4D]">Analysis History</h1>
          <p className="mt-1 text-sm text-[#5A6582]">
            Local browser record of completed MRI analyses (no data leaves this device)
          </p>
        </div>
        <button
          onClick={onNewAnalysis}
          className="nv-gradient-bg inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white shadow-[0_8px_20px_-4px_rgba(121,85,232,0.4)] hover:opacity-95"
        >
          <FilePlus2 className="w-4 h-4" /> New Analysis
        </button>
      </div>

      {/* Search & Filter bar matching ui.png */}
      <div className="nv-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-[#5A6582] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by filename or job ID…"
              aria-label="Search analyses"
              className="w-full rounded-xl border border-[#E5E9F5] bg-[#F5F7FF] pl-10 pr-4 py-2 text-xs text-[#202D4D] placeholder:text-[#5A6582] focus:outline-none focus:border-[#7955E8]"
            />
          </div>

          <div className="flex items-center gap-1.5 rounded-xl border border-[#E5E9F5] bg-[#F5F7FF] p-1">
            {(['ALL', 'AD', 'CN'] as const).map((opt) => (
              <button
                key={opt}
                onClick={() => setFilter(opt)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  filter === opt
                    ? 'bg-white text-[#7955E8] shadow-xs'
                    : 'text-[#5A6582] hover:text-[#202D4D]'
                }`}
              >
                {opt === 'ALL' ? 'All Results' : opt}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E5E9F5] bg-[#F5F7FF] p-10 text-center">
            <p className="text-sm font-bold text-[#202D4D]">
              {history.length === 0 ? 'No analyses recorded yet' : 'No matching analyses'}
            </p>
            <p className="mt-1 text-xs text-[#5A6582]">
              {history.length === 0
                ? 'Run an MRI scan to see your local analysis history here.'
                : 'Try clearing the search query or filter.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-[#E5E9F5] text-[#5A6582]">
                  <th className="py-3 px-3 font-semibold">#</th>
                  <th className="py-3 px-3 font-semibold">Filename</th>
                  <th className="py-3 px-3 font-semibold">Input Type</th>
                  <th className="py-3 px-3 font-semibold">Prediction</th>
                  <th className="py-3 px-3 font-semibold">Confidence</th>
                  <th className="py-3 px-3 font-semibold">Date &amp; Time</th>
                  <th className="py-3 px-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E9F5]">
                {filtered.map((item, idx) => (
                  <tr key={item.job_id} className="hover:bg-[#F5F7FF]/70 transition">
                    <td className="py-3 px-3 text-[#5A6582]">{idx + 1}</td>
                    <td className="py-3 px-3 font-semibold text-[#202D4D] max-w-[220px] truncate">
                      {item.filename}
                    </td>
                    <td className="py-3 px-3 text-[#5A6582]">
                      {item.detected_type === 'nifti' ? '3D (NIfTI)' : '2D (PNG)'}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          item.label === 'AD'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-teal-100 text-teal-900'
                        }`}
                      >
                        {item.label}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-semibold text-[#202D4D]">
                      {(item.confidence * 100).toFixed(1)}%
                    </td>
                    <td className="py-3 px-3 text-[#5A6582]">
                      {new Date(item.created_at).toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => onOpenReport(item.job_id)}
                          className="p-1.5 rounded-lg text-[#5A6582] hover:text-[#7955E8] hover:bg-[#F0EDFF]"
                          title="View Report"
                          aria-label={`View report for ${item.filename}`}
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => onOpenJob(item.job_id)}
                          className="px-2 py-1 rounded-lg text-[11px] font-semibold text-[#7955E8] bg-[#F0EDFF] hover:opacity-90"
                        >
                          Open
                        </button>
                        <button
                          onClick={() => onRemove(item.job_id)}
                          className="p-1.5 rounded-lg text-[#5A6582] hover:text-amber-800 hover:bg-amber-50"
                          title="Remove from history"
                          aria-label={`Remove ${item.filename}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
