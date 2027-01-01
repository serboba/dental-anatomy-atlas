import { useState, type CSSProperties } from 'react';
import { instrumentPicture } from '../surgery/instruments';
import { IconPause, IconPlay, IconReplay } from './icons';
import { bump, phaseText, shotTime, usePlayer } from './player';
import { Terms } from './Terms';
import { useAtlas } from './store';
import { said, useVoice } from './voice';

/** Play the step's movement again, stop it anywhere, drag it back and forth, and look through bone and gum. */
export function StepPlayer() {
  const p = usePlayer();
  const { activeGuide } = useAtlas();
  if (!p.total && !p.canSee) return null;
  const now = phaseText(p.t, activeGuide?.surgery?.words, activeGuide?.surgery?.injections);
  const atEnd = p.t >= p.total - 0.001;
  const seek = (t: number) => {
    p.playing = false;
    p.shot = null;
    p.t = t;
    p.moved = true;
    bump();
  };
  return (
    <div className="atlas-player" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
      {p.total > 0 && (
        <>
          <button
            className="atlas-player-play"
            aria-label={p.playing ? 'Pause' : atEnd ? 'Play this step again' : 'Play'}
            onClick={() => {
              if (atEnd && !p.playing) p.t = 0;
              p.shot = null;
              p.playing = !p.playing;
              p.moved = true;
              bump();
            }}
          >
            {p.playing ? <IconPause /> : atEnd ? <IconReplay /> : <IconPlay />}
          </button>
          <label className="atlas-player-bar">
            <span aria-hidden="true">{now}</span>
            <input type="range" min={0} max={p.total} step={0.02} value={p.t} style={{ '--at': `${(100 * p.t) / p.total}%` } as CSSProperties} aria-label="Movement of this step" aria-valuetext={now} onChange={(e) => seek(Number(e.target.value))} />
          </label>
        </>
      )}
      {p.canSee && (
        <button
          className="atlas-player-see"
          aria-pressed={p.seeThrough}
          onClick={() => {
            p.seeThrough = !p.seeThrough;
            bump();
          }}
        >
          {p.total > 0 ? 'See inside' : 'See roots and nerves through the bone'}
        </button>
      )}
    </div>
  );
}

/** The step that numbs the area: where each needle goes in and where its solution is placed, by the numbers in the
 *  picture. Tap one to see it given. */
export function Injections({ depths }: { depths?: number[] }) {
  const p = usePlayer();
  const { activeGuide } = useAtlas();
  const list = activeGuide?.surgery?.injections;
  useVoice();
  if (!list || !p.phases.some((x) => x.key === 'needle' && x.to > x.from)) return null;
  const pick = (k: number) => {
    const t = shotTime(k, list.length);
    if (t === null) return;
    p.shot = p.shot === k ? null : k;
    p.playing = false;
    p.moved = true;
    p.t = p.shot === null ? p.total : t;
    bump();
  };
  return (
    <ol className="atlas-shots" aria-label="Where the needle goes">
      {list.map((x, k) => (
        <li key={x.name}>
          <button aria-pressed={p.shot === k} onClick={() => pick(k)}>
            <span className="atlas-shot-num">{k + 1}</span>
            <strong>{x.name}</strong>
            <small>{p.shot === k ? 'Show all' : 'Show'}</small>
          </button>
          <p {...said(`into-${k}`)}>
            <b>Goes in: </b>
            <Terms text={x.into} />
          </p>
          <p {...said(`to-${k}`)}>
            <b>Target{depths?.[k] ? ` (${depths[k]} mm deep here)` : ''}: </b>
            <Terms text={x.to} />
          </p>
        </li>
      ))}
    </ol>
  );
}

/** The instruments of a step as pictures; tap one to read what it is for. */
export function Instruments({ names }: { names: string[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const items = names.map((name) => ({ name, info: instrumentPicture(name) })).filter((x) => x.info);
  if (!items.length) return null;
  const cur = items.find((x) => x.name === open);
  return (
    <div className="atlas-tools">
      <ul aria-label="Instruments of this step">
        {items.map(({ name, info }) => (
          <li key={name}>
            <button aria-pressed={open === name} onClick={() => setOpen(open === name ? null : name)}>
              <img src={`/shots/instruments/${info!.picture}.png`} alt="" width={72} height={72} loading="lazy" />
              <span>{name}</span>
            </button>
          </li>
        ))}
      </ul>
      {cur && <p>{cur.info!.use}</p>}
    </div>
  );
}
