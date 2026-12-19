import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { Icon } from './Icons';
import {
  addItem,
  changeItemStatus,
  moveChecklistStep,
  moveItemStep,
  moveQuestionStep,
  removeItem,
  reorderWithinStatus,
  updateItemPriority,
  updateItemReason,
  updateItemText,
} from '../lib/briefOps';
import { copyToClipboard, downloadTextFile, formatBriefExport } from '../lib/export';
import { api } from '../lib/api';
import type { AnalysisItem, AttachedImage, BriefData, ItemStatus, Priority } from '../types/brief';

interface ReviewWorkspaceProps {
  brief: BriefData;
  imgs: AttachedImage[];
  syncLabel: string;
  onChangeBrief: (next: BriefData) => void;
  onRemoveImage: (img: AttachedImage) => void;
  onPreviewImage: (src: string) => void;
  onEditRequest: () => void;
  onClearDraft: () => void;
  onNotify: (msg: string) => void;
}

const PRIORITY_TONE: Record<Priority, string> = {
  P1: 'p1',
  P2: 'p2',
  P3: 'p3',
};

function AutoTextarea({
  value,
  onChange,
  placeholder,
  ariaLabel,
  className = 'item-textarea',
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  ariaLabel: string;
  className?: string;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return (
    <textarea
      ref={ref}
      rows={1}
      className={className}
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export function ReviewWorkspace({
  brief,
  imgs,
  syncLabel,
  onChangeBrief,
  onRemoveImage,
  onPreviewImage,
  onEditRequest,
  onClearDraft,
  onNotify,
}: ReviewWorkspaceProps) {
  const [origOpen, setOrigOpen] = useState(false);
  const [showAllMissing, setShowAllMissing] = useState(false);
  const [showCoverage, setShowCoverage] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | ItemStatus>('all');
  const [search, setSearch] = useState('');
  const [clearArmed, setClearArmed] = useState(false);
  const [newTaskText, setNewTaskText] = useState('');
  const [newQuestionText, setNewQuestionText] = useState('');
  const [dragInfo, setDragInfo] = useState<{ status: ItemStatus; id: string } | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  // Share modal state
  const [shareOpen, setShareOpen] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareUrl, setShareUrl] = useState('');
  const [shareId, setShareId] = useState('');

  const qNorm = search.trim().toLowerCase();

  const matchesSearch = (text: string, sub?: string) => {
    if (!qNorm) return true;
    return text.toLowerCase().includes(qNorm) || (sub ? sub.toLowerCase().includes(qNorm) : false);
  };

  const confirmedAll = useMemo(() => brief.items.filter((i) => i.status === 'confirmed'), [brief.items]);
  const unclearAll = useMemo(() => brief.items.filter((i) => i.status === 'unclear'), [brief.items]);
  const missingAll = useMemo(() => brief.items.filter((i) => i.status === 'missing'), [brief.items]);

  const confirmed = useMemo(
    () => confirmedAll.filter((i) => matchesSearch(i.text, `${i.quote || ''} ${i.reason || ''}`)),
    [confirmedAll, qNorm]
  );
  const unclear = useMemo(
    () => unclearAll.filter((i) => matchesSearch(i.text, `${i.quote || ''} ${i.reason || ''}`)),
    [unclearAll, qNorm]
  );
  const missing = useMemo(
    () => missingAll.filter((i) => matchesSearch(i.text, `${i.quote || ''} ${i.reason || ''}`)),
    [missingAll, qNorm]
  );

  const visibleMissing = showAllMissing || qNorm ? missing : missing.slice(0, 4);

  const doneCount = brief.checklist.filter((c) => c.done).length;
  const pct = brief.checklist.length ? Math.round((doneCount / brief.checklist.length) * 100) : 0;

  const coverageStats = useMemo(() => {
    const cov = brief.coverage || [];
    return {
      covered: cov.filter((c) => c.state === 'covered').length,
      partial: cov.filter((c) => c.state === 'partial').length,
      missing: cov.filter((c) => c.state === 'missing').length,
      total: cov.length,
    };
  }, [brief.coverage]);

  const handleCopy = async (text: string, label: string) => {
    const ok = await copyToClipboard(text);
    onNotify(ok ? `${label} copied.` : 'Clipboard blocked. Download or select text manually.');
  };

  const handleDownload = (ext: 'md' | 'txt' | 'json') => {
    const slug = (brief.source || 'brief')
      .slice(0, 32)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'briefready';
    if (ext === 'json') {
      downloadTextFile(`${slug}.json`, JSON.stringify({ brief, attachments: imgs.map((i) => i.name) }, null, 2), 'application/json;charset=utf-8');
      onNotify('JSON backup downloaded.');
      return;
    }
    const content = formatBriefExport(brief, imgs, ext === 'md');
    downloadTextFile(`${slug}.${ext}`, content, ext === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8');
    onNotify(`${ext.toUpperCase()} brief downloaded.`);
  };

  const handleShare = async () => {
    setShareOpen(true);
    setShareBusy(true);
    setShareUrl('');
    setShareId('');
    try {
      const title = (brief.source || 'BriefReady draft brief').trim().slice(0, 80);
      const res = await api.createShare(title, brief, imgs.length);
      if (!res.ok) {
        onNotify(res.data.message || 'Could not create share link.');
        return;
      }
      const url = `${window.location.origin}/?share=${encodeURIComponent(res.data.id)}`;
      setShareUrl(url);
      setShareId(res.data.id);
    } catch {
      onNotify('Could not reach server to create share link.');
    } finally {
      setShareBusy(false);
    }
  };

  const handleRevokeShare = async () => {
    if (!shareId) return;
    const res = await api.deleteShare(shareId);
    if (res.ok) {
      setShareUrl('');
      setShareId('');
      setShareOpen(false);
      onNotify('Share link revoked.');
    }
  };

  const handleDragStart = (e: DragEvent<HTMLDivElement>, status: ItemStatus, id: string) => {
    setDragInfo({ status, id });
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', JSON.stringify({ status, id }));
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>, status: ItemStatus, targetId: string) => {
    e.preventDefault();
    setDragOverId(null);
    let source = dragInfo;
    if (!source) {
      try {
        source = JSON.parse(e.dataTransfer.getData('text/plain'));
      } catch {
        source = null;
      }
    }
    setDragInfo(null);
    if (!source || source.status !== status || source.id === targetId) return;
    onChangeBrief(reorderWithinStatus(brief, status, source.id, targetId));
  };

  const handleAddChecklistTask = () => {
    const t = newTaskText.trim();
    if (!t) return;
    onChangeBrief({
      ...brief,
      checklist: [...brief.checklist, { id: `manual-${Date.now()}`, text: t, ref: 'MANUAL', done: false }],
    });
    setNewTaskText('');
  };

  const handleAddQuestion = () => {
    const t = newQuestionText.trim();
    if (!t) return;
    onChangeBrief({
      ...brief,
      questions: [...brief.questions, { id: `q-u-${Date.now()}`, priority: 'P2', text: t, resolves: 'Custom' }],
    });
    setNewQuestionText('');
  };

  const renderColumn = (
    status: ItemStatus,
    title: string,
    iconId: string,
    list: AnalysisItem[],
    fullCount: number
  ) => {
    const showMissingLimit = status === 'missing' && list.length > 4 && !qNorm;
    const displayList = status === 'missing' ? visibleMissing : list;

    return (
      <section className="card" data-testid={`col-${status}`}>
        <div className="ch">
          <Icon id={iconId} />
          <h2>{title}</h2>
          <span className="pill">{fullCount} {fullCount === 1 ? 'item' : 'items'}</span>
        </div>

        <div className="list">
          {displayList.length === 0 ? (
            <p className="hint" style={{ margin: '0.25rem 0' }}>
              {qNorm ? 'No matching items.' : 'None found.'}
            </p>
          ) : (
            displayList.map((it, idx) => (
              <div
                key={it.id}
                className={`item item-card ${it.status}${dragInfo?.id === it.id ? ' dragging' : ''}${dragOverId === it.id ? ' drag-over' : ''}`}
                draggable
                data-testid={`item-${it.id}`}
                onDragStart={(e) => handleDragStart(e, status, it.id)}
                onDragEnd={() => {
                  setDragInfo(null);
                  setDragOverId(null);
                }}
                onDragOver={(e) => {
                  if (dragInfo?.status === status) {
                    e.preventDefault();
                    setDragOverId(it.id);
                  }
                }}
                onDragLeave={() => setDragOverId((prev) => (prev === it.id ? null : prev))}
                onDrop={(e) => handleDrop(e, status, it.id)}
              >
                <div className="item-head">
                  <div className="item-badges">
                    <span className={`badge-tag ${it.status}`}>
                      {it.status.charAt(0).toUpperCase() + it.status.slice(1)}
                    </span>
                    {it.quoteVerified && (
                      <span className="badge-tag" style={{ fontSize: '0.67rem' }}>
                        Verified quote
                      </span>
                    )}
                  </div>
                  <div className="item-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Move ${it.id} up`}
                      title="Move up"
                      disabled={idx === 0}
                      onClick={() => onChangeBrief(moveItemStep(brief, it.id, -1))}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Move ${it.id} down`}
                      title="Move down"
                      disabled={idx >= list.length - 1}
                      onClick={() => onChangeBrief(moveItemStep(brief, it.id, 1))}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="icon-btn del"
                      aria-label={`Delete ${it.id}`}
                      title="Delete item"
                      onClick={() => onChangeBrief(removeItem(brief, it.id))}
                    >
                      ×
                    </button>
                  </div>
                </div>
                <div className="body">
                  <AutoTextarea
                    ariaLabel={`Edit ${it.id}`}
                    value={it.text}
                    onChange={(val) => onChangeBrief(updateItemText(brief, it.id, val))}
                  />
                  {it.quote && (
                    <span className="quote" title={it.quoteVerified ? `Verified exact quote (chars ${it.quoteStart}–${it.quoteEnd})` : 'Source quote'}>
                      {it.quote}
                    </span>
                  )}
                  <AutoTextarea
                    className="item-textarea sub"
                    ariaLabel={`Edit note for ${it.id}`}
                    placeholder="Add note or reason…"
                    value={it.reason || ''}
                    onChange={(val) => onChangeBrief(updateItemReason(brief, it.id, val))}
                  />
                  <div className="item-controls">
                    <select
                      className="mini-select"
                      aria-label={`Change status of ${it.id}`}
                      value={it.status}
                      onChange={(e) => onChangeBrief(changeItemStatus(brief, it.id, e.target.value as ItemStatus))}
                    >
                      <option value="confirmed">Confirmed</option>
                      <option value="unclear">Unclear</option>
                      <option value="missing">Missing</option>
                    </select>
                    {(it.status === 'missing' || it.status === 'unclear') && (
                      <select
                        className="mini-select"
                        aria-label={`Change priority of ${it.id}`}
                        value={it.priority || 'P2'}
                        onChange={(e) => onChangeBrief(updateItemPriority(brief, it.id, e.target.value as Priority))}
                      >
                        <option value="P1">P1</option>
                        <option value="P2">P2</option>
                        <option value="P3">P3</option>
                      </select>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="actions" style={{ marginTop: '0.85rem' }}>
          {showMissingLimit && (
            <button type="button" className="link" onClick={() => setShowAllMissing((v) => !v)}>
              {showAllMissing ? 'Show less' : `Show ${list.length - 4} more`}
            </button>
          )}
          <button
            type="button"
            className="link"
            onClick={() => {
              const { brief: next } = addItem(brief, status);
              onChangeBrief(next);
              onNotify('Item added. Edit inline or reorder anytime.');
            }}
          >
            + Add item
          </button>
        </div>
      </section>
    );
  };

  return (
    <div id="results">
      <div className="pagehead">
        <div>
          <h1>Review analysis</h1>
          <p className="hint">
            Verified exact quotes, 14-category checks, inline editing, drag-and-drop ordering, and synchronized checklists. ({syncLabel})
          </p>
        </div>
        <div className="actions" style={{ margin: 0 }}>
          <button type="button" className="br-btn ghost" onClick={onEditRequest}>
            <Icon id="i-back" />
            Edit request
          </button>
          <button type="button" className="br-btn ghost" onClick={handleShare}>
            Share link
          </button>
          <button type="button" className="br-btn primary" onClick={() => handleCopy(formatBriefExport(brief, imgs, false), 'Brief')}>
            <Icon id="i-copy" />
            Copy brief
          </button>
        </div>
      </div>

      <div className="stack">
        {/* Original Request */}
        <section className="card">
          <div className="origrow">
            <Icon id="i-doc" />
            <div style={{ flex: 1, minWidth: 0 }}>
              <h2 style={{ marginBottom: '0.3rem' }}>Original request</h2>
              <p className={`orig${origOpen ? ' open' : ''}`}>{brief.source}</p>
            </div>
            <button type="button" className="br-btn ghost sm" onClick={() => setOrigOpen((v) => !v)}>
              {origOpen ? 'Show less' : 'View full text'}
            </button>
          </div>
        </section>

        {/* Attachments */}
        {imgs.length > 0 && (
          <section className="card">
            <div className="ch">
              <Icon id="i-img" />
              <h2>Attachments</h2>
              <span className="pill">
                {imgs.length} {imgs.length === 1 ? 'image' : 'images'}
              </span>
            </div>
            <div className="thumbs">
              {imgs.map((img, i) => (
                <div className="thumb" key={`${img.name}-${i}`}>
                  <img src={img.data} alt={img.name} onClick={() => onPreviewImage(img.data)} />
                  <button
                    type="button"
                    aria-label={`Remove ${img.name}`}
                    onClick={() => onRemoveImage(img)}
                  >
                    ×
                  </button>
                  <span>{img.name}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Filter & 14-Category Coverage Toolbar */}
        <section className="card" style={{ padding: '0.9rem 1.2rem' }}>
          <div className="filter-bar">
            <div className="filter-tabs" role="tablist" aria-label="Filter analysis columns">
              {(['all', 'confirmed', 'unclear', 'missing'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === f}
                  className={`br-btn xs ${statusFilter === f ? 'primary' : 'ghost'}`}
                  onClick={() => setStatusFilter(f)}
                >
                  {f === 'all'
                    ? `All (${brief.items.length})`
                    : f === 'confirmed'
                      ? `Confirmed (${confirmedAll.length})`
                      : f === 'unclear'
                        ? `Unclear (${unclearAll.length})`
                        : `Missing (${missingAll.length})`}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                type="search"
                className="br-input"
                style={{ width: '210px', padding: '0.36rem 0.7rem', fontSize: '0.84rem' }}
                placeholder="Search items or quotes…"
                aria-label="Search review items"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {coverageStats.total > 0 && (
                <button
                  type="button"
                  className="br-btn ghost xs"
                  onClick={() => setShowCoverage((v) => !v)}
                >
                  {showCoverage ? 'Hide' : 'Show'} 14 categories ({coverageStats.covered} covered · {coverageStats.partial} partial · {coverageStats.missing} missing)
                </button>
              )}
            </div>
          </div>

          {showCoverage && brief.coverage && (
            <div className="cov-grid" style={{ marginTop: '0.9rem' }}>
              {brief.coverage.map((c) => (
                <div className={`cov-card ${c.state}`} key={c.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.4rem', alignItems: 'center' }}>
                    <strong style={{ color: 'var(--sb)', fontSize: '0.85rem' }}>{c.topic}</strong>
                    <span className={`badge-tag ${c.state === 'covered' ? 'confirmed' : c.state === 'partial' ? 'unclear' : 'missing'}`}>
                      {c.state}
                    </span>
                  </div>
                  <p className="sub" style={{ marginTop: '0.28rem' }}>{c.detail}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 3-Column Analysis Results */}
        <div className={statusFilter === 'all' ? 'g3' : 'stack'}>
          {(statusFilter === 'all' || statusFilter === 'confirmed') &&
            renderColumn('confirmed', 'Confirmed requirements', 'i-check', confirmed, confirmedAll.length)}
          {(statusFilter === 'all' || statusFilter === 'unclear') &&
            renderColumn('unclear', 'Unclear wording', 'i-help', unclear, unclearAll.length)}
          {(statusFilter === 'all' || statusFilter === 'missing') &&
            renderColumn('missing', 'Missing decisions', 'i-layers', missing, missingAll.length)}
        </div>

        {/* 2-Column Checklist & Prioritized Questions */}
        <div className="g2">
          <section className="card">
            <div className="ch">
              <Icon id="i-clip" />
              <h2>Deliverables checklist</h2>
              <span className="pill" data-testid="checklist-progress">
                {doneCount} / {brief.checklist.length} ({pct}%)
              </span>
            </div>
            <div className="bar">
              <i style={{ width: `${pct}%` }} />
            </div>
            <div className="list">
              {brief.checklist.length === 0 ? (
                <p className="hint" style={{ margin: 0 }}>Confirm requirements to populate the checklist.</p>
              ) : (
                brief.checklist.map((c, idx) => (
                  <div className="item check" key={c.id || `${c.ref}-${idx}`}>
                    <input
                      type="checkbox"
                      aria-label={`Mark "${c.text}" completed`}
                      checked={c.done}
                      onChange={() => {
                        const next = [...brief.checklist];
                        next[idx] = { ...c, done: !c.done };
                        onChangeBrief({ ...brief, checklist: next });
                      }}
                    />
                    <div className="body">
                      <span className={`text${c.done ? ' done' : ''}`}>{c.text}</span>
                      <span className="sub">
                        {c.ref === 'MANUAL' ? 'Custom checklist task' : `From requirement ${c.ref}`}
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: '0.1rem' }}>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Move checklist item ${idx + 1} up`}
                        disabled={idx === 0}
                        onClick={() => onChangeBrief(moveChecklistStep(brief, idx, -1))}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Move checklist item ${idx + 1} down`}
                        disabled={idx >= brief.checklist.length - 1}
                        onClick={() => onChangeBrief(moveChecklistStep(brief, idx, 1))}
                      >
                        ↓
                      </button>
                      {c.ref === 'MANUAL' && (
                        <button
                          type="button"
                          className="icon-btn del"
                          aria-label="Delete manual checklist task"
                          onClick={() =>
                            onChangeBrief({
                              ...brief,
                              checklist: brief.checklist.filter((_, i) => i !== idx),
                            })
                          }
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="actions" style={{ marginTop: '0.9rem' }}>
              <input
                type="text"
                className="br-input"
                style={{ flex: 1, minWidth: '160px', padding: '0.42rem 0.7rem', fontSize: '0.84rem' }}
                placeholder="Add custom deliverable…"
                aria-label="New checklist deliverable"
                value={newTaskText}
                onChange={(e) => setNewTaskText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddChecklistTask();
                  }
                }}
              />
              <button type="button" className="br-btn ghost sm" onClick={handleAddChecklistTask}>
                + Add
              </button>
            </div>
          </section>

          <section className="card">
            <div className="ch">
              <Icon id="i-chat" />
              <h2>Questions for the client</h2>
              <span className="pill">{brief.questions.length} by priority</span>
            </div>
            <div className="list qs">
              {brief.questions.length === 0 ? (
                <p className="hint" style={{ margin: 0 }}>No open questions.</p>
              ) : (
                brief.questions.map((q, idx) => (
                  <div className="item" key={q.id || `${q.resolves}-${idx}`}>
                    <select
                      className={`badge-tag ${PRIORITY_TONE[q.priority]}`}
                      style={{ cursor: 'pointer', background: q.priority === 'P1' ? 'var(--grad)' : 'var(--panel2)' }}
                      aria-label={`Priority for question ${idx + 1}`}
                      value={q.priority}
                      onChange={(e) => {
                        const next = [...brief.questions];
                        next[idx] = { ...q, priority: e.target.value as Priority };
                        onChangeBrief({ ...brief, questions: next });
                      }}
                    >
                      <option value="P1">P1</option>
                      <option value="P2">P2</option>
                      <option value="P3">P3</option>
                    </select>
                    <div className="body">
                      <AutoTextarea
                        ariaLabel={`Edit question ${idx + 1}`}
                        value={q.text}
                        onChange={(val) => {
                          const next = [...brief.questions];
                          next[idx] = { ...q, text: val };
                          onChangeBrief({ ...brief, questions: next });
                        }}
                      />
                      <span className="sub">Resolves {q.resolves}</span>
                    </div>
                    <div style={{ display: 'flex', gap: '0.1rem' }}>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Move question ${idx + 1} up`}
                        disabled={idx === 0}
                        onClick={() => onChangeBrief(moveQuestionStep(brief, idx, -1))}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Move question ${idx + 1} down`}
                        disabled={idx >= brief.questions.length - 1}
                        onClick={() => onChangeBrief(moveQuestionStep(brief, idx, 1))}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className="icon-btn del"
                        aria-label={`Delete question ${idx + 1}`}
                        onClick={() =>
                          onChangeBrief({
                            ...brief,
                            questions: brief.questions.filter((_, i) => i !== idx),
                          })
                        }
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="actions" style={{ marginTop: '0.9rem' }}>
              <input
                type="text"
                className="br-input"
                style={{ flex: 1, minWidth: '160px', padding: '0.42rem 0.7rem', fontSize: '0.84rem' }}
                placeholder="Add custom client question…"
                aria-label="New client question"
                value={newQuestionText}
                onChange={(e) => setNewQuestionText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddQuestion();
                  }
                }}
              />
              <button type="button" className="br-btn ghost sm" onClick={handleAddQuestion}>
                + Add
              </button>
            </div>
          </section>
        </div>

        {/* Status & Export Footer */}
        <section className="card status-bar">
          <Icon id="i-check" />
          <span><b>Analysis complete</b></span>
          <i className="sep" />
          <span><b>{confirmedAll.length}</b> confirmed</span>
          <i className="sep" />
          <span><b>{unclearAll.length}</b> unclear</span>
          <i className="sep" />
          <span><b>{missingAll.length}</b> missing</span>

          <div className="actions">
            <button type="button" className="br-btn ghost sm" onClick={() => handleCopy(formatBriefExport(brief, imgs, false), 'Plain text')}>
              Copy text
            </button>
            <button type="button" className="br-btn ghost sm" onClick={() => handleCopy(formatBriefExport(brief, imgs, true), 'Markdown')}>
              Copy Markdown
            </button>
            <button
              type="button"
              className="br-btn ghost sm"
              onClick={() => handleCopy(brief.questions.map((q) => `${q.priority}: ${q.text}`).join('\n'), 'Questions')}
            >
              Copy questions
            </button>
            <button type="button" className="br-btn ghost sm" onClick={() => handleDownload('md')}>
              Export .md
            </button>
            <button type="button" className="br-btn ghost sm" onClick={() => handleDownload('txt')}>
              Export .txt
            </button>
            <button type="button" className="br-btn ghost sm" onClick={() => handleDownload('json')}>
              Export .json
            </button>
            <button
              type="button"
              className="br-btn danger sm"
              onClick={() => {
                if (!clearArmed) {
                  setClearArmed(true);
                  setTimeout(() => setClearArmed(false), 4000);
                  return;
                }
                setClearArmed(false);
                onClearDraft();
              }}
            >
              {clearArmed ? 'Confirm clear' : 'Clear draft'}
            </button>
          </div>
        </section>
      </div>

      {/* Share Link Modal */}
      {shareOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Share brief"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShareOpen(false);
          }}
        >
          <div className="modal-card">
            <div className="ch">
              <Icon id="i-copy" />
              <h2>Share read-only brief</h2>
              <button type="button" className="icon-btn" aria-label="Close share dialog" onClick={() => setShareOpen(false)}>
                ×
              </button>
            </div>
            {shareBusy ? (
              <p className="hint">Creating secure share link…</p>
            ) : shareUrl ? (
              <>
                <p className="hint">Anyone with this link can view a read-only copy of this brief for 30 days. Your account credentials and private drafts remain isolated.</p>
                <input type="text" className="br-input" readOnly value={shareUrl} aria-label="Shareable brief URL" />
                <div className="actions">
                  <button type="button" className="br-btn primary sm" onClick={() => handleCopy(shareUrl, 'Share link')}>
                    Copy link
                  </button>
                  <button type="button" className="br-btn danger sm" onClick={handleRevokeShare}>
                    Revoke link
                  </button>
                  <button type="button" className="br-btn ghost sm" onClick={() => setShareOpen(false)}>
                    Done
                  </button>
                </div>
              </>
            ) : (
              <p className="msg error">Could not generate share link. Check your connection and try again.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
