import { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Box,
  CheckCircle2,
  FileImage,
  FileScan,
  HelpCircle,
  Loader2,
  UploadCloud,
  X,
} from 'lucide-react';
import { jobsApi } from '../api';
import type { InspectResponse } from '../api';

const MAX_BYTES = 300 * 1024 * 1024;

function humanSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

function isSupported(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.endsWith('.nii') || lower.endsWith('.nii.gz') || lower.endsWith('.png');
}

interface UploadPageProps {
  onStart: (draft: InspectResponse, alreadyPreprocessed: boolean | null) => Promise<void>;
}

export const UploadPage = ({ onStart }: UploadPageProps) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [draft, setDraft] = useState<InspectResponse | null>(null);
  const [preprocessed, setPreprocessed] = useState<boolean>(false);
  const [inspecting, setInspecting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const reset = () => {
    setFile(null);
    setDraft(null);
    setError(null);
    setPreprocessed(false);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleFile = async (candidate: File) => {
    setError(null);
    setDraft(null);
    if (!isSupported(candidate.name)) {
      setError('Choose a .nii, .nii.gz, or .png file.');
      return;
    }
    if (candidate.size > MAX_BYTES) {
      setError('That file is larger than the 300 MB limit.');
      return;
    }
    setFile(candidate);
    setInspecting(true);
    try {
      const inspected = await jobsApi.inspect(candidate);
      setDraft(inspected);
      setPreprocessed(inspected.detected_type === 'nifti' ? inspected.is_probably_preprocessed : false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not inspect this file.');
      setFile(null);
    } finally {
      setInspecting(false);
    }
  };

  const start = async () => {
    if (!draft) return;
    setSubmitting(true);
    setError(null);
    try {
      await onStart(draft, draft.detected_type === 'nifti' ? preprocessed : null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start the job.');
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202D4D]">Upload MRI</h1>
          <p className="mt-1 text-sm text-[#5A6582]">
            Upload a 3D T1 MRI (.nii / .nii.gz) or a preprocessed 2D slice (.png)
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowHelp((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E9F5] bg-white px-3.5 py-2 text-xs font-semibold text-[#202D4D] hover:bg-[#F0EDFF]/50 transition"
        >
          <HelpCircle className="w-4 h-4 text-[#7955E8]" /> Accepted formats
        </button>
      </div>

      {showHelp && (
        <div className="nv-card p-5 text-xs text-[#5A6582] space-y-2 bg-[#F0EDFF]/40">
          <p className="font-bold text-[#202D4D]">What files are accepted</p>
          <p>
            <strong>3D T1 NIfTI (.nii / .nii.gz):</strong> Validated by magic bytes and 3D shape.
            Raw volumes run ANTsPyNet brain extraction + SyN registration to MNI152; already-preprocessed
            volumes skip straight to slicing.
          </p>
          <p>
            <strong>2D Slice (.png):</strong> Must be a grayscale axial mid-slice produced with the
            project recipe (<code>data[:, :, shape[2]//2]</code> → <code>np.rot90</code> → min–max
            to uint8 → <code>224×224</code>). Colour screenshots are rejected.
          </p>
        </div>
      )}

      {/* Dropzone matching ui.png */}
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          const dropped = event.dataTransfer.files?.[0];
          if (dropped) void handleFile(dropped);
        }}
        onClick={() => inputRef.current?.click()}
        className={`nv-card border-2 border-dashed p-10 sm:p-14 text-center cursor-pointer transition-all ${
          dragging
            ? 'border-[#7955E8] bg-[#F0EDFF]/60 scale-[1.01]'
            : 'border-[#C8B9F8] bg-gradient-to-b from-white to-[#F5F7FF] hover:border-[#7955E8]'
        }`}
      >
        <div className="mx-auto w-16 h-16 rounded-2xl bg-[#F0EDFF] text-[#7955E8] flex items-center justify-center shadow-xs">
          <UploadCloud className="w-8 h-8" />
        </div>
        <h2 className="mt-5 text-lg font-bold text-[#202D4D]">
          Drag &amp; drop your MRI file here
        </h2>
        <p className="mt-1 text-sm font-medium text-[#7955E8]">or click to browse</p>
        <p className="mt-3 text-xs text-[#5A6582]">
          Supported formats: .nii, .nii.gz (3D T1 MRI) and .png (2D slice) · Max file size: 300 MB
        </p>
        <input
          ref={inputRef}
          type="file"
          accept=".nii,.nii.gz,.png,image/png"
          className="hidden"
          onClick={(e) => e.stopPropagation()}
          onChange={(event) => {
            const chosen = event.target.files?.[0];
            if (chosen) void handleFile(chosen);
          }}
        />
      </div>

      {/* Two format indicator cards matching ui.png */}
      <div className="grid sm:grid-cols-2 gap-4">
        <div className="nv-card p-5 flex items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-[#F0EDFF] text-[#7955E8] flex items-center justify-center flex-shrink-0">
            <Box className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-[#202D4D]">3D MRI (.nii / .nii.gz)</p>
            <p className="mt-1 text-xs text-[#5A6582] leading-5">
              Runs full preprocessing pipeline (brain extraction, SyN MNI152 registration,
              min–max normalization) unless marked already preprocessed.
            </p>
          </div>
        </div>
        <div className="nv-card p-5 flex items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-[#EAF2FF] text-[#5278EA] flex items-center justify-center flex-shrink-0">
            <FileImage className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-[#202D4D]">2D Slice (.png)</p>
            <p className="mt-1 text-xs text-[#5A6582] leading-5">
              Skips 3D preprocessing and runs directly for AD vs CN prediction and XAI
              visualization.
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5 text-amber-700" />
          <span>{error}</span>
        </div>
      )}

      {file && (
        <div className="nv-card p-6 space-y-4">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#F0EDFF] text-[#7955E8] flex items-center justify-center flex-shrink-0">
              {draft?.detected_type === 'png' ? (
                <FileImage className="w-5 h-5" />
              ) : (
                <FileScan className="w-5 h-5" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-[#202D4D] truncate">{file.name}</p>
              <p className="text-xs text-[#5A6582]">
                {humanSize(file.size)}
                {inspecting && ' · validating content…'}
                {draft && ` · detected ${draft.detected_type.toUpperCase()}`}
              </p>
            </div>
            <button
              onClick={reset}
              className="p-1.5 rounded-lg text-[#5A6582] hover:text-[#202D4D] hover:bg-[#F5F7FF]"
              aria-label="Remove file"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {inspecting && (
            <div className="flex items-center gap-2 text-xs text-[#5A6582]">
              <Loader2 className="w-4 h-4 animate-spin text-[#7955E8]" /> Reading the header and
              checking content…
            </div>
          )}

          {draft && (
            <>
              <div className="grid sm:grid-cols-3 gap-3 text-xs">
                <Info label="Type" value={draft.detected_type.toUpperCase()} />
                <Info
                  label="Shape"
                  value={
                    Array.isArray(draft.input_info.shape)
                      ? (draft.input_info.shape as number[]).join(' × ')
                      : draft.detected_type === 'png'
                        ? `${String(draft.input_info.width)} × ${String(draft.input_info.height)}`
                        : '—'
                  }
                />
                <Info
                  label="Value range"
                  value={
                    draft.input_info.min !== undefined && draft.input_info.max !== undefined
                      ? `${Number(draft.input_info.min).toFixed(2)} .. ${Number(draft.input_info.max).toFixed(2)}`
                      : '0 .. 255'
                  }
                />
              </div>

              {draft.detected_type === 'nifti' ? (
                <label className="flex items-start gap-3 rounded-xl border border-[#E5E9F5] bg-[#F5F7FF] p-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preprocessed}
                    onChange={(e) => setPreprocessed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#7955E8]"
                  />
                  <div className="text-xs">
                    <p className="font-bold text-[#202D4D]">
                      Already preprocessed
                      {draft.is_probably_preprocessed && (
                        <span className="ml-2 text-[11px] font-semibold text-teal-800 bg-teal-100 px-2 py-0.5 rounded-full">
                          Suggested by heuristic
                        </span>
                      )}
                    </p>
                    <p className="mt-1 text-[#5A6582]">
                      {draft.is_probably_preprocessed
                        ? 'This volume matches MNI152 (182×218×182, 1 mm, 0..1). Uncheck to run full 3D preprocessing anyway.'
                        : 'Leave unchecked to run ANTsPyNet brain extraction + SyN registration (~6–7 min on CPU).'}
                    </p>
                  </div>
                </label>
              ) : (
                <div className="flex items-start gap-2.5 rounded-xl border border-[#E5E9F5] bg-[#EAF2FF]/60 p-3.5 text-xs text-[#202D4D]">
                  <CheckCircle2 className="w-4 h-4 text-[#5278EA] flex-shrink-0 mt-0.5" />
                  <span>
                    PNG slices must be produced with the same axial mid-slice recipe (
                    <code>shape[2]//2</code>, <code>rot90</code>, <code>224×224</code>) or results
                    are unreliable.
                  </span>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  onClick={() => void start()}
                  disabled={submitting}
                  className="nv-gradient-bg inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white shadow-[0_8px_20px_-4px_rgba(121,85,232,0.4)] hover:opacity-95 disabled:opacity-60 transition"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Starting…
                    </>
                  ) : (
                    <>
                      Run screening <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

const Info = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-xl border border-[#E5E9F5] bg-[#F5F7FF] p-3">
    <p className="text-[10px] uppercase tracking-wide text-[#5A6582] font-semibold">{label}</p>
    <p className="mt-1 font-bold text-[#202D4D]">{value}</p>
  </div>
);
