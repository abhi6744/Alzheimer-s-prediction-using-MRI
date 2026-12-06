import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Bell, Menu, Monitor, X } from 'lucide-react';
import { MotionConfig } from 'framer-motion';
import { Sidebar } from './components/Sidebar';
import type { NavPage } from './components/Sidebar';
import { HomePage } from './components/HomePage';
import { DashboardPage } from './components/DashboardPage';
import { UploadPage } from './components/UploadPage';
import { ProcessingPage } from './components/ProcessingPage';
import { ChoicePage } from './components/ChoicePage';
import { ResultsPage } from './components/ResultsPage';
import { HistoryPage } from './components/HistoryPage';
import { ReportPage } from './components/ReportPage';
import { SettingsPage } from './components/SettingsPage';
import { ModelCardPage } from './components/ModelCardPage';
import { AboutPage } from './components/AboutPage';
import { jobsApi, metaApi } from './api';
import type { Health, InspectResponse, JobStatus, XaiMethod, XaiQuality } from './api';
import {
  clearHistory,
  loadHistory,
  removeHistoryItem,
  saveJobToHistory,
} from './historyStore';
import type { HistoryRecord } from './historyStore';

type ScanView = 'select' | 'processing' | 'choice' | 'results';

function parseLocation(pathname: string): {
  page: NavPage;
  jobId: string | null;
  reportId: string | null;
} {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/dashboard') return { page: 'dashboard', jobId: null, reportId: null };
  if (clean === '/history') return { page: 'history', jobId: null, reportId: null };
  if (clean === '/reports') return { page: 'reports', jobId: null, reportId: null };
  if (clean.startsWith('/reports/')) {
    return { page: 'reports', jobId: null, reportId: clean.slice('/reports/'.length).trim() || null };
  }
  if (clean === '/settings') return { page: 'settings', jobId: null, reportId: null };
  if (clean === '/model-card' || clean === '/model') return { page: 'model', jobId: null, reportId: null };
  if (clean === '/about') return { page: 'about', jobId: null, reportId: null };
  if (clean === '/scan') return { page: 'scan', jobId: null, reportId: null };
  if (clean.startsWith('/scan/')) {
    const id = clean.slice('/scan/'.length).trim();
    return { page: 'scan', jobId: id || null, reportId: null };
  }
  return { page: 'home', jobId: null, reportId: null };
}

function buildPath(page: NavPage, jobId: string | null, reportId: string | null): string {
  if (page === 'dashboard') return '/dashboard';
  if (page === 'history') return '/history';
  if (page === 'reports') return reportId ? `/reports/${reportId}` : '/reports';
  if (page === 'settings') return '/settings';
  if (page === 'model') return '/model-card';
  if (page === 'about') return '/about';
  if (page === 'scan') return jobId ? `/scan/${jobId}` : '/scan';
  return '/';
}

