import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ChevronRight, Monitor, RefreshCw, X } from 'lucide-react';
import { MotionConfig } from 'framer-motion';
import Navbar from './components/Navbar';
import type { ConnectionState, NavPage } from './components/Navbar';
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
import { BrainLogoIcon } from './components/BrainIllustrations';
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

const PAGE_TITLES: Record<NavPage, string> = {
  home: 'Home',
  dashboard: 'Dashboard',
  scan: 'MRI Screening',
  history: 'Analysis History',
  reports: 'Analysis Report',
  model: 'Model Card',
  settings: 'Settings & Runtime',
  about: 'About & Methods',
};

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
  const [scanView, setScanView] = useState<ScanView>(initial.jobId ? 'processing' : 'select');
  const [jobId, setJobId] = useState<string | null>(initial.jobId);
  const [reportId, setReportId] = useState<string | null>(initial.reportId);
  const [job, setJob] = useState<JobStatus | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>('connecting');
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

  const fetchHealth = useCallback(() => {
    return metaApi
      .health()
      .then((data) => {
        setHealth(data);
        setConnectionState(data.status === 'ok' || data.model_loaded ? 'connected' : 'disconnected');
      })
      .catch(() => {
        setHealth(null);
        setConnectionState('disconnected');
      });
  }, []);

  const checkHealth = useCallback(() => {
    setConnectionState('connecting');
    void fetchHealth();
  }, [fetchHealth]);

  useEffect(() => {
    void fetchHealth();
  }, [fetchHealth]);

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
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    syncUrl(page, page === 'scan' ? jobId : null, page === 'reports' ? reportId : null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const startJob = async (draft: InspectResponse, alreadyPreprocessed: boolean | null) => {
    setError(null);
    const created = await jobsApi.createFromDraft(draft, alreadyPreprocessed);
    setJobId(created.job_id);
    setJob(null);
    setScanView('processing');
    setCurrentPage('scan');
    syncUrl('scan', created.job_id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openJob = (id: string) => {
    setJobId(id);
    setJob(null);
    setScanView('processing');
    setCurrentPage('scan');
    syncUrl('scan', id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (currentPage === 'home') {
    return (
      <MotionConfig reducedMotion="user">
        <HomePage
          onStart={() => handleNavigate('scan')}
          onStartUpload={startJob}
          onNavigate={handleNavigate}
          health={health}
          connectionState={connectionState}
          onRetryConnection={checkHealth}
        />
      </MotionConfig>
    );
  }

  const activeReport =
    history.find((item) => item.job_id === reportId) ?? history[0] ?? null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans antialiased">
        <Navbar
          currentPage={currentPage}
          onNavigate={handleNavigate}
          health={health}
          connectionState={connectionState}
          onRetryConnection={checkHealth}
          hasResult={Boolean(job?.prediction_ready)}
        />

        <div className="pt-16 flex-1 flex flex-col">
          {/* Mobile MRI inspection notice */}
          <div
            role="note"
            className="md:hidden bg-amber-50 border-b border-amber-200 px-4 py-2 text-[11px] text-amber-900 flex items-center gap-2"
          >
            <Monitor className="w-4 h-4 flex-shrink-0 text-amber-700" />
            <span>Best viewed on tablet or desktop (≥ 768 px) for MRI inspection.</span>
          </div>

          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
            {/* Breadcrumb bar matching GreenLens */}
            <nav
              aria-label="Breadcrumb"
              className="no-print text-xs sm:text-sm text-slate-500 mb-5 flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleNavigate('home')}
                  className="hover:text-blue-700 font-medium transition-colors"
                >
                  Home
                </button>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-slate-800 font-semibold">{PAGE_TITLES[currentPage]}</span>
              </div>
              <span className="hidden sm:inline text-xs text-slate-400">
                Local inference · Auto-deleted after 1 hour
              </span>
            </nav>

            {connectionState === 'disconnected' && (
              <div
                role="status"
                className="mb-5 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0 text-amber-700" />
                  <span>AI services are currently unavailable. Please try again later.</span>
                </div>
                <button
                  type="button"
                  onClick={checkHealth}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-amber-300 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100/70 active:scale-[0.97] transition"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Retry Connection
                </button>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mb-6 p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <AlertTriangle className="w-5 h-5 flex-shrink-0 text-amber-700" />
                  <span>{error}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setError(null)}
                  className="text-amber-700 hover:text-amber-950 p-1 rounded"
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
                {scanView === 'select' && (
                  <UploadPage
                    onStart={startJob}
                    connectionState={connectionState}
                    onRetryConnection={checkHealth}
                  />
                )}
                {scanView === 'processing' && job && (
                  <ProcessingPage
                    job={job}
                    onCancel={() => {
                      void resetScan();
                    }}
                  />
                )}
                {scanView === 'processing' && !job && (
                  <div className="card p-8 text-sm text-slate-600">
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
          </main>

          <footer className="no-print mt-auto py-6 bg-white border-t border-slate-200">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 nv-gradient-bg rounded-md flex items-center justify-center">
                  <BrainLogoIcon className="w-3.5 h-3.5 text-white" />
                </div>
                <span className="font-semibold text-slate-800">NeuroVision AI v2.0</span>
                <span>· Research &amp; decision-support only · Not a diagnostic device</span>
              </div>
              <span>Processed locally on this computer; auto-deleted after 1 hour.</span>
            </div>
          </footer>
        </div>
      </div>
    </MotionConfig>
  );
}

export default App;
