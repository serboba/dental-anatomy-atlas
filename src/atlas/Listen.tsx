import { useEffect, useRef, type RefObject } from 'react';
import type { Guide } from './guides';
import { IconPause, IconSound } from './icons';
import { bump, player, shotTime } from './player';
import { pause, play, recordingOf, useVoice, voice, voiceStep } from './voice';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** "Listen": reads the step aloud. The text being read is marked and kept in view, and an injection is shown in the 3D
 *  picture while the voice speaks of it. */
export function Listen({ guide, step, card }: { guide: Guide; step: number; card: RefObject<HTMLElement> }) {
  const v = useVoice();
  // the card follows the voice until the reader scrolls it
  const follow = useRef(true);
  const shown = useRef(false);

  useEffect(() => voiceStep(guide, step), [guide, step]);
  useEffect(() => () => voiceStep(null, 0), []);
  useEffect(() => {
    const el = card.current;
    if (!el) return;
    const own = () => (follow.current = false);
    el.addEventListener('wheel', own, { passive: true });
    el.addEventListener('touchmove', own, { passive: true });
    return () => {
      el.removeEventListener('wheel', own);
      el.removeEventListener('touchmove', own);
    };
  }, [card]);
  useEffect(() => void (follow.current = true), [step]);

  useEffect(() => {
    const at = v.at, el = card.current;
    // the injection spoken of
    const k = at && /^(?:into|to)-(\d)$/.exec(at);
    if (k) {
      const t = shotTime(Number(k[1]), guide.surgery?.injections?.length ?? 1);
      if (t !== null && player.shot !== Number(k[1])) {
        Object.assign(player, { shot: Number(k[1]), playing: false, moved: true, t });
        shown.current = true;
        bump();
      }
    } else if (shown.current) {
      // … and back to the whole picture, unless another step has come meanwhile
      shown.current = false;
      if (player.shot !== null) {
        Object.assign(player, { shot: null, t: player.total });
        bump();
      }
    }
    if (!at || !el || !follow.current) return;
    const text = el.querySelector<HTMLElement>(`[data-say="${at}"]`);
    if (!text) return;
    const box = text.closest('details');
    if (box) box.open = true;
    const c = el.getBoundingClientRect(), r = text.getBoundingClientRect();
    if (r.top > c.top + 8 && r.bottom < c.bottom - 76) return; // (76: the Back / Next bar)
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ top: r.top - c.top - 56, behavior: still ? 'auto' : 'smooth' });
  }, [v.at, card, guide]);

  if (!recordingOf(guide, step)) return null;
  return (
    <button
      className="atlas-listen"
      aria-live="off"
      aria-pressed={v.playing}
      aria-label={v.playing ? 'Stop reading' : v.failed ? 'Could not load the voice. Try again' : 'Listen to this step'}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => {
        if (voice.playing) return pause();
        follow.current = true;
        // the movement starts again with the voice, if it has run already
        if (player.total && player.t >= player.total - 0.001 && !player.shot) {
          Object.assign(player, { t: 0, playing: true, moved: true });
          bump();
        }
        void play(guide, step);
      }}
    >
      {v.playing ? <IconPause /> : <IconSound />}
      <span aria-hidden="true">{v.playing ? clock(v.left) : v.failed ? 'Try again' : 'Listen'}</span>
    </button>
  );
}
