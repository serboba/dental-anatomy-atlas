// Visual guides: short picture stories. Each step lights up a few structures in matching colours
// (e.g. a nerve and the teeth it supplies share one colour) with one short caption.
// Clinical content written for Odont — needs the owner's review (listed in docs/CONTENT.md).
import type { JawStep } from './jawMotion';
import type { VisualState } from '../surgery/kit';
import type { Injection } from '../surgery/types';
import type { Manifest, SystemId, Visibility } from './types';

// Okabe–Ito palette (colour-blind safe). Always shown together with a label, never colour alone.
// WebGL + legend dots read these directly (like the system colours in systems.ts).
export const GUIDE_COLORS = {
  orange: '#e69f00',
  sky: '#56b4e9',
  green: '#009e73',
  yellow: '#f0e442',
  blue: '#0072b2',
  red: '#d55e00',
  pink: '#cc79a7',
  grey: '#8a9aa5',
  /** bone shown solid as the backdrop of a step (same as the bone colour in systems.ts) */
  bone: '#e8dcc2',
} as const;
type ColorName = keyof typeof GUIDE_COLORS;

export type GuideView = 'front' | 'frontLeft' | 'left' | 'below' | 'belowLeft' | 'inside' | 'top';
/** Camera directions (from the target towards the camera). The patient's left is +x. */
export const GUIDE_DIRS: Record<GuideView, [number, number, number]> = {
  front: [0, 0.1, 1],
  frontLeft: [0.62, 0.2, 0.76],
  left: [1, 0.12, 0.2],
  below: [0.45, -0.75, 0.5],
  belowLeft: [0.85, -0.45, 0.35],
  // looking at the inner (medial) side of the left ramus, through the see-through skull
  inside: [-0.85, 0.1, 0.5],
  top: [0.2, 1, 0.35],
};

export interface GroupDef {
  label: string;
  /** a palette name (preferred) or any CSS colour for ad-hoc scenes */
  color: ColorName | (string & {});
  /** model ids directly (as `npm run scene -- find` prints them) */
  ids?: string[];
  /** structure names (manifest `base`) */
  bases?: string[];
  /** teeth by FDI number */
  fdi?: number[];
  /** landmark ids */
  landmarks?: string[];
  /** which side of paired structures (default: left, the side the camera looks at) */
  side?: 'left' | 'right' | 'both';
  /** put the 3D label on this member (a base name) — one that is visible from the step's camera */
  labelOn?: string;
  /** put the 3D label exactly here (atlas cm); `moves`: carried along by the lower jaw */
  labelAt?: { p: [number, number, number]; moves?: boolean };
}
/** Exact camera (atlas cm), e.g. from `npm run scene -- frame … --dir …`. */
export interface CameraPose {
  position: [number, number, number];
  target: [number, number, number];
  /** keep the direction, but stand as far away as it takes to show this radius (cm) on the screen at hand */
  fit?: number;
}
export interface StepDef {
  title: string;
  /** one short sentence — the picture does the explaining */
  caption: string;
  groups: GroupDef[];
  view?: GuideView;
  /** what else stays visible as faint context (default: bones + teeth see-through) */
  context?: Partial<Record<SystemId, Visibility>>;
  /** leave one jaw out altogether (looking down on a lower tooth or up at an upper one, its see-through shapes lie in front) */
  omit?: 'upper' | 'lower';
  /** frame the camera on these groups only (default: all) */
  frameOn?: number[];
  /** look from this anatomical direction instead of `view`: "buccal@38", "lingual+occlusal@36", "left" (src/anatomy/frame.ts) */
  look?: string;
  /** exact camera; overrides view/look */
  camera?: CameraPose;
  /** frame at least this radius (cm, default 4); smaller = closer (surgical close-ups ~1.6) */
  radius?: number;
  /** how the lower jaw moves in this step (src/atlas/jaw.tsx) */
  jaw?: JawStep;
  /** cut open: these structures end at the plane x = `x` (a side view into a section); cut surfaces are drawn flat */
  cut?: { x: number; bases: string[] };
}
export interface GuideDef {
  id: string;
  title: string;
  /** one line for the list and the page description */
  blurb: string;
  steps: StepDef[];
  /** a surgery walkthrough: its 3D kit (public/models/surgery/<kit>.json) and the visual state of each step */
  surgery?: GuideSurgery;
}
export interface GuideSurgery {
  kit: string;
  status: 'hidden' | 'draft' | 'reviewed';
  visual: VisualState[];
  /** this procedure's own words for a movement: [while it goes on, while it goes back] */
  words?: Partial<Record<keyof VisualState, [string, string]>>;
  /** where each injection goes, in order */
  injections?: Injection[];
  /** teeth the texts speak of by number */
  teeth?: number[];
  /** per step: opens looking through the bone */
  inside?: boolean[];
  /** per step: what the operator does (shown under "Step details") */
  notes?: { goal: string; actions: string; instruments: string[]; risks: string; pearl?: string }[];
}

