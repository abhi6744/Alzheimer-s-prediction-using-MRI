import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Brain,
  BrainCircuit,
  CheckCircle2,
  ChevronDown,
  FileImage,
  FileScan,
  GitBranch,
  Layers,
  Loader2,
  Lock,
  Shield,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';
import { jobsApi } from '../api';
import type { Health, InspectResponse } from '../api';
import { triggerHaptic } from '../utils/haptics';
import { BrainLogoIcon } from './BrainIllustrations';
import MedicalDisclaimer from './MedicalDisclaimer';
import Navbar from './Navbar';
import type { ConnectionState, NavPage } from './Navbar';

interface HomePageProps {
  onStart: () => void;
  onStartUpload?: (draft: InspectResponse, alreadyPreprocessed: boolean | null) => Promise<void>;
  onNavigate?: (page: NavPage) => void;
  health?: Health | null;
  connectionState?: ConnectionState;
  onRetryConnection?: () => void;
}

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

export const HomePage = ({
  onStart,
  onStartUpload,
  onNavigate,
  health,
  connectionState = 'connected',
  onRetryConnection,
}: HomePageProps) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [draft, setDraft] = useState<InspectResponse | null>(null);
  const [preprocessed, setPreprocessed] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const resetFile = () => {
    triggerHaptic('tap');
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
      triggerHaptic('warning');
      setError('Unsupported format. Please choose a .nii, .nii.gz, or .png file.');
      return;
    }
    if (candidate.size > MAX_BYTES) {
      triggerHaptic('warning');
      setError('File too large. Maximum size is 300 MB.');
      return;
    }
    triggerHaptic('select');
    setFile(candidate);
    setInspecting(true);
    setUploadProgress(0);
    try {
      const inspected = await jobsApi.inspect(candidate, (pct) => setUploadProgress(pct));
      setDraft(inspected);
      setPreprocessed(inspected.detected_type === 'nifti' ? inspected.is_probably_preprocessed : false);
      triggerHaptic('success');
    } catch (err) {
      triggerHaptic('warning');
      setError(err instanceof Error ? err.message : 'Could not inspect this file. Is the local API running?');
      setFile(null);
    } finally {
      setInspecting(false);
    }
  };

  const handleSubmit = async () => {
    if (!draft) return;
    triggerHaptic('select');
    if (!onStartUpload) {
      onStart();
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onStartUpload(draft, draft.detected_type === 'nifti' ? preprocessed : null);
    } catch (err) {
      triggerHaptic('warning');
      setError(err instanceof Error ? err.message : 'Could not start analysis.');
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f4f7fb] text-slate-900">
      <Navbar
        currentPage="home"
        onNavigate={(page) => (onNavigate ? onNavigate(page) : onStart())}
        health={health}
        connectionState={connectionState}
        onRetryConnection={onRetryConnection}
      />

      {/* ─── HERO (Rich Light Neurology Theme: Blue + Indigo + Teal) ─── */}
      <section className="relative min-h-[calc(100vh-4rem)] mt-16 flex items-center nv-mesh-hero overflow-hidden border-b border-blue-100">
        <div
          className="absolute inset-0 opacity-40 pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(#93c5fd 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full py-12 lg:py-16">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            {/* Left: Hero Copy */}
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 border border-blue-200/80 px-3.5 py-1 text-xs font-semibold text-blue-700 shadow-xs mb-4">
                <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                Scan · Analyze · Explain
              </span>
              <h1 className="text-4xl sm:text-5xl font-bold text-slate-900 leading-[1.12] tracking-tight mb-5">
                Clearer Neurological Insights with{' '}
                <span className="nv-gradient-text">Explainable AI</span>
              </h1>
              <p className="text-slate-600 text-base sm:text-lg mb-8 leading-relaxed max-w-xl">
                Upload a 3D T1 brain MRI (.nii / .nii.gz) or preprocessed axial mid-slice (.png)
                to screen for Alzheimer&apos;s patterns (AD vs CN) with transparent attribution maps.
              </p>

              <div className="grid grid-cols-3 gap-4 mb-8 max-w-md">
                {[
                  {
                    icon: BrainCircuit,
                    label: 'AI-Powered',
                    sub: '4-backbone ensemble',
                    ring: 'border-blue-200 bg-blue-50 text-blue-700',
                  },
                  {
                    icon: Layers,
                    label: 'Explainable',
                    sub: 'Grad-CAM++ & LIME',
                    ring: 'border-indigo-200 bg-indigo-50 text-indigo-700',
                  },
                  {
                    icon: Lock,
                    label: '100% Local',
                    sub: 'Zero cloud upload',
                    ring: 'border-teal-200 bg-teal-50 text-teal-700',
                  },
                ].map(({ icon: Icon, label, sub, ring }) => (
                  <div key={label} className="text-center">
                    <div
                      className={`w-12 h-12 rounded-full border shadow-xs flex items-center justify-center mx-auto mb-2 ${ring}`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <p className="text-slate-900 text-xs font-semibold">{label}</p>
                    <p className="text-slate-500 text-[11px]">{sub}</p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <a
                  href="#how-it-works"
                  onClick={() => triggerHaptic('tap')}
                  className="btn-secondary text-sm inline-flex items-center gap-2"
                >
                  How It Works
                </a>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      onNavigate('dashboard');
                    }}
                    className="text-sm font-semibold text-blue-700 hover:text-indigo-700 px-3 py-2 inline-flex items-center gap-1 active:scale-[0.97] transition"
                  >
                    Open Dashboard <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>

              <p className="text-slate-500 italic text-xs mt-6">
                &ldquo;Transparent neuroimaging. Built for research.&rdquo;
              </p>
            </div>

            {/* Right: Direct Upload Screening Panel */}
            <div id="upload-section">
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35 }}
                className="bg-white rounded-2xl shadow-[0_20px_50px_-12px_rgba(37,99,235,0.16)] border border-blue-100 overflow-hidden"
              >
                <div className="h-1.5 w-full nv-gradient-bg" />
                <div className="p-6">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 bg-gradient-to-br from-blue-50 to-teal-50 border border-blue-200/70 rounded-xl flex items-center justify-center flex-shrink-0">
                      <Brain className="w-5 h-5 text-blue-700" />
                    </div>
                    <div>
                      <h2 className="font-bold text-slate-900 text-lg leading-tight">
                        Analyze Brain MRI Scan
                      </h2>
                      <p className="text-slate-500 text-xs">
                        Upload a 3D NIfTI volume (.nii / .nii.gz) or 2D slice (.png)
                      </p>
                    </div>
                  </div>

                  {!file ? (
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragging(true);
                      }}
                      onDragLeave={() => setDragging(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragging(false);
                        const dropped = e.dataTransfer.files?.[0];
                        if (dropped) void handleFile(dropped);
                      }}
                      onClick={() => {
                        triggerHaptic('tap');
                        inputRef.current?.click();
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          triggerHaptic('tap');
                          inputRef.current?.click();
                        }
                      }}
                      role="button"
                      tabIndex={0}
                      aria-label="Upload MRI scan"
                      className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all duration-150 active:scale-[0.99] ${
                        dragging
                          ? 'border-blue-600 bg-gradient-to-br from-blue-50 to-teal-50'
                          : 'border-blue-200 bg-gradient-to-b from-slate-50/50 to-blue-50/30 hover:border-blue-500 hover:bg-blue-50/50'
                      }`}
                    >
                      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-100 to-teal-100 text-blue-700 flex items-center justify-center mx-auto mb-3 shadow-xs">
                        <UploadCloud className="w-6 h-6" />
                      </div>
                      <p className="text-sm font-semibold text-slate-800">
                        Drag and drop your MRI file here
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        or <span className="text-blue-700 font-semibold">click to browse</span>
                      </p>
                      <p className="text-[11px] text-slate-400 mt-3">
                        Supported: .nii, .nii.gz (3D T1) or .png (224×224 axial mid-slice) · Max 300 MB
                      </p>
                      <input
                        ref={inputRef}
                        type="file"
                        accept=".nii,.nii.gz,.png,image/png"
                        className="hidden"
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          const chosen = e.target.files?.[0];
                          if (chosen) void handleFile(chosen);
                        }}
                      />
                    </div>
                  ) : (
                    <div className="border border-blue-200 rounded-xl p-4 space-y-3 bg-gradient-to-br from-blue-50/50 to-teal-50/40">
                      <div className="flex items-start gap-3">
                        <div className="w-11 h-11 rounded-xl bg-white text-blue-700 border border-blue-200 flex items-center justify-center flex-shrink-0 shadow-xs">
                          {draft?.detected_type === 'png' ? (
                            <FileImage className="w-5 h-5" />
                          ) : (
                            <FileScan className="w-5 h-5" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">{file.name}</p>
                          <p className="text-xs text-slate-500">
                            {humanSize(file.size)}
                            {inspecting && ' · validating header…'}
                            {draft && ` · ${draft.detected_type.toUpperCase()} verified`}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={resetFile}
                          aria-label="Remove selected file"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white active:scale-95 transition"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      {inspecting && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs text-blue-700">
                            <span className="flex items-center gap-2">
                              <Loader2 className="w-4 h-4 animate-spin" /> Uploading MRI…
                            </span>
                            <span className="font-semibold">{uploadProgress}%</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className="h-full rounded-full nv-gradient-bg transition-all duration-200"
                              style={{ width: `${uploadProgress}%` }}
                            />
                          </div>
                        </div>
                      )}

                      {draft && draft.detected_type === 'nifti' && (
                        <label className="flex items-start gap-2.5 rounded-lg border border-blue-100 bg-white p-3 cursor-pointer text-xs">
                          <input
                            type="checkbox"
                            checked={preprocessed}
                            onChange={(e) => {
                              triggerHaptic('tap');
                              setPreprocessed(e.target.checked);
                            }}
                            className="mt-0.5 h-4 w-4 accent-blue-700"
                          />
                          <div>
                            <span className="font-semibold text-slate-900">
                              Already preprocessed
                            </span>
                            {draft.is_probably_preprocessed && (
                              <span className="ml-2 text-[10px] font-semibold text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-full">
                                MNI152 detected
                              </span>
                            )}
                            <p className="text-slate-500 mt-0.5">
                              {draft.is_probably_preprocessed
                                ? 'Volume matches MNI152 (182×218×182, 0..1). Skips SyN registration.'
                                : 'Leave unchecked to run brain extraction + MNI152 registration.'}
                            </p>
                          </div>
                        </label>
                      )}

                      {draft && draft.detected_type === 'png' && (
                        <div className="flex items-center gap-2 text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-3 py-2">
                          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                          <span>2D axial slice ready for direct ensemble inference.</span>
                        </div>
                      )}
                    </div>
                  )}

                  {connectionState === 'disconnected' && (
                    <div
                      role="status"
                      className="mt-3 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-center justify-between gap-2"
                    >
                      <span>AI services are currently unavailable. Please try again later.</span>
                      {onRetryConnection && (
                        <button
                          type="button"
                          onClick={onRetryConnection}
                          className="rounded-md bg-white border border-amber-300 px-2.5 py-1 font-semibold hover:bg-amber-100/70 flex-shrink-0"
                        >
                          Retry Connection
                        </button>
                      )}
                    </div>
                  )}

                  {error && (
                    <div
                      role="alert"
                      className="mt-3 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-start gap-2"
                    >
                      <AlertCircle className="w-4 h-4 text-amber-700 flex-shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      if (draft) {
                        void handleSubmit();
                      } else {
                        triggerHaptic('tap');
                        onStart();
                      }
                    }}
                    disabled={inspecting || submitting}
                    className="w-full btn-primary mt-4 flex items-center justify-center gap-2 text-sm py-3"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Starting analysis…
                      </>
                    ) : draft ? (
                      <>
                        Run Screening
                        <ArrowRight className="w-4 h-4" />
                      </>
                    ) : (
                      <>
                        Open Full Screening Workspace
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>

                  <div className="flex items-center justify-center gap-1.5 mt-3 text-[11px] text-slate-400">
                    <Lock className="w-3 h-3" />
                    <span>Processed locally on this device; auto-deleted after 1 hour.</span>
                  </div>

                  <div className="mt-3 p-3 bg-gradient-to-r from-blue-50/80 to-teal-50/70 rounded-lg border border-blue-100">
                    <p className="text-xs text-slate-700 leading-relaxed">
                      <strong className="text-blue-900">Preprocessing is automatic.</strong> Raw 3D NIfTI volumes undergo
                      ANTsPyNet brain extraction and MNI152 SyN registration before screening.
                    </p>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </div>

        <div className="hidden lg:block absolute bottom-5 left-1/2 -translate-x-1/2 text-slate-400 text-[11px] text-center">
          <p className="uppercase tracking-widest mb-1">Scroll to explore</p>
          <ChevronDown className="w-4 h-4 mx-auto animate-bounce" />
        </div>
      </section>

      {/* ─── HOW IT WORKS ─── */}
      <section id="how-it-works" className="py-16 nv-section-tint">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="text-center">
            <p className="text-teal-700 text-xs font-semibold tracking-widest uppercase mb-2">
              How It Works
            </p>
            <h2 className="text-3xl font-bold text-slate-900">
              From 3D Brain MRI to Explainable Screening
            </h2>
            <p className="text-slate-600 mt-2.5 max-w-2xl mx-auto text-sm sm:text-base">
              A standardized local neuroimaging pipeline that prepares anatomical volumes, runs
              ensemble classification, and visualizes spatial attributions.
            </p>
          </div>

          <div className="grid sm:grid-cols-3 gap-6">
            {[
              {
                icon: GitBranch,
                title: '3D MRI Standardization',
                desc: 'ANTsPyNet brain extraction, SyN registration to MNI152 template space, and intensity normalization.',
                accent: 'border-t-4 border-t-blue-600',
                iconBg: 'bg-blue-50 border-blue-100 text-blue-700',
              },
              {
                icon: BrainCircuit,
                title: 'Four-Backbone Ensemble',
                desc: 'ResNet50, EfficientNetB0, DenseNet121, and VGG16 extract complementary features from the 224×224 axial mid-slice.',
                accent: 'border-t-4 border-t-indigo-600',
                iconBg: 'bg-indigo-50 border-indigo-100 text-indigo-700',
              },
              {
                icon: Layers,
                title: 'Explainable AI Heatmaps',
                desc: 'Inspect Grad-CAM++, LIME, Occlusion sensitivity, and optional SHAP overlays with side-by-side slice comparison.',
                accent: 'border-t-4 border-t-teal-600',
                iconBg: 'bg-teal-50 border-teal-100 text-teal-700',
              },
            ].map(({ icon: Icon, title, desc, accent, iconBg }) => (
              <div key={title} className={`card p-6 nv-interactive ${accent}`}>
                <div className={`w-11 h-11 rounded-xl border flex items-center justify-center mb-4 ${iconBg}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-semibold text-slate-900 mb-1.5">{title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>

          {/* 5-Step Pipeline */}
          <div className="card p-6 sm:p-8 bg-white">
            <h3 className="font-semibold text-slate-900 mb-6 text-center">The Analysis Pipeline</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-5">
              {[
                { n: '01', label: 'Upload', desc: '3D NIfTI (.nii/.nii.gz) or 2D slice (.png)', tone: 'bg-blue-700' },
                { n: '02', label: 'Validate', desc: 'Verify magic bytes, dimensions & range', tone: 'bg-indigo-600' },
                { n: '03', label: 'Preprocess', desc: 'Skull strip & SyN MNI152 registration', tone: 'bg-blue-600' },
                { n: '04', label: 'Slice', desc: 'Extract canonical 224×224 axial mid-slice', tone: 'bg-teal-600' },
                { n: '05', label: 'Infer & XAI', desc: 'Classify AD vs CN and render heatmaps', tone: 'nv-gradient-bg' },
              ].map(({ n, label, desc, tone }) => (
                <div key={n} className="text-center">
                  <div className={`w-10 h-10 rounded-full ${tone} text-white text-xs font-bold flex items-center justify-center mx-auto mb-2.5 shadow-xs`}>
                    {n}
                  </div>
                  <p className="font-semibold text-slate-900 text-sm">{label}</p>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ─── ABOUT & ARCHITECTURE ─── */}
      <section className="py-16 bg-white border-y border-slate-200/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <p className="text-indigo-700 text-xs font-semibold tracking-widest uppercase mb-2">
                Architecture &amp; Transparency
              </p>
              <h2 className="text-3xl font-bold text-slate-900 mb-4">
                Built for Reproducible Neuroimaging Research
              </h2>
              <p className="text-slate-600 leading-relaxed mb-6 text-sm sm:text-base">
                The classifier outputs a single sigmoid probability P(CN), where P(AD) = 1 − P(CN).
                Predictions near the 0.50 decision boundary (0.40–0.60) are automatically flagged
                as low confidence for careful review.
              </p>
              <div className="grid grid-cols-2 gap-4">
                {[
                  { label: 'Ensemble', value: '4 CNN Backbones', tone: 'bg-blue-50/70 border-blue-100' },
                  { label: 'Slice Size', value: '224 × 224 px', tone: 'bg-indigo-50/70 border-indigo-100' },
                  { label: 'Classes', value: 'AD vs CN', tone: 'bg-teal-50/70 border-teal-100' },
                  { label: 'Template Space', value: 'MNI152 (1 mm)', tone: 'bg-slate-50 border-slate-200' },
                ].map(({ label, value, tone }) => (
                  <div key={label} className={`border rounded-xl p-4 ${tone}`}>
                    <p className="text-xs text-slate-500 mb-1">{label}</p>
                    <p className="font-semibold text-slate-900">{value}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              {[
                {
                  icon: Shield,
                  title: 'Privacy First',
                  desc: 'All MRI preprocessing, inference, and XAI generation run locally on your machine with 1-hour auto-cleanup.',
                  iconTone: 'bg-blue-50 border-blue-100 text-blue-700',
                },
                {
                  icon: Brain,
                  title: 'Neurology-Focused',
                  desc: 'Canonical axial mid-slice extraction and MNI152 registration preserve anatomical comparability.',
                  iconTone: 'bg-indigo-50 border-indigo-100 text-indigo-700',
                },
                {
                  icon: Activity,
                  title: 'Interactive XAI Inspection',
                  desc: 'Adjust heatmap opacity, zoom, pan, and compare multiple attribution methods side by side.',
                  iconTone: 'bg-teal-50 border-teal-100 text-teal-700',
                },
              ].map(({ icon: Icon, title, desc, iconTone }) => (
                <div
                  key={title}
                  className="flex items-start gap-4 p-4 rounded-xl border border-slate-200 bg-slate-50/60 nv-interactive"
                >
                  <div className={`w-10 h-10 rounded-lg border flex items-center justify-center flex-shrink-0 ${iconTone}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900 mb-1 text-sm">{title}</h3>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ─── CLINICAL DISCLAIMER & RESEARCH SCOPE ─── */}
      <section className="py-14 bg-gradient-to-br from-blue-50 via-indigo-50/50 to-teal-50">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-7">
          <div className="text-center">
            <p className="text-blue-700 text-xs font-semibold tracking-widest uppercase mb-2">
              Research Scope
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
              Clear Boundaries for Responsible Evaluation
            </h2>
          </div>

          <div className="grid sm:grid-cols-3 gap-5 text-center">
            {[
              { stat: '1 mm', label: 'MNI152 Template', desc: '182 × 218 × 182 isotropic space' },
              { stat: '4', label: 'CNN Backbones', desc: 'ResNet50 · EfficientNet · DenseNet · VGG16' },
              { stat: '4', label: 'XAI Methods', desc: 'Grad-CAM++ · LIME · Occlusion · SHAP' },
            ].map(({ stat, label, desc }) => (
              <div key={label} className="card p-6 nv-interactive">
                <p className="text-3xl font-bold nv-gradient-text mb-1.5">{stat}</p>
                <p className="font-semibold text-slate-900 text-sm mb-1">{label}</p>
                <p className="text-slate-500 text-xs">{desc}</p>
              </div>
            ))}
          </div>

          <MedicalDisclaimer compact context="Research Prototype" />
        </div>
      </section>

      {/* ─── FOOTER ─── */}
      <footer className="py-7 bg-white border-t border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 nv-gradient-bg rounded-lg flex items-center justify-center">
                <BrainLogoIcon className="w-4 h-4 text-white" />
              </div>
              <span className="font-bold text-slate-900">NeuroVision AI</span>
            </div>
            <p className="text-slate-500 text-xs text-center">
              Local Alzheimer&apos;s MRI research prototype · Not a diagnostic device.
            </p>
            <p className="text-slate-400 text-xs">NeuroVision AI v2.0</p>
          </div>
        </div>
      </footer>
    </div>
  );
};
