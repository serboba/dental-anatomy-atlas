import { useState } from 'react';
import { DENTAL_NOTES, fdiLabel, landmarkNote, toothFacts } from './dental';
import { IconBack, IconChevron, IconClose, IconFocus, IconIsolate } from './icons';
import { useAtlas } from './store';
import { SYSTEM_BY_ID, colorOf } from './systems';
import type { StructureEntry } from './types';

type Block = { kind: 'h'; text: string } | { kind: 'p'; lines: string[] };
interface Section {
  title: string;
  blocks: Block[];
}

// Encyclopedia sections that are off-topic for dental students.
const DROP_SECTION = /^(history|other animals|other mammals|other vertebrates|mammal evolution|etymology|external links|references|additional images|see also|society and culture|cosmetics|in animals|evolution)$/i;
const DROP_SUB = /^(tribosphenic|quadrate|bunodont|hypsodont|brachydont|zalambdodont|dilambdodont|lophodont|selenodont|secodont|other animals|other mammals|etymology|cosmetics|history)$/i;

/**
 * Parse an imported definition (wiki-style "== Heading ==", "=== Sub-heading ===")
 * into a summary and collapsible sections. Headings may be glued to the end of a
 * paragraph in the source, so they are first moved onto their own line.
 */
function parseDefinition(text: string) {
  const norm = text.replace(/(={2,})\s*([^=\n]{1,80}?)\s*\1/g, '\n$1 $2 $1\n');
  const summary: string[] = [];
  const sections: Section[] = [];
  let cur: Section | null = null;
  let skipSection = false;
  let skipSub = false;
  for (const raw of norm.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const h = line.match(/^(={2,})\s*(.+?)\s*\1$/);
    if (h) {
      const level = h[1].length;
      const title = h[2];
      if (level === 2) {
        skipSection = DROP_SECTION.test(title);
        skipSub = false;
        cur = skipSection ? null : { title, blocks: [] };
        if (cur) sections.push(cur);
      } else {
        skipSub = DROP_SUB.test(title);
        if (cur && !skipSection && !skipSub) cur.blocks.push({ kind: 'h', text: title });
      }
      continue;
    }
    if (skipSection || skipSub) continue;
    if (!cur) {
      summary.push(line);
      continue;
    }
    const last = cur.blocks[cur.blocks.length - 1];
    if (last && last.kind === 'p') last.lines.push(line);
    else cur.blocks.push({ kind: 'p', lines: [line] });
  }
  return { summary, sections: sections.filter((s) => s.blocks.some((b) => b.kind === 'p')) };
}

/** Merge one-sentence lines into readable paragraphs (the source has one sentence per line). */
function paragraphs(lines: string[], max = 99) {
  const out: string[] = [];
  let cur = '';
  for (const l of lines) {
    cur = cur ? `${cur} ${l}` : l;
    if (cur.length > 260) {
      out.push(cur);
      cur = '';
    }
  }
  if (cur) out.push(cur);
  return out.slice(0, max);
}

export function Details() {
  const { state, dispatch, byId, landmarkById } = useAtlas();
  const id = state.selected;
  if (!id) {
    return (
      <div className="atlas-details is-empty">
        <h2 className="atlas-title">Explore the head & jaws</h2>
        <p className="atlas-lede">
          Click any structure in 3D, or search on the left. Double-click to zoom in. Muscles, vessels, TMJ and glands
          can be switched on in the list.
        </p>
        <ul className="atlas-tips">
          <li>
            <strong>Drag</strong> to rotate · <strong>scroll</strong> to zoom · <strong>right-drag</strong> to pan
          </li>
          <li>
            Search by name, abbreviation (<em>IAN</em>, <em>TMJ</em>, <em>V3</em>) or FDI number (<em>36</em>)
          </li>
          <li>
            <strong>Isolate</strong> fades everything except the selected structure
          </li>
        </ul>
      </div>
    );
  }

  const s = byId[id];
  const lm = landmarkById[id];
  const name = s?.name ?? lm?.name ?? '';
  const def = s?.definition ?? lm?.definition ?? '';
  const { summary, sections } = parseDefinition(def);
  const note = s
    ? DENTAL_NOTES[s.base] ?? (s.attach ? DENTAL_NOTES[s.attach.muscle] : undefined)
    : lm
      ? landmarkNote(lm.name)
      : undefined;
  const tooth = s ? toothFacts(s) : null;
  const chip = s ? SYSTEM_BY_ID[s.system].label : 'Bony landmark';
  const fdi = s ? fdiLabel(s) : null;
  const prevId = state.history[state.history.length - 1];
  const prevName = prevId ? (byId[prevId]?.name ?? landmarkById[prevId]?.name) : undefined;

  return (
    <div className="atlas-details">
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
          {lm?.computed && (
            <span className="atlas-chip is-warn" title="Position computed from the 3D model (nerve entry points and bone shape)">
              Computed position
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
          <IconFocus /> Zoom to
        </button>
        {s && (
          <button
            className="atlas-btn-tonal"
            aria-pressed={state.isolate && !state.withNeighbours}
            onClick={() => dispatch({ type: 'isolate', on: !(state.isolate && !state.withNeighbours) })}
          >
            <IconIsolate /> {state.isolate && !state.withNeighbours ? 'Show all' : 'Isolate'}
          </button>
        )}
      </div>

      {s && <NeighbourList key={s.id} entry={s} />}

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
          <p>{note ?? tooth?.note}</p>
          {note && tooth?.note && <p>{tooth.note}</p>}
        </div>
      )}

      {summary.length > 0 ? (
        <div className="atlas-prose">
          {paragraphs(summary, 3).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      ) : (
        !note && <p className="atlas-empty">No description available yet for this structure.</p>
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

      {(s?.note === 'schematic' || lm?.computed) && (
        <p className="atlas-attrib">
          {s?.note === 'schematic'
            ? 'This nerve is not in the source 3D data; its course is drawn schematically to the real tooth apices / companion artery.'
            : 'This landmark is placed by computation (e.g. where the nerve enters the bone) and is approximate.'}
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
  const group = (label: string, ids: string[]) =>
    ids.length > 0 && (
      <div className="atlas-nb-group">
        <h4>
          {label} <span className="atlas-count">{ids.length}</span>
        </h4>
        <div className="atlas-nb-chips">
          {(expanded[label] ? ids : ids.slice(0, LIMIT)).map((id) => {
            const o = byId[id];
            if (!o) return null;
            return (
              <button key={id} className="atlas-nb-chip" onClick={() => pick(id)} title={`Select ${o.name}`}>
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
          <button
            className="atlas-btn-tonal is-small"
            aria-pressed={state.withNeighbours}
            onClick={() => dispatch({ type: 'showNeighbours', on: !state.withNeighbours })}
          >
            {state.withNeighbours ? 'Show all' : 'Show in 3D'}
          </button>
        )}
      </div>
      {open &&
        (!n ? (
          <p className="atlas-nb-status">Measuring in the 3D model…</p>
        ) : total === 0 ? (
          <p className="atlas-nb-status">No neighbouring structures found within 4 mm.</p>
        ) : (
          <>
            {group('Runs inside', n.inside)}
            {group('Touches', n.touches)}
            {group('Close by (under 4 mm)', n.near)}
            <p className="atlas-nb-note">Measured on the 3D model — an average anatomy, so treat it as a guide.</p>
          </>
        ))}
    </section>
  );
}
