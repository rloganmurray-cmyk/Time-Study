import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, FileText, Play, Square, Trash2, X, Menu as MenuIcon, Pencil, Save, Ban } from 'lucide-react';

const STORAGE_KEYS = {
  entries: 'refillTimeStudyEntries',
  currentEntry: 'refillTimeStudyCurrentEntry',
  observerName: 'refillTimeStudyObserverName',
  teamMemberName: 'refillTimeStudyTeamMemberName'
};

const OUTCOMES = ['Refill Scheduled', 'Unable to Complete', 'Patient Deferred Refill', 'No Answer'];
const COMPLEXITY_OPTIONS = [
  { key: 'operational', label: 'Operational', helper: 'RTS, PA needed, benefit change, claim reject' },
  { key: 'medAccess', label: 'Med access', helper: 'affordability, financial assistance' },
  { key: 'clinicalReview', label: 'Clinical review', helper: 'escalation to clinical pharmacist' },
  { key: 'other', label: 'Other', helper: 'add additional notes below if needed' }
];

const createBlankEntry = () => ({
  id: Date.now(),
  start: new Date().toISOString(),
  end: '',
  observerName: '',
  teamMemberName: '',
  direction: '',
  outcome: '',
  operational: 'N',
  medAccess: 'N',
  clinicalReview: 'N',
  other: 'N',
  notes: ''
});

const csvEscape = (val) => `"${String(val ?? '').replaceAll('"', '""')}"`;

const getDurationMinutes = (entry) => {
  if (!entry?.start || !entry?.end) return 0;
  return (new Date(entry.end).getTime() - new Date(entry.start).getTime()) / 60000;
};

const getComplexity = (entry) => {
  const count = [entry.operational === 'Y', entry.medAccess === 'Y', entry.clinicalReview === 'Y', entry.other === 'Y'].filter(Boolean).length;
  if (count === 0) return 'Simple';
  if (count === 1) return 'Moderate';
  return 'Complex';
};

const formatDateTime = (value) => (value ? new Date(value).toLocaleString() : '-');
const formatDuration = (minutes) => `${minutes.toFixed(2)} min`;

