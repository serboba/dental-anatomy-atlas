import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react';
import { SURGERIES } from '../surgery/index';
import { toGuide } from '../surgery/logic';
import { GUIDES, resolveGuides, type Guide, type GuideDef, type GuideStep, type StepDef } from './guides';
import { readCameraLink } from './share';
import { SYSTEMS } from './systems';
import type { Neighbours } from './neighbours';
import type { LandmarkEntry, Manifest, StructureEntry, SystemId, Visibility } from './types';

/** Phone bottom sheet: peek = only the tab bar, half = default, full = reading/searching. */
export type SheetPos = 'peek' | 'half' | 'full';
export type ViewName = 'front' | 'left' | 'right' | 'top' | 'bottom' | 'home';
export type CameraCmd =
  | { kind: 'view'; view: ViewName; n: number }
  | { kind: 'focus'; id: string; n: number }
  /** frame the active guide step (or one of its colour groups) */
  | { kind: 'guide'; group?: number; n: number }
  /** exact camera from a shared link */
  | { kind: 'pose'; p: [number, number, number]; t: [number, number, number]; n: number };

export interface AtlasState {
  systems: Record<SystemId, Visibility>;
  hidden: Record<string, true>;
  selected: string | null; // structure id or landmark id
  /** Previously selected ids, for the Back button (most recent last). */
  history: string[];
  isolate: boolean;
  /** Neighbours of the selection in 3D: 'highlight' = see-through + soft pulse, rest as is;
   *  'isolate' = only the selection and its neighbours, everything else hidden. */
  nb: 'off' | 'highlight' | 'isolate';
  /** Neighbour view limited to one kind of structure (e.g. only nerves); null = all kinds. */
  nbType: SystemId | null;
  /** Structure whose neighbour chip is under the pointer (desktop): shown strongly in 3D. */
  peek: string | null;
  neighbours: Neighbours | null;
  landmarks: boolean;
  /** landmarks were switched on only to show a selected landmark → switch off again afterwards */
  landmarksAuto: boolean;
  xray: boolean;
  /** the mouth is open (browsing; guides move the jaw themselves) */
  mouth: boolean;
  camera: CameraCmd;
  panel: 'browse' | 'details'; // mobile sheet tab
  sheet: SheetPos; // phone bottom-sheet position
  searchNonce: number; // bump to focus the search field
  /** Visual guide being shown (step is 0-based). */
  guide: { id: string; step: number } | null;
  /** what was selected before the guide started — restored when it ends */
  guideFrom: string | null;
}

type Action =
  | { type: 'setSystem'; system: SystemId; vis: Visibility }
  | { type: 'toggleHidden'; ids: string[] }
  | { type: 'unhideAll' }
  | { type: 'select'; id: string | null; focus?: boolean }
  | { type: 'back' }
  | { type: 'isolate'; on: boolean }
  | { type: 'neighbours'; data: Neighbours }
  | { type: 'nbMode'; mode: 'off' | 'highlight' | 'isolate' }
  | { type: 'peek'; id: string | null }
  | { type: 'nbType'; system: SystemId | null }
  | { type: 'landmarks'; on: boolean; auto?: boolean }
  | { type: 'xray'; on: boolean }
  | { type: 'mouth'; on: boolean }
  | { type: 'view'; view: ViewName }
  | { type: 'focus'; id: string }
  | { type: 'panel'; panel: 'browse' | 'details' }
  | { type: 'sheet'; pos: SheetPos }
  | { type: 'openSearch' }
  | { type: 'guide'; id: string | null; step?: number }
  | { type: 'guideFocus'; group?: number }
  | { type: 'pose'; p: [number, number, number]; t: [number, number, number] }
  | { type: 'reset' };

