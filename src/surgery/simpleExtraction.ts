// Simple (closed, non-surgical) extraction of an erupted lower left second premolar (35).
// Text: written from standard oral-surgery teaching (paraphrased, see sources). Needs the owner's review
// (docs/CONTENT.md) — nothing here is presented as verified clinical guidance.
import { NERVE_BLOCK } from './injections.ts';
import type { SurgeryDef } from './types';

const LOWER_LEFT = { bones: 'ghost', teeth: 'ghost' } as const;
const RISK_MENTAL = 'mental_nerve_left';
const RISK_IAN = 'inferior_alveolar_nerve_left';
const RISK_LINGUAL = 'lingual_nerve_left';

export const SIMPLE_EXTRACTION: SurgeryDef = {
  id: 'simple-extraction',
  status: 'reviewed', // owner approved for public listing 2026-12-10
  title: 'Simple extraction of a lower premolar (35)',
  summary:
    'An erupted lower left second premolar taken out without a flap and without removing bone: assess, numb, release the gum around the neck, loosen with an elevator, lift it out with forceps, check it, and bite on gauze.',

  state: {
    plan: ['none', 'done'],
    anaesthesia: ['none', 'given'],
    gum: ['attached', 'released'],
    tooth: ['firm', 'loose', 'out'],
    checked: ['no', 'root', 'socket'],
    socket: ['open', 'gauze'],
  },
  done: { socket: 'gauze' },

  rules: [
    { id: 'NoTreatmentWithoutPlan', text: 'Nothing is done before the tooth and its roots have been assessed', when: { anaesthesia: 'given' }, then: { plan: 'done' } },
    { id: 'NoCutWithoutAnaesthesia', text: 'The gum is only released once the area is numb', when: { gum: 'released' }, then: { anaesthesia: 'given' } },
    { id: 'NoForceOnAttachedGum', text: 'The tooth is only loosened or pulled once the gum around its neck is released (otherwise the gum tears)', when: { tooth: ['loose', 'out'] }, then: { gum: 'released' } },
    { id: 'CheckOnlyWhenOut', text: 'The root and the socket are checked once the tooth is out', when: { checked: ['root', 'socket'] }, then: { tooth: 'out' } },
    { id: 'NoGauzeBeforeCheck', text: 'Gauze goes on only after the root has been checked complete and the socket inspected', when: { socket: 'gauze' }, then: { checked: 'socket' } },
  ],

  // (no IAN distance fact: the model's nerve includes its dental branches, which enter every lower tooth at the apex)
  anatomy: [
    { a: 'lower_second_premolar_left', b: RISK_MENTAL, minMm: 1, why: 'the mental nerve leaves the bone near the premolar apices; it must lie outside the tooth' },
  ],

  // 3D animation (kit: npm run surgery -- kit simple-extraction) — tools/surgery/extraction.ts
  extraction: { tooth: 35, neighbours: [34, 36] },
  visual: (s) => ({
    solid: s.gum === 'attached' && s.anaesthesia === 'none' ? 0 : 1,
    needle: s.anaesthesia === 'given' ? 1 : 0,
    numb: s.anaesthesia === 'given' ? 1 : 0,
    incision: s.gum === 'released' ? 1 : 0,
    flap: 0,
    bone: 0,
    cut: 0,
    crownOut: 0,
    rootsOut: 0,
    luxate: s.tooth === 'firm' ? 0 : 1,
    wholeOut: s.tooth === 'out' ? 1 : 0,
    inspect: s.checked === 'no' ? 0 : 1,
    away: s.checked === 'socket' ? 1 : 0,
    gauze: s.socket === 'gauze' ? 1 : 0,
    sutures: 0,
  }),

  describe: (s) =>
    s.socket === 'gauze'
      ? 'Biting on gauze — finished'
      : s.checked === 'socket'
        ? 'Root and socket checked'
        : s.checked === 'root'
          ? 'Root checked complete'
        : s.tooth === 'out'
          ? 'Tooth out, not yet checked'
          : s.tooth === 'loose'
            ? 'Tooth loosened'
            : s.gum === 'released'
              ? 'Gum released around the neck'
              : s.anaesthesia === 'given'
                ? 'Numb'
                : s.plan === 'done'
                  ? 'Assessed'
                  : 'Not yet assessed',

  steps: [
    {
      action: 'Assess',
      requires: { plan: 'none' },
      sets: { plan: 'done' },
      goal: 'Decide that a simple extraction will do: a crown strong enough to grip, a root you can lift out.',
      actions:
        'Look at the crown (large fillings or decay make it break under the forceps) and take a periapical radiograph: the number, length and curve of the roots, the bone around them, and how close the apex is to the mental foramen.',
      instruments: ['Periapical radiograph', 'Mirror and probe'],
      risks: 'Curved or bulbous roots, a weak crown or dense bone make a simple extraction fail — then plan a surgical one.',
      pearl: 'Lower premolars usually have one straight, conical root — the easiest lower teeth to extract.',
      atRisk: [RISK_MENTAL],
      scene: {
        title: 'Assess the tooth',
        caption: 'One conical root, a crown that can be gripped: a simple extraction.',
        look: 'buccal+occlusal@35',
        radius: 1.6,
        groups: [
          { label: '35', color: 'sky', fdi: [35] },
          { label: '34 and 36', color: 'grey', fdi: [34, 36] },
        ],
        context: LOWER_LEFT,
        frameOn: [0, 1],
      },
    },
    {
      action: 'Anaesthetise',
      requires: { plan: 'done', anaesthesia: 'none' },
      sets: { anaesthesia: 'given' },
      goal: 'Numb the tooth, its bone and the gum on both the cheek and tongue side.',
      actions:
        'Inferior alveolar nerve block (the lingual nerve is numbed on the same pass). The cheek-side gum of the premolars comes from the mental nerve, a branch of the inferior alveolar nerve, so the block usually covers it. Aspirate before injecting.',
      instruments: ['Aspirating syringe', 'Long needle', 'Cartridges with vasoconstrictor'],
      risks: 'Needle contact with the nerves; a positive aspiration means the needle is in a vessel — reposition.',
      pearl: 'A buccal infiltration (often articaine) or a mental nerve block next to the premolars is a common alternative or top-up.',
      atRisk: [RISK_IAN, RISK_LINGUAL],
      scene: {
        title: 'Numb the area',
        caption: 'Inferior alveolar nerve block — the lingual nerve goes numb with it.',
        look: '-0.45,0.65,0.6',
        radius: 1.4,
        groups: [
          { label: 'Teeth going numb', color: 'blue', fdi: [31, 32, 33, 34, 35, 36, 37] },
          { label: 'Inferior alveolar nerve', color: 'red', ids: [RISK_IAN] },
          { label: 'Lingual nerve', color: 'green', ids: [RISK_LINGUAL] },
          { label: 'Mental nerve', color: 'yellow', ids: [RISK_MENTAL] },
        ],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'ReleaseGum',
      requires: { anaesthesia: 'given', gum: 'attached' },
      sets: { gum: 'released' },
      goal: 'Free the gum from the neck of the tooth so it does not tear when the tooth moves.',
      actions:
        'Run a periotome, a syndesmotome or a No. 15 blade down into the gum pocket (sulcus) all the way round the neck, cutting the fibres that join the gum to the tooth. No flap, no relieving cut.',
      instruments: ['Periotome or syndesmotome', 'Scalpel, No. 15 blade'],
      risks: 'Slipping off the tooth can cut the gum or the floor of the mouth on the tongue side.',
      scene: {
        title: 'Release the gum',
        caption: 'A cut inside the gum pocket, all the way round the neck — no flap.',
        look: 'occlusal+buccal@35',
        radius: 1.2,
        groups: [{ label: '35', color: 'sky', fdi: [35] }],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'Luxate',
      requires: { gum: 'released', tooth: 'firm' },
      sets: { tooth: 'loose' },
      goal: 'Widen the socket and tear the ligament so the tooth starts to move.',
      actions:
        'Straight elevator (or luxator) between tooth and bone, at the mesial or distal corner on the cheek side, turned gently and held for a few seconds, then moved round. Lever only against bone.',
      instruments: ['Straight elevator (Coupland) or luxator'],
      risks: 'Levering against 34 or 36 can loosen them; a slipping elevator can injure the tongue or floor of the mouth — keep a finger support.',
      pearl: 'Patience: slow, sustained pressure expands the bone; jerks break roots.',
      atRisk: ['lower_first_premolar_left', 'lower_first_molar_tooth_left'],
      scene: {
        title: 'Loosen the tooth',
        caption: 'Elevator between tooth and bone; the socket widens a fraction of a millimetre.',
        look: 'buccal+occlusal@35',
        radius: 1.2,
        groups: [
          { label: '35', color: 'sky', fdi: [35] },
          { label: '34 and 36 (do not lever on them)', color: 'grey', fdi: [34, 36] },
        ],
        context: LOWER_LEFT,
        frameOn: [0, 1],
      },
    },
    {
      action: 'Deliver',
      requires: { tooth: 'loose' },
      sets: { tooth: 'out' },
      goal: 'Lift the tooth out of its socket along its root — upwards, no bone removed.',
      actions:
        'Lower premolar forceps seated as far down the root as possible (apical pressure first), small cheek–tongue movements and slight rotation (one conical root), then lift it out along the root.',
      instruments: ['Lower premolar forceps (e.g. No. 13 or universal 151)'],
      risks: 'Root fracture from rushing; the forceps hitting the upper teeth when the tooth comes free — protect them.',
      pearl: 'The forceps beaks go on the root, not the crown: grip below the gum line.',
      atRisk: [RISK_MENTAL],
      scene: {
        title: 'Lift it out',
        caption: 'Forceps on the root, rock gently, then lift straight out along the root.',
        look: 'buccal+occlusal@35',
        radius: 1.4,
        groups: [{ label: '35', color: 'sky', fdi: [35] }],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'CheckRoot',
      requires: { tooth: 'out', checked: 'no' },
      sets: { checked: 'root' },
      goal: 'Make sure the whole root came out.',
      actions: 'Turn the tooth in the forceps and look at the root tip: smooth and rounded means complete; a sharp, flat break means a piece is left in the socket.',
      instruments: ['Forceps', 'Good light'],
      risks: 'A root tip left behind can keep the socket from healing — it is found now, not at the review.',
      scene: {
        title: 'Check the root',
        caption: 'A smooth, rounded root tip: the tooth is complete.',
        look: 'buccal+occlusal@35',
        radius: 1.4,
        groups: [{ label: '35', color: 'sky', fdi: [35] }],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'CheckSocket',
      requires: { checked: 'root' },
      sets: { checked: 'socket' },
      goal: 'Leave an empty, intact socket that fills with blood.',
      actions: 'Put the tooth away, look into the socket (no fragments, no loose bone), and squeeze its cheek and tongue walls gently back together with finger pressure.',
      instruments: ['Gauze', 'Suction'],
      risks: 'A broken piece of the socket wall or a loose fragment.',
      scene: {
        title: 'Check the socket',
        caption: 'An empty socket; the walls pressed gently back together.',
        look: 'occlusal+buccal@35',
        radius: 1.2,
        groups: [{ label: '34 and 36', color: 'grey', fdi: [34, 36] }],
        context: LOWER_LEFT,
        omit: 'upper',
        frameOn: [0],
      },
    },
    {
      action: 'Gauze',
      requires: { checked: 'socket', socket: 'open' },
      sets: { socket: 'gauze' },
      goal: 'Stop the bleeding so a clot forms in the socket.',
      actions:
        'Folded damp gauze over the socket; the patient bites firmly on it for about 30 minutes. Explain the aftercare: no rinsing or spitting on the first day, no smoking, soft food, pain relief, and what to do if it bleeds again.',
      instruments: ['Sterile gauze'],
      risks: 'Rinsing or smoking can dislodge the clot (dry socket); keep biting if it oozes.',
      scene: {
        title: 'Bite on gauze',
        caption: 'Firm pressure on the socket lets a clot form.',
        look: 'occlusal+buccal@35',
        radius: 1.4,
        groups: [{ label: '34 and 36', color: 'grey', fdi: [34, 36] }],
        context: LOWER_LEFT,
        omit: 'upper',
        frameOn: [0],
      },
    },
  ],

  injections: [NERVE_BLOCK],
  sources: [
    { title: 'Hupp, Ellis & Tucker — Contemporary Oral and Maxillofacial Surgery, principles of routine exodontia', url: 'https://www.sciencedirect.com/book/9780323552219/contemporary-oral-and-maxillofacial-surgery' },
    { title: 'Wikipedia — Dental extraction (CC BY-SA)', url: 'https://en.wikipedia.org/wiki/Dental_extraction' },
  ],
};