const UPPER_LEFT_ALL = [21, 22, 23, 24, 25, 26, 27, 28];
const LOWER_LEFT_ALL = [31, 32, 33, 34, 35, 36, 37, 38];

/** The left joint cut open from the side, a little inside its outer edge. */
const JOINT_CUT = { x: 4.5, bases: ['Temporal bone', 'Mandible', 'Articular disc of temporomandibular joint'] };
const JOINT_GROUPS: GroupDef[] = [
  { label: 'Condyle (mandible)', color: 'sky', bases: ['Mandible'], labelAt: { p: [4.5, 3.3, -3.55], moves: true } },
  { label: 'Disc', color: 'orange', bases: ['Articular disc of temporomandibular joint'], labelAt: { p: [4.5, 4.05, -3.75], moves: true } },
  { label: 'Articular eminence (temporal bone)', color: 'bone', bases: ['Temporal bone'], labelAt: { p: [4.5, 4.2, -2.55] } },
];

export const GUIDES: GuideDef[] = [
  {
    id: 'nerve-supply-of-the-teeth',
    title: 'Which nerve supplies which tooth?',
    blurb: 'Each nerve and the teeth it supplies share one colour — upper teeth from V2, lower teeth from V3.',
    steps: [
      {
        title: 'Two nerves for all the teeth',
        caption: 'Upper teeth: maxillary nerve (V2). Lower teeth: mandibular nerve (V3). Both come from the trigeminal nerve.',
        view: 'frontLeft',
        groups: [
          { label: 'Trigeminal nerve (V)', color: 'pink', bases: ['Trigeminal nerve (V)'] },
          { label: 'V2 → upper teeth', color: 'sky', bases: ['Maxillary nerve', 'Posterior superior alveolar nerve', 'Middle superior alveolar nerve', 'Anterior superior alveolar nerve', 'Infra-orbital nerve'], fdi: UPPER_LEFT_ALL },
          { label: 'V3 → lower teeth', color: 'orange', bases: ['Posterior division of mandibular nerve', 'Inferior alveolar nerve', 'Incisive nerve', 'Mental nerve'], fdi: LOWER_LEFT_ALL },
        ],
      },
      {
        title: 'Upper molars',
        caption: 'Posterior superior alveolar nerve (PSA). The mesiobuccal root of the first molar is sometimes supplied by the MSA instead.',
        view: 'left',
        groups: [{ label: 'PSA → upper molars', color: 'sky', bases: ['Posterior superior alveolar nerve', 'Maxillary nerve'], fdi: [26, 27, 28] }],
      },
      {
        title: 'Upper premolars',
        caption: 'Middle superior alveolar nerve (MSA) — present in only some people (figures vary); otherwise the PSA or ASA takes over.',
        view: 'left',
        groups: [{ label: 'MSA → upper premolars (schematic path)', color: 'green', bases: ['Middle superior alveolar nerve', 'Infra-orbital nerve'], fdi: [24, 25] }],
      },
      {
        title: 'Upper canine and incisors',
        caption: 'Anterior superior alveolar nerve (ASA), a branch of the infra-orbital nerve.',
        view: 'frontLeft',
        groups: [
          { label: 'ASA → upper canine & incisors (schematic path)', color: 'blue', bases: ['Anterior superior alveolar nerve'], fdi: [21, 22, 23] },
          { label: 'Infra-orbital nerve', color: 'grey', bases: ['Infra-orbital nerve'] },
        ],
      },
      {
        title: 'The palate',
        caption: 'Greater palatine nerve: palate from the canine backwards. Nasopalatine nerve: palate behind the front teeth.',
        view: 'below',
        groups: [
          { label: 'Greater palatine nerve', color: 'green', bases: ['Greater palatine nerve'], side: 'both' },
          { label: 'Nasopalatine nerve', color: 'pink', bases: ['Nasopalatine nerve'], side: 'both' },
          { label: 'Hard palate (maxilla & palatine bone)', color: 'bone', bases: ['Maxilla', 'Palatine bone'], side: 'both' },
        ],
        frameOn: [0, 1],
      },
      {
        title: 'All lower teeth',
        caption: 'Inferior alveolar nerve (IAN) runs inside the mandible and supplies every lower tooth on its side.',
        view: 'left',
        groups: [{ label: 'IAN → all lower teeth', color: 'orange', bases: ['Inferior alveolar nerve', 'Incisive nerve'], fdi: LOWER_LEFT_ALL }],
      },
      {
        title: 'Lower lip and chin',
        caption: 'Mental nerve — leaves the bone at the mental foramen, below the premolars.',
        view: 'frontLeft',
        groups: [
          { label: 'Mental nerve → lower lip & chin', color: 'yellow', bases: ['Mental nerve', 'Mental region'] },
        ],
      },
      {
        title: 'Tongue',
        caption: 'Lingual nerve — feeling in the front two thirds of the tongue (whole tongue shown) and the gum on the tongue side.',
        view: 'below',
        groups: [
          { label: 'Lingual nerve → front ⅔ of tongue', color: 'green', bases: ['Lingual nerve', 'Tongue'] },
        ],
      },
      {
        title: 'Cheek-side gum of lower molars',
        caption: 'Buccal nerve — not reached by the IAN block, so it needs its own injection.',
        view: 'left',
        // only the nerve: highlighting the molars would suggest it supplies the teeth (it doesn't)
        groups: [{ label: 'Buccal nerve → cheek-side gum of lower molars', color: 'red', bases: ['Buccal nerve'] }],
      },
    ],
  },
  {
    id: 'inferior-alveolar-nerve-block',
    title: 'IAN block: where, and what goes numb?',
    blurb: 'The inferior alveolar nerve block in five pictures: target, landmarks, what goes numb, what does not, and what to avoid.',
    steps: [
      {
        title: 'The target',
        caption: 'Inside of the ramus: the needle tip goes just above the mandibular foramen, where the IAN enters the bone.',
        view: 'inside',
        groups: [
          { label: 'Inferior alveolar nerve', color: 'orange', bases: ['Inferior alveolar nerve'] },
          { label: 'Mandibular foramen & lingula', color: 'blue', landmarks: ['lm_mandibular_foramen_left', 'lm_lingula_of_mandible_left'] },
          { label: 'Lingual nerve (nearby)', color: 'green', bases: ['Lingual nerve'] },
          { label: 'Mandible (inner side of the ramus)', color: 'bone', bases: ['Mandible'] },
        ],
        frameOn: [0, 1],
        context: { bones: 'ghost', teeth: 'on' },
      },
      {
        title: 'What you feel with your thumb',
        caption: 'Thumb in the coronoid notch. The needle goes in just lateral to the pterygomandibular raphe, about 1 cm above the lower biting surface, with the syringe over the opposite premolars.',
        view: 'front',
        groups: [
          { label: 'Coronoid process', color: 'sky', landmarks: ['lm_coronoid_process_left'] },
          { label: 'Pterygomandibular raphe (needle goes in just lateral to it)', color: 'yellow', bases: ['Pterygomandibular raphe'] },
          { label: 'Medial pterygoid (needle passes lateral to it)', color: 'pink', bases: ['Medial pterygoid muscle'] },
          { label: 'Mandible', color: 'bone', bases: ['Mandible'] },
        ],
        frameOn: [0, 1, 2],
      },
      {
        title: 'What goes numb',
        caption: 'All lower teeth on that side, the lower lip and chin, and — through the lingual nerve — the front two thirds of the tongue, the floor of the mouth and the tongue-side gum.',
        view: 'frontLeft',
        groups: [
          { label: 'IAN → lower teeth', color: 'orange', bases: ['Inferior alveolar nerve', 'Incisive nerve'], fdi: LOWER_LEFT_ALL },
          { label: 'Mental nerve → lip & chin', color: 'yellow', bases: ['Mental nerve', 'Mental region'] },
          { label: 'Lingual nerve → front ⅔ of tongue', color: 'green', bases: ['Lingual nerve', 'Tongue'] },
        ],
      },
      {
        title: 'What does NOT go numb',
        caption: 'The cheek-side gum of the lower molars (buccal nerve) — give a separate buccal injection.',
        view: 'left',
        groups: [{ label: 'Buccal nerve → cheek-side gum of lower molars', color: 'red', bases: ['Buccal nerve'] }],
      },
      {
        title: 'Too deep and too far back',
        caption: 'Anaesthetic in the parotid gland reaches the facial nerve: temporary facial palsy (cannot close the eye).',
        view: 'left',
        groups: [
          { label: 'Parotid gland', color: 'pink', bases: ['Parotid gland'] },
          { label: 'Facial nerve and branches', color: 'red', bases: ['Facial nerve (VII)', 'Temporal branches of facial nerve', 'Zygomatic branches of facial nerve', 'Buccal branches of facial nerve', 'Marginal mandibular branch of facial nerve'] },
        ],
      },
    ],
  },
  {
    id: 'muscles-that-open-and-close-the-jaw',
    title: 'Which muscles open and close the jaw?',
    blurb: 'Closing muscles in orange, opening muscles in blue — masseter, temporalis, pterygoids and the muscles under the chin.',
    steps: [
      {
        title: 'Closing: three strong muscles',
        caption: 'Masseter and temporalis lift the mandible; the medial pterygoid helps from the inside (next step).',
        view: 'left',
        context: { bones: 'on', teeth: 'on' },
        groups: [
          { label: 'Masseter', color: 'orange', bases: ['Superficial part of masseter', 'Deep part of masseter'] },
          { label: 'Temporalis', color: 'orange', bases: ['Temporalis muscle'] },
        ],
      },
      {
        title: 'Hidden behind the ramus',
        caption: 'Medial pterygoid lifts; lateral pterygoid pulls the condyle forward.',
        view: 'inside',
        groups: [
          { label: 'Medial pterygoid — closes', color: 'orange', bases: ['Medial pterygoid muscle'] },
          { label: 'Lateral pterygoid — pulls forward', color: 'sky', bases: ['Superior head of lateral pterygoid muscle', 'Inferior head of lateral pterygoid muscle'] },
        ],
      },
      {
        title: 'Opening',
        caption: 'Lateral pterygoid slides the condyle forward; the muscles under the chin pull the mandible down.',
        view: 'below',
        groups: [
          { label: 'Lateral pterygoid (lower head)', color: 'sky', bases: ['Inferior head of lateral pterygoid muscle'] },
          { label: 'Digastric (front belly)', color: 'sky', bases: ['Anterior belly of digastric muscle'] },
          { label: 'Mylohyoid', color: 'sky', bases: ['Mylohyoid muscle'] },
          { label: 'Geniohyoid', color: 'sky', bases: ['Geniohyoid muscle'] },
        ],
      },
      {
        title: 'All together',
        caption: 'Orange closes, blue opens.',
        view: 'belowLeft',
        groups: [
          { label: 'Close: masseter, temporalis, medial pterygoid', color: 'orange', bases: ['Superficial part of masseter', 'Deep part of masseter', 'Temporalis muscle', 'Medial pterygoid muscle'], labelOn: 'Temporalis muscle' },
          { label: 'Open: lateral pterygoid, digastric, mylohyoid, geniohyoid', color: 'sky', bases: ['Inferior head of lateral pterygoid muscle', 'Anterior belly of digastric muscle', 'Mylohyoid muscle', 'Geniohyoid muscle'], labelOn: 'Anterior belly of digastric muscle' },
        ],
      },
    ],
  },
  {
    id: 'how-the-jaw-moves',
    title: 'How the jaw opens: the joint in motion',
    blurb: 'Watch the condyle turn and glide, the disc ride along and the muscles stretch — then move the jaw yourself.',
    steps: [
      {
        title: 'Open wide',
        caption: 'Two joints, one bone: both sides always move together. Drag the slider to open the mouth yourself.',
        camera: { position: [34, 2.5, 24], target: [0.4, 0.6, -0.6], fit: 6.9 },
        context: { bones: 'on', teeth: 'on' },
        groups: [{ label: 'Mandible', color: 'sky', bases: ['Mandible'] }],
        jaw: { pose: { open: 1 }, play: 'to-fro', controls: ['open'], trace: ['incisor'] },
      },
      {
        title: 'Inside the joint',
        caption: 'The condyle sits in a hollow of the temporal bone, behind a bump: the articular eminence. A disc lies between them.',
        camera: { position: [20, 4.6, -0.2], target: [4.5, 3.55, -2.75], fit: 1.75 },
        cut: JOINT_CUT,
        groups: JOINT_GROUPS,
        jaw: { pose: {} },
      },
      {
        title: 'First it mostly turns',
        caption: 'The start of opening is mostly rotation: the condyle turns under the disc. (Recent measurements find a little gliding from the very start.)',
        camera: { position: [20, 4.6, -0.2], target: [4.5, 3.55, -2.75], fit: 1.75 },
        cut: JOINT_CUT,
        groups: JOINT_GROUPS,
        jaw: { pose: { open: 0.42 }, play: 'to-fro', controls: ['open'], trace: ['condyle'] },
      },
      {
        title: 'Then it glides',
        caption: 'To open wide, condyle and disc slide forwards and down the eminence — over a centimetre. The disc travels less far and tips back.',
        camera: { position: [20, 4.6, -0.2], target: [4.5, 3.55, -2.75], fit: 1.75 },
        cut: JOINT_CUT,
        groups: JOINT_GROUPS,
        jaw: { pose: { open: 1 }, play: 'to-fro', controls: ['open'], trace: ['condyle'] },
      },
      {
        title: 'Closing muscles stretch',
        caption: 'Masseter and temporalis run from the skull to the mandible. They lengthen as the mouth opens, and shorten to close it.',
        camera: { position: [33, 5, 15], target: [2.6, 2.2, -0.9], fit: 7.2 },
        context: { bones: 'on', teeth: 'on' },
        groups: [
          { label: 'Masseter', color: 'orange', bases: ['Superficial part of masseter', 'Deep part of masseter'] },
          { label: 'Temporalis', color: 'yellow', bases: ['Temporalis muscle'] },
        ],
        jaw: { pose: { open: 0.9 }, play: 'to-fro', controls: ['open'] },
      },
      {
        title: 'Forwards',
        caption: 'Both condyles glide forwards together: the lower front teeth pass the upper ones. Both lateral pterygoids pull.',
        camera: { position: [30, 1.5, 20], target: [1.6, 0.6, 0.2], fit: 5.8 },
        context: { bones: 'ghost', teeth: 'on' },
        groups: [
          { label: 'Lateral pterygoid', color: 'orange', bases: ['Superior head of lateral pterygoid muscle', 'Inferior head of lateral pterygoid muscle'], side: 'both' },
          { label: 'Mandible', color: 'sky', bases: ['Mandible'] },
        ],
        jaw: { pose: { forward: 1 }, play: 'to-fro', controls: ['forward'], trace: ['condyle'] },
      },
      {
        title: 'Side to side',
        caption: 'Moving to the left: the left condyle mostly turns in place, the right one glides forwards. Seen from below.',
        camera: { position: [0, -30, 9], target: [0, 0.4, 0.0], fit: 6.4 },
        groups: [
          { label: 'Lateral pterygoid (right pulls to the left)', color: 'orange', bases: ['Inferior head of lateral pterygoid muscle'], side: 'both', labelAt: { p: [-3.3, 2.9, -2.6], moves: false } },
          { label: 'Mandible', color: 'sky', bases: ['Mandible'] },
        ],
        jaw: { pose: { side: 1, open: 0.05 }, play: 'both-sides', controls: ['side'] },
      },
      {
        title: 'Your turn',
        caption: 'Move the jaw in every direction. The orange lines are the limits of the lower front teeth: Posselt’s envelope.',
        camera: { position: [30, 1, 27], target: [0.8, -0.4, 0.2], fit: 6.6 },
        context: { bones: 'on', teeth: 'on' },
        groups: [{ label: 'Mandible', color: 'sky', bases: ['Mandible'] }],
        jaw: { pose: { open: 0.3, side: 0.8 }, play: 'chew', controls: ['open', 'forward', 'side'], trace: ['incisor'] },
      },
    ],
  },
  {
    id: 'salivary-glands',
    title: 'Salivary glands: three glands, three exits',
    blurb: 'Parotid, submandibular and sublingual glands, where their ducts open in the mouth, and the nerves that run with them.',
    steps: [
      {
        title: 'Parotid gland',
        caption: 'The largest gland. Its duct crosses the masseter and opens in the cheek opposite the upper second molar.',
        view: 'left',
        groups: [
          { label: 'Parotid gland & duct', color: 'pink', bases: ['Parotid gland', 'Parotid duct'] },
          { label: 'Upper second molar (duct opens here)', color: 'yellow', fdi: [27] },
        ],
      },
      {
        title: 'A nerve runs through it',
        caption: 'The facial nerve branches inside the parotid gland.',
        view: 'left',
        groups: [
          { label: 'Parotid gland', color: 'pink', bases: ['Parotid gland'] },
          { label: 'Facial nerve', color: 'red', bases: ['Facial nerve (VII)', 'Temporal branches of facial nerve', 'Zygomatic branches of facial nerve', 'Buccal branches of facial nerve', 'Marginal mandibular branch of facial nerve', 'Cervical branch of facial nerve'] },
        ],
      },
      {
        title: 'Submandibular gland',
        caption: 'Under the mandible. Its duct runs forward under the tongue — most salivary stones form here. The lingual nerve crosses the duct.',
        view: 'below',
        groups: [
          { label: 'Submandibular gland & duct', color: 'sky', bases: ['Submandibular gland', 'Submandibular duct'] },
          { label: 'Lingual nerve', color: 'green', bases: ['Lingual nerve'] },
        ],
      },
      {
        title: 'Sublingual gland',
        caption: 'The smallest, in the floor of the mouth above the mylohyoid muscle.',
        view: 'below',
        groups: [
          { label: 'Sublingual gland', color: 'blue', bases: ['Sublingual gland'] },
          { label: 'Mylohyoid (floor of the mouth)', color: 'grey', bases: ['Mylohyoid muscle'] },
        ],
      },
      {
        title: 'All three',
        caption: 'Parotid in front of the ear, submandibular under the jaw, sublingual under the tongue.',
        view: 'frontLeft',
        groups: [
          { label: 'Parotid', color: 'pink', bases: ['Parotid gland', 'Parotid duct'] },
          { label: 'Submandibular', color: 'sky', bases: ['Submandibular gland', 'Submandibular duct'] },
          { label: 'Sublingual', color: 'blue', bases: ['Sublingual gland'] },
        ],
      },
    ],
  },
];

