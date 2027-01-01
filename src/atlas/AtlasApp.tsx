import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { IconGuides, IconSearch } from './icons';
import { TermBox } from './Terms';
import { About, FirstVisitNotice, NOTICE_KEY, TOUR_KEY, storageGet, storageSet } from './About';
import { QuickTour } from './QuickTour';
import { Browser } from './Browser';
import { ErrorBoundary } from './ErrorBoundary';
import { Details } from './Details';
import { GuideCard, GuidesMenu } from './GuideCard';
import { AtlasProvider, SCENE_ID, SHOT_MODE, encodeView, readDeepLink, readGuideLink, useAtlas } from './store';
import { Toolbar } from './Toolbar';
import type { Manifest } from './types';
import './atlas.css';

const AtlasViewer = lazy(() => import('./AtlasViewer'));
const MANIFEST_URL = `${import.meta.env.BASE_URL}models/head.manifest.json`;

export default function AtlasApp() {
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(MANIFEST_URL)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      // landmarks whose source position is unusable are hidden (see pipeline/snap_landmarks.mjs)
      .then((m: Manifest) => setManifest({ ...m, landmarks: m.landmarks.filter((l) => !l.hidden) }))
      .catch((e) => setError(String(e.message ?? e)));
  }, []);

  if (error)
    return (
      <div className="atlas-root">
        <div className="atlas-status">
          <h2>Couldn’t load the anatomy data</h2>
          <p>{error}. Check your connection and reload the page.</p>
          <button className="atlas-btn-primary" onClick={() => location.reload()}>
            Reload
          </button>
        </div>
      </div>
    );
  if (!manifest)
    return (
      <div className="atlas-root">
        <div className="atlas-status">
          <div className="atlas-spinner" aria-hidden />
          <p>Loading anatomy…</p>
        </div>
      </div>
    );

  return (
    <ErrorBoundary>
      <AtlasProvider manifest={manifest}>
        <Layout />
      </AtlasProvider>
    </ErrorBoundary>
  );
}

