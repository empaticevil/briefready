import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { copyToClipboard, formatBriefExport } from '../lib/export';
import { Icon } from './Icons';
import type { ShareRecord } from '../types/brief';

interface SharedBriefViewProps {
  shareId: string;
  onGoApp: () => void;
}

export function SharedBriefView({ shareId, onGoApp }: SharedBriefViewProps) {
  const [data, setData] = useState<ShareRecord | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    api.getPublicShare(shareId).then((res) => {
      if (!alive) return;
      if (!res.ok) {
        setError(res.data.message || 'This shared brief link is invalid or has expired.');
        return;
      }
      setData(res.data);
    });
    return () => {
      alive = false;
    };
  }, [shareId]);

  return (
    <div className="br-shared">
      <div className="pagehead">
        <div>
          <div className="brand" style={{ marginBottom: '0.6rem' }}>
            <Icon id="i-logo" />
            <span className="wm">
              BRIEF<b>READY</b>
            </span>
          </div>
          <h1>{data?.title || 'Shared brief'}</h1>
          <p className="hint">
            {data
              ? `Read-only snapshot shared ${new Date(data.created).toLocaleDateString(undefined, { dateStyle: 'medium' })}.`
              : error || 'Loading shared brief…'}
          </p>
        </div>
        <div className="actions" style={{ margin: 0 }}>
          {data && (
            <button
              type="button"
              className="br-btn ghost sm"
              onClick={async () => {
                const ok = await copyToClipboard(formatBriefExport(data.brief, [], false));
                if (ok) {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }
              }}
            >
              {copied ? 'Copied!' : 'Copy brief'}
            </button>
          )}
          <button type="button" className="br-btn primary sm" onClick={onGoApp}>
            Open BriefReady
          </button>
        </div>
      </div>

      {error && <div className="msg error">{error}</div>}

      {data && (
        <div className="stack">
          <section className="card">
            <h2>Original request</h2>
            <p className="orig open" style={{ marginTop: '0.5rem' }}>{data.brief.source}</p>
          </section>

          <div className="g3">
            {(['confirmed', 'unclear', 'missing'] as const).map((status) => {
              const items = data.brief.items.filter((i) => i.status === status);
              return (
                <section className="card" key={status}>
                  <div className="ch">
                    <h2>{status === 'confirmed' ? 'Confirmed' : status === 'unclear' ? 'Unclear' : 'Missing'}</h2>
                    <span className="pill">{items.length}</span>
                  </div>
                  <div className="list">
                    {items.length === 0 ? (
                      <p className="hint">None.</p>
                    ) : (
                      items.map((it) => (
                        <div className={`item ${it.status}`} key={it.id}>
                          <div className="body">
                            <span className="text">{it.text}</span>
                            {it.quote && <span className="quote">{it.quote}</span>}
                            {it.reason && <span className="sub">{it.reason}</span>}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              );
            })}
          </div>

          <div className="g2">
            <section className="card">
              <div className="ch">
                <h2>Deliverables checklist</h2>
              </div>
              <div className="list">
                {data.brief.checklist.map((c, idx) => (
                  <div className="item" key={`${c.ref}-${idx}`}>
                    <span className={`badge-tag ${c.done ? 'confirmed' : ''}`}>{c.done ? 'Done' : 'Open'}</span>
                    <div className="body">
                      <span className={`text${c.done ? ' done' : ''}`}>{c.text}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
            <section className="card">
              <div className="ch">
                <h2>Client questions</h2>
              </div>
              <div className="list">
                {data.brief.questions.map((q, idx) => (
                  <div className="item" key={`${q.resolves}-${idx}`}>
                    <span className={`badge-tag ${q.priority.toLowerCase()}`}>{q.priority}</span>
                    <div className="body">
                      <span className="text">{q.text}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