// ---------------------------------------------------------------- resolved form

export interface GuideGroup {
  label: string;
  color: string;
  ids: string[];
  landmarks: string[];
  /** ids the 3D label is anchored on (default: all) */
  labelIds?: string[];
  labelAt?: GroupDef['labelAt'];
}
export interface GuideStep {
  title: string;
  caption: string;
  view: GuideView;
  look?: string;
  camera?: CameraPose;
  radius?: number;
  context: Partial<Record<SystemId, Visibility>>;
  /** structures not shown at all in this step */
  omit?: Set<string>;
  groups: GuideGroup[];
  frameOn?: number[];
  jaw?: JawStep;
  cut?: { x: number; ids: Set<string> };
  /** id → colour for every highlighted structure */
  colorOf: Record<string, string>;
  /** id → colour for highlighted landmarks */
  landmarkColor: Record<string, string>;
}
export interface Guide {
  id: string;
  title: string;
  blurb: string;
  steps: GuideStep[];
  surgery?: GuideSurgery;
}

/** The upper jaw with its teeth, the bones behind it, and the hyoid (it floats behind the lower teeth). */
const UPPER_BONES = ['Maxilla', 'Palatine bone', 'Vomer', 'Ethmoid bone', 'Sphenoid bone', 'Zygomatic bone', 'Hyoid bone'];
const isUpper = (s: Manifest['structures'][number]) => (s.fdi ? s.fdi < 30 : UPPER_BONES.includes(s.base));
const isLower = (s: Manifest['structures'][number]) => (s.fdi ? s.fdi > 30 : ['Mandible', 'Hyoid bone'].includes(s.base));

