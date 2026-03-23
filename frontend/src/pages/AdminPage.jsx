/**
 * src/pages/AdminPage.jsx
 *
 * Admin panel for viewing sessions and exporting CSV.
 * Redirects to /assessment if the logged-in user is not an admin.
 */

import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { adminListSessions, adminGetSession, adminExportCsv } from '../services/api';

function safeLower(value) {
  return typeof value === 'string' ? value.toLowerCase() : '';
}

function safeUpper(value, fallback = '—') {
  return typeof value === 'string' && value.length > 0 ? value.toUpperCase() : fallback;
}

const STATUS_STYLES = {
  completed: 'bg-green-100 text-green-700',
  in_progress: 'bg-yellow-100 text-yellow-700',
  abandoned: 'bg-gray-100 text-gray-500',
};

export function AdminPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [sessions, setSessions] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [selectedSession, setSelectedSession] = useState(null);
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState(null);
  const [exportError, setExportError] = useState(null);

  useEffect(() => {
    if (user && user.role !== 'admin') {
      navigate('/assessment', { replace: true });
    }
  }, [user, navigate]);

  useEffect(() => {
    fetchSessions(pagination.page);
  }, [pagination.page]); // eslint-disable-line react-hooks/exhaustive-deps

  async function fetchSessions(page) {
    setLoadingList(true);
    setError(null);
    try {
      const data = await adminListSessions(page);
      setSessions(data.sessions || []);
      setPagination((prev) => ({ ...prev, ...data.pagination }));
    } catch (err) {
      setError(err.message || 'Failed to load sessions');
    } finally {
      setLoadingList(false);
    }
  }

  async function handleRowClick(sessionId) {
    setSelectedSession(sessionId);
    setSelectedDetail(null);
    setLoadingDetail(true);
    try {
      const data = await adminGetSession(sessionId);
      setSelectedDetail(data);
    } catch (err) {
      setSelectedDetail({ error: err.message });
    } finally {
      setLoadingDetail(false);
    }
  }

  async function handleExport() {
    setExportError(null);
    try {
      await adminExportCsv();
    } catch (err) {
      setExportError(err.message || 'Export failed');
    }
  }

  function changePage(delta) {
    const next = pagination.page + delta;
    if (next >= 1 && next <= pagination.totalPages) {
      setPagination((prev) => ({ ...prev, page: next }));
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">SAMTA Admin Panel</h1>
          <p className="text-xs text-gray-400 mt-0.5">Session management & export</p>
        </div>
        <div className="flex items-center gap-3">
          {exportError && (
            <p className="text-red-600 text-sm">{exportError}</p>
          )}
          <button
            onClick={handleExport}
            aria-label="Export CSV"
            className="bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors cursor-pointer border-none"
          >
            ↓ Export CSV
          </button>
        </div>
      </header>

      {/* Body */}
      <div className="flex gap-0 h-[calc(100vh-65px)]">
        {/* Sessions table */}
        <section className="flex-1 overflow-auto p-6" aria-label="Sessions list">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3 mb-4">
              {error}
            </div>
          )}

          {loadingList ? (
            <div className="flex items-center justify-center h-48 text-gray-400 text-sm">
              Loading sessions…
            </div>
          ) : (
            <>
              <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200">
                      <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">UID</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Language</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Status</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Score</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {sessions.map((s) => (
                      <tr
                        key={s.sessionId}
                        onClick={() => handleRowClick(s.sessionId)}
                        className={`cursor-pointer transition-colors ${
                          selectedSession === s.sessionId
                            ? 'bg-indigo-50 border-l-4 border-indigo-500'
                            : 'hover:bg-gray-50'
                        }`}
                      >
                        <td className="px-4 py-3 font-mono text-gray-700 font-medium">{s.uid}</td>
                        <td className="px-4 py-3 text-gray-600">{safeUpper(s.language)}</td>
                        <td className="px-4 py-3">
                          <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium ${STATUS_STYLES[safeLower(s.status)] || 'bg-gray-100 text-gray-500'}`}>
                            {s.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-gray-700">{s.totalScore ?? '—'}</td>
                        <td className="px-4 py-3 text-gray-500">
                          {s.startedAt ? new Date(s.startedAt).toLocaleDateString() : '—'}
                        </td>
                      </tr>
                    ))}
                    {sessions.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center text-gray-400 text-sm">
                          No sessions found
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="flex items-center justify-between mt-4">
                <button
                  onClick={() => changePage(-1)}
                  disabled={pagination.page <= 1}
                  className="px-3 py-1.5 text-sm border border-gray-200 rounded-lg bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  ← Prev
                </button>
                <span className="text-sm text-gray-500">
                  Page {pagination.page} of {pagination.totalPages}
                  <span className="text-gray-400 ml-1">({pagination.total} total)</span>
                </span>
                <button
                  onClick={() => changePage(1)}
                  disabled={pagination.page >= pagination.totalPages}
                  className="px-3 py-1.5 text-sm border border-gray-200 rounded-lg bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  Next →
                </button>
              </div>
            </>
          )}
        </section>

        {/* Session detail side panel */}
        {selectedSession && (
          <aside
            className="w-96 border-l border-gray-200 bg-white overflow-auto p-6"
            aria-label="Session detail"
          >
            {loadingDetail ? (
              <div className="flex items-center justify-center h-32 text-gray-400 text-sm">
                Loading detail…
              </div>
            ) : selectedDetail?.error ? (
              <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3">
                {selectedDetail.error}
              </div>
            ) : selectedDetail ? (
              <>
                <h2 className="text-base font-bold text-gray-900 mb-4">Session Detail</h2>

                <div className="bg-gray-50 rounded-xl p-4 mb-5 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-500">UID</span>
                    <span className="font-mono font-medium text-gray-800">{selectedDetail.session?.uid}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Language</span>
                    <span className="text-gray-800">{safeUpper(selectedDetail.session?.language)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Status</span>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_STYLES[safeLower(selectedDetail.session?.status)] || 'bg-gray-100 text-gray-500'}`}>
                      {selectedDetail.session?.status}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Total Score</span>
                    <span className="font-semibold text-gray-800">{selectedDetail.session?.totalScore ?? '—'}</span>
                  </div>
                </div>

                <h3 className="text-sm font-semibold text-gray-700 mb-3">Responses</h3>
                {selectedDetail.responses?.length ? (
                  <ul className="space-y-3 list-none p-0 m-0">
                    {selectedDetail.responses.map((r) => (
                      <li key={r.orderIndex} className="bg-gray-50 rounded-xl p-4 text-sm">
                        <p className="font-medium text-gray-800 mb-1 m-0">Q{r.orderIndex}: {r.questionTextEn}</p>
                        <p className="text-gray-500 italic mb-1.5 m-0">
                          &ldquo;{r.transcription || '—'}&rdquo;
                        </p>
                        <p className="text-xs text-gray-400 m-0">
                          Score: <span className="font-medium text-gray-600">{r.rawScore ?? '—'}</span>
                          {' · '}Type: <span className="font-medium text-gray-600">{r.turnType || '—'}</span>
                          {' · '}Retries: <span className="font-medium text-gray-600">{r.retryCount}</span>
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-gray-400 text-sm text-center py-4">No responses yet.</p>
                )}
              </>
            ) : null}
          </aside>
        )}
      </div>
    </div>
  );
}