export default function App() {
  const [entries, setEntries] = useState(() => JSON.parse(localStorage.getItem(STORAGE_KEYS.entries) || '[]'));
  const [currentEntry, setCurrentEntry] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.currentEntry);
    return saved ? JSON.parse(saved) : null;
  });
  const [observerName, setObserverName] = useState(() => localStorage.getItem(STORAGE_KEYS.observerName) || '');
  const [teamMemberName, setTeamMemberName] = useState(() => localStorage.getItem(STORAGE_KEYS.teamMemberName) || '');
  const [showQuickStart, setShowQuickStart] = useState(false);
  const [showNameFields, setShowNameFields] = useState(true);
  const [showMenu, setShowMenu] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [editingIndex, setEditingIndex] = useState(null);
  const [editingEntry, setEditingEntry] = useState(null);
  const [deleteConfirmIndex, setDeleteConfirmIndex] = useState(null);

  const menuRef = useRef(null);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.entries, JSON.stringify(entries));
  }, [entries]);

  useEffect(() => {
    if (currentEntry) {
      localStorage.setItem(STORAGE_KEYS.currentEntry, JSON.stringify(currentEntry));
    } else {
      localStorage.removeItem(STORAGE_KEYS.currentEntry);
    }
  }, [currentEntry]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.observerName, observerName);
  }, [observerName]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.teamMemberName, teamMemberName);
  }, [teamMemberName]);

  useEffect(() => {
    if (!currentEntry?.start) {
      setElapsedTime(0);
      return;
    }
    const update = () => {
      const seconds = Math.max(0, Math.floor((Date.now() - new Date(currentEntry.start).getTime()) / 1000));
      setElapsedTime(seconds);
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [currentEntry?.start]);

  useEffect(() => {
    const handleOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setShowMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const analytics = useMemo(() => {
    const total = entries.length;
    const avg = total ? entries.reduce((sum, e) => sum + getDurationMinutes(e), 0) / total : 0;
    return { total, avg };
  }, [entries]);

  const startCall = () => {
    if (currentEntry) return;
    const entry = createBlankEntry();
    entry.observerName = observerName;
    entry.teamMemberName = teamMemberName;
    setCurrentEntry(entry);
  };

  const endCall = () => {
    if (!currentEntry) return;
    const finished = {
      ...currentEntry,
      end: new Date().toISOString(),
      observerName,
      teamMemberName
    };
    setEntries((prev) => [finished, ...prev]);
    setCurrentEntry(null);
    setDeleteConfirmIndex(null);
  };

  const updateCurrent = (patch) => {
    setCurrentEntry((prev) => (prev ? { ...prev, ...patch, observerName, teamMemberName } : prev));
  };

  const toggleComplexity = (key) => {
    if (!currentEntry) return;
    updateCurrent({ [key]: currentEntry[key] === 'Y' ? 'N' : 'Y' });
  };

  const exportCSV = () => {
    const headers = ['Observer Name', 'Team Member Name', 'Start (full datetime)', 'End (full datetime)', 'Duration (mins)', 'Date', 'Direction', 'Outcome', 'Operational', 'Med Access', 'Clinical Review', 'Other', 'Notes', 'Complexity'];
    const lines = entries.map((e) => {
      const duration = getDurationMinutes(e).toFixed(2);
      const dateOnly = e.start ? e.start.slice(0, 10) : '';
      return [
        e.observerName,
        e.teamMemberName,
        e.start,
        e.end,
        duration,
        dateOnly,
        e.direction,
        e.outcome,
        e.operational,
        e.medAccess,
        e.clinicalReview,
        e.other,
        e.notes,
        getComplexity(e)
      ]
        .map(csvEscape)
        .join(',');
    });

    const csv = [headers.map(csvEscape).join(','), ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `refill-time-study-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setShowMenu(false);
  };

  const clearAllData = () => {
    setEntries([]);
    setCurrentEntry(null);
    setObserverName('');
    setTeamMemberName('');
    setEditingIndex(null);
    setEditingEntry(null);
    setDeleteConfirmIndex(null);
    Object.values(STORAGE_KEYS).forEach((key) => localStorage.removeItem(key));
    setShowClearConfirm(false);
    setShowMenu(false);
  };

  const startEdit = (index) => {
    setEditingIndex(index);
    setEditingEntry({ ...entries[index] });
  };

  const saveEdit = () => {
    if (editingIndex == null || !editingEntry) return;
    setEntries((prev) => prev.map((entry, index) => (index === editingIndex ? editingEntry : entry)));
    setEditingIndex(null);
    setEditingEntry(null);
  };

  const cancelEdit = () => {
    setEditingIndex(null);
    setEditingEntry(null);
  };

  const updateEditing = (patch) => setEditingEntry((prev) => ({ ...prev, ...patch }));

  const formatElapsed = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  return (
    <div className="app-shell">
      <header className="header-row mb-4">
        <h1>Refill Call Time Study Tool</h1>
        <div className="menu-wrap" ref={menuRef}>
          <button className="menu-button" onClick={() => setShowMenu((s) => !s)}>
            <MenuIcon size={16} /> ⋮ Menu
          </button>
          {showMenu && (
            <div className="menu-dropdown">
              <button onClick={() => { setShowQuickStart((s) => !s); setShowMenu(false); }}><FileText size={15} /> Quick Start Guide</button>
              <button onClick={exportCSV} disabled={!entries.length}><Download size={15} /> Export CSV</button>
              <button onClick={() => { setShowClearConfirm(true); setShowMenu(false); }}><Trash2 size={15} /> Clear All Data</button>
            </div>
          )}
        </div>
      </header>

      {showQuickStart && (
        <section className="card mb-4">
          <div className="section-header"><h2>Quick Start Guide</h2><button className="icon-button" onClick={() => setShowQuickStart(false)}><X size={16} /></button></div>
          <ol>
            <li>Enter <strong>Observer Name</strong> and <strong>Team Member Name</strong></li>
            <li>Click <strong>Start</strong> when call begins</li>
            <li>Fill in <strong>Direction</strong>, <strong>Outcome</strong>, and <strong>Complexity Factors</strong></li>
            <li>Click <strong>End</strong> when call completes</li>
            <li>Use <strong>Export CSV</strong> to download data</li>
          </ol>
        </section>
      )}

      <section className="card mb-4">
        <h2>Main Controls</h2>
        <div className="button-row mb-3">
          <button className="btn-start" onClick={startCall} disabled={!!currentEntry}><Play size={16} /> Start</button>
          <button className="btn-end" onClick={endCall} disabled={!currentEntry}><Square size={16} /> End</button>
        </div>

        <div className="collapse-row" onClick={() => setShowNameFields((s) => !s)}>
          <strong>
            Observer & Team Member {(!showNameFields && `(${observerName || '—'} / ${teamMemberName || '—'})`)}
          </strong>
          <span>{showNameFields ? 'Hide' : 'Show'}</span>
        </div>
        {showNameFields && (
          <div className="name-grid">
            <label>Observer Name<input value={observerName} onChange={(e) => setObserverName(e.target.value)} /></label>
            <label>Team Member Name<input value={teamMemberName} onChange={(e) => setTeamMemberName(e.target.value)} /></label>
          </div>
        )}
      </section>

      {currentEntry && (
        <>
          <section className="active-call mb-4">
            <h2>Active Call</h2>
            <p>Elapsed Time: <strong>{formatElapsed(elapsedTime)}</strong></p>
          </section>

          <section className="card mb-4">
            <h2>Current Call Details</h2>

            <div className="mb-3">
              <label className="label">Direction</label>
              <div className="toggle-row">
                {['Inbound', 'Outbound'].map((dir) => (
                  <button key={dir} className={currentEntry.direction === dir ? 'toggle selected-dir' : 'toggle'} onClick={() => updateCurrent({ direction: dir })}>{dir}</button>
                ))}
              </div>
            </div>

            <div className="mb-3">
              <label className="label">Outcome</label>
              <div className="outcome-col">
                {OUTCOMES.map((outcome) => (
                  <button key={outcome} className={currentEntry.outcome === outcome ? 'outcome selected-outcome' : 'outcome'} onClick={() => updateCurrent({ outcome })}>{outcome}</button>
                ))}
              </div>
            </div>

            <div className="mb-3">
              <label className="label">Complexity Factors (check all that apply)</label>
              <div className="complexity-grid">
                {COMPLEXITY_OPTIONS.map((opt) => (
                  <label key={opt.key} className="complexity-item">
                    <div>
                      <input type="checkbox" checked={currentEntry[opt.key] === 'Y'} onChange={() => toggleComplexity(opt.key)} /> {opt.label}
                    </div>
                    <div className="helper-text">{opt.helper}</div>
                  </label>
                ))}
              </div>
            </div>

            <div className="mb-3">
              <label className="label">Notes</label>
              <input placeholder="Optional notes..." value={currentEntry.notes} onChange={(e) => updateCurrent({ notes: e.target.value })} />
            </div>
          </section>
        </>
      )}

      <section className="analytics mb-4">
        <div className="metric gradient">
          <span>Total Calls Observed</span>
          <strong>{analytics.total}</strong>
        </div>
        <div className="metric light">
          <span>Avg Duration</span>
          <strong>{analytics.avg.toFixed(2)} min</strong>
        </div>
      </section>

      <section className="card table-card">
        <h2>Completed Calls</h2>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>START</th><th>END</th><th>DURATION</th><th>DIRECTION</th><th>OUTCOME</th><th>OPS</th><th>ACCESS</th><th>CLIN</th><th>OTHER</th><th>COMPLEXITY</th><th>NOTES</th><th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry, index) => {
                const isEditing = editingIndex === index;
                const target = isEditing ? editingEntry : entry;
                return (
                  <tr key={entry.id}>
                    <td>{formatDateTime(target.start)}</td>
                    <td>{formatDateTime(target.end)}</td>
                    <td>{formatDuration(getDurationMinutes(target))}</td>
                    <td>{isEditing ? <select value={target.direction} onChange={(e) => updateEditing({ direction: e.target.value })}><option value="">Select</option><option>Inbound</option><option>Outbound</option></select> : target.direction}</td>
                    <td>{isEditing ? <select value={target.outcome} onChange={(e) => updateEditing({ outcome: e.target.value })}><option value="">Select</option>{OUTCOMES.map((o) => <option key={o}>{o}</option>)}</select> : target.outcome}</td>
                    {COMPLEXITY_OPTIONS.map((opt) => (
                      <td key={opt.key}>{isEditing ? <select value={target[opt.key]} onChange={(e) => updateEditing({ [opt.key]: e.target.value })}><option value="Y">Y</option><option value="N">N</option></select> : target[opt.key]}</td>
                    ))}
                    <td>{getComplexity(target)}</td>
                    <td>{isEditing ? <input value={target.notes} onChange={(e) => updateEditing({ notes: e.target.value })} /> : target.notes}</td>
                    <td>
                      {isEditing ? (
                        <div className="action-row">
                          <button className="tiny" onClick={saveEdit}><Save size={14} /></button>
                          <button className="tiny" onClick={cancelEdit}><Ban size={14} /></button>
                        </div>
                      ) : (
                        <div className="action-row">
                          <button className="tiny" onClick={() => startEdit(index)}><Pencil size={14} /></button>
                          {deleteConfirmIndex === index ? (
                            <button className="tiny danger" onClick={() => { setEntries((p) => p.filter((_, i) => i !== index)); setDeleteConfirmIndex(null); }}>Confirm</button>
                          ) : (
                            <button className="tiny" onClick={() => setDeleteConfirmIndex(index)}>Delete</button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {showClearConfirm && (
        <div className="modal-overlay">
          <div className="modal">
            <h3>Clear All Data?</h3>
            <p>Are you sure you want to clear all data? This cannot be undone. Make sure you have exported your data first!</p>
            <div className="button-row">
              <button className="btn-neutral" onClick={() => setShowClearConfirm(false)}>Cancel</button>
              <button className="btn-navy" onClick={clearAllData}>Clear All Data</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
