import { Suspense, lazy, useEffect, useState } from 'react';
import { IconSearch } from './icons';
import { Browser } from './Browser';
import { Details } from './Details';
import { AtlasProvider, useAtlas } from './store';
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
      .then(setManifest)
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
    <AtlasProvider manifest={manifest}>
      <Layout />
    </AtlasProvider>
  );
}

function Layout() {
  const { state, dispatch } = useAtlas();

  // Desktop: "/" focuses search (unless already typing somewhere).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(t.tagName)) {
        e.preventDefault();
        dispatch({ type: 'openSearch' });
      }
      if (e.key === 'Escape' && state.selected) dispatch({ type: 'select', id: null });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch, state.selected]);

  return (
    <div className={`atlas-root ${state.sheetExpanded ? 'sheet-expanded' : ''}`}>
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
          <h1>Dental Anatomy Atlas</h1>
          <p>Head &amp; jaws in 3D, for dental students</p>
        </div>
      </header>
      <button className="atlas-search-fab" onClick={() => dispatch({ type: 'openSearch' })} aria-label="Search structures">
        <IconSearch />
        <span>Search</span>
        <kbd>/</kbd>
      </button>

      {/* Desktop: two floating panels. Mobile: one bottom sheet with tabs. */}
      <nav className="atlas-tabs" aria-label="Panels">
        <button
          className="atlas-grabber"
          aria-label={state.sheetExpanded ? 'Collapse panel' : 'Expand panel'}
          aria-expanded={state.sheetExpanded}
          onClick={() => dispatch({ type: 'sheet', expanded: !state.sheetExpanded })}
        >
          <span />
        </button>
        <button aria-pressed={state.panel === 'browse'} onClick={() => dispatch({ type: 'panel', panel: 'browse' })}>
          Browse
        </button>
        <button aria-pressed={state.panel === 'details'} onClick={() => dispatch({ type: 'panel', panel: 'details' })}>
          Details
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
        For learning, not clinical use
      </footer>
    </div>
  );
}
