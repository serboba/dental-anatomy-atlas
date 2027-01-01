import { useMemo, useState } from 'react';
import { tasksOf, type Task } from '../surgery/turn';
import { SURGERIES } from '../surgery';
import type { Guide } from './guides';
import { storageGet, storageSet } from './About';
import { IconCheck, IconClose } from './icons';

const KEY = (id: string) => `odont-test-${id}`;
/** best result so far on this device, e.g. "9/12" */
export const bestResult = (id: string) => storageGet(KEY(id));

const shuffled = <T,>(x: T[]) => x.map((v) => [Math.random(), v] as const).sort((a, b) => a[0] - b[0]).map((v) => v[1]);

export const hasTest = (g: Guide) => !!g.surgery;

/** "Test yourself": the student decides what comes next and answers a few questions; right answers do the step in 3D. */
export function Turn({ guide, go, onEnd }: { guide: Guide; go: (step: number) => void; onEnd: (step?: number) => void }) {
  const [round, setRound] = useState(0);
  const tasks = useMemo<Task[]>(() => {
    const d = SURGERIES.find((x) => `surgery-${x.id}` === guide.id);
    return d ? tasksOf(d).map((t) => ({ ...t, choices: shuffled(t.choices) })) : [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guide, round]);
  const [n, setN] = useState(0);
  const [picked, setPicked] = useState<number[]>([]);
  const [missed, setMissed] = useState<number[]>([]);
  const t = tasks[n];

  if (!t) {
    const right = tasks.length - missed.length;
    const again = [...new Set(missed.map((i) => tasks[i].at + (tasks[i].does ? 1 : 0)))];
    return (
      <div className="atlas-turn">
        <h2 className="atlas-guide-title">
          {right} of {tasks.length} right the first time
        </h2>
        <p className="atlas-guide-caption">{missed.length === 0 ? 'Every step in the right order, every question right.' : right / tasks.length >= 0.7 ? 'Well done. Worth another look:' : 'Go through these steps once more:'}</p>
        <ul className="atlas-turn-list">
          {again.map((i) => (
            <li key={i}>
              <button onClick={() => onEnd(i)}>
                <span className="atlas-guide-num">{i + 1}</span>
                {guide.steps[i].title}
              </button>
            </li>
          ))}
        </ul>
        <div className="atlas-guide-nav">
          <button
            className="atlas-btn-tonal"
            onClick={() => {
              go(0);
              setN(0);
              setPicked([]);
              setMissed([]);
              setRound(round + 1);
            }}
          >
            Again
          </button>
          <button className="atlas-btn-primary" onClick={() => onEnd()}>
            Done
          </button>
        </div>
      </div>
    );
  }

  const solved = picked.some((i) => t.choices[i].right);
  const last = picked.length ? t.choices[picked[picked.length - 1]] : null;
  const pick = (i: number) => {
    if (solved || picked.includes(i)) return;
    if (!t.choices[i].right && !missed.includes(n)) setMissed([...missed, n]);
    if (t.choices[i].right && t.does) go(t.at + 1);
    setPicked([...picked, i]);
  };
  const forward = () => {
    if (n + 1 === tasks.length) {
      const score = tasks.length - missed.length;
      if (score > Number.parseInt(storageGet(KEY(guide.id)) ?? '-1', 10)) storageSet(KEY(guide.id), `${score}/${tasks.length}`);
    }
    setPicked([]);
    setN(n + 1);
  };
  return (
    <div className="atlas-turn">
      <div className="atlas-turn-bar" role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={tasks.length} aria-valuenow={n}>
        <span style={{ width: `${(100 * n) / tasks.length}%` }} />
      </div>
      {t.does && !solved && (
        <p className="atlas-turn-done">
          Done so far: {guide.steps[t.at].title}
        </p>
      )}
      <h2 className="atlas-guide-title">{t.ask}</h2>
      <ul className="atlas-turn-list">
        {t.choices.map((c, i) => {
          const open = picked.includes(i);
          return (
            <li key={c.text}>
              <button disabled={solved && !open} data-answer={open ? (c.right ? 'right' : 'wrong') : undefined} onClick={() => pick(i)}>
                <span className="atlas-turn-mark" aria-hidden="true">
                  {open && (c.right ? <IconCheck /> : <IconClose />)}
                </span>
                {c.text}
              </button>
            </li>
          );
        })}
      </ul>
      <div aria-live="polite">
        {last && (
          <p className="atlas-turn-why" ref={(el) => el?.scrollIntoView({ block: 'nearest' })}>
            <b>{last.right ? 'Right.' : 'Not that one.'}</b> {last.why || 'Try another one.'}
          </p>
        )}
      </div>
      <div className="atlas-guide-nav">
        <button className="atlas-btn-tonal" onClick={() => onEnd(t.at)}>
          Stop
        </button>
        <button className="atlas-btn-primary" disabled={!solved} onClick={forward}>
          Continue
        </button>
      </div>
    </div>
  );
}
