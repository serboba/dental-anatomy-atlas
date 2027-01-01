import { useEffect, useRef, useState } from 'react';
import { DENTAL_NOTES, fdiLabel, landmarkNote, palmerOf, toothFacts, toothNerves, universalOf } from './dental';
import { IconBack, IconChevron, IconClose, IconEye, IconFocus, IconIsolate, IconNeighbours, IconPage, IconShare } from './icons';
import { isListed, useAtlas } from './store';
import { SYSTEMS, SYSTEM_BY_ID, colorOf } from './systems';
import type { StructureEntry, SystemId } from './types';
import { paragraphs, prepareDefinition } from './definition';
import { shareView } from './share';
import { TermScope, Terms } from './Terms';
import { pagePath } from '../seo/slug';

const TOUCH = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

const NOTES = { guide: '', teeth: new Set<number>() };

export function Details() {
  const { state, dispatch, byId, landmarkById, manifest, guides } = useAtlas();
  const id = state.selected;
  const root = useRef<HTMLDivElement>(null);
  const [shared, setShared] = useState<'' | 'copied' | 'failed'>('');
  // a newly picked structure starts at the top of the panel (not where the last one was scrolled to)
  useEffect(() => {
    const panel = root.current?.closest('.atlas-panel');
    if (panel) panel.scrollTop = 0;
    setShared('');
  }, [id]);
  if (!id) {
    return (
      <div className="atlas-details is-empty">
        <h2 className="atlas-title">Explore the head & jaws</h2>
        <p className="atlas-lede">
          {TOUCH
            ? 'Tap any structure in 3D, or search in Browse. Muscles, vessels, TMJ and glands can be switched on in the list.'
            : 'Click any structure in 3D, or search on the left. Double-click to zoom in. Muscles, vessels, TMJ and glands can be switched on in the list.'}
        </p>
        {Object.keys(state.hidden).length > 0 && (
          <p className="atlas-hidden-note">
            {Object.keys(state.hidden).length === 1 ? '1 structure is hidden.' : `${Object.keys(state.hidden).length} structures are hidden.`}{' '}
            <button className="atlas-link-btn" onClick={() => dispatch({ type: 'unhideAll' })}>
              Show {Object.keys(state.hidden).length === 1 ? 'it' : 'them'} again
            </button>
          </p>
        )}
        <ul className="atlas-tips">
          <li>
            {TOUCH ? (
              <>
                <strong>Drag</strong> to rotate · <strong>pinch</strong> to zoom · <strong>two fingers</strong> to move
              </>
            ) : (
              <>
                <strong>Drag</strong> to rotate · <strong>scroll</strong> to zoom · <strong>right-drag</strong> to pan
              </>
            )}
          </li>
          <li>
            Or learn with pictures: <strong>Guides</strong> are short step-by-step stories
          </li>
          <li>
            <button className="atlas-link-btn" onClick={() => window.dispatchEvent(new Event('odont:tour'))}>
              Take the 1-minute tour
            </button>
          </li>
          <li>
            Search by name, abbreviation (<em>IAN</em>, <em>TMJ</em>, <em>V3</em>) or FDI number (<em>36</em>)
          </li>
          <li>
            <strong>Isolate</strong> fades everything except the selected structure
          </li>
          <li>
            <strong>Highlight neighbours</strong> shows what touches it, see-through; point at a neighbour in the list to find it in 3D
          </li>
        </ul>
      </div>
    );
  }

  const s = byId[id];
  const lm = landmarkById[id];
  const name = s?.name ?? lm?.name ?? '';
  const def = s?.definition ?? lm?.definition ?? '';
  // teeth: the imported text is about tooth classes in general (mammals) — the tooth facts replace it
  const { summary, sections } = s?.system === 'teeth' ? { summary: [], sections: [] } : prepareDefinition(s?.base ?? (lm ? lm.name.replace(/ \((left|right)\)$/, '') : ''), def);
  const note = s
    ? DENTAL_NOTES[s.base] ?? (s.attach ? DENTAL_NOTES[s.attach.muscle] : undefined)
    : lm
      ? landmarkNote(lm.name)
      : undefined;
  const tooth = s ? toothFacts(s) : null;
  const chip = s ? SYSTEM_BY_ID[s.system].label : 'Bony landmark';
  const fdi = s ? fdiLabel(s) : null;
  const page = s ? pagePath(s) : lm ? pagePath(lm, true) : null;
  const prevId = state.history[state.history.length - 1];
  const prevName = prevId ? (byId[prevId]?.name ?? landmarkById[prevId]?.name) : undefined;

  const share = async () => {
    const r = await shareView(`${name} – Odont 3D`);
    if (r === 'copied' || r === 'failed') {
      setShared(r);
      setTimeout(() => setShared(''), 2500);
    }
  };
  const nerves = s?.fdi ? toothNerves(s.fdi) : null;
  // the nerve entry on the same side as this structure (paired nerves), else any
  const nerveId = (base: string) =>
    manifest.structures.find((x) => x.base === base && (!s?.side || !x.side || x.side === s.side))?.id ?? manifest.structures.find((x) => x.base === base)?.id;
  const pickNerve = (base: string) => {
    const nid = nerveId(base);
    if (!nid) return;
    if (state.systems.nerves === 'off') dispatch({ type: 'setSystem', system: 'nerves', vis: 'on' });
    dispatch({ type: 'select', id: nid, focus: true });
  };
  const nerveButtons = (bases: string[]) =>
    bases.map((b) => (
      <button key={b} onClick={() => pickNerve(b)}>
        {b.replace(/ nerve$/, '')}
      </button>
    ));
  const inGuides = guides.filter(isListed)
    .map((g) => ({ g, n: g.steps.findIndex((st) => !!st.colorOf[id] || !!st.landmarkColor[id]) }))
    .filter((x) => x.n >= 0);

  return (
    <div className="atlas-details" ref={root}>
      {prevName && (
        <button className="atlas-back" onClick={() => dispatch({ type: 'back' })} title={`Back to ${prevName}`}>
          <IconBack />
          <span>Back to {prevName}</span>
        </button>
      )}
      <div className="atlas-details-head">
        <div className="atlas-chips">
          <span className="atlas-chip">{chip}</span>
          {fdi && <span className="atlas-chip is-quiet">{fdi}</span>}
          {s?.fdi && (
            <span className="atlas-chip is-quiet" title="Universal (US) and Palmer notation">
              US #{universalOf(s.fdi)} · Palmer {palmerOf(s.fdi)}
            </span>
          )}
          {s?.side && !fdi && <span className="atlas-chip is-quiet">{s.side} side</span>}
          {s?.attach && (
            <span className={`atlas-chip ${s.attach.kind === 'origin' ? 'is-origin' : 'is-insertion'}`}>
              {s.attach.kind === 'origin' ? 'Origin' : 'Insertion'}
            </span>
          )}
          {s?.note === 'schematic' && (
            <span className="atlas-chip is-warn" title="Drawn for this atlas along its typical course; not taken from scan data">
              Schematic path
            </span>
          )}
          {s?.note === 'misplaced' && (
            <span className="atlas-chip is-warn" title="The source data places this structure away from its textbook position">
              Position not reliable
            </span>
          )}
          {s?.note === 'added' && (
            <span className="atlas-chip is-warn" title="Not in the source 3D data: a copy of the neighbouring tooth, placed approximately">
              Approximate model
            </span>
          )}
          {lm?.computed && (
            <span className="atlas-chip is-warn" title="Position computed from the 3D model (nerve entry points and bone shape)">
              Computed position
            </span>
          )}
          {lm?.approx && (
            <span className="atlas-chip is-warn" title="The source data placed this point off the bone; it was moved to the nearest bone surface">
              Approximate position
            </span>
          )}
        </div>
        <button className="atlas-icon-btn" onClick={() => dispatch({ type: 'select', id: null })} aria-label="Close details">
          <IconClose />
        </button>
      </div>
      <h2 className="atlas-title">{name}</h2>

      <div className="atlas-actions">
        <button className="atlas-btn-tonal" onClick={() => dispatch({ type: 'focus', id })}>
          <IconFocus /> Zoom
        </button>
        {s && (
          <button
            className="atlas-btn-tonal"
            aria-pressed={state.isolate}
            onClick={() => dispatch({ type: 'isolate', on: !state.isolate })}
          >
            <IconIsolate /> {state.isolate ? 'Show all' : 'Isolate'}
          </button>
        )}
        {s && (
          <button
            className="atlas-btn-tonal"
            aria-pressed={state.nb === 'highlight'}
            title="Show what touches or lies close to it: see-through, with a soft blink"
            onClick={() => dispatch({ type: 'nbMode', mode: state.nb === 'highlight' ? 'off' : 'highlight' })}
          >
            <IconNeighbours /> {state.nb === 'highlight' ? 'Stop highlighting' : 'Highlight neighbours'}
          </button>
        )}
        {s && (
          <button
            className="atlas-btn-tonal"
            title="Hide it in 3D (show it again from the list on Browse)"
            onClick={() => {
              dispatch({ type: 'toggleHidden', ids: [s.id] });
              dispatch({ type: 'select', id: null });
            }}
          >
            <IconEye off /> Hide
          </button>
        )}
        <button className="atlas-btn-tonal" onClick={share} aria-live="polite">
          <IconShare /> {shared === 'copied' ? 'Link copied' : shared === 'failed' ? 'Copy failed' : 'Share'}
        </button>
        {page && (
          <a className="atlas-btn-tonal" href={page}>
            <IconPage /> Read page
          </a>
        )}
      </div>

      {nerves && s?.fdi && (
        <div className="atlas-nerve-box">
          <h3>Nerve supply</h3>
          <dl>
            <div>
              <dt>Tooth</dt>
              <dd>{nerveButtons(nerves.tooth)}</dd>
            </div>
            <div>
              <dt>Gum, cheek/lip side</dt>
              <dd>{nerveButtons(nerves.outer)}</dd>
            </div>
            <div>
              <dt>{nerves.innerLabel}</dt>
              <dd>{nerveButtons(nerves.inner)}</dd>
            </div>
          </dl>
          {nerves.toothNote && <p className="atlas-nerve-note">{nerves.toothNote}</p>}
          <button className="atlas-link-btn" onClick={() => dispatch({ type: 'guide', id: 'nerve-supply-of-the-teeth', step: nerves.guideStep })}>
            See it as a picture story →
          </button>
        </div>
      )}

      {inGuides.length > 0 && !nerves && (
        <div className="atlas-guide-links">
          <span>In a visual guide:</span>
          {inGuides.map(({ g, n }) => (
            <button key={g.id} className="atlas-link-btn" onClick={() => dispatch({ type: 'guide', id: g.id, step: n })}>
              {g.title}
            </button>
          ))}
        </div>
      )}


      {tooth && (
        <dl className="atlas-facts">
          <div>
            <dt>Roots</dt>
            <dd>{tooth.roots}</dd>
          </div>
          <div>
            <dt>Cusps</dt>
            <dd>{tooth.cusps}</dd>
          </div>
          <div>
            <dt>Erupts</dt>
            <dd>{tooth.eruption}</dd>
          </div>
        </dl>
      )}

      {(note || tooth?.note) && (
        <div className="atlas-callout">
          <h3>For dentists</h3>
          <TermScope texts={[note ?? '', tooth?.note ?? '']} context={NOTES}>
            <p>
              <Terms text={note ?? tooth?.note ?? ''} />
            </p>
            {note && tooth?.note && (
              <p>
                <Terms text={tooth.note} />
              </p>
            )}
          </TermScope>
        </div>
      )}

      {s && <NeighbourList key={s.id} entry={s} />}

      {summary.length > 0 ? (
        <div className="atlas-prose">
          {paragraphs(summary, 3).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      ) : (
        !note && !tooth && <p className="atlas-empty">No description available yet for this structure.</p>
      )}

      {sections.slice(0, 8).map((sec) => (
        // key includes the structure id so sections start closed for each new structure
        <details key={`${id}:${sec.title}`} className="atlas-section">
          <summary>{sec.title}</summary>
          <div className="atlas-prose">
            {sec.blocks.map((b, i) =>
              b.kind === 'h' ? (
                <h4 key={i}>{b.text}</h4>
              ) : (
                paragraphs(b.lines).map((p, j) => <p key={`${i}-${j}`}>{p}</p>)
              ),
            )}
          </div>
        </details>
      ))}

      {(s?.note || lm?.computed || lm?.approx) && (
        <p className="atlas-attrib">
          {s?.note === 'schematic'
            ? 'Drawn for this atlas along its typical course (to the real tooth roots or beside its companion artery), not taken from the scan data — the exact position is approximate.'
            : s?.note === 'misplaced'
              ? 'In the source 3D data these lymph nodes sit too close to the midline: submandibular nodes really lie along the lower border of the mandible beside the submandibular gland and facial vessels; submental nodes lie in the midline between the anterior bellies of digastric. Use the 3D position only as a rough guide.'
            : s?.note === 'added'
              ? 'Third molars are missing from the free scan data. This is a copy of the second molar, slightly smaller, placed one tooth further back — real wisdom teeth vary a lot in shape, size and position.' +
                (s.base.startsWith('Upper') ? ' The source maxilla ends just behind the second molar, so this tooth sticks out slightly behind the bone.' : '')
              : lm?.computed
              ? 'This landmark is placed by computation (e.g. where the nerve enters the bone) and is approximate.'
              : 'The source data placed this point off the bone; it was moved to the nearest bone surface, so its exact position is approximate.'}
        </p>
      )}
      {def && (
        <p className="atlas-attrib">
          Description adapted from Wikipedia via Z-Anatomy (CC BY-SA 4.0).{' '}
          {note || tooth ? '“For dentists” notes written for this atlas.' : ''}
        </p>
      )}

    </div>
  );
}

const NB_OPEN_KEY = 'atlas-neighbours-open';
function readOpen() {
  try {
    return localStorage.getItem(NB_OPEN_KEY) !== '0';
  } catch {
    return true;
  }
}

/** What the selected structure runs inside / touches / lies close to, measured on the 3D model. */
function NeighbourList({ entry }: { entry: StructureEntry }) {
  const { state, dispatch, byId } = useAtlas();
  // desktop: the neighbour under the mouse is shown in 3D (warm outline + its name)
  useEffect(() => () => dispatch({ type: 'peek', id: null }), [dispatch]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  // The whole box can be collapsed; the choice is remembered for the next structures.
  const [open, setOpen] = useState(readOpen);
  const toggleOpen = () => {
    setOpen((o) => {
      try {
        localStorage.setItem(NB_OPEN_KEY, o ? '0' : '1');
      } catch {
        /* storage blocked: still works for this visit */
      }
      return !o;
    });
  };
  const LIMIT = 3;
  const n = state.neighbours?.forId === entry.id ? state.neighbours : null;
  const pick = (id: string) => dispatch({ type: 'select', id });
  // optional filter: only one kind of neighbour (nerves, muscles…), in the list and in 3D
  const only = (ids: string[]) => (state.nbType ? ids.filter((id) => byId[id]?.system === state.nbType) : ids);
  const kinds = n
    ? SYSTEMS.map((sys) => ({ sys, count: [...n.inside, ...n.touches, ...n.near].filter((id) => byId[id]?.system === sys.id).length })).filter((k) => k.count > 0)
    : [];
  const group = (label: string, all: string[]) => {
    const ids = only(all);
    return ids.length > 0 && (
      <div className="atlas-nb-group">
        <h4>
          {label} <span className="atlas-count">{ids.length}</span>
        </h4>
        <div className="atlas-nb-chips">
          {(expanded[label] ? ids : ids.slice(0, LIMIT)).map((id) => {
            const o = byId[id];
            if (!o) return null;
            return (
              <button
                key={id}
                className={`atlas-nb-chip${state.peek === id ? ' is-peek' : ''}`}
                onClick={() => pick(id)}
                onPointerEnter={(e) => e.pointerType === 'mouse' && dispatch({ type: 'peek', id })}
                onPointerLeave={() => dispatch({ type: 'peek', id: null })}
                onFocus={() => dispatch({ type: 'peek', id })}
                onBlur={() => dispatch({ type: 'peek', id: null })}
                title={`Select ${o.name}`}
              >
                <span className="atlas-dot" style={{ background: colorOf(o) }} />
                {o.name}
              </button>
            );
          })}
          {ids.length > LIMIT && (
            <button
              className="atlas-nb-more"
              aria-expanded={!!expanded[label]}
              onClick={() => setExpanded((e) => ({ ...e, [label]: !e[label] }))}
            >
              {expanded[label] ? 'Show less' : `+${ids.length - LIMIT} more`}
            </button>
          )}
        </div>
      </div>
    );
  };
  const total = n ? n.inside.length + n.touches.length + n.near.length : 0;
  return (
    <section className="atlas-nb">
      <div className="atlas-nb-head">
        <button className="atlas-nb-toggle" aria-expanded={open} onClick={toggleOpen}>
          <IconChevron open={open} />
          <h3>Neighbours</h3>
          {n && <span className="atlas-count">{total}</span>}
        </button>
        {open && n && total > 0 && (
          <span className="atlas-nb-modes" role="group" aria-label="Show neighbours in 3D">
            <button
              className="atlas-btn-tonal is-small"
              aria-pressed={state.nb === 'highlight'}
              title="Neighbours see-through and blinking softly; everything else stays"
              onClick={() => dispatch({ type: 'nbMode', mode: state.nb === 'highlight' ? 'off' : 'highlight' })}
            >
              Highlight
            </button>
            <button
              className="atlas-btn-tonal is-small"
              aria-pressed={state.nb === 'isolate'}
              title="Hide everything except this structure and its neighbours"
              onClick={() => dispatch({ type: 'nbMode', mode: state.nb === 'isolate' ? 'off' : 'isolate' })}
            >
              Only these
            </button>
          </span>
        )}
      </div>
      {open &&
        (!n ? (
          <p className="atlas-nb-status">Measuring in the 3D model…</p>
        ) : total === 0 ? (
          <p className="atlas-nb-status">No neighbouring structures found within 4 mm.</p>
        ) : (
          <>
            {kinds.length > 1 && (
              <label className="atlas-nb-filter">
                <span>Show</span>
                <span className="atlas-nb-filter-box">
                <select
                  value={state.nbType ?? ''}
                  onChange={(e) => dispatch({ type: 'nbType', system: (e.target.value || null) as SystemId | null })}
                  aria-label="Which kind of neighbours to show"
                >
                  <option value="">All kinds ({total})</option>
                  {kinds.map(({ sys, count }) => (
                    <option key={sys.id} value={sys.id}>
                      Only {/^.[A-Z]/.test(sys.label) ? sys.label : sys.label.toLowerCase()} ({count})
                    </option>
                  ))}
                </select>
                <IconChevron open />
                </span>
              </label>
            )}
            {group('Runs inside', n.inside)}
            {group('Touches', n.touches)}
            {group('Close by (under 4 mm)', n.near)}
            <p className="atlas-nb-note">Measured on the 3D model — an average anatomy, so treat it as a guide.</p>
          </>
        ))}
    </section>
  );
}
