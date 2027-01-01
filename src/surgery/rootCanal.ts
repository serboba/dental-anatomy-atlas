// Root canal treatment (endodontic treatment) of a lower left first molar (36).
// Text: written from standard endodontic teaching (paraphrased, see sources). Needs the owner's review
// (docs/CONTENT.md) — nothing here is presented as verified clinical guidance.
// The atlas model has one canal per root (mesial and distal); most lower first molars have two canals in the mesial
// root — the text says so, the 3D shows the model's canals.
import { NERVE_BLOCK } from './injections.ts';
import type { SurgeryDef } from './types';

const LOWER_LEFT = { bones: 'ghost', teeth: 'ghost' } as const;
const RISK_IAN = 'inferior_alveolar_nerve_left';
const RISK_LINGUAL = 'lingual_nerve_left';

export const ROOT_CANAL: SurgeryDef = {
  id: 'root-canal',
  status: 'reviewed', // owner 2026-12-26
  title: 'Root canal treatment of a lower molar (36)',
  summary:
    'The inflamed pulp of the lower left first molar removed and replaced by a root filling: assess, numb, isolate with a rubber dam, open the pulp chamber, measure the canals, clean and shape them, fill them with gutta-percha and seal the tooth.',

  state: {
    plan: ['none', 'done'],
    anaesthesia: ['none', 'given'],
    dam: ['none', 'on'],
    access: ['closed', 'open', 'sealed'],
    length: ['unknown', 'measured'],
    canals: ['pulp', 'shaped', 'filled'],
  },
  done: { access: 'sealed' },

  rules: [
    { id: 'NoTreatmentWithoutPlan', text: 'Nothing is done before the diagnosis and the radiograph', when: { anaesthesia: 'given' }, then: { plan: 'done' } },
    { id: 'NoDamWithoutPlan', text: 'The rubber dam goes on only for a planned treatment', when: { dam: 'on' }, then: { plan: 'done' } },
    { id: 'NoAccessWithoutAnaesthesia', text: 'The pulp chamber is opened only once the tooth is numb', when: { access: ['open', 'sealed'] }, then: { anaesthesia: 'given' } },
    { id: 'DamWhileOpen', text: 'The rubber dam is on whenever the pulp chamber is open (no saliva, no swallowed files or irrigant)', when: { access: 'open' }, then: { dam: 'on' } },
    { id: 'LengthThroughAccess', text: 'Canals are measured only through an open access cavity', when: { length: 'measured' }, then: { access: ['open', 'sealed'] } },
    { id: 'NoShapingWithoutLength', text: 'The canals are shaped only to a measured working length', when: { canals: ['shaped', 'filled'] }, then: { length: 'measured' } },
    { id: 'SealOnlyFilled', text: 'The access is sealed only over filled canals', when: { access: 'sealed' }, then: { canals: 'filled' } },
  ],

  // 3D (kit: npm run surgery -- kit root-canal) — tools/surgery/endo.ts
  endo: { tooth: 36, neighbours: [35, 37] },
  visual: (s) => ({
    // bone and gum solid in the working view, see-through while the inside of the tooth is shown
    solid: s.anaesthesia === 'given' && s.access !== 'open' ? 1 : 0,
    needle: s.anaesthesia === 'given' ? 1 : 0,
    numb: s.anaesthesia === 'given' ? 1 : 0,
    incision: 0,
    flap: 0,
    bone: 0,
    cut: 0,
    crownOut: 0,
    rootsOut: 0,
    sutures: 0,
    // the tooth see-through: on the radiograph (assessment) and while the canals are worked on
    xray: s.access === 'open' || (s.plan === 'done' && s.anaesthesia === 'none') ? 1 : 0,
    // on throughout, but drawn faint while the picture looks through the tooth from the side
    dam: s.dam !== 'on' ? 0 : s.length === 'measured' ? 0.25 : 1,
    access: s.access === 'closed' ? 0 : 1,
    files: s.length === 'measured' && s.canals !== 'filled' ? 1 : 0,
    shape: s.canals === 'pulp' ? 0 : 1,
    obturate: s.canals === 'filled' ? 1 : 0,
    seal: s.access === 'sealed' ? 1 : 0,
  }),

  describe: (s) =>
    s.access === 'sealed'
      ? 'Root filled and sealed — finished'
      : s.canals === 'filled'
        ? 'Canals filled'
        : s.canals === 'shaped'
          ? 'Canals cleaned and shaped'
          : s.length === 'measured'
            ? 'Working length measured'
            : s.access === 'open'
              ? 'Pulp chamber open'
              : s.dam === 'on'
                ? 'Rubber dam on'
                : s.anaesthesia === 'given'
                  ? 'Numb'
                  : s.plan === 'done'
                    ? 'Diagnosed'
                    : 'Not yet assessed',

  steps: [
    {
      action: 'Assess',
      requires: { plan: 'none' },
      sets: { plan: 'done' },
      goal: 'Confirm that the pulp cannot recover (irreversible pulpitis or necrosis) and that the tooth can be restored.',
      actions:
        'History of the pain, cold and electric pulp tests, percussion and palpation, then a periapical radiograph: the number, length and curvature of the roots and canals, the size of the pulp chamber and any lesion at the root tips.',
      instruments: ['Mirror and probe', 'Cold spray', 'Periapical radiograph'],
      risks: 'Treating the wrong tooth — pain from a lower molar can be felt in its neighbours or in the upper jaw.',
      pearl: 'Most lower first molars have three canals: two in the mesial root (mesiobuccal and mesiolingual) and one in the distal root. The model shows one canal per root.',
      scene: {
        title: 'Assess the tooth',
        caption: 'The pulp fills the chamber and runs down each root to its tip.',
        look: 'buccal@36',
        radius: 1.4,
        groups: [{ label: '36', color: 'bone', fdi: [36] }],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'Anaesthetise',
      requires: { plan: 'done', anaesthesia: 'none' },
      sets: { anaesthesia: 'given' },
      goal: 'Numb the tooth deeply enough to work inside it.',
      actions:
        'Inferior alveolar nerve block (the lingual nerve goes numb on the same pass), often with a buccal infiltration of articaine; aspirate before injecting.',
      instruments: ['Aspirating syringe', 'Long needle', 'Cartridges with vasoconstrictor'],
      risks: 'An inflamed ("hot") pulp is hard to numb; needle contact with the nerves; a positive aspiration means the needle is in a vessel.',
      pearl: 'If the pulp is still sensitive once it is opened, an intrapulpal or intraligamentary injection can top up the block.',
      atRisk: [RISK_IAN, RISK_LINGUAL],
      scene: {
        title: 'Numb the tooth',
        caption: 'Inferior alveolar nerve block — the lingual nerve goes numb with it.',
        look: '-0.45,0.65,0.6',
        radius: 1.4,
        groups: [
          { label: 'Teeth going numb', color: 'blue', fdi: [31, 32, 33, 34, 35, 36, 37] },
          { label: 'Inferior alveolar nerve', color: 'red', ids: [RISK_IAN] },
          { label: 'Lingual nerve', color: 'green', ids: [RISK_LINGUAL] },
        ],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'Isolate',
      requires: { plan: 'done', dam: 'none' },
      sets: { dam: 'on' },
      goal: 'Seal the tooth off from the mouth: no saliva in the canals, nothing swallowed or inhaled.',
      actions: 'A clamp on 36, the rubber dam sheet stretched over it on a frame; only the treated tooth comes through the sheet.',
      instruments: ['Rubber dam sheet', 'Clamp for a lower molar', 'Clamp forceps', 'Frame'],
      risks: 'Without a dam, bacteria from saliva enter the canals and a dropped file or the irrigant can be swallowed or inhaled.',
      pearl: 'A rubber dam is considered mandatory for root canal treatment.',
      scene: {
        title: 'Rubber dam on',
        caption: 'Only 36 comes through the sheet.',
        look: 'occlusal+buccal@36',
        radius: 1.6,
        groups: [{ label: '36', color: 'bone', fdi: [36] }],
        context: LOWER_LEFT,
        omit: 'upper',
        frameOn: [0],
      },
    },
    {
      action: 'Access',
      requires: { anaesthesia: 'given', dam: 'on', access: 'closed' },
      sets: { access: 'open' },
      goal: 'Remove the roof of the pulp chamber so every canal can be entered in a straight line.',
      actions:
        'Through the biting surface, a little towards the mesial: a round bur into the chamber, then a non-cutting-tip bur to remove the whole roof. Find the canal openings (orifices) on the chamber floor.',
      instruments: ['High-speed handpiece', 'Round bur', 'Safe-ended (non-end-cutting) bur', 'Endodontic probe (DG16)'],
      risks: 'Drilling through the floor of the chamber into the furcation (perforation); a roof left in place hides a canal.',
      pearl: 'The access outline of a lower molar is roughly a trapezoid, wider mesially where the two mesial canals open.',
      scene: {
        title: 'Open the pulp chamber',
        caption: 'Through the biting surface into the pulp chamber. (The model has one canal in the mesial root; most lower first molars have two there.)',
        look: 'buccal+occlusal@36',
        radius: 1.3,
        groups: [{ label: '36', color: 'bone', fdi: [36] }],
        context: LOWER_LEFT,
        omit: 'upper',
        frameOn: [0],
      },
    },
    {
      action: 'MeasureLength',
      requires: { access: 'open', length: 'unknown' },
      sets: { length: 'measured' },
      goal: 'Know how long each canal is: the working length, just short of the root tip.',
      actions:
        'A small file (size 10 or 15) is worked down each canal; an electronic apex locator and a radiograph with the files in place give the working length, usually 0.5–1 mm short of the tip seen on the radiograph.',
      instruments: ['Small K-files', 'Electronic apex locator', 'Radiograph'],
      risks: 'Working beyond the root tip pushes debris and irrigant into the tissues; working short leaves infected tissue behind.',
      pearl: 'A rubber stop on each file marks the working length against a reference point on the crown.',
      scene: {
        title: 'Measure the canals',
        caption: 'A file in each canal, stopped just short of the root tip. (Usually three or more files: the mesial root mostly has two canals.)',
        look: 'buccal@36',
        radius: 1.3,
        groups: [{ label: '36', color: 'bone', fdi: [36] }],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'Shape',
      requires: { length: 'measured', canals: 'pulp' },
      sets: { canals: 'shaped' },
      goal: 'Remove the pulp and the bacteria, and give each canal a smooth taper that can be filled.',
      actions:
        'Hand or rotary nickel-titanium files enlarge each canal to the working length, with plenty of sodium hypochlorite irrigation between files; a final rinse (often EDTA) removes the smear layer.',
      instruments: ['Nickel-titanium files', 'Irrigation syringe with side-vented needle', 'Sodium hypochlorite', 'EDTA'],
      risks: 'A file can break or create a ledge in a curved canal; hypochlorite pushed past the root tip causes severe pain and swelling.',
      pearl: 'The irrigant does much of the cleaning: files shape the canal, the hypochlorite dissolves tissue and kills bacteria.',
      scene: {
        title: 'Clean and shape',
        caption: 'Files and irrigant clear the pulp out of each canal.',
        look: 'buccal@36',
        radius: 1.3,
        groups: [{ label: '36', color: 'bone', fdi: [36] }],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'Obturate',
      requires: { canals: 'shaped' },
      sets: { canals: 'filled' },
      goal: 'Fill each canal to the working length so no bacteria can grow back.',
      actions:
        'Dry the canals with paper points, then a gutta-percha cone with sealer to the working length in each canal, compacted (cold lateral or warm vertical compaction); a radiograph checks the fill.',
      instruments: ['Paper points', 'Gutta-percha cones', 'Sealer', 'Spreader or heated plugger'],
      risks: 'A short or porous fill lets bacteria regrow; sealer pushed past the tip can irritate the tissues.',
      scene: {
        title: 'Fill the canals',
        caption: 'Gutta-percha fills each canal from the tip up.',
        look: 'buccal@36',
        radius: 1.3,
        groups: [{ label: '36', color: 'bone', fdi: [36] }],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'Seal',
      requires: { canals: 'filled', access: 'open' },
      sets: { access: 'sealed', dam: 'none' },
      goal: 'Close the tooth tightly so saliva cannot leak back into the canals.',
      actions:
        'A seal over the canal openings and a filling in the access cavity (often composite), then the dam comes off and the bite is checked. A crown or onlay covering the cusps is usually advised later.',
      instruments: ['Composite or glass-ionomer', 'Curing light', 'Articulating paper'],
      risks: 'A leaking or temporary-only seal lets bacteria back in; a root-filled molar without cusp cover can split.',
      scene: {
        title: 'Seal the tooth',
        caption: 'The access is filled and the tooth closed.',
        look: 'occlusal+buccal@36',
        radius: 1.1,
        groups: [{ label: '35 and 37', color: 'grey', fdi: [35, 37] }],
        context: LOWER_LEFT,
        omit: 'upper',
        frameOn: [0],
      },
    },
  ],

  injections: [NERVE_BLOCK],
  sources: [
    { title: "Cohen's Pathways of the Pulp — access, cleaning and shaping, obturation", url: 'https://www.sciencedirect.com/book/9780323673549/cohens-pathways-of-the-pulp' },
    { title: 'European Society of Endodontology — quality guidelines for endodontic treatment (2006)', url: 'https://doi.org/10.1111/j.1365-2591.2006.01180.x' },
    { title: 'Wikipedia — Root canal treatment (CC BY-SA)', url: 'https://en.wikipedia.org/wiki/Root_canal_treatment' },
  ],
};
