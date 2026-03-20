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

  // Redirect non-admin users
  useEffect(() => {
    if (user && user.role !== 'admin') {
      navigate('/assessment', { replace: true });
    }
  }, [user, navigate]);

  // Fetch sessions on mount and page change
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
    <div className="admin-page">
      <header className="admin-header">
        <h1>SAMTA Admin Panel</h1>
        <div className="admin-header-actions">
          <button className="btn-export" onClick={handleExport} aria-label="Export CSV">
            Export CSV
          </button>
        </div>
      </header>

      {exportError && <p className="admin-error">{exportError}</p>}

      <div className="admin-body">
        {/* Sessions table */}
        <section className="admin-sessions" aria-label="Sessions list">
          {error && <p className="admin-error">{error}</p>}
          {loadingList ? (
            <p className="admin-loading">Loading sessions…</p>
          ) : (
            <>
              <table className="sessions-table">
                <thead>
                  <tr>
                    <th>UID</th>
                    <th>Language</th>
                    <th>Status</th>
                    <th>Score</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((s) => (
                    <tr
                      key={s.sessionId}
                      className={selectedSession === s.sessionId ? 'row-selected' : ''}
                      onClick={() => handleRowClick(s.sessionId)}
                      style={{ cursor: 'pointer' }}
                    >
                      <td>{s.uid}</td>
                      <td>{s.language.toUpperCase()}</td>
                      <td>
                        <span className={`status-badge status-${s.status.toLowerCase()}`}>
                          {s.status}
                        </span>
                      </td>
                      <td>{s.totalScore ?? '—'}</td>
                      <td>{s.startedAt ? new Date(s.startedAt).toLocaleDateString() : '—'}</td>
                    </tr>
                  ))}
                  {sessions.length === 0 && (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', color: 'rgba(255,255,255,0.4)' }}>
                        No sessions found
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>

              {/* Pagination */}
              <div className="admin-pagination">
                <button
                  className="btn-page"
                  onClick={() => changePage(-1)}
                  disabled={pagination.page <= 1}
                >
                  ← Prev
                </button>
                <span>
                  Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
                </span>
                <button
                  className="btn-page"
                  onClick={() => changePage(1)}
                  disabled={pagination.page >= pagination.totalPages}
                >
                  Next →
                </button>
              </div>
            </>
          )}
        </section>

        {/* Session detail side panel */}
        {selectedSession && (
          <aside className="admin-detail" aria-label="Session detail">
            {loadingDetail ? (
              <p className="admin-loading">Loading detail…</p>
            ) : selectedDetail?.error ? (
              <p className="admin-error">{selectedDetail.error}</p>
            ) : selectedDetail ? (
              <>
                <h2 className="detail-heading">Session Detail</h2>
                <div className="detail-meta">
                  <p><strong>UID:</strong> {selectedDetail.session?.uid}</p>
                  <p><strong>Language:</strong> {selectedDetail.session?.language?.toUpperCase()}</p>
                  <p><strong>Status:</strong> {selectedDetail.session?.status}</p>
                  <p><strong>Total Score:</strong> {selectedDetail.session?.totalScore ?? '—'}</p>
                </div>

                <h3 className="detail-subheading">Responses</h3>
                {selectedDetail.responses?.length ? (
                  <ul className="detail-responses">
                    {selectedDetail.responses.map((r) => (
                      <li key={r.orderIndex} className="detail-response-item">
                        <p className="response-question">Q{r.orderIndex}: {r.questionTextEn}</p>
                        <p className="response-transcript">
                          <em>&ldquo;{r.transcription || '—'}&rdquo;</em>
                        </p>
                        <p className="response-meta">
                          Score: {r.rawScore ?? '—'} | Type: {r.turnType || '—'} | Retries: {r.retryCount}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p style={{ color: 'rgba(255,255,255,0.4)' }}>No responses yet.</p>
                )}
              </>
            ) : null}
          </aside>
        )}
      </div>
    </div>
  );
}