const initial = (): AtlasState => ({
  systems: Object.fromEntries(SYSTEMS.map((s) => [s.id, s.defaultVis])) as Record<SystemId, Visibility>,
  hidden: {},
  selected: null,
  history: [],
  isolate: false,
  nb: 'off',
  nbType: null,
  peek: null,
  neighbours: null,
  landmarks: false,
  landmarksAuto: false,
  xray: false,
  mouth: false,
  camera: { kind: 'view', view: 'home', n: 0 },
  panel: 'browse',
  sheet: 'half',
  searchNonce: 0,
  guide: null,
  guideFrom: null,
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
    case 'unhideAll':
      return { ...s, hidden: {} };
    case 'select':
      return {
        ...s,
        ...(s.landmarksAuto && !a.id?.startsWith('lm_') ? { landmarks: false, landmarksAuto: false } : {}),
        // tapping a structure during a guide leaves the guide and shows its details
        guide: a.id ? null : s.guide,
        selected: a.id,
        // remember where we came from (closing the panel clears the trail)
        history: !a.id ? [] : s.selected && s.selected !== a.id ? [...s.history, s.selected].slice(-20) : s.history,
        isolate: a.id ? s.isolate : false,
        // a new selection starts plain: neighbour highlighting is switched on per structure
        nb: a.id === s.selected ? s.nb : 'off',
        nbType: a.id === s.selected ? s.nbType : null,
        peek: null,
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
        nb: 'off',
        nbType: null,
        peek: null,
        neighbours: null,
        panel: 'details',
        camera: { kind: 'focus', id: prev, n },
      };
    }
    case 'isolate':
      return { ...s, isolate: a.on, nb: a.on && s.nb === 'isolate' ? 'off' : s.nb };
    case 'neighbours':
      return a.data.forId === s.selected ? { ...s, neighbours: a.data } : s;
    case 'nbMode':
      return { ...s, nb: a.mode, isolate: a.mode === 'isolate' ? false : s.isolate };
    case 'nbType':
      return { ...s, nbType: a.system, nb: s.nb === 'off' ? 'highlight' : s.nb };
    case 'peek':
      return s.peek === a.id ? s : { ...s, peek: a.id };
    case 'landmarks':
      // auto: turned on just to show a selected landmark (only if they were off)
      return { ...s, landmarks: a.on, landmarksAuto: a.on && !!a.auto && (!s.landmarks || s.landmarksAuto) };
    case 'xray':
      return { ...s, xray: a.on };
    case 'mouth':
      return { ...s, mouth: a.on };
    case 'view':
      return { ...s, camera: { kind: 'view', view: a.view, n } };
    case 'pose':
      return { ...s, camera: { kind: 'pose', p: a.p, t: a.t, n } };
    case 'focus':
      return { ...s, camera: { kind: 'focus', id: a.id, n } };
    case 'panel':
      return { ...s, panel: a.panel };
    case 'sheet':
      return { ...s, sheet: a.pos };
    case 'guide':
      if (!a.id)
        return {
          ...s,
          guide: null,
          guideFrom: null,
          selected: s.guideFrom,
          panel: s.guideFrom ? 'details' : s.panel,
          camera: s.guideFrom ? { kind: 'focus', id: s.guideFrom, n } : { kind: 'view', view: 'home', n },
        };
      if (!GUIDE_IDS.has(a.id) && a.id !== SCENE_ID) return s;
      return { ...s, guide: { id: a.id, step: a.step ?? 0 }, guideFrom: s.guide ? s.guideFrom : s.selected, selected: null, history: [], isolate: false, nb: 'off', nbType: null, peek: null, neighbours: null, camera: { kind: 'guide', n } };
    case 'guideFocus':
      return s.guide ? { ...s, camera: { kind: 'guide', group: a.group, n } } : s;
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
  guides: Guide[];
  /** The visual-guide step on screen, if any. */
  guideStep: GuideStep | null;
  /** The guide being shown (a listed guide or an ad-hoc #scene= link). */
  activeGuide: Guide | null;
  /** Measured neighbours of the selection (empty until measured). */
  neighbourSet: Set<string>;
}

const Ctx = createContext<AtlasCtx | null>(null);

/** Surgery walkthroughs run as guides with a 3D kit (src/surgery, SurgeryLayer). */
export const SURGERY_GUIDES: GuideDef[] = SURGERIES.map((d) => toGuide(d));
const ALL_GUIDE_DEFS = [...GUIDES, ...SURGERY_GUIDES];
const GUIDE_IDS = new Set(ALL_GUIDE_DEFS.map((g) => g.id));

/** Draft procedures are listed only in the preview: open the app once with `?drafts` (remembered on this device;
 *  `?drafts=0` forgets it). Hidden ones are never listed; any of them still opens from its own link. */
export const SHOW_DRAFTS = (() => {
  if (typeof window === 'undefined') return false;
  const q = new URLSearchParams(window.location.search).get('drafts');
  try {
    if (q !== null) localStorage.setItem('odont-drafts', q === '0' ? '0' : '1');
    return localStorage.getItem('odont-drafts') === '1';
  } catch {
    return q !== null && q !== '0';
  }
})();
/** Is this guide listed (menu, search)? Ordinary guides always; procedures by their review status. */
export const isListed = (g: { surgery?: { status: string } }) => !g.surgery || g.surgery.status === 'reviewed' || (g.surgery.status === 'draft' && SHOW_DRAFTS);

