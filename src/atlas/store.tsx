import { createContext, useContext, useMemo, useReducer, type ReactNode } from 'react';
import { SYSTEMS } from './systems';
import type { Neighbours } from './neighbours';
import type { LandmarkEntry, Manifest, StructureEntry, SystemId, Visibility } from './types';

/** Phone bottom sheet: peek = only the tab bar, half = default, full = reading/searching. */
export type SheetPos = 'peek' | 'half' | 'full';
export type ViewName = 'front' | 'left' | 'right' | 'top' | 'bottom' | 'home';
export type CameraCmd = { kind: 'view'; view: ViewName; n: number } | { kind: 'focus'; id: string; n: number };

export interface AtlasState {
  systems: Record<SystemId, Visibility>;
  hidden: Record<string, true>;
  selected: string | null; // structure id or landmark id
  /** Previously selected ids, for the Back button (most recent last). */
  history: string[];
  isolate: boolean;
  /** Isolate keeps the selection's neighbours visible too. */
  withNeighbours: boolean;
  neighbours: Neighbours | null;
  landmarks: boolean;
  xray: boolean;
  camera: CameraCmd;
  panel: 'browse' | 'details'; // mobile sheet tab
  sheet: SheetPos; // phone bottom-sheet position
  searchNonce: number; // bump to focus the search field
}

type Action =
  | { type: 'setSystem'; system: SystemId; vis: Visibility }
  | { type: 'toggleHidden'; ids: string[] }
  | { type: 'select'; id: string | null; focus?: boolean }
  | { type: 'back' }
  | { type: 'isolate'; on: boolean }
  | { type: 'neighbours'; data: Neighbours }
  | { type: 'showNeighbours'; on: boolean }
  | { type: 'landmarks'; on: boolean }
  | { type: 'xray'; on: boolean }
  | { type: 'view'; view: ViewName }
  | { type: 'focus'; id: string }
  | { type: 'panel'; panel: 'browse' | 'details' }
  | { type: 'sheet'; pos: SheetPos }
  | { type: 'openSearch' }
  | { type: 'reset' };

const initial = (): AtlasState => ({
  systems: Object.fromEntries(SYSTEMS.map((s) => [s.id, s.defaultVis])) as Record<SystemId, Visibility>,
  hidden: {},
  selected: null,
  history: [],
  isolate: false,
  withNeighbours: false,
  neighbours: null,
  landmarks: false,
  xray: false,
  camera: { kind: 'view', view: 'home', n: 0 },
  panel: 'browse',
  sheet: 'half',
  searchNonce: 0,
});

function reducer(s: AtlasState, a: Action): AtlasState {
  const n = s.camera.n + 1;
  switch (a.type) {
    case 'setSystem':
      return { ...s, systems: { ...s.systems, [a.system]: a.vis } };
    case 'toggleHidden': {
      const hidden = { ...s.hidden };
      const allHidden = a.ids.every((id) => hidden[id]);
      for (const id of a.ids) {
        if (allHidden) delete hidden[id];
        else hidden[id] = true;
      }
      return { ...s, hidden };
    }
    case 'select':
      return {
        ...s,
        selected: a.id,
        // remember where we came from (closing the panel clears the trail)
        history: !a.id ? [] : s.selected && s.selected !== a.id ? [...s.history, s.selected].slice(-20) : s.history,
        isolate: a.id ? s.isolate && !s.withNeighbours : false,
        withNeighbours: false,
        neighbours: a.id === s.selected ? s.neighbours : null,
        panel: a.id ? 'details' : s.panel,
        camera: a.id && a.focus ? { kind: 'focus', id: a.id, n } : s.camera,
      };
    case 'back': {
      const prev = s.history[s.history.length - 1];
      if (!prev) return s;
      return {
        ...s,
        selected: prev,
        history: s.history.slice(0, -1),
        isolate: false,
        withNeighbours: false,
        neighbours: null,
        panel: 'details',
        camera: { kind: 'focus', id: prev, n },
      };
    }
    case 'isolate':
      return { ...s, isolate: a.on, withNeighbours: false };
    case 'neighbours':
      return a.data.forId === s.selected ? { ...s, neighbours: a.data } : s;
    case 'showNeighbours':
      return { ...s, isolate: a.on, withNeighbours: a.on };
    case 'landmarks':
      return { ...s, landmarks: a.on };
    case 'xray':
      return { ...s, xray: a.on };
    case 'view':
      return { ...s, camera: { kind: 'view', view: a.view, n } };
    case 'focus':
      return { ...s, camera: { kind: 'focus', id: a.id, n } };
    case 'panel':
      return { ...s, panel: a.panel };
    case 'sheet':
      return { ...s, sheet: a.pos };
    case 'openSearch':
      return { ...s, panel: 'browse', sheet: 'full', searchNonce: s.searchNonce + 1 };
    case 'reset':
      return { ...initial(), searchNonce: s.searchNonce, camera: { kind: 'view', view: 'home', n } };
  }
}

