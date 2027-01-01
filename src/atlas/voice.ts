// The voice that reads a step aloud. The recordings are our own files (public/voice/, made by tools/voice/), loaded only
// when Listen is pressed. One <audio> element for all steps: an iPhone lets only an element go on by itself that was
// started with a tap once.
import { useSyncExternalStore } from 'react';
import type { GuideDef } from './guides';
import index from './voice.json';
import { voiceKey, voiceParts } from './voiceScript';

interface Recording {
  key: string;
  file: string;
  seconds: number;
  /** when each part begins */
  starts: number[];
}
type Speakable = Parameters<typeof voiceParts>[0] & Pick<GuideDef, 'id' | 'title'>;

export const voice = {
  /** the reader wants to listen: the next step is read as well */
  on: false,
  playing: false,
  failed: false,
  /** whole seconds left */
  left: 0,
  /** the place on the card being read ("caption", "how-2" …) */
  at: null as string | null,
};
let version = 0;
const subs = new Set<() => void>();
const changed = () => {
  version++;
  subs.forEach((f) => f());
};
export const useVoice = () => {
  useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => version, () => 0);
  return voice;
};

let audio: HTMLAudioElement | null = null;
let rec: Recording | null = null;
let places: string[] = [];

/** The recording of this step, if there is one that says exactly what the card says. */
export function recordingOf(g: Speakable, step: number): Recording | null {
  const r = (index as Record<string, (Recording | null)[]>)[g.id]?.[step];
  return r && r.key === voiceKey(voiceParts(g, step)) ? r : null;
}

const follow = () => {
  if (!audio || !rec) return;
  let i = rec.starts.length - 1;
  while (i > 0 && rec.starts[i] > audio.currentTime + 0.05) i--;
  const at = voice.playing ? places[i] : null, left = Math.max(0, Math.ceil(rec.seconds - audio.currentTime));
  if (at === voice.at && left === voice.left) return;
  Object.assign(voice, { at, left });
  changed();
};

function element() {
  if (audio) return audio;
  audio = new Audio();
  audio.preload = 'auto';
  audio.addEventListener('timeupdate', follow);
  audio.addEventListener('ended', () => {
    audio!.currentTime = 0;
    Object.assign(voice, { playing: false, at: null });
    follow();
    changed();
  });
  // stopped from outside (a call, the headphones, the lock screen), or started again there
  audio.addEventListener('pause', () => {
    if (!voice.playing || audio!.ended) return;
    Object.assign(voice, { playing: false, on: false, at: null });
    changed();
  });
  audio.addEventListener('play', () => {
    if (voice.playing) return;
    Object.assign(voice, { playing: true, on: true });
    follow();
    changed();
  });
  audio.addEventListener('error', () => {
    if (!rec) return;
    Object.assign(voice, { playing: false, on: false, failed: true, at: null });
    changed();
  });
  return audio;
}

/** A step comes on the card (null: the guide is closed). Goes on reading if the reader was listening. */
export function voiceStep(g: Speakable | null, step: number) {
  const next = g && recordingOf(g, step);
  if (next && next === rec) return;
  const goOn = voice.on && !!next;
  rec = next;
  places = next ? voiceParts(g!, step).map((p) => p.at) : [];
  Object.assign(voice, { on: !!g && voice.on, playing: false, failed: false, at: null, left: next ? Math.ceil(next.seconds) : 0 });
  audio?.pause();
  if (goOn) void play(g!, step);
  changed();
}

export async function play(g: Speakable, step: number) {
  if (!rec) return;
  const a = element(), src = `${import.meta.env.BASE_URL}voice/${rec.file}`, mine = rec;
  if (voice.failed || !a.src.endsWith(src)) a.src = src;
  Object.assign(voice, { on: true, playing: true, failed: false });
  changed();
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: g.steps[step].title, artist: 'Odont', album: g.title });
  try {
    await a.play();
    follow();
  } catch (e) {
    // (AbortError: another step or a pause came first)
    if (mine !== rec || (e as Error).name === 'AbortError') return;
    Object.assign(voice, { playing: false, on: false, at: null, failed: (e as Error).name !== 'NotAllowedError' });
    changed();
  }
}

export function pause() {
  Object.assign(voice, { playing: false, on: false, at: null });
  audio?.pause();
  changed();
}

/** Props of a text on the card that the voice reads. */
export const said = (at: string) => ({ 'data-say': at, 'data-reading': voice.at === at || undefined });
