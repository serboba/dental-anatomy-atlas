// An occlusal (Class I) composite filling in a lower left first molar (36).
// Text: written from standard operative-dentistry teaching (paraphrased, see sources). Needs the owner's review
// (docs/CONTENT.md) — nothing here is presented as verified clinical guidance.
import { NERVE_BLOCK } from './injections.ts';
import type { SurgeryDef } from './types';

const LOWER_LEFT = { bones: 'ghost', teeth: 'ghost' } as const;
const RISK_IAN = 'inferior_alveolar_nerve_left';
const RISK_LINGUAL = 'lingual_nerve_left';

export const FILLING: SurgeryDef = {
  id: 'filling',
  status: 'reviewed', // owner approved for public listing 2026-12-10
  title: 'Composite filling in a lower molar (36)',
  summary:
    'Fissure caries on the biting surface of the lower left first molar, restored with a composite filling: assess, numb, isolate, remove the caries, etch and bond, fill in layers with light curing, then shape and check the bite.',

  state: {
    plan: ['none', 'done'],
    anaesthesia: ['none', 'given'],
    isolation: ['none', 'isolated'],
    cavity: ['caries', 'prepared'],
    bond: ['none', 'bonded'],
    filling: ['none', 'placed', 'finished'],
  },
  done: { filling: 'finished' },

  rules: [
    { id: 'NoTreatmentWithoutPlan', text: 'Nothing is done before the caries has been assessed', when: { anaesthesia: 'given' }, then: { plan: 'done' } },
    { id: 'NoIsolationWithoutPlan', text: 'The tooth is only isolated for treatment once the caries has been assessed', when: { isolation: 'isolated' }, then: { plan: 'done' } },
    { id: 'NoDrillingWithoutAnaesthesia', text: 'The cavity is only prepared once the tooth is numb', when: { cavity: 'prepared' }, then: { anaesthesia: 'given' } },
    { id: 'NoDrillingUnisolated', text: 'The tooth is isolated before the cavity is opened (and stays isolated until the filling is in)', when: { cavity: 'prepared', filling: 'none' }, then: { isolation: 'isolated' } },
    { id: 'BondOnlyOnSoundTooth', text: 'Bonding only on a prepared, caries-free cavity', when: { bond: 'bonded' }, then: { cavity: 'prepared' } },
    { id: 'NoFillingWithoutBond', text: 'Composite only goes onto a bonded cavity', when: { filling: ['placed', 'finished'] }, then: { bond: 'bonded' } },
  ],

  // 3D (kit: npm run surgery -- kit filling) — tools/surgery/filling.ts
  restoration: { tooth: 36, neighbours: [35, 37] },
  visual: (s) => ({
    solid: 1, // the tooth itself is the subject from the start (no see-through planning view)
    needle: s.anaesthesia === 'given' ? 1 : 0,
    numb: s.anaesthesia === 'given' ? 1 : 0,
    incision: 0,
    flap: 0,
    bone: 0,
    cut: 0,
    crownOut: 0,
    rootsOut: 0,
    sutures: 0,
    isolate: s.isolation === 'isolated' ? 1 : 0,
    prep: s.cavity === 'prepared' ? 1 : 0,
    etch: s.bond === 'bonded' ? 1 : 0,
    bond: s.bond === 'bonded' ? 1 : 0,
    fill: s.filling === 'none' ? 0 : 1,
    finish: s.filling === 'finished' ? 1 : 0,
  }),

  describe: (s) =>
    s.filling === 'finished'
      ? 'Filling shaped and polished — finished'
      : s.filling === 'placed'
        ? 'Composite placed and cured'
        : s.bond === 'bonded'
          ? 'Cavity etched and bonded'
          : s.cavity === 'prepared'
            ? 'Caries removed'
            : s.isolation === 'isolated'
              ? 'Tooth isolated'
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
      goal: 'Confirm caries in the fissures that needs a filling, and how far it reaches.',
      actions:
        'Clean and dry the tooth and look at the fissures: brown-black staining with chalky or broken enamel next to it. A bitewing radiograph shows how far the caries has spread into the dentin. Stained but intact fissures may only need sealing.',
      instruments: ['Mirror and probe', 'Air syringe', 'Bitewing radiograph'],
      risks: 'Probing hard into a soft fissure can break enamel and spread bacteria — look, do not dig.',
      pearl: 'Occlusal caries often looks small on the surface and spreads wide in the dentin underneath.',
      scene: {
        title: 'Assess the caries',
        caption: 'Staining in the fissures of 36; the bitewing shows how deep it goes.',
        look: 'occlusal+buccal@36',
        radius: 1.2,
        groups: [
          { label: '36 (stained fissures)', color: 'bone', fdi: [36] },
          { label: '35 and 37', color: 'grey', fdi: [35, 37] },
        ],
        context: LOWER_LEFT,
        omit: 'upper',
        frameOn: [0, 1],
      },
    },
    {
      action: 'Anaesthetise',
      requires: { plan: 'done', anaesthesia: 'none' },
      sets: { anaesthesia: 'given' },
      goal: 'Numb the tooth so the cavity can be prepared painlessly.',
      actions: 'Inferior alveolar nerve block (the lingual nerve goes numb on the same pass); aspirate before injecting.',
      instruments: ['Aspirating syringe', 'Long needle', 'Cartridges with vasoconstrictor'],
      risks: 'Needle contact with the nerves; a positive aspiration means the needle is in a vessel — reposition.',
      pearl: 'A buccal infiltration with articaine is a common alternative or top-up for lower first molars.',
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
      requires: { plan: 'done', isolation: 'none' },
      sets: { isolation: 'isolated' },
      goal: 'Keep the tooth dry: saliva on the etched surface ruins the bond.',
      actions:
        'Rubber dam where possible; otherwise cotton rolls on the cheek side and the tongue side of the tooth with a saliva ejector, changed as soon as they are wet.',
      instruments: ['Rubber dam kit (clamp, sheet, frame) or cotton rolls', 'Saliva ejector'],
      risks: 'A wet field — composite bonded to a contaminated surface leaks and fails early.',
      pearl: 'Shown here: cotton rolls. A rubber dam also protects the airway and the soft tissues.',
      scene: {
        title: 'Isolate the tooth',
        caption: 'Cotton rolls on the cheek and tongue side keep the tooth dry.',
        look: 'occlusal+buccal@36',
        radius: 1.4,
        groups: [{ label: '36', color: 'bone', fdi: [36] }],
        context: LOWER_LEFT,
        omit: 'upper',
        frameOn: [0],
      },
    },
    {
      action: 'Prepare',
      requires: { anaesthesia: 'given', isolation: 'isolated', cavity: 'caries' },
      sets: { cavity: 'prepared' },
      goal: 'Remove the caries and leave sound, cleanable walls — no more tooth than needed.',
      actions:
        'Open the fissures with a small bur in the high-speed handpiece under water spray, following the caries along the grooves; remove soft dentin with a round bur at low speed or an excavator until it feels hard. Keep the marginal ridges.',
      instruments: ['High-speed handpiece with water spray', 'Small round or pear-shaped bur', 'Low-speed round bur or excavator'],
      risks: 'Overheating the tooth without water; cutting through a marginal ridge; going too deep towards the pulp.',
      pearl: 'For composite, the cavity is shaped by the caries, not by a fixed outline — no extension for prevention.',
      scene: {
        title: 'Remove the caries',
        caption: 'Bur along the fissures; the marginal ridges stay.',
        look: 'occlusal+buccal@36',
        radius: 1.0,
        groups: [{ label: '36', color: 'bone', fdi: [36] }],
        context: LOWER_LEFT,
        omit: 'upper',
        frameOn: [0],
      },
    },
    {
      action: 'EtchBond',
      requires: { cavity: 'prepared', bond: 'none' },
      sets: { bond: 'bonded' },
      goal: 'Make the tooth surface hold the composite.',
      actions:
        'Phosphoric acid gel (about 35–37 %) on the enamel margins (15–30 s), rinse and dry gently (the enamel looks frosty); apply the bonding agent, rub it in, air-thin and light-cure it — following the adhesive\'s instructions.',
      instruments: ['Etching gel', 'Bonding agent and micro-brush', 'Curing light'],
      risks: 'Over-drying the dentin or saliva contamination weakens the bond.',
      scene: {
        title: 'Etch and bond',
        caption: 'Etch, rinse, dry — then the bonding agent, light-cured.',
        look: 'occlusal+buccal@36',
        radius: 1.0,
        groups: [{ label: '36', color: 'bone', fdi: [36] }],
        context: LOWER_LEFT,
        omit: 'upper',
        frameOn: [0],
      },
    },
    {
      action: 'Fill',
      requires: { bond: 'bonded', filling: 'none' },
      sets: { filling: 'placed' },
      goal: 'Fill the cavity with composite without gaps or shrinkage stress.',
      actions: 'Composite in layers of about 2 mm, each shaped along the cusp slopes and light-cured (often 20 s each) before the next.',
      instruments: ['Composite', 'Plastic instrument', 'Curing light'],
      risks: 'Thick layers cure poorly and shrink away from the walls; air bubbles weaken the filling.',
      pearl: 'Shape the last layer like the fissures and cusps it replaces — less to adjust later.',
      scene: {
        title: 'Fill in layers',
        caption: 'Composite added in thin layers, each light-cured.',
        look: 'occlusal+buccal@36',
        radius: 1.0,
        groups: [{ label: '36', color: 'bone', fdi: [36] }],
        context: LOWER_LEFT,
        omit: 'upper',
        frameOn: [0],
      },
    },
    {
      action: 'Finish',
      requires: { filling: 'placed' },
      sets: { filling: 'finished', isolation: 'none' },
      goal: 'A smooth filling that fits the bite.',
      actions:
        'Remove the isolation, check the bite with articulating paper and grind away high spots, then finish and polish the surface.',
      instruments: ['Articulating paper', 'Finishing burs', 'Polishers'],
      risks: 'A high filling makes the tooth sore to bite on; rough margins collect plaque.',
      scene: {
        title: 'Check the bite and polish',
        caption: 'The filling restores the biting surface of 36.',
        look: 'occlusal+buccal@36',
        radius: 1.2,
        groups: [{ label: '35 and 37', color: 'grey', fdi: [35, 37] }],
        context: LOWER_LEFT,
        omit: 'upper',
        frameOn: [0],
      },
    },
  ],

  injections: [NERVE_BLOCK],
  sources: [
    { title: 'Sturdevant\'s Art and Science of Operative Dentistry — Class I composite restorations', url: 'https://www.sciencedirect.com/book/9780323478335/sturdevants-art-and-science-of-operative-dentistry' },
    { title: 'Wikipedia — Dental composite (CC BY-SA)', url: 'https://en.wikipedia.org/wiki/Dental_composite' },
    { title: 'Wikipedia — Dental restoration (CC BY-SA)', url: 'https://en.wikipedia.org/wiki/Dental_restoration' },
  ],
};
