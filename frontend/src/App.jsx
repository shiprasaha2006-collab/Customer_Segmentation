import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { api } from './api/client';
import Sidebar from './components/Sidebar';

import Dashboard from './pages/Dashboard';
import DatasetPage from './pages/DatasetPage';
import PreprocessingPage from './pages/PreprocessingPage';
import KMeansPage from './pages/KMeansPage';
import HierarchicalPage from './pages/HierarchicalPage';
import ComparisonPage from './pages/ComparisonPage';
import InsightsPage from './pages/InsightsPage';
import ReportsPage from './pages/ReportsPage';
import AboutPage from './pages/AboutPage';

export default function App() {
  const [activePage, setActivePage] = useState('dashboard');
  const [appState, setAppState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [online, setOnline] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const notify = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  }, []);

  const refreshState = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await api.getState();
      setAppState(data);
      setOnline(true);
      setError('');
    } catch (err) {
      setOnline(false);
      setError(err.message || 'Unable to connect to FastAPI backend on http://127.0.0.1:8000');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshState();
  }, [refreshState]);

  const pageProps = {
    appState,
    refreshState,
    onNavigate: setActivePage,
    notify,
  };

  const renderPage = () => {
    if (!appState) return null;
    switch (activePage) {
      case 'dashboard': return <Dashboard {...pageProps} />;
      case 'dataset': return <DatasetPage {...pageProps} />;
      case 'preprocessing': return <PreprocessingPage {...pageProps} />;
      case 'kmeans': return <KMeansPage {...pageProps} />;
      case 'hierarchical': return <HierarchicalPage {...pageProps} />;
      case 'comparison': return <ComparisonPage {...pageProps} />;
      case 'insights': return <InsightsPage {...pageProps} />;
      case 'reports': return <ReportsPage {...pageProps} />;
      case 'about': return <AboutPage />;
      default: return <Dashboard {...pageProps} />;
    }
  };

  return (
    <div className="min-h-screen bg-surface-950 text-slate-100">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        datasetName={appState?.active_dataset_name}
        online={online}
        rowCount={appState?.preprocessing?.clean_rows || appState?.diagnostics?.row_count || 0}
      />

      <main className="ml-64 min-h-screen p-6 lg:p-8">
        {loading && !appState ? (
          <div className="flex h-[75vh] flex-col items-center justify-center gap-3">
            <RefreshCw className="h-8 w-8 animate-spin text-sky-400" />
            <div className="text-sm font-medium text-slate-300">Initializing ML Engine &amp; SQLite Workspace...</div>
          </div>
        ) : error && !appState ? (
          <div className="mx-auto mt-20 max-w-lg glass-card p-6 text-center">
            <AlertCircle className="mx-auto h-10 w-10 text-rose-400" />
            <h2 className="mt-3 text-lg font-bold text-white">Backend Connection Unavailable</h2>
            <p className="mt-2 text-sm text-slate-400">{error}</p>
            <p className="mt-3 rounded-xl bg-surface-950 p-3 font-mono text-xs text-sky-300">
              python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
            </p>
            <button onClick={() => refreshState()} className="btn-primary mt-5">
              <RefreshCw className="h-4 w-4" /> Retry Connection
            </button>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={activePage}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="mx-auto max-w-[1440px]"
            >
              {renderPage()}
            </motion.div>
          </AnimatePresence>
        )}
      </main>

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-6 right-6 z-50 rounded-xl border border-emerald-500/40 bg-emerald-950/90 px-4 py-2.5 text-sm font-medium text-emerald-200 shadow-2xl backdrop-blur"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
