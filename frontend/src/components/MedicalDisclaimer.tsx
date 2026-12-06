import { AlertTriangle } from 'lucide-react';

interface MedicalDisclaimerProps {
  compact?: boolean;
  context?: string;
}

export function MedicalDisclaimer({ compact = false, context }: MedicalDisclaimerProps) {
  return (
    <div
      role="note"
      className={`rounded-2xl border border-amber-200 bg-amber-50/90 text-amber-950 flex gap-3 ${
        compact ? 'px-4 py-3 text-xs' : 'px-5 py-4 text-xs leading-5'
      }`}
    >
      <AlertTriangle className="w-4 h-4 text-amber-700 flex-shrink-0 mt-0.5" />
      <div>
        <p className="font-semibold">
          Research use only{context ? ` · ${context}` : ''}
        </p>
        <p className="mt-0.5 text-amber-900">
          Research and decision-support prototype only. This is not a diagnostic device, not a
          medical opinion, and must not be used to make clinical decisions. Results are model
          scores on a single 2D slice, not a radiologist&apos;s reading.
        </p>
      </div>
    </div>
  );
}

export default MedicalDisclaimer;
