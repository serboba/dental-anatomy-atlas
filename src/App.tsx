import './index.css';
import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { STRUCTURES, STRUCTURE_BY_ID } from './content/anatomy';
import { THIRD_MOLAR } from './content/procedures/thirdMolar';
import type { StructureGroup, StructureId } from './content/types';
import { DEFAULT_LAYERS, GROUP_COLOR, GROUP_LABEL, type LayerVisibility, type Mode, ZERO_PARAMS } from './state';

const Viewer = lazy(() => import('./scene/Viewer'));

const GROUPS: StructureGroup[] = ['bone', 'soft_tissue', 'teeth', 'nerves', 'landmarks'];
const NEXT_STATE = { on: 'ghost', ghost: 'off', off: 'on' } as const;
const STATE_LABEL = { on: 'Visible', ghost: 'See-through', off: 'Hidden' } as const;

// Deep links: ?mode=procedure&step=4 or ?select=lingual_nerve
const query = new URLSearchParams(window.location.search);

export default function App() {
  const [mode, setMode] = useState<Mode>(query.get('mode') === 'procedure' ? 'procedure' : 'explore');
  const [selected, setSelected] = useState<StructureId | null>(
    (query.get('select') as StructureId | null) && STRUCTURE_BY_ID[query.get('select') as StructureId]
      ? (query.get('select') as StructureId)
      : null,
  );
  const [layers, setLayers] = useState<LayerVisibility>(DEFAULT_LAYERS);
  const [stepIndex, setStepIndex] = useState(() =>
    Math.min(Math.max(Number(query.get('step') ?? 1) - 1, 0), THIRD_MOLAR.steps.length - 1),
  );

  // Keep the URL in sync so a view can be shared.
  useEffect(() => {
    const q = new URLSearchParams();
    if (mode === 'procedure') {
      q.set('mode', 'procedure');
      q.set('step', String(stepIndex + 1));
    }
    if (selected) q.set('select', selected);
    const s = q.toString();
    window.history.replaceState(null, '', (s ? `?${s}` : window.location.pathname) + window.location.hash);
  }, [mode, stepIndex, selected]);
  const [playing, setPlaying] = useState(false);

  const procedure = THIRD_MOLAR;
  const step = procedure.steps[stepIndex];

  // Auto-advance when "Play" is on.
  useEffect(() => {
    if (!playing || mode !== 'procedure') return;
    if (stepIndex >= procedure.steps.length - 1) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => setStepIndex((i) => i + 1), 6000);
    return () => clearTimeout(t);
  }, [playing, stepIndex, mode, procedure.steps.length]);

  // Keyboard: arrows step through the procedure.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (mode !== 'procedure') return;
      if (e.key === 'ArrowRight') setStepIndex((i) => Math.min(i + 1, procedure.steps.length - 1));
      if (e.key === 'ArrowLeft') setStepIndex((i) => Math.max(i - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, procedure.steps.length]);

  const sceneState = useMemo(() => {
    // Debug: ?cam=px,py,pz,tx,ty,tz overrides the camera (used for screenshots).
    const cam = query.get('cam')?.split(',').map(Number);
    const camOverride =
      cam && cam.length === 6 ? { position: cam.slice(0, 3) as [number, number, number], target: cam.slice(3) as [number, number, number] } : null;
    return mode === 'procedure'
      ? { params: step.params, instrument: step.instrument, camera: camOverride ?? step.camera, atRisk: step.atRisk, xray: step.xray ?? [], hide: step.hide ?? [] }
      : { params: ZERO_PARAMS, instrument: null, camera: camOverride ?? (selected ? STRUCTURE_BY_ID[selected].focus ?? null : null), atRisk: [], xray: [], hide: [] };
  }, [mode, step, selected]);

  const sel = selected ? STRUCTURE_BY_ID[selected] : null;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          Dental Surgery Atlas
          <small>{procedure.title}</small>
        </div>
        <nav className="tabs" aria-label="Mode">
          <button aria-pressed={mode === 'explore'} onClick={() => setMode('explore')}>
            Explore anatomy
          </button>
          <button aria-pressed={mode === 'procedure'} onClick={() => setMode('procedure')}>
            Procedure
          </button>
        </nav>
      </header>

      <main className="stage">
        <Suspense fallback={<div className="loading">Loading 3D model…</div>}>
          <Viewer
            mode={mode}
            selected={selected}
            onSelect={setSelected}
            layers={layers}
            params={sceneState.params}
            instrument={sceneState.instrument}
            camera={sceneState.camera}
            atRisk={sceneState.atRisk}
            xray={sceneState.xray}
            hide={sceneState.hide}
          />
        </Suspense>
        <div className="hint">Drag to rotate · scroll to zoom · right-drag to pan · click a structure</div>
      </main>

      <aside className="side">
        {mode === 'explore' ? (
          <>
            {sel ? (
              <section>
                <span className="chip">{GROUP_LABEL[sel.group]}</span>
                <h2 style={{ marginTop: 8 }}>{sel.name}</h2>
                <p style={{ marginTop: 8 }}>{sel.description}</p>
                <div className="callout clinical" style={{ marginTop: 12 }}>
                  <h3>Why it matters in third molar surgery</h3>
                  <p>{sel.clinical}</p>
                </div>
              </section>
            ) : (
              <section>
                <h2>Lower jaw, left side</h2>
                <p className="muted" style={{ marginTop: 8 }}>
                  Click any structure in the 3D view, or pick one from the list, to read what it is and why it matters
                  when removing an impacted lower wisdom tooth (38).
                </p>
              </section>
            )}

            <section>
              <h3>Layers</h3>
              <div className="layers">
                {GROUPS.map((g) => (
                  <button
                    key={g}
                    className="layer"
                    aria-pressed={layers[g] !== 'off'}
                    onClick={() => setLayers((l) => ({ ...l, [g]: NEXT_STATE[l[g]] }))}
                  >
                    <span className="swatch" style={{ background: GROUP_COLOR[g] }} />
                    {GROUP_LABEL[g]}
                    <span className="state">{STATE_LABEL[layers[g]]}</span>
                  </button>
                ))}
              </div>
            </section>

            <section>
              <h3>Structures</h3>
              <div className="list">
                {STRUCTURES.map((s) => (
                  <button key={s.id} aria-current={s.id === selected} onClick={() => setSelected(s.id)}>
                    {s.name}
                  </button>
                ))}
              </div>
            </section>
          </>
        ) : (
          <>
            <section>
              <span className="chip">
                Step {stepIndex + 1} of {procedure.steps.length}
              </span>
              <h2 style={{ marginTop: 8 }}>{step.title}</h2>
              <p className="muted" style={{ marginTop: 6 }}>
                {step.goal}
              </p>
            </section>

            <div className="steps" role="list">
              {procedure.steps.map((s, i) => (
                <button
                  key={s.id}
                  title={s.title}
                  className={i < stepIndex ? 'done' : ''}
                  aria-current={i === stepIndex ? 'step' : undefined}
                  onClick={() => {
                    setPlaying(false);
                    setStepIndex(i);
                  }}
                >
                  {i + 1}
                </button>
              ))}
            </div>

            <div className="player">
              <button disabled={stepIndex === 0} onClick={() => setStepIndex((i) => i - 1)}>
                ← Back
              </button>
              <button className="primary" onClick={() => setPlaying((p) => !p)}>
                {playing ? 'Pause' : 'Play'}
              </button>
              <button disabled={stepIndex === procedure.steps.length - 1} onClick={() => setStepIndex((i) => i + 1)}>
                Next →
              </button>
            </div>

            <section>
              <h3>What happens</h3>
              <p>{step.actions}</p>
            </section>

            <section>
              <h3>Instruments</h3>
              <div className="tags">
                {step.instruments.map((i) => (
                  <span key={i} className="tag">
                    {i}
                  </span>
                ))}
              </div>
            </section>

            {step.atRisk.length > 0 && (
              <div className="callout risk">
                <h3>Structures at risk</h3>
                <div className="tags" style={{ marginBottom: 8 }}>
                  {step.atRisk.map((id) => (
                    <button key={id} className="tag risk" onClick={() => setSelected(id)}>
                      {STRUCTURE_BY_ID[id].name}
                    </button>
                  ))}
                </div>
                <p>{step.risksText}</p>
              </div>
            )}

            <div className="callout pearl">
              <h3>Clinical pearl</h3>
              <p>{step.pearl}</p>
            </div>

            {sel && (
              <div className="callout clinical">
                <h3>{sel.name}</h3>
                <p>{sel.clinical}</p>
              </div>
            )}

            <section className="sources">
              <h3>Sources</h3>
              <ul>
                {procedure.sources.map((s) => (
                  <li key={s.url}>
                    <a href={s.url} target="_blank" rel="noreferrer">
                      {s.title}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}

        <p className="disclaimer">
          Educational illustration for dental students, not a clinical guideline. Anatomy is simplified; the wisdom tooth,
          nerves and flap are modelled schematically. 3D anatomy: BodyParts3D © DBCLS, CC BY 4.0.
        </p>
      </aside>
    </div>
  );
}
