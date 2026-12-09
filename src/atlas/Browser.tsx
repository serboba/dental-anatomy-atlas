import { useEffect, useMemo, useRef, useState } from 'react';
import { IconChevron, IconEye, IconSearch, IconClose } from './icons';
import { useAtlas, isListed } from './store';
import { SYNONYMS, SYSTEMS, colorOf } from './systems';
import type { StructureEntry, SystemId, Visibility } from './types';

const VIS_LABEL: Record<Visibility, string> = { on: 'Show', ghost: 'See-through', off: 'Hide' };

/** Pairs of left/right structures shown as one row. */
interface Row {
  base: string;
  items: StructureEntry[];
}

function groupRows(list: StructureEntry[]): Row[] {
  const map = new Map<string, StructureEntry[]>();
  for (const s of list) {
    const key = s.system === 'teeth' ? s.name : s.base; // teeth stay individual (FDI)
    map.set(key, [...(map.get(key) ?? []), s]);
  }
  return [...map.entries()].map(([base, items]) => ({ base, items: items.sort((a) => (a.side === 'left' ? -1 : 1)) }));
}

const norm = (t: string) => t.toLowerCase().replace(/[—–-]/g, ' ').replace(/\s+/g, ' ').trim();

/** Every word of the query must match the name (or one of its synonyms). */
function matches(s: StructureEntry, q: string) {
  const hay = norm(`${s.name} ${s.system} ${s.fdi ?? ''} ${s.fdi ? 'fdi ' + s.fdi : ''}`);
  const nq = norm(q);
  if (nq.length > 3 && hay.includes(nq)) return true;
  const synHit = (word: string) =>
    Object.entries(SYNONYMS).some(([k, terms]) => (k === word || (word.length > 2 && k.startsWith(word))) && terms.some((t) => hay.includes(t)));
  for (const [k, terms] of Object.entries(SYNONYMS)) if (k === nq && terms.some((t) => hay.includes(t))) return true;
  // short words (≤3 letters, e.g. "ian", "36") must match at a word start: "ian" ≠ "triangle"
  const wordHit = (w: string) => (w.length <= 3 ? new RegExp(`(^|[^a-z0-9])${w.replace(/[^a-z0-9]/g, '')}`).test(hay) : hay.includes(w));
  return nq.split(' ').every((w) => wordHit(w) || synHit(w));
}

/** Lower is better: name starts with the query, then synonym hits (in the synonym list's order), then the rest. */
function rank(s: StructureEntry, q: string) {
  const n = norm(s.name);
  const nq = norm(q);
  if (n.startsWith(nq)) return 0;
  const syn = SYNONYMS[nq]?.findIndex((t) => n.includes(t)) ?? -1;
  if (syn >= 0) return 0.1 + syn * 0.01; // e.g. "numb": inferior alveolar nerve first
  if (new RegExp(`(^|\\s)${nq.replace(/[^a-z0-9 ]/g, '')}`).test(n)) return 1;
  return 2;
}