/** Turn names / FDI numbers into model ids. Unknown names are reported in dev and skipped. */
export function resolveGuides(m: Manifest, defs: GuideDef[] = GUIDES): Guide[] {
  return defs.map((g) => ({
    id: g.id,
    title: g.title,
    blurb: g.blurb,
    surgery: g.surgery,
    steps: g.steps.map((st) => {
      const colorOf: Record<string, string> = {};
      const landmarkColor: Record<string, string> = {};
      const groups = st.groups.map((gr) => {
        const color = (GUIDE_COLORS as Record<string, string>)[gr.color] ?? gr.color;
        const side = gr.side ?? 'left';
        const ids = m.structures
          .filter((s) => gr.ids?.includes(s.id) || (gr.bases?.includes(s.base) && (side === 'both' || !s.side || s.side === side)) || (s.fdi && gr.fdi?.includes(s.fdi)))
          .map((s) => s.id);
        const lms = (gr.landmarks ?? []).filter((id) => m.landmarks.some((l) => l.id === id));
        for (const id of ids) colorOf[id] ??= color;
        for (const id of lms) landmarkColor[id] ??= color;
        const labelIds = gr.labelOn ? m.structures.filter((x) => ids.includes(x.id) && x.base === gr.labelOn).map((x) => x.id) : undefined;
        return { label: gr.label, color, ids, landmarks: lms, labelIds, labelAt: gr.labelAt };
      });
      // one label per structure: a group that only repeats structures already shown (e.g. a tooth added again as
      // "at risk") is folded into the first group that shows them — its label says so instead
      for (let k = groups.length - 1; k > 0; k--) {
        const g = groups[k];
        if (!g.ids.length || g.landmarks.length) continue;
        const first = groups.slice(0, k).find((h) => g.ids.every((id) => h.ids.includes(id)));
        if (!first) continue;
        // a label that already carries a note (e.g. "37 (do not lever against it)") keeps it
        if (/\(at risk\)$/.test(g.label) && !first.label.includes('(')) first.label += ' (at risk)';
        groups.splice(k, 1);
      }
      return { title: st.title, caption: st.caption, view: st.view ?? 'frontLeft', look: st.look, camera: st.camera, radius: st.radius, frameOn: st.frameOn, jaw: st.jaw, cut: st.cut && { x: st.cut.x, ids: new Set(m.structures.filter((x) => st.cut!.bases.includes(x.base)).map((x) => x.id)) }, context: st.context ?? { bones: 'ghost', teeth: 'ghost' }, omit: st.omit && new Set(m.structures.filter(st.omit === 'upper' ? isUpper : isLower).map((x) => x.id)), groups, colorOf, landmarkColor };
    }),
  }));
}
