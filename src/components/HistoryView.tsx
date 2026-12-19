import { useMemo, useState } from 'react';
import { downloadTextFile, formatBriefExport } from '../lib/export';
import type { HistoryEntry } from '../types/brief';

interface HistoryViewProps {
  history: HistoryEntry[];
  currentId: string | null;
  onOpen: (entry: HistoryEntry) => void;
  onDuplicate: (entry: HistoryEntry) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
  onNotify: (msg: string) => void;
}

const formatWhen = (t?: number) =>
  t ? new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Unknown date';

export function HistoryView({
  history,
  currentId,
  onOpen,
  onDuplicate,
  onDelete,
  onClearAll,
  onNotify,
}: HistoryViewProps) {
  const [search, setSearch] = useState('');
  const [armedId, setArmedId] = useState<string | null>(null);
  const [armedAll, setArmedAll] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return history;
    return history.filter((e) => {
      const text = `${e.title || ''} ${e.input || ''} ${e.brief?.source || ''}`.toLowerCase();
      return text.includes(q);
    });
  }, [history, search]);

  return (
    <section id="v-history">
      <div className="pagehead">
        <div>
          <h1>History</h1>
          <p className="hint">Your analysed requests, synced to your server account across browsers. Newest first, up to 20.</p>
        </div>
        <div className="actions" style={{ margin: 0 }}>
          {history.length > 0 && (
            <>
              <input
                type="search"
                className="br-input"
                style={{ width: '210px', padding: '0.45rem 0.75rem', fontSize: '0.86rem' }}
                placeholder="Search history…"
                aria-label="Search history"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <button
                type="button"
                className="br-btn danger sm"
                onClick={() => {
                  if (!armedAll) {
                    setArmedAll(true);
                    setTimeout(() => setArmedAll(false), 3500);
                    return;
                  }
                  setArmedAll(false);
                  onClearAll();
                }}
              >
                {armedAll ? 'Confirm clear all' : 'Clear all history'}
              </button>
            </>
          )}
        </div>
      </div>

      <div className="stack">
        {filtered.length === 0 ? (
          <p className="hint">
            {history.length === 0
              ? 'No saved briefs yet. Analyse a request and it appears here.'
              : 'No history entries match your search.'}
          </p>
        ) : (
          filtered.map((entry) => {
            const items = entry.brief?.items || [];
            const count = (s: string) => items.filter((i) => i.status === s).length;
            const ni = (entry.imgs || []).length;
            const label = (entry.title || entry.brief?.source || entry.input || 'Untitled request').slice(0, 90);

            return (
              <div className="card hrow" key={entry.id}>
                <div>
                  <h2>{label}</h2>
                  <span className="sub">
                    {formatWhen(entry.ts)} — {count('confirmed')} confirmed, {count('unclear')} unclear, {count('missing')} missing
                    {ni > 0 ? `, ${ni} ${ni === 1 ? 'image' : 'images'}` : ''}
                    {entry.id === currentId ? ' (open now)' : ''}
                  </span>
                </div>
                <div className="actions" style={{ margin: 0 }}>
                  <button type="button" className="br-btn primary sm" onClick={() => onOpen(entry)}>
                    Open
                  </button>
                  <button type="button" className="br-btn ghost sm" onClick={() => onDuplicate(entry)}>
                    Duplicate
                  </button>
                  <button
                    type="button"
                    className="br-btn ghost sm"
                    onClick={() => {
                      downloadTextFile(
                        `brief-${entry.id}.md`,
                        formatBriefExport(entry.brief, entry.imgs || [], true),
                        'text/markdown;charset=utf-8'
                      );
                      onNotify('Markdown exported.');
                    }}
                  >
                    Export .md
                  </button>
                  <button
                    type="button"
                    className="br-btn danger sm"
                    onClick={() => {
                      if (armedId !== entry.id) {
                        setArmedId(entry.id);
                        setTimeout(() => setArmedId((prev) => (prev === entry.id ? null : prev)), 3500);
                        return;
                      }
                      setArmedId(null);
                      onDelete(entry.id);
                    }}
                  >
                    {armedId === entry.id ? 'Confirm' : 'Delete'}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