function Layout() {
  const { state, dispatch, byId, landmarkById, guides } = useAtlas();
  // About page is a dialog; #about links straight to it.
  const [aboutOpen, setAboutOpen] = useState(() => window.location.hash === '#about');
  const openAbout = () => {
    setAboutOpen(true);
    history.replaceState(null, '', '#about');
  };
  const closeAbout = () => {
    setAboutOpen(false);
    if (window.location.hash === '#about') history.replaceState(null, '', window.location.pathname + window.location.search);
  };

  const [guidesOpen, setGuidesOpen] = useState(false);
  // Quick tour: first visit to the plain home page (not when arriving through a shared or deep link)
  const [tourOpen, setTourOpen] = useState(() => !SHOT_MODE && !storageGet(TOUR_KEY) && !storageGet(NOTICE_KEY) && !window.location.hash);
  const closeTour = () => {
    setTourOpen(false);
    storageSet(TOUR_KEY);
    storageSet(NOTICE_KEY); // the tour's first card carries the same disclaimer
  };
  useEffect(() => {
    const open = () => setTourOpen(true);
    window.addEventListener('odont:tour', open);
    return () => window.removeEventListener('odont:tour', open);
  }, []);
  // read by pipeline/seo_snapshots.mjs to take one picture per guide step
  if (SHOT_MODE) (window as unknown as { __odontGuides?: unknown }).__odontGuides = guides.map((g) => ({ id: g.id, steps: g.steps.length }));

  // Keep the address bar in step with the selection / guide step, so the URL can be shared or bookmarked.
  useEffect(() => {
    if (aboutOpen) return;
    const view = encodeView(state);
    if (state.guide?.id === SCENE_ID) return; // ad-hoc scene: keep its link as it is
    const want = state.guide
      ? `#g=${state.guide.id}/${state.guide.step + 1}`
      : state.selected
        ? `#s=${encodeURIComponent(state.selected)}${view ? `&v=${view}` : ''}`
        : view
          ? `#v=${view}`
          : '';
    if (window.location.hash !== want && !window.location.hash.startsWith('#about'))
      history.replaceState(null, '', window.location.pathname + window.location.search + want);
  }, [state.selected, state.guide, state.systems, state.xray, state.landmarks, state.landmarksAuto, aboutOpen]);

  // Follow hash changes made outside the app (hand-edited URL, a link opened in the same tab).
  useEffect(() => {
    const onHash = () => {
      if (window.location.hash === '#about') return setAboutOpen(true);
      const g = readGuideLink();
      if (g && !guides.some((x) => x.id === g.id)) return; // unknown / renamed guide: ignore the link
      if (g) {
        if (g.id !== state.guide?.id || g.step !== state.guide?.step) dispatch({ type: 'guide', id: g.id, step: g.step });
        return;
      }
      const id = readDeepLink();
      if (id && id !== state.selected && (byId[id] || landmarkById[id])) {
        if (landmarkById[id]) dispatch({ type: 'landmarks', on: true, auto: true });
        dispatch({ type: 'select', id, focus: true });
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [state.selected, state.guide, byId, landmarkById, dispatch]);

  // Desktop: "/" focuses search (unless already typing somewhere).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(t.tagName)) {
        e.preventDefault();
        dispatch({ type: 'openSearch' });
      }
      // Escape closes the About dialog first (its own handler); only then does it clear the selection.
      if (e.key === 'Escape' && state.selected && !aboutOpen && !guidesOpen) dispatch({ type: 'select', id: null });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch, state.selected, aboutOpen, guidesOpen]);

  // Phone sheet: swipe the tab bar up/down between peek / half / full; tapping a tab opens a peeked sheet.
  const ORDER = ['peek', 'half', 'full'] as const;
  const swipeStart = useRef<number | null>(null);
  const moveSheet = (dir: 1 | -1) => {
    const i = ORDER.indexOf(state.sheet) + dir;
    dispatch({ type: 'sheet', pos: ORDER[Math.max(0, Math.min(2, i))] });
  };
  const openTab = (panel: 'browse' | 'details') => {
    dispatch({ type: 'panel', panel });
    if (state.sheet === 'peek') dispatch({ type: 'sheet', pos: 'half' });
  };

  return (
    <div className={`atlas-root sheet-${state.sheet}${SHOT_MODE ? ' is-shot' : ''}${state.guide ? ' is-guide' : ''}`}>
      <a className="atlas-skip" href="#atlas-search-input">
        Skip to search
      </a>
      <div className="atlas-stage">
        <Suspense
          fallback={
            <div className="atlas-status">
              <div className="atlas-spinner" aria-hidden />
              <p>Loading 3D model…</p>
            </div>
          }
        >
          <AtlasViewer />
        </Suspense>
      </div>

      <header className="atlas-brand">
        <span className="atlas-logo" aria-hidden />
        <div>
          <h1>Odont</h1>
          <p>3D dental anatomy atlas</p>
        </div>
      </header>
      <button className="atlas-search-fab" onClick={() => dispatch({ type: 'openSearch' })} aria-label="Search structures">
        <IconSearch />
        <span>Search</span>
        <kbd>/</kbd>
      </button>
      <button className="atlas-guides-btn" onClick={() => setGuidesOpen(true)}>
        <IconGuides />
        <span>Guides</span>
      </button>
      <button className="atlas-about-btn" onClick={openAbout} aria-label="About, disclaimer and sources">
        <span aria-hidden>i</span>
        <span className="atlas-about-btn-label">About</span>
      </button>

      {/* Desktop: two floating panels. Mobile: one bottom sheet with tabs. */}
      <nav
        className="atlas-tabs"
        aria-label="Panels"
        onPointerDown={(e) => (swipeStart.current = e.clientY)}
        onPointerUp={(e) => {
          if (swipeStart.current === null) return;
          const dy = e.clientY - swipeStart.current;
          swipeStart.current = null;
          if (Math.abs(dy) > 28) moveSheet(dy < 0 ? 1 : -1);
        }}
      >
        <button
          className="atlas-grabber"
          aria-label={state.sheet === 'full' ? 'Shrink panel' : 'Enlarge panel'}
          title="Tap to resize · swipe up/down"
          onClick={() => dispatch({ type: 'sheet', pos: state.sheet === 'peek' ? 'half' : state.sheet === 'half' ? 'full' : 'peek' })}
        >
          <span />
        </button>
        <button aria-pressed={state.panel === 'browse'} onClick={() => openTab('browse')}>
          Browse
        </button>
        <button aria-pressed={state.panel === 'details'} onClick={() => openTab('details')}>
          Details
        </button>
        <button aria-pressed={false} onClick={() => setGuidesOpen(true)}>
          Guides
        </button>
      </nav>
      <aside className={`atlas-panel atlas-panel-left ${state.panel === 'browse' ? 'is-active' : ''}`} aria-label="Structures">
        <Browser />
      </aside>
      <aside className={`atlas-panel atlas-panel-right ${state.panel === 'details' ? 'is-active' : ''}`} aria-label="Details">
        <Details />
      </aside>

      <Toolbar />

      <footer className="atlas-credit">
        3D: <a href="https://github.com/Z-Anatomy/Models-of-human-anatomy" target="_blank" rel="noreferrer">Z-Anatomy</a> (CC BY-SA 4.0) based on{' '}
        <a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/" target="_blank" rel="noreferrer">BodyParts3D</a> © DBCLS (CC BY 4.0) ·
        Free & non-profit · not medical advice ·{' '}
        <button className="atlas-credit-link" onClick={openAbout}>
          About &amp; licences
        </button>
      </footer>
      <GuideCard />
      <TermBox />
      <GuidesMenu open={guidesOpen} onClose={() => setGuidesOpen(false)} />
      {!tourOpen && <FirstVisitNotice onAbout={openAbout} />}
      <About
        open={aboutOpen}
        onClose={closeAbout}
        onTour={() => {
          closeAbout();
          setTourOpen(true);
        }}
      />
      <QuickTour
        open={tourOpen}
        onClose={closeTour}
        onAbout={() => {
          closeTour();
          openAbout();
        }}
      />
    </div>
  );
}