export function App() {
  const initial = parseLocation(window.location.pathname);
  const [currentPage, setCurrentPage] = useState<NavPage>(initial.page);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scanView, setScanView] = useState<ScanView>(initial.jobId ? 'processing' : 'select');
  const [jobId, setJobId] = useState<string | null>(initial.jobId);
  const [reportId, setReportId] = useState<string | null>(initial.reportId);
  const [job, setJob] = useState<JobStatus | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [history, setHistory] = useState<HistoryRecord[]>(() => loadHistory());
  const [error, setError] = useState<string | null>(null);

  const syncUrl = useCallback(
    (page: NavPage, id: string | null, repId: string | null = null, replace = false) => {
      const target = buildPath(page, id, repId);
      if (window.location.pathname !== target) {
        if (replace) {
          window.history.replaceState(null, '', target);
        } else {
          window.history.pushState(null, '', target);
        }
      }
    },
    []
  );

  useEffect(() => {
    const onPopState = () => {
      const next = parseLocation(window.location.pathname);
      setCurrentPage(next.page);
      setReportId(next.reportId);
      setError(null);
      if (next.page === 'scan') {
        if (next.jobId) {
          setJobId(next.jobId);
          setScanView('processing');
        } else {
          setJobId(null);
          setJob(null);
          setScanView('select');
        }
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    metaApi
      .health()
      .then(setHealth)
      .catch(() => setHealth(null));
  }, []);

  useEffect(() => {
    if (!jobId || currentPage !== 'scan') return;
    let cancelled = false;
    let timer: number | undefined;

    const tick = async () => {
      try {
        const status = await jobsApi.get(jobId);
        if (cancelled) return;
        setJob(status);
        if (status.stage === 'ready' && status.prediction_ready) {
          setHistory(saveJobToHistory(status));
        }
        setScanView((view) => {
          if (status.stage === 'preprocessed') return 'choice';
          if (status.stage === 'ready') return 'results';
          if (view === 'choice' && (status.stage === 'slicing' || status.stage === 'predicting')) {
            return 'processing';
          }
          if (status.stage === 'error') return 'processing';
          return view;
        });
        if (status.stage === 'error') setError(status.error);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Lost contact with the local API.');
        }
      } finally {
        if (!cancelled) timer = window.setTimeout(tick, 900);
      }
    };

    void tick();
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [jobId, currentPage]);

  const resetScan = async () => {
    if (jobId) {
      try {
        await jobsApi.delete(jobId);
      } catch {
        // Expired jobs are fine to forget.
      }
      setHistory(removeHistoryItem(jobId));
    }
    setJobId(null);
    setJob(null);
    setScanView('select');
    setError(null);
    setCurrentPage('scan');
    syncUrl('scan', null);
  };

  const handleNavigate = (page: NavPage) => {
    setCurrentPage(page);
    setError(null);
    if (page === 'scan' && !jobId) setScanView('select');
    if (page === 'reports' && !reportId && history[0]) {
      setReportId(history[0].job_id);
      syncUrl(page, null, history[0].job_id);
      return;
    }
    syncUrl(page, page === 'scan' ? jobId : null, page === 'reports' ? reportId : null);
  };

  const startJob = async (draft: InspectResponse, alreadyPreprocessed: boolean | null) => {
    setError(null);
    const created = await jobsApi.createFromDraft(draft, alreadyPreprocessed);
    setJobId(created.job_id);
    setJob(null);
    setScanView('processing');
    setCurrentPage('scan');
    syncUrl('scan', created.job_id);
  };

  const continueToPredict = async () => {
    if (!jobId) return;
    setError(null);
    try {
      const updated = await jobsApi.predict(jobId);
      setJob(updated);
      setScanView(updated.stage === 'ready' ? 'results' : 'processing');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start prediction.');
    }
  };

  const startXai = async (method: XaiMethod, quality: XaiQuality) => {
    if (!jobId) return;
    setError(null);
    try {
      await jobsApi.startXai(jobId, method, quality);
      const status = await jobsApi.get(jobId);
      setJob(status);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start the explanation.');
    }
  };

  const openReport = (id: string) => {
    setReportId(id);
    setCurrentPage('reports');
    syncUrl('reports', null, id);
  };

  const openJob = (id: string) => {
    setJobId(id);
    setJob(null);
    setScanView('processing');
    setCurrentPage('scan');
    syncUrl('scan', id);
  };

  if (currentPage === 'home') {
    return (
      <MotionConfig reducedMotion="user">
        <div
          role="note"
          className="md:hidden bg-amber-50 border-b border-amber-200 px-4 py-2 text-[11px] text-amber-900 flex items-center gap-2"
        >
          <Monitor className="w-4 h-4 flex-shrink-0 text-amber-700" />
          <span>Best viewed on a larger screen (tablet or desktop, ≥ 768 px) for MRI inspection.</span>
        </div>
        <HomePage onStart={() => handleNavigate('scan')} onNavigate={handleNavigate} />
      </MotionConfig>
    );
  }

  const activeReport =
    history.find((item) => item.job_id === reportId) ?? history[0] ?? null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#F5F7FF] text-[#202D4D] flex flex-col md:flex-row font-sans antialiased">
        <Sidebar
          currentPage={currentPage}
          onNavigate={handleNavigate}
          isOpenMobile={mobileOpen}
          onToggleMobile={() => setMobileOpen((prev) => !prev)}
          hasResult={Boolean(job?.prediction_ready)}
        />

        <div className="flex-1 flex flex-col min-w-0">
          <header className="md:hidden flex items-center justify-between px-5 py-4 bg-white border-b border-[#E5E9F5] sticky top-0 z-20">
            <button
              onClick={() => setMobileOpen(true)}
              className="p-2 -ml-2 rounded-lg text-[#5A6582] hover:text-[#202D4D] hover:bg-[#F5F7FF]"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-bold text-sm text-[#202D4D]">NeuroVision AI</span>
            <div className="w-5" />
          </header>

          <div
            role="note"
            className="md:hidden bg-amber-50 border-b border-amber-200 px-4 py-2 text-[11px] text-amber-900 flex items-center gap-2"
          >
            <Monitor className="w-4 h-4 flex-shrink-0 text-amber-700" />
            <span>Best viewed on a larger screen (tablet or desktop, ≥ 768 px) for MRI inspection.</span>
          </div>

          <div className="hidden md:flex items-center justify-between px-8 py-3.5 border-b border-[#E5E9F5] bg-white/80 backdrop-blur">
            <p className="text-xs text-[#5A6582]">
              Research prototype · single axial mid-slice · local inference · auto-deleted after 1 hour
            </p>
            <div className="flex items-center gap-3 text-xs">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#E5E9F5] bg-[#F5F7FF] px-3 py-1">
                <span
                  className={`w-2 h-2 rounded-full ${
                    health?.status === 'ok' ? 'bg-teal-500' : 'bg-amber-400'
                  }`}
                />
                <span className="font-medium text-[#202D4D]">
                  {health?.status === 'ok'
                    ? `Model ready · TF ${health.tf_version ?? ''}`
                    : health
                      ? 'API degraded'
                      : 'Connecting to local API…'}
                </span>
              </div>
              <button
                onClick={() => handleNavigate('settings')}
                className="p-1.5 rounded-full border border-[#E5E9F5] bg-white text-[#5A6582] hover:text-[#7955E8]"
                aria-label="Runtime status and settings"
              >
                <Bell className="w-4 h-4" />
              </button>
              <div
                className="w-8 h-8 rounded-full nv-gradient-bg text-white text-xs font-bold flex items-center justify-center"
                title="NeuroVision AI Local Session"
              >
                NV
              </div>
            </div>
          </div>

          <main className="flex-1 p-6 sm:p-8 lg:p-10 max-w-7xl w-full mx-auto">
            {error && (
              <div
                role="alert"
                className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <AlertTriangle className="w-5 h-5 flex-shrink-0 text-amber-700" />
                  <span>{error}</span>
                </div>
                <button
                  onClick={() => setError(null)}
                  className="text-amber-700 hover:text-amber-950"
                  aria-label="Dismiss error"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {currentPage === 'dashboard' && (
              <DashboardPage
                history={history}
                onNewAnalysis={() => {
                  setJobId(null);
                  setJob(null);
                  setScanView('select');
                  handleNavigate('scan');
                }}
                onOpenHistory={() => handleNavigate('history')}
                onOpenReport={openReport}
              />
            )}

            {currentPage === 'scan' && (
              <>
                {scanView === 'select' && <UploadPage onStart={startJob} />}
                {scanView === 'processing' && job && (
                  <ProcessingPage
                    job={job}
                    onCancel={() => {
                      void resetScan();
                    }}
                  />
                )}
                {scanView === 'processing' && !job && (
                  <div className="nv-card p-8 text-sm text-[#5A6582]">
                    Starting the job and loading the model…
                  </div>
                )}
                {scanView === 'choice' && job && (
                  <ChoicePage
                    job={job}
                    onContinueToPredict={continueToPredict}
                    onDelete={resetScan}
                  />
                )}
                {scanView === 'results' && job?.prediction && (
                  <ResultsPage
                    job={job}
                    onNewScan={() => {
                      void resetScan();
                    }}
                    onDelete={() => {
                      void resetScan();
                    }}
                    onOpenModelCard={() => handleNavigate('model')}
                    onOpenReport={() => openReport(job.job_id)}
                    onStartXai={(method, quality) => {
                      void startXai(method, quality);
                    }}
                  />
                )}
              </>
            )}

            {currentPage === 'history' && (
              <HistoryPage
                history={history}
                onNewAnalysis={() => handleNavigate('scan')}
                onOpenReport={openReport}
                onOpenJob={openJob}
                onRemove={(id) => setHistory(removeHistoryItem(id))}
              />
            )}

            {currentPage === 'reports' && (
              <ReportPage
                record={activeReport}
                onBackToHistory={() => handleNavigate('history')}
                onNewAnalysis={() => handleNavigate('scan')}
              />
            )}

            {currentPage === 'settings' && (
              <SettingsPage
                health={health}
                historyCount={history.length}
                onClearHistory={() => setHistory(clearHistory())}
              />
            )}

            {currentPage === 'model' && <ModelCardPage />}
            {currentPage === 'about' && <AboutPage />}

            <footer className="mt-10 border-t border-[#E5E9F5] pt-4 text-[11px] text-[#5A6582] flex flex-wrap items-center justify-between gap-2">
              <span>NeuroVision AI v2.0 · research and decision-support only · not a diagnostic device</span>
              <span>Processed locally on this computer; auto-deleted after 1 hour.</span>
            </footer>
          </main>
        </div>
      </div>
    </MotionConfig>
  );
}

export default App;