/** Universal (US) tooth number → FDI (permanent teeth). */
function universalToFdi(u: number) {
  if (u < 1 || u > 32) return null;
  if (u <= 8) return 10 + (9 - u);
  if (u <= 16) return 20 + (u - 8);
  if (u <= 24) return 30 + (25 - u);
  return 40 + (u - 24);
}
/** "#30", "universal 30", "uni 30" → "46" */
function normaliseToothQuery(q: string) {
  // "tooth 36" / "fdi 36" = FDI; any "#" ("tooth #14", "#14") = Universal (US) numbering
  const t = q.match(/^(?:tooth|teeth|dent|zahn|diş|dis|fdi)\s*(\d{2})$/i);
  if (t) return t[1];
  const m = q.match(/^(?:(?:tooth|teeth)\s*#|#|universal\s*#?|uni\s*#?|us\s*#?)\s*(\d{1,2})$/i);
  const f = m ? universalToFdi(Number(m[1])) : null;
  return f ? String(f) : q;
}
/** Queries about local anaesthesia: show the picture stories first. */
const ANAESTHESIA = /^(numb|anaesthe|anesthe|injection|block|ianb|local)/i;
const WISDOM = /wisdom|third molar|3rd molar|^\s*(18|28|38|48)\s*$|^\s*eights?\s*$/i;

function orderTeeth(a: StructureEntry, b: StructureEntry) {
  return (a.fdi ?? 0) - (b.fdi ?? 0);
}

export function Browser() {
  const { manifest, state, dispatch, guides } = useAtlas();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({ nerves: true });
  const q = normaliseToothQuery(query.trim().toLowerCase());
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (state.searchNonce) {
      input.current?.focus();
      input.current?.select(); // an old query is selected, so typing replaces it
    }
  }, [state.searchNonce]);

  // A structure picked in 3D (or from Neighbours): open its group in the list and scroll to its row,
  // so it can be found — and hidden — there too.
  const scroller = useRef<HTMLDivElement>(null);
  const selSystem = state.selected ? manifest.structures.find((x) => x.id === state.selected)?.system : undefined;
  useEffect(() => {
    if (!selSystem) return;
    setOpen((o) => (o[selSystem] ? o : { ...o, [selSystem]: true }));
  }, [state.selected, selSystem]);
  useEffect(() => {
    const box = scroller.current;
    if (!box || !state.selected || box.offsetParent === null) return; // list not on screen (phone: Details tab)
    const t = setTimeout(() => {
      const row = box.querySelector<HTMLElement>(`[data-sid~="${CSS.escape(state.selected!)}"]`);
      if (!row) return;
      const r = row.getBoundingClientRect();
      const b = box.getBoundingClientRect();
      if (r.top < b.top + 8 || r.bottom > b.bottom - 8) box.scrollTo({ top: box.scrollTop + r.top - b.top - b.height / 3, behavior: 'smooth' });
    }, 60);
    return () => clearTimeout(t);
  }, [state.selected, open]);

  const hiddenCount = Object.keys(state.hidden).length;
  const changed = SYSTEMS.some((x) => state.systems[x.id] !== x.defaultVis) || state.isolate || state.xray;

  const bySystem = useMemo(() => {
    const m = {} as Record<SystemId, StructureEntry[]>;
    for (const s of manifest.structures) (m[s.system] ??= []).push(s);
    m.teeth?.sort(orderTeeth);
    return m;
  }, [manifest]);

  const results = useMemo(() => {
    if (!q) return null;
    const hits = manifest.structures
      .filter((s) => matches(s, q))
      // muscle attachment patches after the muscles themselves
      .sort((a, b) => Number(a.system === 'attachments') - Number(b.system === 'attachments') || rank(a, q) - rank(b, q) || a.name.localeCompare(b.name));
    const nq = norm(q);
    const lms = manifest.landmarks.filter((l) =>
      nq.length <= 3 ? new RegExp(`(^|[^a-z0-9])${nq.replace(/[^a-z0-9]/g, '')}`).test(norm(l.name)) : norm(l.name).includes(nq),
    );
    const lmsFirst = lms.some((l) => norm(l.name).startsWith(norm(q))) && !hits.some((h) => rank(h, q) === 0);
    // visual guides whose title or a step mentions the query (every word must appear)
    const words = nq.split(' ').filter((w) => w.length > 1);
    const guideHits = guides.filter(isListed).filter((g) => {
      const hay = norm(`${g.title} ${g.blurb} ${g.steps.map((st) => `${st.title} ${st.caption} ${st.groups.map((x) => x.label).join(' ')}`).join(' ')}`);
      return words.length > 0 && words.every((w) => hay.includes(w) || Object.entries(SYNONYMS).some(([k, t]) => k === w && t.some((x) => hay.includes(x))));
    });
    return { rows: groupRows(hits).slice(0, 60), lms: lms.slice(0, 20), lmsFirst, guideHits, wisdom: WISDOM.test(q), guidesFirst: ANAESTHESIA.test(q) };
  }, [q, manifest, guides]);

  const startGuide = (id: string) => {
    dispatch({ type: 'guide', id, step: 0 });
    input.current?.blur();
  };
  const first = results?.rows[0]?.items[0];
  const firstLandmark = !first ? results?.lms[0] : undefined;

  const pick = (s: StructureEntry) => {
    if (state.systems[s.system] === 'off') dispatch({ type: 'setSystem', system: s.system, vis: 'on' });
    dispatch({ type: 'select', id: s.id, focus: true });
    dispatch({ type: 'sheet', pos: 'half' }); // phone: show the 3D result
    input.current?.blur();
  };

  const GuideHits =
    results && results.guideHits.length > 0 ? (
            <>
              <h3 className="atlas-subhead">Visual guides</h3>
              <ul className="atlas-list">
                {results.guideHits.map((g) => (
                  <li key={g.id}>
                    <button className="atlas-row atlas-guide-hit" onClick={() => startGuide(g.id)}>
                      <span className="atlas-guide-hit-icon" aria-hidden>▶</span>
                      <span className="atlas-row-name">{g.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
    ) : null;

  const LandmarkHits =
    results && results.lms.length > 0 ? (

            <>
              <h3 className="atlas-subhead">Bony landmarks</h3>
              <ul className="atlas-list">
                {results.lms.map((l) => (
                  <li key={l.id}>
                    <button
                      className="atlas-row"
                      aria-current={state.selected === l.id}
                      onClick={() => {
                        dispatch({ type: 'landmarks', on: true, auto: true });
                        dispatch({ type: 'select', id: l.id, focus: true });
                        dispatch({ type: 'sheet', pos: 'half' }); // phone: show the 3D result
                        input.current?.blur();
                      }}
                    >
                      <span className="atlas-dot is-landmark" />
                      <span className="atlas-row-name">{l.name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
    ) : null;

  return (
    <div className="atlas-browser">
      <label className="atlas-search">
        <IconSearch />
        <input
          ref={input}
          id="atlas-search-input"
          type="search"
          placeholder="Nerve, muscle, tooth (36), IAN…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            // Enter opens the first result
            if (e.key !== 'Enter') return;
            // same order as shown: guides first for anaesthesia words, landmarks first when they lead
            if (results?.guidesFirst && results.guideHits[0]) startGuide(results.guideHits[0].id);
            else if (results?.lmsFirst && results.lms[0]) {
              dispatch({ type: 'landmarks', on: true, auto: true });
              dispatch({ type: 'select', id: results.lms[0].id, focus: true });
              dispatch({ type: 'sheet', pos: 'half' });
              input.current?.blur();
            } else if (first) pick(first);
            else if (firstLandmark) {
              dispatch({ type: 'landmarks', on: true, auto: true });
              dispatch({ type: 'select', id: firstLandmark.id, focus: true });
              dispatch({ type: 'sheet', pos: 'half' });
              input.current?.blur();
            }
          }}
          aria-label="Search structures"
        />
        {query && (
          <button className="atlas-icon-btn" onClick={() => setQuery('')} aria-label="Clear search">
            <IconClose />
          </button>
        )}
      </label>

      {/* only when something was changed: a quick way back (no space used otherwise) */}
      {(hiddenCount > 0 || changed) && !results && (
        <div className="atlas-reset-bar">
          <span>{hiddenCount > 0 ? `${hiddenCount} hidden` : 'Layers changed'}</span>
          {hiddenCount > 0 && (
            <button className="atlas-link-btn" onClick={() => dispatch({ type: 'unhideAll' })}>
              Show all
            </button>
          )}
          <button className="atlas-link-btn" onClick={() => dispatch({ type: 'reset' })} title="Back to the starting view: default layers, nothing hidden or selected">
            Reset view
          </button>
        </div>
      )}
      {results ? (
        <div className="atlas-scroll">
          {results.wisdom && (
            <div className="atlas-callout">
              <h3>Wisdom teeth are approximate</h3>
              <p>Third molars (18, 28, 38, 48) aren’t in the free scan data, so we added copies of the second molars, one tooth further back. Their shape and position are approximate. What lies close to a lower third molar:</p>
              <div className="atlas-chip-links">
                {['lower_third_molar_tooth_left', 'inferior_alveolar_nerve_left', 'lingual_nerve_left', 'lm_retromolar_triangle_left', 'pterygomandibular_raphe_left'].map((id) => {
                  const s = manifest.structures.find((x) => x.id === id);
                  const l = manifest.landmarks.find((x) => x.id === id);
                  if (!s && !l) return null;
                  return (
                    <button
                      key={id}
                      onClick={() => {
                        if (s) pick(s);
                        else {
                          dispatch({ type: 'landmarks', on: true, auto: true });
                          dispatch({ type: 'select', id, focus: true });
                        }
                      }}
                    >
                      {(s?.base ?? l!.name.replace(/ \((left|right)\)$/, '')).replace(/ tooth$/, '')}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {results.rows.length === 0 && results.lms.length === 0 && !results.wisdom && (
            <div className="atlas-empty">
              <p>No structure matches “{query}”. Try another name, an FDI number (e.g. 46), a US number (#30) or an abbreviation like IAN.</p>
              {results.guideHits.length === 0 && (
                <p>
                  Or start a picture story:{' '}
                  {guides.slice(0, 2).map((g, i) => (
                    <span key={g.id}>
                      {i > 0 && ' · '}
                      <button className="atlas-link-btn" onClick={() => startGuide(g.id)}>
                        {g.title}
                      </button>
                    </span>
                  ))}
                </p>
              )}
            </div>
          )}
          {results.guidesFirst && GuideHits}
          {results.lmsFirst && LandmarkHits}
          <ul className="atlas-list">
            {results.rows.map((r) => (
              <StructureRow key={r.base} row={r} onPick={pick} showSystem />
            ))}
          </ul>
          {!results.lmsFirst && LandmarkHits}
          {!results.guidesFirst && GuideHits}
        </div>
      ) : (
        <div className="atlas-scroll" ref={scroller}>
          {SYSTEMS.map((sys) => {
            const list = bySystem[sys.id] ?? [];
            const isOpen = !!open[sys.id];
            const vis = state.systems[sys.id];
            return (
              <section key={sys.id} className="atlas-system">
                <div className="atlas-system-head">
                  <button
                    className="atlas-system-toggle"
                    aria-expanded={isOpen}
                    onClick={() => setOpen((o) => ({ ...o, [sys.id]: !o[sys.id] }))}
                  >
                    <IconChevron open={isOpen} />
                    <span className="atlas-dot" style={{ background: sys.color }} />
                    <span className="atlas-system-name">{sys.label}</span>
                    <span className="atlas-count">{list.length}</span>
                  </button>
                  <div className="atlas-seg" role="radiogroup" aria-label={`${sys.label} visibility`}>
                    {(['on', 'ghost', 'off'] as Visibility[]).map((v) => (
                      <button
                        key={v}
                        role="radio"
                        aria-checked={vis === v}
                        title={VIS_LABEL[v]}
                        onClick={() => dispatch({ type: 'setSystem', system: sys.id, vis: v })}
                      >
                        {VIS_LABEL[v]}
                      </button>
                    ))}
                  </div>
                </div>
                {isOpen && (
                  <ul className="atlas-list">
                    {groupRows(list).map((r) => (
                      <StructureRow key={r.base} row={r} onPick={pick} />
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
          <section className="atlas-system">
            <div className="atlas-system-head">
              <span className="atlas-system-toggle is-static">
                <span style={{ width: 16 }} />
                <span className="atlas-dot is-landmark" />
                <span className="atlas-system-name">Bony landmarks</span>
                <span className="atlas-count">{manifest.landmarks.length}</span>
              </span>
              <div className="atlas-seg" role="radiogroup" aria-label="Landmark visibility">
                <button role="radio" aria-checked={state.landmarks} onClick={() => dispatch({ type: 'landmarks', on: true })}>
                  Show
                </button>
                <button role="radio" aria-checked={!state.landmarks} onClick={() => dispatch({ type: 'landmarks', on: false })}>
                  Hide
                </button>
              </div>
            </div>
          </section>
          {/* Real links to the static pages: also what search engines follow from the app. */}
          <nav className="atlas-pages-links" aria-label="Read as pages">
            <a href="/anatomy/">All structures A–Z</a>
            <a href="/teeth/">Tooth numbering chart</a>
          </nav>
        </div>
      )}
    </div>
  );
}

function StructureRow({ row, onPick, showSystem = false }: { row: Row; onPick: (s: StructureEntry) => void; showSystem?: boolean }) {
  const { state, dispatch } = useAtlas();
  const first = row.items[0];
  // one side hidden (e.g. from Details → Hide) counts as hidden here: the eye then shows it again
  const hiddenIds = row.items.filter((s) => state.hidden[s.id]).map((s) => s.id);
  const allHidden = hiddenIds.length > 0;
  const active = row.items.some((s) => s.id === state.selected);
  const label = first.system === 'teeth' ? `${first.fdi} · ${first.base.replace(' tooth', '')}` : row.base;
  return (
    <li data-sid={row.items.map((s) => s.id).join(' ')}>
      <div className="atlas-row" aria-current={active}>
        <button className="atlas-row-main" onClick={() => onPick(row.items.find((s) => s.id === state.selected) ?? first)}>
          <span className="atlas-dot" style={{ background: colorOf(first) }} />
          <span className="atlas-row-name">
            {label}
            {showSystem && <span className="atlas-row-meta">{first.system === 'soft' ? 'soft tissue' : first.system}</span>}
          </span>
        </button>
        {row.items.length > 1 && (
          <span className="atlas-sides">
            {row.items.map((s) => (
              <button
                key={s.id}
                className="atlas-side"
                aria-pressed={state.selected === s.id}
                onClick={() => onPick(s)}
                title={`${s.base} (${s.side})`}
              >
                {s.side === 'left' ? 'L' : 'R'}
              </button>
            ))}
          </span>
        )}
        <button
          className="atlas-icon-btn"
          aria-label={allHidden ? `Show ${row.base}` : `Hide ${row.base}`}
          aria-pressed={!allHidden}
          onClick={() => dispatch({ type: 'toggleHidden', ids: allHidden ? hiddenIds : row.items.map((s) => s.id) })}
        >
          <IconEye off={allHidden} />
        </button>
      </div>
    </li>
  );
}