export const SHOT_MODE = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('shot');

/** Deep link: `#s=<structure or landmark id>` opens the atlas on that structure (used by the static pages and Share). */
export function readDeepLink(): string | null {
  const m = window.location.hash.match(/^#s=([\w-]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}

/** Ad-hoc scene for agents and authors: `#scene=<url-encoded JSON>&step=N` — a GuideDef ({title, steps})
 *  or a single StepDef. Shown like a guide; never listed. See docs/SURGERY.md and `npm run scene -- shot`. */
export const SCENE_ID = '__scene';
export function readSceneLink(): { def: GuideDef; step: number } | null {
  const m = window.location.hash.match(/^#scene=([^&]*)(?:&step=(\d+))?/);
  if (!m) return null;
  try {
    const raw = JSON.parse(decodeURIComponent(m[1]));
    const def: GuideDef = raw.steps ? { id: SCENE_ID, title: raw.title ?? 'Scene', blurb: raw.blurb ?? '', steps: raw.steps, surgery: raw.surgery } : { id: SCENE_ID, title: raw.title ?? 'Scene', blurb: '', steps: [raw as StepDef] };
    return { def: { ...def, id: SCENE_ID }, step: Math.max(0, Number(m[2] ?? 1) - 1) };
  } catch (e) {
    console.error('bad #scene= link', e);
    return null;
  }
}
const SCENE = typeof window !== 'undefined' ? readSceneLink() : null;

/** `#g=<guide id>/<step, 1-based>` opens a visual guide. */
export function readGuideLink(): { id: string; step: number } | null {
  const m = window.location.hash.match(/^#g=([\w-]+)(?:\/(\d+))?/);
  return m ? { id: m[1], step: Math.max(0, Number(m[2] ?? 1) - 1) } : null;
}

/** Layers that differ from the defaults, for shared links: "bones.off,muscles.on,xray". */
export function encodeView(st: AtlasState) {
  const parts = SYSTEMS.filter((x) => st.systems[x.id] !== x.defaultVis).map((x) => `${x.id}.${st.systems[x.id]}`);
  if (st.xray) parts.push('xray');
  if (st.mouth) parts.push('open');
  if (st.landmarks && !st.landmarksAuto) parts.push('lm');
  return parts.join(',');
}
function readView(s: AtlasState): AtlasState {
  const m = window.location.hash.match(/[&#]v=([\w.,-]+)/);
  if (!m) return s;
  const systems = { ...s.systems };
  let xray = false;
  let landmarks = false;
  let mouth = false;
  for (const p of m[1].split(',')) {
    if (p === 'xray') xray = true;
    if (p === 'open') mouth = true;
    if (p === 'lm') landmarks = true;
    const [id, vis] = p.split('.');
    if (id in systems && (vis === 'on' || vis === 'ghost' || vis === 'off')) systems[id as SystemId] = vis;
  }
  return { ...s, systems, xray, landmarks, mouth };
}

function initialFor(manifest: Manifest): AtlasState {
  const st = initialSelection(manifest, readView(initial()));
  const pose = readCameraLink();
  return pose ? { ...st, camera: { kind: 'pose', p: pose.p, t: pose.t, n: 1 } } : st;
}

function initialSelection(manifest: Manifest, s: AtlasState): AtlasState {
  if (SCENE) return { ...s, guide: { id: SCENE_ID, step: SCENE.step }, camera: { kind: 'guide', n: 1 } };
  const g = readGuideLink();
  if (g && GUIDE_IDS.has(g.id)) return { ...s, guide: g, camera: { kind: 'guide', n: 1 } };
  const id = readDeepLink();
  if (!id) return s;
  const isStructure = manifest.structures.some((x) => x.id === id);
  const isLandmark = !isStructure && manifest.landmarks.some((x) => x.id === id);
  if (!isStructure && !isLandmark) return s;
  // ?shot = clean render for the static pages' pictures (pipeline/seo_snapshots.mjs): selection isolated.
  return { ...s, selected: id, panel: 'details', landmarks: isLandmark || s.landmarks, landmarksAuto: isLandmark && !s.landmarks, isolate: SHOT_MODE && !isLandmark, xray: SHOT_MODE && isLandmark, camera: { kind: 'focus', id, n: 1 } };
}

export function AtlasProvider({ manifest, children }: { manifest: Manifest; children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, manifest, initialFor);
  const byId = useMemo(() => Object.fromEntries(manifest.structures.map((s) => [s.id, s])), [manifest]);
  const landmarkById = useMemo(() => Object.fromEntries(manifest.landmarks.map((l) => [l.id, l])), [manifest]);

  const neighbourSet = useMemo(() => {
    const all = state.neighbours ? [...state.neighbours.inside, ...state.neighbours.touches, ...state.neighbours.near] : [];
    return new Set(state.nbType ? all.filter((id) => byId[id]?.system === state.nbType) : all);
  }, [state.neighbours, state.nbType, byId]);
  const guides = useMemo(() => resolveGuides(manifest, ALL_GUIDE_DEFS), [manifest]);
  const sceneGuide = useMemo(() => (SCENE ? resolveGuides(manifest, [SCENE.def])[0] : null), [manifest]);
  const activeGuide = useMemo(
    () => (!state.guide ? null : state.guide.id === SCENE_ID ? sceneGuide : guides.find((x) => x.id === state.guide!.id) ?? null),
    [guides, sceneGuide, state.guide],
  );
  const guideStep = useMemo(() => {
    if (!state.guide || !activeGuide) return null;
    return activeGuide.steps[Math.min(state.guide.step, activeGuide.steps.length - 1)] ?? null;
  }, [activeGuide, state.guide]);
  // agents (`npm run scene -- shot`): what the scene resolved to, and names that matched nothing
  useEffect(() => {
    if (!SCENE || !guideStep) return;
    const def = SCENE.def.steps[Math.min(state.guide?.step ?? 0, SCENE.def.steps.length - 1)];
    const known = new Set([...manifest.structures.map((x) => x.id), ...manifest.landmarks.map((x) => x.id)]);
    const bases = new Set(manifest.structures.map((x) => x.base));
    const missing = def.groups.flatMap((g) => [...(g.ids ?? []).filter((i) => !known.has(i)), ...(g.landmarks ?? []).filter((i) => !known.has(i)), ...(g.bases ?? []).filter((b) => !bases.has(b))]);
    (window as unknown as { __odontScene?: string }).__odontScene = JSON.stringify({
      step: (state.guide?.step ?? 0) + 1,
      of: SCENE.def.steps.length,
      groups: guideStep.groups.map((g) => ({ label: g.label, ids: g.ids, landmarks: g.landmarks })),
      missing,
    });
  }, [guideStep, manifest, state.guide]);
  const visOf = useMemo(() => {
    return (s: StructureEntry): Visibility => {
      // Visual guide: only the step's colour groups, plus faint context (bones/teeth)
      if (guideStep) return guideStep.colorOf[s.id] ? 'on' : guideStep.omit?.has(s.id) ? 'off' : guideStep.context[s.system] ?? 'off';
      // the neighbour chip under the pointer is always shown
      if (s.id === state.peek) return 'on';
      if (state.hidden[s.id] && s.id !== state.selected) return 'off';
      if (state.selected && state.nb !== 'off' && state.neighbours?.forId === state.selected) {
        if (s.id === state.selected || neighbourSet.has(s.id)) return 'on';
        if (state.nb === 'isolate') return 'off';
      }
      if (state.isolate && state.selected) {
        if (s.id === state.selected) return 'on';
        // fade only what is currently shown; hidden systems stay hidden
        return state.systems[s.system] === 'off' ? 'off' : 'ghost';
      }
      // A selected structure is always shown, even if its system is switched off.
      if (s.id === state.selected) return 'on';
      const v = state.systems[s.system];
      if (v === 'on' && state.xray && (s.system === 'bones' || s.system === 'soft' || s.system === 'muscles')) return 'ghost';
      return v;
    };
  }, [state.isolate, state.selected, state.hidden, state.systems, state.xray, state.nb, state.peek, state.neighbours, neighbourSet, guideStep]);

  const value = useMemo(
    () => ({ state, dispatch, manifest, byId, landmarkById, visOf, guides, guideStep, activeGuide, neighbourSet }),
    [state, manifest, byId, landmarkById, visOf, guides, guideStep, activeGuide, neighbourSet],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAtlas() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAtlas outside AtlasProvider');
  return v;
}
