import { HardDrive, ShieldCheck, Trash2 } from 'lucide-react';
import type { Health } from '../api';
import MedicalDisclaimer from './MedicalDisclaimer';

interface SettingsPageProps {
  health: Health | null;
  historyCount: number;
  onClearHistory: () => void;
}

export const SettingsPage = ({ health, historyCount, onClearHistory }: SettingsPageProps) => (
  <div className="space-y-6 max-w-4xl mx-auto">
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Settings &amp; Runtime</h1>
      <p className="mt-1 text-sm text-slate-600">
        Local inference environment, privacy retention, and browser session controls
      </p>
    </div>

    <div className="card p-6 space-y-4">
      <div className="flex items-center gap-2 text-base font-bold text-slate-900">
        <ShieldCheck className="w-5 h-5 text-blue-700" /> Local Runtime Status
      </div>
      <dl className="divide-y divide-slate-100 text-xs">
        <div className="py-3 flex justify-between gap-4">
          <dt className="text-slate-500">API &amp; Model Status</dt>
          <dd className="font-semibold text-slate-900">
            {health?.status === 'ok' ? 'Ready (Model Loaded)' : health ? 'Degraded' : 'Offline'}
          </dd>
        </div>
        <div className="py-3 flex justify-between gap-4">
          <dt className="text-slate-500">TensorFlow / Keras</dt>
          <dd className="font-semibold text-slate-900">
            {health?.tf_version ?? '—'} / {health?.keras_version ?? '—'}
          </dd>
        </div>
        <div className="py-3 flex justify-between gap-4">
          <dt className="text-slate-500">MNI152 Template</dt>
          <dd className="font-semibold text-slate-900">
            {health?.template_found ? 'Bundled (182×218×182)' : 'Missing'}
          </dd>
        </div>
        <div className="py-3 flex justify-between gap-4">
          <dt className="text-slate-500">Job Storage Directory (outside OneDrive)</dt>
          <dd className="font-mono text-[11px] text-slate-900 break-all text-right">
            {health?.storage_dir ?? '—'}
          </dd>
        </div>
        <div className="py-3 flex justify-between gap-4">
          <dt className="text-slate-500">Auto-Delete TTL</dt>
          <dd className="font-semibold text-slate-900">1 hour (or immediate via Delete my data)</dd>
        </div>
      </dl>
    </div>

    <div className="card p-6 flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-start gap-3">
        <HardDrive className="w-5 h-5 text-teal-600 mt-0.5" />
        <div>
          <h2 className="text-sm font-bold text-slate-900">Local Browser History</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Currently storing {historyCount} completed analysis summary record(s) in{' '}
            <code>localStorage</code>.
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={onClearHistory}
        disabled={historyCount === 0}
        className="btn-secondary text-xs py-2 px-4 inline-flex items-center gap-2"
      >
        <Trash2 className="w-4 h-4 text-blue-700" /> Clear local history
      </button>
    </div>

    <MedicalDisclaimer context="Settings" />
  </div>
);
