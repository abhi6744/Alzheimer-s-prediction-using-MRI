import { HardDrive, ShieldCheck, Trash2 } from 'lucide-react';
import type { Health } from '../api';
import MedicalDisclaimer from './MedicalDisclaimer';

interface SettingsPageProps {
  health: Health | null;
  historyCount: number;
  onClearHistory: () => void;
}

export const SettingsPage = ({ health, historyCount, onClearHistory }: SettingsPageProps) => (
  <div className="space-y-6 max-w-4xl">
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-[#202D4D]">Settings &amp; Runtime</h1>
      <p className="mt-1 text-sm text-[#5A6582]">
        Local inference environment, privacy retention, and browser session controls
      </p>
    </div>

    <div className="nv-card p-6 space-y-4">
      <div className="flex items-center gap-2 text-base font-bold text-[#202D4D]">
        <ShieldCheck className="w-5 h-5 text-[#7955E8]" /> Local Runtime Status
      </div>
      <dl className="divide-y divide-[#E5E9F5] text-xs">
        <div className="py-3 flex justify-between gap-4">
          <dt className="text-[#5A6582]">API &amp; Model Status</dt>
          <dd className="font-semibold text-[#202D4D]">
            {health?.status === 'ok' ? 'Ready (Model Loaded)' : health ? 'Degraded' : 'Offline'}
          </dd>
        </div>
        <div className="py-3 flex justify-between gap-4">
          <dt className="text-[#5A6582]">TensorFlow / Keras</dt>
          <dd className="font-semibold text-[#202D4D]">
            {health?.tf_version ?? '—'} / {health?.keras_version ?? '—'}
          </dd>
        </div>
        <div className="py-3 flex justify-between gap-4">
          <dt className="text-[#5A6582]">MNI152 Template</dt>
          <dd className="font-semibold text-[#202D4D]">
            {health?.template_found ? 'Bundled (182×218×182)' : 'Missing'}
          </dd>
        </div>
        <div className="py-3 flex justify-between gap-4">
          <dt className="text-[#5A6582]">Job Storage Directory (outside OneDrive)</dt>
          <dd className="font-mono text-[11px] text-[#202D4D] break-all text-right">
            {health?.storage_dir ?? '—'}
          </dd>
        </div>
        <div className="py-3 flex justify-between gap-4">
          <dt className="text-[#5A6582]">Auto-Delete TTL</dt>
          <dd className="font-semibold text-[#202D4D]">1 hour (or immediate via Delete my data)</dd>
        </div>
      </dl>
    </div>

    <div className="nv-card p-6 flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-start gap-3">
        <HardDrive className="w-5 h-5 text-[#5278EA] mt-0.5" />
        <div>
          <h2 className="text-sm font-bold text-[#202D4D]">Local Browser History</h2>
          <p className="text-xs text-[#5A6582] mt-0.5">
            Currently storing {historyCount} completed analysis summary record(s) in{' '}
            <code>localStorage</code>.
          </p>
        </div>
      </div>
      <button
        onClick={onClearHistory}
        disabled={historyCount === 0}
        className="inline-flex items-center gap-2 rounded-xl border border-[#E5E9F5] bg-[#F5F7FF] px-4 py-2 text-xs font-semibold text-[#202D4D] hover:bg-[#F0EDFF] disabled:opacity-50"
      >
        <Trash2 className="w-4 h-4 text-[#7955E8]" /> Clear local history
      </button>
    </div>

    <MedicalDisclaimer context="Settings" />
  </div>
);
