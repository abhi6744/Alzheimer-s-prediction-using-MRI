import { useState } from 'react';
import {
  AlertTriangle,
  Clock3,
  Columns2,
  Download,
  Flame,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Loader2,
  Microscope,
  Play,
  RotateCcw,
  ScanSearch,
  Timer,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { jobsApi, resolveApiUrl } from '../api';
import type { Prediction, XaiMethod, XaiQuality, XaiStatus } from '../api';
import MedicalDisclaimer from './MedicalDisclaimer';

interface XaiPanelProps {
  jobId: string;
  prediction: Prediction;
  xai: Partial<Record<XaiMethod, XaiStatus>>;
  onStart: (method: XaiMethod, quality: XaiQuality) => void;
}

type XaiTab = XaiMethod | 'comparison';

const methodInfo: Record<
  XaiMethod,
  {
    name: string;
    blurb: string;
    howToRead: string;
    icon: React.ReactNode;
    experimental?: boolean;
  }
> = {
  gradcampp: {
    name: 'Grad-CAM++',
    blurb: 'Per-backbone and fused class-activation maps from the last conv feature map.',
    howToRead:
      'Warmer colours (yellow/red) mark regions whose convolutional activations contributed most positively to the predicted class score.',
    icon: <Flame className="w-4 h-4" />,
  },
  shap: {
    name: 'SHAP',
    blurb: 'Blur-masker attributions. Optional and experimental; hard timeout applies.',
    howToRead:
      'Highlighted areas show positive Shapley attribution toward the predicted class relative to a blurred baseline.',
    icon: <Microscope className="w-4 h-4" />,
    experimental: true,
  },
  lime: {
    name: 'LIME',
    blurb: 'Superpixel occlusion with a local linear model; top 5 positive superpixels.',
    howToRead:
      'Outlined regions are the superpixels that most strongly supported the predicted class when perturbed.',
    icon: <Layers className="w-4 h-4" />,
  },
  occlusion: {
    name: 'Occlusion',
    blurb: '32 px patches stepped across the slice; importance is the absolute change in the sigmoid output.',
    howToRead:
      'Brighter heatmap regions indicate where masking a 32×32 patch caused the largest change in the model output.',
    icon: <ScanSearch className="w-4 h-4" />,
  },
};

const methodOrder: XaiMethod[] = ['gradcampp', 'shap', 'lime', 'occlusion'];

function readString(metadata: Record<string, unknown>, key: string): string | undefined {
  const value = metadata[key];
  return typeof value === 'string' ? value : undefined;
}

function prettyKey(key: string): string {
  return key
    .replace(/^(overlay|raw):/, '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export const XaiPanel = ({ jobId, prediction, xai, onStart }: XaiPanelProps) => {
  const [activeTab, setActiveTab] = useState<XaiTab>('gradcampp');
  const [quality, setQuality] = useState<XaiQuality>('quick');
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [opacity, setOpacity] = useState<number>(85);
  const [showOverlay, setShowOverlay] = useState<boolean>(true);
  const [sideBySide, setSideBySide] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  const sigmoidClass = prediction.sigmoid_is_probability_of;
  const targetName = prediction.label;
  const explained =
    prediction.label === sigmoidClass
      ? `P(${sigmoidClass})`
      : `1 − P(${sigmoidClass})`;

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const activeMethod: XaiMethod | null = activeTab === 'comparison' ? null : activeTab;
  const activeInfo = activeMethod ? methodInfo[activeMethod] : null;
  const activeRecord = activeMethod ? xai[activeMethod] : undefined;
  const running = activeRecord?.status === 'queued' || activeRecord?.status === 'running';

  return (
    <section className="space-y-4">
      <div className="nv-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[#0F172A] flex items-center gap-2">
              <ImageIcon className="w-5 h-5 text-[#1D4ED8]" /> Explainable AI (XAI)
            </h2>
            <p className="mt-1 text-xs leading-5 text-[#475569] max-w-2xl">
              Every map explains the predicted class ({targetName}) by differentiating{' '}
              <span className="font-semibold text-[#0F172A]">{explained}</span> on the exact
              224×224×3 RGB slice in 0..255.
            </p>
          </div>
          <div
            className="inline-flex rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1"
            role="group"
            aria-label="XAI quality preset"
          >
            {(['quick', 'standard'] as XaiQuality[]).map((option) => (
              <button
                key={option}
                onClick={() => setQuality(option)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize transition ${
                  quality === option
                    ? 'bg-white text-[#1D4ED8] shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {option}
              </button>
            ))}
          </div>
        </div>
        <p className="mt-3 text-[11px] text-[#475569]">
          Quick uses fewer LIME samples and a wider occlusion step. Standard matches the notebook
          settings (500 LIME samples, step 8).
        </p>
      </div>

      {/* Tabs matching ui.png */}
      <div
        className="flex flex-wrap gap-2"
        role="tablist"
        aria-label="Explainability methods"
      >
        {methodOrder.map((method) => {
          const info = methodInfo[method];
          const record = xai[method];
          const isActive = activeTab === method;
          return (
            <button
              key={method}
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(method)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold border transition ${
                isActive
                  ? 'nv-gradient-bg text-white border-transparent shadow-[0_6px_16px_-4px_rgba(121,85,232,0.4)]'
                  : 'bg-white text-[#0F172A] border-[#E2E8F0] hover:bg-[#EFF6FF]/50'
              }`}
            >
              {info.icon}
              <span>{info.name}</span>
              {info.experimental && (
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded ${
                    isActive ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  exp
                </span>
              )}
              {record && <StatusDot status={record.status} />}
            </button>
          );
        })}

        <button
          role="tab"
          aria-selected={activeTab === 'comparison'}
          onClick={() => setActiveTab('comparison')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold border transition ${
            activeTab === 'comparison'
              ? 'nv-gradient-bg text-white border-transparent shadow-[0_6px_16px_-4px_rgba(121,85,232,0.4)]'
              : 'bg-white text-[#0F172A] border-[#E2E8F0] hover:bg-[#EFF6FF]/50'
          }`}
        >
          <LayoutGrid className="w-4 h-4" />
          <span>Comparison</span>
        </button>
      </div>

      {/* Comparison Tab */}
      {activeTab === 'comparison' ? (
        <div role="tabpanel" className="nv-card p-6 space-y-4">
          <div>
            <h3 className="text-base font-bold text-[#0F172A]">MRI Visualization &amp; Comparison</h3>
            <p className="text-xs text-[#475569]">
              Compare the original 224×224 slice side-by-side with every generated XAI map.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <figure className="rounded-xl border border-[#E2E8F0] bg-[#0F172A] overflow-hidden">
              <img
                src={jobsApi.sliceUrl(jobId)}
                alt="Original 224x224 axial mid-slice"
                width={224}
                height={224}
                className="w-full aspect-square object-contain"
              />
              <figcaption className="px-2 py-2 text-[11px] font-semibold text-white text-center bg-[#0F172A]">
                Original Slice
              </figcaption>
            </figure>

            {methodOrder.map((method) => {
              const rec = xai[method];
              const info = methodInfo[method];
              const keys = rec ? Object.keys(rec.images) : [];
              const preferredKey = keys.find((k) => k.includes('fused')) ?? keys[0] ?? '';
              const url = resolveApiUrl(rec?.images[preferredKey] || rec?.image_url);
              return (
                <div
                  key={method}
                  className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden flex flex-col"
                >
                  {rec?.status === 'complete' && url ? (
                    <img
                      src={url}
                      alt={`${info.name} map`}
                      width={224}
                      height={224}
                      className="w-full aspect-square object-contain bg-[#0F172A]"
                    />
                  ) : (
                    <div className="w-full aspect-square bg-[#F8FAFC] flex flex-col items-center justify-center p-4 text-center gap-2">
                      <span className="text-xs font-semibold text-[#475569]">
                        {rec?.status === 'running' || rec?.status === 'queued'
                          ? `Running (${rec.progress}%)`
                          : 'Not run yet'}
                      </span>
                      <button
                        onClick={() => onStart(method, quality)}
                        disabled={rec?.status === 'running' || rec?.status === 'queued'}
                        className="nv-gradient-bg rounded-lg px-3 py-1.5 text-[11px] font-semibold text-white disabled:opacity-60"
                      >
                        Run {info.name}
                      </button>
                    </div>
                  )}
                  <div className="px-2 py-2 text-[11px] font-semibold text-[#0F172A] text-center border-t border-[#E2E8F0]">
                    {info.name}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        activeMethod &&
        activeInfo && (
          <div role="tabpanel" className="nv-card p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center">
                  {activeInfo.icon}
                </span>
                <div>
                  <h3 className="text-base font-bold text-[#0F172A]">
                    {activeInfo.name}
                    {activeInfo.experimental ? ' (experimental)' : ''}
                  </h3>
                  <p className="text-xs text-[#475569]">{activeInfo.blurb}</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {activeRecord && <StatusChip record={activeRecord} />}
                <button
                  onClick={() => onStart(activeMethod, quality)}
                  disabled={running}
                  className="nv-gradient-bg inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-[0_6px_16px_-4px_rgba(121,85,232,0.4)] hover:opacity-95 disabled:opacity-60"
                >
                  {running ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                  {activeRecord?.status === 'complete'
                    ? 'Run again'
                    : running
                      ? 'Running…'
                      : `Run ${activeInfo.name}`}
                </button>
              </div>
            </div>

            {activeRecord ? (
              <XaiResult
                jobId={jobId}
                method={activeMethod}
                record={activeRecord}
                selectedKey={selected[activeMethod] ?? ''}
                onSelect={(key) => setSelected((prev) => ({ ...prev, [activeMethod]: key }))}
                opacity={opacity}
                onOpacityChange={setOpacity}
                showOverlay={showOverlay}
                onToggleOverlay={() => setShowOverlay((v) => !v)}
                sideBySide={sideBySide}
                onToggleSideBySide={() => setSideBySide((v) => !v)}
                zoom={zoom}
                onZoomIn={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                onZoomOut={() => {
                  setZoom((z) => {
                    const next = Math.max(1, Number((z - 0.25).toFixed(2)));
                    if (next === 1) setPan({ x: 0, y: 0 });
                    return next;
                  });
                }}
                onResetView={resetView}
                pan={pan}
                onMouseDown={(e) => {
                  if (zoom <= 1) return;
                  setDragging({
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: pan.x,
                    origY: pan.y,
                  });
                }}
                onMouseMove={(e) => {
                  if (!dragging) return;
                  setPan({
                    x: dragging.origX + (e.clientX - dragging.startX),
                    y: dragging.origY + (e.clientY - dragging.startY),
                  });
                }}
                onMouseUp={() => setDragging(null)}
              />
            ) : (
              <div className="rounded-2xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-8 text-center text-xs text-[#475569]">
                Click <strong className="text-[#0F172A]">Run {activeInfo.name}</strong> to compute
                this explanation on the local 224×224 slice. Results load independently without
                blocking the prediction.
              </div>
            )}
          </div>
        )
      )}

      <MedicalDisclaimer compact context="XAI maps" />
    </section>
  );
};

const StatusDot = ({ status }: { status: XaiStatus['status'] }) => {
  if (status === 'complete') return <span className="w-2 h-2 rounded-full bg-teal-400" aria-label="complete" />;
  if (status === 'error' || status === 'timeout') return <span className="w-2 h-2 rounded-full bg-amber-400" aria-label={status} />;
  return <span className="w-2 h-2 rounded-full bg-sky-300 animate-pulse" aria-label="running" />;
};

const StatusChip = ({ record }: { record: XaiStatus }) => {
  if (record.status === 'complete') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-2.5 py-1">
        <CheckIcon />
        {record.duration_seconds !== null ? `${record.duration_seconds.toFixed(1)}s` : 'complete'}
      </span>
    );
  }
  if (record.status === 'error' || record.status === 'timeout') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1">
        <AlertTriangle className="w-3 h-3" /> {record.status}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D4ED8] bg-[#EFF6FF] border border-[#E2E8F0] rounded-lg px-2.5 py-1">
      <Loader2 className="w-3 h-3 animate-spin" /> {record.progress}%
    </span>
  );
};

const CheckIcon = () => (
  <svg viewBox="0 0 20 20" className="w-3 h-3" fill="currentColor" aria-hidden="true">
    <path d="M16.7 5.3a1 1 0 0 1 0 1.4l-8 8a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.4L8 12.6l7.3-7.3a1 1 0 0 1 1.4 0Z" />
  </svg>
);

interface XaiResultProps {
  jobId: string;
  method: XaiMethod;
  record: XaiStatus;
  selectedKey: string;
  onSelect: (key: string) => void;
  opacity: number;
  onOpacityChange: (value: number) => void;
  showOverlay: boolean;
  onToggleOverlay: () => void;
  sideBySide: boolean;
  onToggleSideBySide: () => void;
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetView: () => void;
  pan: { x: number; y: number };
  onMouseDown: (e: React.MouseEvent) => void;
  onMouseMove: (e: React.MouseEvent) => void;
  onMouseUp: () => void;
}

const XaiResult = ({
  jobId,
  method,
  record,
  selectedKey,
  onSelect,
  opacity,
  onOpacityChange,
  showOverlay,
  onToggleOverlay,
  sideBySide,
  onToggleSideBySide,
  zoom,
  onZoomIn,
  onZoomOut,
  onResetView,
  pan,
  onMouseDown,
  onMouseMove,
  onMouseUp,
}: XaiResultProps) => {
  const info = methodInfo[method];
  const keys = Object.keys(record.images);
  const isComparison = method === 'gradcampp';
  const defaultKey = keys.find((key) => key.includes('fused')) ?? keys[0] ?? '';
  const activeKey = selectedKey && record.images[selectedKey] ? selectedKey : defaultKey;
  const displayed = resolveApiUrl(record.images[activeKey] || (record.image_url ?? ''));

  if (record.status === 'error' || record.status === 'timeout') {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 flex items-start gap-2">
        <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
        <span>{record.error ?? record.message}</span>
      </div>
    );
  }

  if (record.status !== 'complete' || !displayed) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-xs text-[#475569]">
          <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" /> {record.message} ({record.progress}%)
        </div>
        <div className="h-2.5 rounded-full bg-[#EFF6FF] overflow-hidden">
          <div
            className="h-full rounded-full nv-gradient-bg transition-all duration-300"
            style={{ width: `${record.progress}%` }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {keys.length > 1 && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Explanation map selector">
          {keys.map((key) => (
            <button
              key={key}
              onClick={() => onSelect(key)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition ${
                key === activeKey
                  ? 'nv-gradient-bg text-white border-transparent'
                  : 'bg-white text-[#0F172A] border-[#E2E8F0] hover:bg-[#F8FAFC]'
              }`}
            >
              {prettyKey(key)}
            </button>
          ))}
        </div>
      )}

      <div className="grid md:grid-cols-[minmax(0,440px)_1fr] gap-5 items-start">
        <div className="space-y-3">
          <div className={`grid gap-3 ${sideBySide ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {sideBySide && (
              <figure className="rounded-2xl overflow-hidden border border-[#E2E8F0] bg-[#0F172A]">
                <img
                  src={jobsApi.sliceUrl(jobId)}
                  alt="Original 224x224 axial mid-slice"
                  width={224}
                  height={224}
                  className="w-full aspect-square object-contain"
                />
                <figcaption className="px-2 py-1.5 text-[11px] text-white text-center bg-[#0F172A]">
                  Original slice
                </figcaption>
              </figure>
            )}
            <figure
              onMouseDown={onMouseDown}
              onMouseMove={onMouseMove}
              onMouseUp={onMouseUp}
              onMouseLeave={onMouseUp}
              className={`relative rounded-2xl overflow-hidden border border-[#E2E8F0] bg-[#0F172A] ${
                zoom > 1 ? 'cursor-grab active:cursor-grabbing' : ''
              }`}
            >
              <div
                style={{
                  transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                  transformOrigin: 'center center',
                }}
                className="relative w-full aspect-square transition-transform duration-150"
              >
                <img
                  src={jobsApi.sliceUrl(jobId)}
                  alt=""
                  width={224}
                  height={224}
                  className="w-full h-full object-contain"
                />
                {showOverlay && (
                  <img
                    src={displayed}
                    alt={`${info.name} explanation (${activeKey || 'overlay'})`}
                    width={224}
                    height={224}
                    style={{ opacity: opacity / 100 }}
                    className="absolute inset-0 w-full h-full object-contain"
                  />
                )}
              </div>
              {sideBySide && (
                <figcaption className="relative z-10 px-2 py-1.5 text-[11px] text-white text-center bg-[#0F172A]/90">
                  {info.name} overlay
                </figcaption>
              )}
            </figure>
          </div>

          {/* Zoom, Pan Reset, Download toolbar matching ui.png */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
            <div className="flex items-center gap-1.5">
              <button
                onClick={onZoomOut}
                disabled={zoom <= 1}
                aria-label="Zoom out"
                className="p-1.5 rounded-lg bg-white border border-[#E2E8F0] text-[#0F172A] hover:bg-[#EFF6FF] disabled:opacity-40"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-semibold text-[#0F172A] px-1.5">
                {Math.round(zoom * 100)}%
              </span>
              <button
                onClick={onZoomIn}
                disabled={zoom >= 3}
                aria-label="Zoom in"
                className="p-1.5 rounded-lg bg-white border border-[#E2E8F0] text-[#0F172A] hover:bg-[#EFF6FF] disabled:opacity-40"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={onResetView}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#E2E8F0] text-[11px] font-semibold text-[#0F172A] hover:bg-[#EFF6FF]"
              >
                <RotateCcw className="w-3 h-3" /> Reset
              </button>
            </div>
            <a
              href={displayed}
              download={`${method}_${activeKey || 'map'}.png`.replace(/:/g, '_')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-[#E2E8F0] px-3 py-1.5 text-[11px] font-semibold text-[#0F172A] hover:bg-[#EFF6FF]"
            >
              <Download className="w-3.5 h-3.5 text-[#1D4ED8]" /> Download PNG
            </a>
          </div>
        </div>

        {/* Right Controls & Metadata matching ui.png */}
        <div className="space-y-4 text-xs text-[#475569]">
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
            <label className="block space-y-1.5">
              <div className="flex items-center justify-between font-semibold text-[#0F172A]">
                <span>Overlay opacity</span>
                <span className="text-[#1D4ED8]">{opacity}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={opacity}
                onChange={(e) => onOpacityChange(Number(e.target.value))}
                aria-label="Overlay opacity"
                className="w-full accent-[#1D4ED8]"
              />
            </label>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                onClick={onToggleOverlay}
                className={`px-3 py-1.5 rounded-lg border text-[11px] font-semibold transition ${
                  showOverlay
                    ? 'bg-[#EFF6FF] text-[#1D4ED8] border-[#1D4ED8]/30'
                    : 'bg-white text-[#475569] border-[#E2E8F0]'
                }`}
              >
                {showOverlay ? 'Heatmap: On' : 'Heatmap: Off'}
              </button>
              <button
                onClick={onToggleSideBySide}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11px] font-semibold transition ${
                  sideBySide
                    ? 'bg-[#EFF6FF] text-[#1D4ED8] border-[#1D4ED8]/30'
                    : 'bg-white text-[#0F172A] border-[#E2E8F0] hover:bg-white'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" /> {sideBySide ? 'Single overlay' : 'Side-by-side'}
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-[#EFF6FF]/50 p-4 text-[#0F172A]">
            <p className="font-bold">How to read this</p>
            <p className="mt-1 leading-5 text-[#475569]">{info.howToRead}</p>
          </div>

          {isComparison && (
            <p>
              Four backbones are shown with equal weight fusion. The fused map is the mean of
              the normalised per-backbone maps, not a separate model.
            </p>
          )}

          <div className="flex items-center gap-3 text-[11px] text-[#475569]">
            {record.duration_seconds !== null && (
              <span className="inline-flex items-center gap-1">
                <Timer className="w-3.5 h-3.5 text-[#1D4ED8]" /> {record.duration_seconds.toFixed(1)}s
              </span>
            )}
            {record.supported_class && (
              <span>
                Supports class: <strong className="text-[#0F172A]">{record.supported_class}</strong>
              </span>
            )}
          </div>

          <MetadataList metadata={record.metadata} />

          <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3">
            These maps show where the model is sensitive. They are not evidence of
            pathology and can reflect acquisition or preprocessing artefacts.
          </p>
        </div>
      </div>
    </div>
  );
};

const MetadataList = ({ metadata }: { metadata: Record<string, unknown> }) => {
  const explained = readString(metadata, 'explained_output');
  const fusion = readString(metadata, 'fusion');
  const scope = readString(metadata, 'gradient_scope');
  const metric = readString(metadata, 'importance_metric');
  const selectionNote = readString(metadata, 'selection_note');
  const backbones = metadata.backbones as
    | Record<string, { method?: string; feature_shape?: number[] }>
    | undefined;

  return (
    <div className="space-y-1.5">
      {explained && (
        <p className="inline-flex items-center gap-1.5 text-[11px] text-[#0F172A]">
          <Clock3 className="w-3.5 h-3.5 text-[#1D4ED8]" /> explained output:{' '}
          <span className="font-semibold">{explained}</span>
        </p>
      )}
      {fusion && <p className="text-[11px] text-[#475569]">fusion: {fusion}</p>}
      {scope && <p className="text-[11px] text-[#475569]">gradients: {scope}</p>}
      {metric && <p className="text-[11px] text-[#475569]">metric: {metric}</p>}
      {selectionNote && (
        <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
          {selectionNote}
        </p>
      )}
      {backbones && (
        <div className="pt-1">
          <p className="text-[10px] uppercase tracking-wide text-[#475569] font-semibold">
            Backbone maps
          </p>
          <div className="mt-1 space-y-0.5">
            {Object.entries(backbones).map(([name, value]) => (
              <p key={name} className="text-[11px] text-[#475569]">
                <span className="font-semibold text-[#0F172A]">{name}</span> · {value.method} ·{' '}
                {value.feature_shape?.join('×')}
              </p>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