interface AtlasCtx {
  state: AtlasState;
  dispatch: React.Dispatch<Action>;
  manifest: Manifest;
  byId: Record<string, StructureEntry>;
  landmarkById: Record<string, LandmarkEntry>;
  /** Effective visibility of one structure after system, hidden, isolate and x-ray rules. */
  visOf: (s: StructureEntry) => Visibility;
}

const Ctx = createContext<AtlasCtx | null>(null);

export const SHOT_MODE = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('shot');

/** Deep link: `#s=<structure or landmark id>` opens the atlas on that structure (used by the static pages and Share). */
export function readDeepLink(): string | null {
  const m = window.location.hash.match(/^#s=([\w-]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}

function initialFor(manifest: Manifest): AtlasState {
  const s = initial();
  const id = readDeepLink();
  if (!id) return s;
  const isStructure = manifest.structures.some((x) => x.id === id);
  const isLandmark = !isStructure && manifest.landmarks.some((x) => x.id === id);
  if (!isStructure && !isLandmark) return s;
  // ?shot = clean render for the static pages' pictures (pipeline/seo_snapshots.mjs): selection isolated.
  return { ...s, selected: id, panel: 'details', landmarks: isLandmark, isolate: SHOT_MODE && !isLandmark, xray: SHOT_MODE && isLandmark, camera: { kind: 'focus', id, n: 1 } };
}

export function AtlasProvider({ manifest, children }: { manifest: Manifest; children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, manifest, initialFor);
  const byId = useMemo(() => Object.fromEntries(manifest.structures.map((s) => [s.id, s])), [manifest]);
  const landmarkById = useMemo(() => Object.fromEntries(manifest.landmarks.map((l) => [l.id, l])), [manifest]);

  const neighbourSet = useMemo(
    () => new Set(state.neighbours ? [...state.neighbours.inside, ...state.neighbours.touches, ...state.neighbours.near] : []),
    [state.neighbours],
  );
  const visOf = useMemo(() => {
    return (s: StructureEntry): Visibility => {
      if (state.hidden[s.id] && s.id !== state.selected) return 'off';
      if (state.isolate && state.selected) {
        if (s.id === state.selected) return 'on';
        if (state.withNeighbours && neighbourSet.has(s.id)) return 'on';
        // fade only what is currently shown; hidden systems stay hidden
        return state.systems[s.system] === 'off' ? 'off' : 'ghost';
      }
      // A selected structure is always shown, even if its system is switched off.
      if (s.id === state.selected) return 'on';
      const v = state.systems[s.system];
      if (v === 'on' && state.xray && (s.system === 'bones' || s.system === 'soft' || s.system === 'muscles')) return 'ghost';
      return v;
    };
  }, [state.isolate, state.selected, state.hidden, state.systems, state.xray, state.withNeighbours, neighbourSet]);

  const value = useMemo(() => ({ state, dispatch, manifest, byId, landmarkById, visOf }), [state, manifest, byId, landmarkById, visOf]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAtlas() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAtlas outside AtlasProvider');
  return v;
}
