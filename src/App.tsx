import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { Icon, IconSprites } from './components/Icons';
import { ParticleHero } from './components/ParticleHero';
import { AuthGate } from './components/AuthGate';
import { ReviewWorkspace } from './components/ReviewWorkspace';
import { HistoryView } from './components/HistoryView';
import { AccountView } from './components/AccountView';
import { SharedBriefView } from './components/SharedBriefView';
import { api, setMemoryToken } from './lib/api';
import {
  analyseRequest,
  MAX_REQUEST_CHARS,
  SAMPLE_REQUEST,
  URBANWEAR_SAMPLE,
  validateRequestInput,
} from './lib/analysis';
import { emptyBrief } from './lib/briefOps';
import type {
  AttachedImage,
  BriefData,
  DraftState,
  HistoryEntry,
  OtpProvidersStatus,
  UserProfile,
} from './types/brief';

const HERO_VIDEO_URL =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260818_072341_50851634-bbc3-4c33-9acc-7647d4db44aa.mp4';
const MAX_IMAGES = 6;

type ViewMode = 'compose' | 'review' | 'history' | 'account';

function shrinkImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Read failed'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Decode failed'));
      img.onload = () => {
        const k = Math.min(1, 1280 / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * k));
        canvas.height = Math.max(1, Math.round(img.height * k));
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('No canvas context'));
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function readCache<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeCache(key: string, value: unknown): void {
  try {
    if (value === null || value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors gracefully
  }
}

export default function App() {
  const initialParams = new URLSearchParams(window.location.search);
  const initialShareId = initialParams.get('share');
  const autoStart =
    initialParams.get('autostart') === '1' ||
    Boolean(initialShareId) ||
    (() => {
      try {
        return sessionStorage.getItem('br-entered') === '1';
      } catch {
        return false;
      }
    })();

  const [shareId, setShareId] = useState<string | null>(initialShareId);
  const [heroVisible, setHeroVisible] = useState(!autoStart);
  const [providers, setProviders] = useState<OtpProvidersStatus | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);

  const [view, setView] = useState<ViewMode>('compose');
  const [input, setInput] = useState('');
  const [brief, setBrief] = useState<BriefData>(emptyBrief);
  const [curId, setCurId] = useState<string | null>(null);
  const [imgs, setImgs] = useState<AttachedImage[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [scanning, setScanning] = useState(false);
  const [draggingFiles, setDraggingFiles] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [syncState, setSyncState] = useState<'synced' | 'saving' | 'offline'>('synced');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | undefined>(undefined);
  const draftTimerRef = useRef<number | undefined>(undefined);
  const histTimerRef = useRef<number | undefined>(undefined);

  const notify = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2900);
  }, []);

  // Sync body scroll classes strictly: locked ONLY while full-screen hero is visible
  useEffect(() => {
    if (heroVisible && !shareId) {
      document.body.classList.add('hero-active');
      document.body.classList.remove('app-open');
    } else {
      document.body.classList.remove('hero-active');
      document.body.classList.add('app-open');
    }
  }, [heroVisible, shareId]);

  // Escape closes lightbox
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxSrc(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const loadUserWorkspace = useCallback(async (profile: UserProfile) => {
    const draftCacheKey = `briefready-draft:${profile.key}`;
    const histCacheKey = `briefready-history:${profile.key}`;
    const draftTsKey = `briefready-ts:${draftCacheKey}`;
    const histTsKey = `briefready-ts:${histCacheKey}`;

    let localDraft = readCache<DraftState>(draftCacheKey);
    let localHist = readCache<HistoryEntry[]>(histCacheKey) || [];
    const localDraftTs = Number(localStorage.getItem(draftTsKey) || 0);
    const localHistTs = Number(localStorage.getItem(histTsKey) || 0);

    try {
      const res = await api.getData();
      if (res.ok) {
        const srvDraft = res.data.draft;
        if (srvDraft && srvDraft.updated >= localDraftTs) {
          localDraft = (srvDraft.value as DraftState) || null;
          writeCache(draftCacheKey, localDraft);
          localStorage.setItem(draftTsKey, String(srvDraft.updated));
        } else if (localDraft && (!srvDraft || localDraftTs > srvDraft.updated)) {
          await api.putData('draft', localDraft, localDraftTs || Date.now());
        }

        const srvHist = res.data.history;
        if (srvHist && srvHist.updated >= localHistTs) {
          localHist = Array.isArray(srvHist.value) ? (srvHist.value as HistoryEntry[]) : [];
          writeCache(histCacheKey, localHist);
          localStorage.setItem(histTsKey, String(srvHist.updated));
        } else if (localHist.length && (!srvHist || localHistTs > srvHist.updated)) {
          await api.putData('history', localHist, localHistTs || Date.now());
        }
        setSyncState('synced');
      } else {
        setSyncState('offline');
      }
    } catch {
      setSyncState('offline');
    }

    setHistory(Array.isArray(localHist) ? localHist : []);
    if (localDraft && localDraft.brief && Array.isArray(localDraft.brief.items)) {
      const loadedCur = localDraft.cur || null;
      const matchingHist = loadedCur ? localHist.find((h) => h.id === loadedCur) : null;
      setInput(localDraft.input || '');
      setBrief({
        source: localDraft.brief.source || '',
        items: localDraft.brief.items,
        checklist: localDraft.brief.checklist || [],
        questions: localDraft.brief.questions || [],
        coverage: localDraft.brief.coverage || [],
      });
      setCurId(matchingHist ? loadedCur : null);
      setImgs(matchingHist ? matchingHist.imgs || [] : localDraft.imgs || []);
      setView(localDraft.brief.source ? 'review' : 'compose');
    } else {
      setInput('');
      setBrief(emptyBrief());
      setCurId(null);
      setImgs([]);
      setView('compose');
    }
  }, []);

  // Boot: check server providers and restore HttpOnly session cookie if present
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const p = await api.providers();
        if (alive && p.ok) setProviders(p.data);
      } catch {
        // server unreachable
      }
      try {
        const me = await api.me();
        if (alive && me.ok && me.data.user) {
          setUser(me.data.user);
          await loadUserWorkspace(me.data.user);
        }
      } catch {
        // not signed in
      } finally {
        if (alive) setAuthChecked(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [loadUserWorkspace]);

  const queueDraftSync = useCallback(
    (u: UserProfile, nextDraft: DraftState) => {
      const key = `briefready-draft:${u.key}`;
      const ts = Date.now();
      writeCache(key, nextDraft);
      try {
        localStorage.setItem(`briefready-ts:${key}`, String(ts));
      } catch {
        // ignore
      }
      setSyncState('saving');
      window.clearTimeout(draftTimerRef.current);
      draftTimerRef.current = window.setTimeout(async () => {
        try {
          const r = await api.putData('draft', nextDraft, ts);
          setSyncState(r.ok ? 'synced' : 'offline');
        } catch {
          setSyncState('offline');
        }
      }, 450);
    },
    []
  );

  const queueHistorySync = useCallback(
    (u: UserProfile, nextHist: HistoryEntry[]) => {
      const trimmed = nextHist.slice(0, 20);
      const key = `briefready-history:${u.key}`;
      const ts = Date.now();
      writeCache(key, trimmed);
      try {
        localStorage.setItem(`briefready-ts:${key}`, String(ts));
      } catch {
        // ignore
      }
      setSyncState('saving');
      window.clearTimeout(histTimerRef.current);
      histTimerRef.current = window.setTimeout(async () => {
        try {
          const r = await api.putData('history', trimmed, ts);
          setSyncState(r.ok ? 'synced' : 'offline');
        } catch {
          setSyncState('offline');
        }
      }, 450);
    },
    []
  );

  const persistWorkspace = useCallback(
    (nextInput: string, nextBrief: BriefData, nextCurId: string | null, nextImgs: AttachedImage[], nextHistory?: HistoryEntry[]) => {
      if (!user) return;
      let histToSave = nextHistory ?? history;
      if (nextCurId) {
        const idx = histToSave.findIndex((h) => h.id === nextCurId);
        if (idx >= 0) {
          histToSave = histToSave.map((h) =>
            h.id === nextCurId ? { ...h, input: nextInput, brief: nextBrief, imgs: nextImgs } : h
          );
          setHistory(histToSave);
          queueHistorySync(user, histToSave);
        }
      }
      queueDraftSync(user, {
        input: nextInput,
        brief: nextBrief,
        cur: nextCurId,
        imgs: nextCurId ? [] : nextImgs,
      });
    },
    [user, history, queueDraftSync, queueHistorySync]
  );

  const handleAnalyze = () => {
    const err = validateRequestInput(input);
    if (err) {
      notify(err);
      return;
    }
    setScanning(true);
    window.setTimeout(() => {
      const analysed = analyseRequest(input);
      const entryId = curId || `h${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      const newEntry: HistoryEntry = {
        id: entryId,
        ts: Date.now(),
        title: analysed.source.slice(0, 90),
        input,
        brief: analysed,
        imgs,
      };
      const nextHist = [newEntry, ...history.filter((h) => h.id !== entryId)].slice(0, 20);
      setBrief(analysed);
      setCurId(entryId);
      setHistory(nextHist);
      setScanning(false);
      setView('review');
      if (user) {
        queueHistorySync(user, nextHist);
        queueDraftSync(user, { input, brief: analysed, cur: entryId, imgs: [] });
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      notify('Draft brief generated. Review, edit, reorder, or export.');
    }, 300);
  };

  const handleAddFiles = async (files: FileList | File[]) => {
    const imageFiles = Array.from(files).filter((f) => /^image\//.test(f.type));
    if (!imageFiles.length) {
      notify('Choose image files such as PNG, JPG or WebP.');
      return;
    }
    const nextImgs = [...imgs];
    for (const file of imageFiles) {
      if (nextImgs.length >= MAX_IMAGES) {
        notify(`Up to ${MAX_IMAGES} images per request.`);
        break;
      }
      try {
        const data = await shrinkImage(file);
        nextImgs.push({ name: file.name || 'pasted-image', data });
      } catch {
        notify(`Could not read ${file.name || 'image'}.`);
      }
    }
    setImgs(nextImgs);
    persistWorkspace(input, brief, curId, nextImgs);
  };

  const handleRemoveImage = (target: AttachedImage) => {
    const nextImgs = imgs.filter((i) => i !== target);
    setImgs(nextImgs);
    persistWorkspace(input, brief, curId, nextImgs);
  };

  const handleClearDraft = () => {
    setInput('');
    setBrief(emptyBrief());
    setCurId(null);
    setImgs([]);
    setView('compose');
    if (user) {
      queueDraftSync(user, { input: '', brief: emptyBrief(), cur: null, imgs: [] });
    }
    notify('Draft cleared.');
  };

  const handleNewRequest = () => {
    setInput('');
    setBrief(emptyBrief());
    setCurId(null);
    setImgs([]);
    setView('compose');
    if (user) {
      queueDraftSync(user, { input: '', brief: emptyBrief(), cur: null, imgs: [] });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenHistory = (entry: HistoryEntry) => {
    setCurId(entry.id);
    setInput(entry.input || '');
    const b = entry.brief || emptyBrief();
    setBrief({
      source: b.source || '',
      items: b.items || [],
      checklist: b.checklist || [],
      questions: b.questions || [],
      coverage: b.coverage || [],
    });
    setImgs(entry.imgs || []);
    setView('review');
    if (user) {
      queueDraftSync(user, { input: entry.input || '', brief: b, cur: entry.id, imgs: [] });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDuplicateHistory = (entry: HistoryEntry) => {
    const dupId = `h${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const dup: HistoryEntry = {
      ...entry,
      id: dupId,
      ts: Date.now(),
      title: `Copy of ${(entry.title || entry.brief?.source || 'Brief').slice(0, 75)}`,
    };
    const nextHist = [dup, ...history].slice(0, 20);
    setHistory(nextHist);
    if (user) queueHistorySync(user, nextHist);
    notify('Brief duplicated in history.');
  };

  const handleDeleteHistory = (id: string) => {
    const nextHist = history.filter((h) => h.id !== id);
    setHistory(nextHist);
    if (user) queueHistorySync(user, nextHist);
    if (id === curId) {
      setCurId(null);
      setInput('');
      setBrief(emptyBrief());
      setImgs([]);
      if (user) queueDraftSync(user, { input: '', brief: emptyBrief(), cur: null, imgs: [] });
    }
    notify('Brief deleted.');
  };

  const handleClearAllHistory = () => {
    setHistory([]);
    if (user) queueHistorySync(user, []);
    if (curId) {
      setCurId(null);
      if (user) queueDraftSync(user, { input, brief, cur: null, imgs });
    }
    notify('History cleared.');
  };

  const handleSignOut = async () => {
    window.clearTimeout(draftTimerRef.current);
    window.clearTimeout(histTimerRef.current);
    if (user) {
      try {
        await Promise.all([
          api.putData('draft', { input, brief, cur: curId, imgs: curId ? [] : imgs }, Date.now()),
          api.putData('history', history, Date.now()),
        ]);
      } catch {
        // continue sign out
      }
    }
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setMemoryToken(null);
    setUser(null);
    setInput('');
    setBrief(emptyBrief());
    setCurId(null);
    setImgs([]);
    setHistory([]);
    setView('compose');
  };

  const inputWarning = input.trim() ? validateRequestInput(input) : '';
  const syncLabel =
    syncState === 'synced' ? 'Synced to server' : syncState === 'saving' ? 'Saving…' : 'Saved locally';

  if (shareId) {
    return (
      <>
        <IconSprites />
        <video className="hero-photo" autoPlay muted loop playsInline preload="auto" src={HERO_VIDEO_URL} aria-hidden="true" />
        <div className="vesper-scrim" aria-hidden="true" />
        <SharedBriefView
          shareId={shareId}
          onGoApp={() => {
            window.history.replaceState({}, '', '/');
            setShareId(null);
            setHeroVisible(false);
          }}
        />
      </>
    );
  }

  return (
    <>
      <IconSprites />

      {/* 66,000-dot animated female particle model hero overlay */}
      <ParticleHero
        visible={heroVisible}
        onEnter={() => {
          try {
            sessionStorage.setItem('br-entered', '1');
          } catch {
            // ignore
          }
          setHeroVisible(false);
          window.scrollTo({ top: 0, behavior: 'auto' });
        }}
      />

      {/* Ambient backdrop video & scrim (visible when app is open) */}
      {!heroVisible && (
        <>
          <div className="grain" aria-hidden="true" />
          <video className="hero-photo" autoPlay muted loop playsInline preload="auto" src={HERO_VIDEO_URL} aria-hidden="true" />
          <div className="vesper-scrim" aria-hidden="true" />
        </>
      )}

      {/* Auth Gate or Main Workspace */}
      {!heroVisible && authChecked && !user && (
        <AuthGate
          providers={providers}
          onAuthenticated={async (profile) => {
            setUser(profile);
            await loadUserWorkspace(profile);
          }}
          onBackToHero={() => setHeroVisible(true)}
        />
      )}

      {!heroVisible && authChecked && user && (
        <div className="br-app" id="app" data-view={view}>
          <header className="top">
            <button
              type="button"
              className="brand"
              style={{ background: 'none', border: 0, cursor: 'pointer', padding: 0 }}
              onClick={() => {
                try {
                  sessionStorage.removeItem('br-entered');
                } catch {
                  // ignore
                }
                setHeroVisible(true);
              }}
              title="View 3D showcase"
            >
              <Icon id="i-logo" />
              <span className="wm">
                BRIEF<b>READY</b>
              </span>
            </button>
            <span className="tag">From vague requests to clear, actionable briefs.</span>
            <div className="who">
              <button
                type="button"
                className="whobtn"
                aria-label="Account details"
                onClick={() => {
                  setView('account');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                <span className="av">{user.name.slice(0, 2).toUpperCase()}</span>
                <span className="chip">{user.name}</span>
              </button>
              <button type="button" className="br-btn ghost sm" onClick={handleSignOut}>
                Sign out
              </button>
            </div>
          </header>

          <aside className="side" aria-label="Workspace navigation">
            <button type="button" className={`navbtn new${view === 'compose' ? ' active' : ''}`} onClick={handleNewRequest}>
              <Icon id="i-plus" />
              New request
            </button>
            <button
              type="button"
              className={`navbtn${view === 'review' ? ' active' : ''}`}
              onClick={() => {
                setView(brief.source ? 'review' : 'compose');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              <Icon id="i-clip" />
              Current draft
            </button>
            <button
              type="button"
              className={`navbtn${view === 'history' ? ' active' : ''}`}
              onClick={() => {
                setView('history');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              <Icon id="i-clock" />
              History
            </button>
            <button
              type="button"
              className={`navbtn${view === 'account' ? ' active' : ''}`}
              onClick={() => {
                setView('account');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              <Icon id="i-user" />
              Account
            </button>
            <div className="side-footer">
              <span className="sub" style={{ margin: 0 }}>{syncLabel}</span>
            </div>
          </aside>

          <main className="br-main">
            {view === 'compose' && (
              <section
                id="v-compose"
                className={draggingFiles ? 'drag' : undefined}
                onDragOver={(e: DragEvent<HTMLElement>) => {
                  e.preventDefault();
                  setDraggingFiles(true);
                }}
                onDragLeave={() => setDraggingFiles(false)}
                onDrop={(e: DragEvent<HTMLElement>) => {
                  e.preventDefault();
                  setDraggingFiles(false);
                  if (e.dataTransfer.files?.length) handleAddFiles(e.dataTransfer.files);
                }}
              >
                <h1>Turn a vague request into a brief you can send.</h1>
                <p className="hint">
                  Paste a client message, bullet list, or long email. BriefReady verifies exact quotes, flags negations and conditionals, and checks all 14 planning categories.
                </p>

                <div className="card" style={{ maxWidth: '880px' }}>
                  <div className="ch">
                    <Icon id="i-doc" />
                    <h2>Paste the request</h2>
                  </div>
                  <textarea
                    id="request"
                    className="br-textarea"
                    aria-label="Client request"
                    maxLength={MAX_REQUEST_CHARS}
                    placeholder="For example: “Build a modern website quickly. I need a portfolio…”"
                    value={input}
                    onChange={(e) => {
                      const val = e.target.value;
                      setInput(val);
                      persistWorkspace(val, brief, curId, imgs);
                    }}
                    onPaste={(e) => {
                      const files = Array.from(e.clipboardData?.files || []).filter((f) => /^image\//.test(f.type));
                      if (files.length) {
                        e.preventDefault();
                        handleAddFiles(files);
                      }
                    }}
                  />

                  <div className="attach">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files?.length) handleAddFiles(e.target.files);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      className="br-btn ghost sm"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Icon id="i-img" />
                      Attach images
                    </button>
                    <span className="sub" style={{ margin: 0 }}>
                      Up to {MAX_IMAGES}. Choose, drag in or paste. Synced with your brief.
                    </span>
                  </div>

                  {imgs.length > 0 && (
                    <div className="thumbs">
                      {imgs.map((img, i) => (
                        <div className="thumb" key={`${img.name}-${i}`}>
                          <img src={img.data} alt={img.name} onClick={() => setLightboxSrc(img.data)} />
                          <button type="button" aria-label={`Remove ${img.name}`} onClick={() => handleRemoveImage(img)}>
                            ×
                          </button>
                          <span>{img.name}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="meta">
                    <span>{input.length.toLocaleString()} / {MAX_REQUEST_CHARS.toLocaleString()} characters</span>
                    {inputWarning && (
                      <span className="warn" role="alert">
                        {inputWarning}
                      </span>
                    )}
                  </div>

                  <div className="actions">
                    <button type="button" className="br-btn primary" onClick={handleAnalyze}>
                      Analyse request
                    </button>
                    <button
                      type="button"
                      className="br-btn ghost"
                      onClick={() => {
                        setInput(SAMPLE_REQUEST);
                        const analysed = analyseRequest(SAMPLE_REQUEST);
                        const entryId = `h${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
                        const nextHist = [
                          { id: entryId, ts: Date.now(), title: analysed.source.slice(0, 90), input: SAMPLE_REQUEST, brief: analysed, imgs },
                          ...history,
                        ].slice(0, 20);
                        setBrief(analysed);
                        setCurId(entryId);
                        setHistory(nextHist);
                        setView('review');
                        queueHistorySync(user, nextHist);
                        queueDraftSync(user, { input: SAMPLE_REQUEST, brief: analysed, cur: entryId, imgs: [] });
                        notify('Sample analysed.');
                      }}
                    >
                      Try a sample
                    </button>
                    <button
                      type="button"
                      className="br-btn ghost"
                      onClick={() => {
                        setInput(URBANWEAR_SAMPLE);
                        persistWorkspace(URBANWEAR_SAMPLE, brief, curId, imgs);
                        notify('UrbanWear email loaded. Click Analyse request.');
                      }}
                    >
                      Load long email sample
                    </button>
                  </div>
                </div>
              </section>
            )}

            {scanning && <div className="scan" aria-hidden="true" />}

            {view === 'review' && brief.source && (
              <ReviewWorkspace
                brief={brief}
                imgs={imgs}
                syncLabel={syncLabel}
                onChangeBrief={(nextBrief) => {
                  setBrief(nextBrief);
                  persistWorkspace(input, nextBrief, curId, imgs);
                }}
                onRemoveImage={handleRemoveImage}
                onPreviewImage={setLightboxSrc}
                onEditRequest={() => {
                  setView('compose');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onClearDraft={handleClearDraft}
                onNotify={notify}
              />
            )}

            {view === 'history' && (
              <HistoryView
                history={history}
                currentId={curId}
                onOpen={handleOpenHistory}
                onDuplicate={handleDuplicateHistory}
                onDelete={handleDeleteHistory}
                onClearAll={handleClearAllHistory}
                onNotify={notify}
              />
            )}

            {view === 'account' && (
              <AccountView
                user={user}
                historyCount={history.length}
                providers={providers}
                onUserUpdated={(updated) => setUser(updated)}
                onSignOut={handleSignOut}
                onNotify={notify}
              />
            )}

            <p className="foot">
              BriefReady deterministic analysis &amp; persistent server sync ({syncLabel}).
            </p>
          </main>
        </div>
      )}

      {lightboxSrc && (
        <div
          className="lb"
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
          onClick={() => setLightboxSrc(null)}
        >
          <img src={lightboxSrc} alt="Attachment preview" />
        </div>
      )}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}
