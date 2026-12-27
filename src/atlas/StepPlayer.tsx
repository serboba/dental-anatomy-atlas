import { useState, type CSSProperties } from 'react';
import { instrumentPicture } from '../surgery/instruments';
import { IconPause, IconPlay, IconReplay } from './icons';
import { bump, phaseText, usePlayer } from './player';
import { useAtlas } from './store';

/** Play the step's movement again, stop it anywhere, drag it back and forth, and look through bone and gum. */
export function StepPlayer() {
  const p = usePlayer();
  const { activeGuide } = useAtlas();
  if (!p.total && !p.canSee) return null;
  const now = phaseText(p.t, activeGuide?.surgery?.words, activeGuide?.surgery?.injections);
  const atEnd = p.t >= p.total - 0.001;
  const seek = (t: number) => {
    p.playing = false;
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
