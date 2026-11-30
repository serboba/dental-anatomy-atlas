import { DENTAL_NOTES, fdiLabel, landmarkNote, toothFacts } from './dental';
import { IconClose, IconFocus, IconIsolate } from './icons';
import { useAtlas } from './store';
import { SYSTEM_BY_ID } from './systems';

/** Split an imported definition into a summary and titled sections ("== Structure =="). */
function parseDefinition(text: string) {
  const parts = text.split(/\n*==\s*([^=]+?)\s*==\n*/);
  const summary = (parts[0] ?? '').split(/\n\n+/).filter(Boolean);
  const sections: { title: string; paras: string[] }[] = [];
  for (let i = 1; i < parts.length; i += 2) {
    const paras = (parts[i + 1] ?? '').split(/\n\n+/).filter((p) => p.trim() && !/^=+/.test(p));
    if (paras.length) sections.push({ title: parts[i], paras });
  }
  return { summary, sections };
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

  return (
    <div className="atlas-details">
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
            aria-pressed={state.isolate}
            onClick={() => dispatch({ type: 'isolate', on: !state.isolate })}
          >
            <IconIsolate /> {state.isolate ? 'Show all' : 'Isolate'}
          </button>
        )}
      </div>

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

      {sections.slice(0, 6).map((sec) => (
        <details key={sec.title} className="atlas-section">
          <summary>{sec.title}</summary>
          <div className="atlas-prose">
            {paragraphs(sec.paras).map((p, i) => (
              <p key={i}>{p}</p>
            ))}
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
