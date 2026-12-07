import { Info } from 'lucide-react';

interface MedicalDisclaimerProps {
  compact?: boolean;
  context?: string;
}

export function MedicalDisclaimer({ compact = false, context }: MedicalDisclaimerProps) {
  return (
    <div
      role="note"
      className={`rounded-xl border border-amber-200/80 bg-amber-50/70 text-amber-900 flex items-center gap-2 ${
        compact ? 'px-3 py-1.5 text-[11px]' : 'px-3.5 py-2 text-[11px]'
      }`}
    >
      <Info className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
      <p className="leading-snug">
        <span className="font-semibold">
          Research prototype only{context ? ` (${context})` : ''}:
        </span>{' '}
        Not a diagnostic device. Scores reflect a single 2D slice model, not a radiologist&apos;s reading.
      </p>
    </div>
  );
}

export default MedicalDisclaimer;
