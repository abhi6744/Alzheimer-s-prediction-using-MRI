import { useEffect, useState } from 'react';
import { AlertTriangle, BookOpen, Cpu, Loader2, Percent, Scale } from 'lucide-react';
import { metaApi } from '../api';
import type { ModelCard } from '../api';
import MedicalDisclaimer from './MedicalDisclaimer';

const formatNumber = (value: number) => new Intl.NumberFormat('en-US').format(value);

export const ModelCardPage = () => {
  const [card, setCard] = useState<ModelCard | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    metaApi
      .modelCard()
      .then((payload) => {
        if (!cancelled) setCard(payload);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load the model card.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 flex items-start gap-2">
        <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" /> {error}
      </div>
    );
  }

  if (!card) {
    return (
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading model card…
      </div>
    );
  }

  const finalEpoch = card.validation.final_epoch ?? {};
  const bestEpoch = card.validation.best_val_auc_epoch ?? {};
  const report = card.validation.classification_report as
    | { accuracy?: number; support?: number; rows_as_printed?: Array<Record<string, string | number>> }
    | undefined;

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Model card</h1>
        <p className="mt-1 text-sm text-slate-600">
          Facts read from the trained artifact and the notebook output. The model was not
          retrained or re-evaluated by this app.
        </p>
      </div>

      <MedicalDisclaimer context="Model card" />

      <div className="grid md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-[#e2eaf4] bg-white p-5">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Cpu className="w-4 h-4 text-blue-600" /> Architecture
          </h2>
          <dl className="mt-3 space-y-2 text-xs">
            <Row label="Model" value={card.model_name} />
            <Row label="Input" value={card.input_shape.map((v) => v ?? 'None').join(' × ')} />
            <Row label="Output" value={`${card.output_shape.map((v) => v ?? 'None').join(' × ')} (sigmoid)`} />
            <Row label="Total parameters" value={formatNumber(card.total_params)} />
            <Row label="Trainable parameters" value={formatNumber(card.trainable_params)} />
            <Row
              label="Backbones"
              value={String(card.data.architecture?.backbones ?? 'ResNet50, EfficientNetB0, DenseNet121, VGG16')}
            />
          </dl>
          <p className="mt-3 text-[11px] leading-5 text-slate-500">
            {String(
              card.data.architecture?.fusion ??
                'Global average pool per backbone, concatenate, Dense(256), Dropout, Dense(1, sigmoid).',
            )}
          </p>
        </div>

        <div className="rounded-xl border border-[#e2eaf4] bg-white p-5">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Scale className="w-4 h-4 text-blue-600" /> Reported validation
          </h2>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <Stat label="Accuracy" value={Number(finalEpoch.val_accuracy ?? 0).toFixed(4)} />
            <Stat label="AUC" value={Number(finalEpoch.val_auc ?? 0).toFixed(4)} />
            <Stat label="Loss" value={Number(finalEpoch.val_loss ?? 0).toFixed(4)} />
          </div>
          <p className="mt-3 text-[11px] text-slate-500">
            Final epoch ({String(card.validation.epochs ?? 20)}). Best validation AUC was{' '}
            {Number(bestEpoch.val_auc ?? 0).toFixed(4)} at epoch {String(bestEpoch.epoch ?? '—')}.
          </p>
          {report?.rows_as_printed && (
            <div className="mt-3 overflow-hidden rounded-lg border border-[#eef3f9]">
              <table className="w-full text-[11px]">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="text-left px-2 py-1.5">Printed row</th>
                    <th className="text-right px-2 py-1.5">Precision</th>
                    <th className="text-right px-2 py-1.5">Recall</th>
                    <th className="text-right px-2 py-1.5">F1</th>
                    <th className="text-right px-2 py-1.5">Support</th>
                  </tr>
                </thead>
                <tbody>
                  {report.rows_as_printed.map((row) => (
                    <tr key={String(row.label)} className="border-t border-[#eef3f9]">
                      <td className="px-2 py-1.5 font-semibold text-slate-700">{String(row.label)}</td>
                      <td className="px-2 py-1.5 text-right">{String(row.precision)}</td>
                      <td className="px-2 py-1.5 text-right">{String(row.recall)}</td>
                      <td className="px-2 py-1.5 text-right">{String(row.f1)}</td>
                      <td className="px-2 py-1.5 text-right">{String(row.support)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-[#e2eaf4] bg-white p-5">
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Percent className="w-4 h-4 text-blue-600" /> Label mapping used by this app
        </h2>
        <dl className="mt-3 grid sm:grid-cols-2 gap-3 text-xs">
          <Row label="Training class order" value={String(card.data.label_mapping?.training_class_names ?? 'AD, CN')} />
          <Row label="Sigmoid output" value={String(card.data.label_mapping?.sigmoid_output ?? 'P(CN)')} />
          <Row label="P(AD)" value={String(card.data.label_mapping?.p_ad ?? '1 - sigmoid')} />
          <Row label="Decision rule" value={String(card.data.label_mapping?.decision_rule ?? 'AD when P(CN) < 0.5')} />
        </dl>
        <p className="mt-3 text-[11px] leading-5 text-slate-500">
          {String(card.data.label_mapping?.empirical_check ?? '')}
        </p>
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
        <h2 className="text-sm font-bold text-amber-900 flex items-center gap-2">
          <BookOpen className="w-4 h-4" /> Caveats
        </h2>
        <ul className="mt-3 space-y-2 text-xs leading-5 text-amber-900">
          {card.caveats.map((caveat) => (
            <li key={caveat} className="flex gap-2">
              <span className="text-amber-500">•</span>
              <span>{caveat}</span>
            </li>
          ))}
        </ul>
      </div>

      <MedicalDisclaimer context="Model card footer" />
    </div>
  );
};

const Row = ({ label, value }: { label: string; value: string }) => (
  <div className="flex items-start justify-between gap-4">
    <dt className="text-slate-500 flex-shrink-0">{label}</dt>
    <dd className="text-slate-800 font-medium text-right break-words">{value}</dd>
  </div>
);

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-lg bg-slate-50 border border-[#eef3f9] px-3 py-2 text-center">
    <p className="text-[10px] uppercase tracking-wide text-slate-600 font-semibold">{label}</p>
    <p className="text-sm font-bold text-slate-800 mt-0.5">{value}</p>
  </div>
);
