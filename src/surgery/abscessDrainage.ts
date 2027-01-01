// Incision and drainage of an abscess in the cheek-side fold beside a lower left first molar (36).
// Text: our own words after the sources below (two are CC BY, the others are not open: never paste their wording).
// Swelling, pus, its way through the bone and the fold of the cheek are schematic. Needs the owner's review (docs/CONTENT.md).
import { BUCCAL_BLOCK, NERVE_BLOCK } from './injections.ts';
import type { GroupDef } from '../atlas/guides';
import type { SurgeryDef } from './types';

const LOWER_LEFT = { bones: 'ghost', teeth: 'ghost' } as const;
const IAN = 'inferior_alveolar_nerve_left';
const LINGUAL = 'lingual_nerve_left';
const BUCCAL = 'buccal_nerve_left';
const MENTAL = 'mental_nerve_left';
const T36: GroupDef = { label: '36', color: 'sky', fdi: [36] };
const NEXT: GroupDef[] = [
  { label: '35', color: 'grey', fdi: [35], labelAt: { p: [2.19, -0.79, 2.5] } },
  { label: '37', color: 'grey', fdi: [37], labelAt: { p: [2.76, -0.14, 0.65] } },
];

export const ABSCESS_DRAINAGE: SurgeryDef = {
  id: 'abscess-drainage',
  status: 'draft',
  title: 'Opening and draining an abscess beside a lower molar (36)',
  summary:
    'The pulp of a lower molar has died. Pus from its root tip has broken through the bone and collects under the lining of the mouth, in the fold beside the cheek. It is let out through a short cut, rinsed, and a small drain keeps the cut open. Then the tooth itself is treated, or the abscess usually comes back.',

  state: {
    plan: ['none', 'done'],
    anaesthesia: ['none', 'given'],
    pus: ['closed', 'cut', 'opened', 'rinsed'],
    drain: ['none', 'fixed'],
    tooth: ['infected', 'treated'],
  },
  done: { tooth: 'treated' },

  rules: [
    { id: 'NoTreatmentWithoutPlan', text: 'Nothing is done before danger signs have been ruled out and the tooth that causes it has been found', when: { anaesthesia: 'given' }, then: { plan: 'done' } },
    { id: 'NoCutWithoutAnaesthesia', text: 'The lining of the mouth is only cut once the area is numb', when: { pus: ['cut', 'opened', 'rinsed'] }, then: { anaesthesia: 'given' } },
    { id: 'NoDrainInAnUnopenedAbscess', text: 'The drain goes in only after the abscess has been opened bluntly and rinsed', when: { drain: 'fixed' }, then: { pus: 'rinsed' } },
    { id: 'NoEndWithoutTreatingTheTooth', text: 'In this walkthrough the tooth is treated after the pus has been let out', when: { tooth: 'treated' }, then: { drain: 'fixed' } },
  ],

  // 3D (kit: npm run surgery -- kit abscess-drainage) — tools/surgery/abscess.ts
  abscess: { tooth: 36, neighbours: [35, 37] },
  words: {
    needle: ['Both needles stay away from the pus', 'The needle comes out'],
    incision: ['One cut over the swelling, down to the bone', 'The cut is closed'],
    cause: ['The canals are cleaned and filled', 'The tooth is as before'],
    sutures: ['One stitch holds the drain', 'The stitch is taken out'],
  },
  visual: (s) => ({
    solid: s.anaesthesia === 'given' && s.tooth !== 'treated' ? 1 : 0,
    xray: (s.plan === 'done' && s.anaesthesia === 'none') || s.tooth === 'treated' ? 1 : 0,
    needle: s.anaesthesia === 'given' ? 1 : 0,
    numb: s.anaesthesia === 'given' ? 1 : 0,
    incision: s.pus === 'closed' ? 0 : 1,
    flap: 0,
    bone: 0,
    cut: 0,
    crownOut: 0,
    rootsOut: 0,
    spread: s.pus === 'opened' || s.pus === 'rinsed' ? 1 : 0,
    rinse: s.pus === 'rinsed' ? 1 : 0,
    drain: s.drain === 'fixed' ? 1 : 0,
    sutures: s.drain === 'fixed' ? 1 : 0,
    cause: s.tooth === 'treated' ? 1 : 0,
  }),

  describe: (s) =>
    s.tooth === 'treated'
      ? 'Drained, and the tooth treated'
      : s.drain === 'fixed'
        ? 'Drain in place'
        : s.pus === 'rinsed'
          ? 'Pus out, rinsed'
          : s.pus === 'opened'
            ? 'Opened with the clamp'
            : s.pus === 'cut'
              ? 'Lining cut'
              : s.anaesthesia === 'given'
                ? 'Numb'
                : s.plan === 'done'
                  ? 'Planned'
                  : 'Not yet planned',

  steps: [
    {
      action: 'Assess',
      requires: { plan: 'none' },
      sets: { plan: 'done' },
      goal: 'First ask: is this patient safe to treat here? Then find the tooth.',
      actions:
        'First take temperature, pulse, breathing rate and blood pressure. Then look for danger signs: trouble breathing or swallowing, swelling in the floor of the mouth, a mouth that hardly opens, swelling that spreads fast or reaches the eye or neck, high fever, a very ill patient or one with weak defences. Any of these: to hospital at once, as an emergency. If breathing is difficult, call an ambulance and stay with the patient. Ask about blood thinners, allergies (also to latex), heart valves, diabetes and pregnancy. Feel the swelling: a soft, limited lump that gives way like a water balloon holds pus. A wide, painful swelling that feels doughy or hard and has no clear border is cellulitis and more serious: do not wait for it to become soft, get a senior or a surgeon the same day. Find the tooth with an X-ray, a cold test, tapping and a gum probe: a dead pulp points to the root tip, a living tooth with a deep pocket points to the gum. Decide now how the tooth will be treated. Sometimes opening the tooth or taking it out lets the pus run out; a soft swelling beside the tooth, as here, usually needs a cut as well.',
      instruments: ['Thermometer', 'Blood pressure monitor', 'Mirror and probe', 'Periapical radiograph'],
      risks: 'An infection of a lower tooth can spread to the floor of the mouth and the neck and close the airway.',
      pearl: 'No fever does not mean no danger.',
      atRisk: [IAN],
      scene: {
        title: 'Look for danger, find the tooth',
        caption: 'Pus from the root tip has broken through the bone and lies under the gum (schematic).',
        look: 'buccal@36',
        radius: 1.9,
        groups: [T36, ...NEXT],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'Anaesthetise',
      requires: { plan: 'done', anaesthesia: 'none' },
      sets: { anaesthesia: 'given' },
      goal: 'Numb tooth, bone and cheek-side gum without pushing the needle through pus.',
      actions:
        'Give a nerve block and numb the buccal nerve behind the last molar: here both points lie well away from the swelling. Aspirate before each injection. If you must inject close by, place it in front of and behind the swelling, in healthy tissue. Wait, then test. Tell the patient that pressure will still be felt. If the swelling reaches the injection points, or the area does not go numb, stop and ask a senior.',
      instruments: ['Aspirating syringe', 'Local anaesthetic'],
      risks: 'A needle that passes through infected tissue can carry the infection deeper.',
      pearl: 'Local anaesthetic works badly in infected, acidic tissue: one more reason to stay away from it.',
      atRisk: [IAN, LINGUAL],
      scene: {
        title: 'Numb the area',
        caption: 'First the nerve block, then the buccal nerve: both away from the swelling.',
        look: '-0.45,0.65,0.6',
        radius: 2.9,
        groups: [
          { label: 'Inferior alveolar nerve', color: 'orange', ids: [IAN] },
          { label: 'Lingual nerve', color: 'green', ids: [LINGUAL] },
          { label: 'Buccal nerve', color: 'sky', ids: [BUCCAL] },
          { label: 'Teeth going numb', color: 'blue', fdi: [31, 32, 33, 34, 35, 36, 37, 38] },
        ],
        context: LOWER_LEFT,
        frameOn: [0, 1, 2],
      },
    },
    {
      action: 'Incise',
      requires: { anaesthesia: 'given', pus: 'closed' },
      sets: { pus: 'cut' },
      goal: 'Make a door that is big enough and stays open.',
      actions:
        'Hold the cheek away. With a No. 15 or No. 11 blade make one cut of 1 to 2 cm along the fold, over the softest part of the swelling. Point the blade straight at the bone and cut until you reach the pus or touch bone. If you need more length, go backwards, not forwards: the mental nerve lies in front. Keep the suction beside it: the pus is often under pressure. Take a sample if defences are weak, or if the infection came back or did not heal.',
      instruments: ['Scalpel, No. 15 blade', 'Cheek retractor', 'Suction'],
      risks:
        'Keep the blade pointing at the bone, never out into the cheek: the facial artery and vein run there. Further forward, near the premolars, the mental nerve leaves the bone. A cut there can numb lip and chin.',
      pearl: 'Too short a cut tears when the abscess is opened, and closes again too early.',
      atRisk: [MENTAL],
      scene: {
        title: 'Cut over the swelling',
        caption: 'One cut of 1 to 2 cm, near the softest point, in the fold beside the tooth.',
        look: 'buccal@36',
        radius: 1.7,
        groups: [T36, ...NEXT],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'OpenBluntly',
      requires: { pus: 'cut' },
      sets: { pus: 'opened' },
      goal: 'Open every pocket of pus without cutting a vessel or a nerve.',
      actions:
        'Push a curved clamp into the cut with its tips closed, all the way to the bottom, close to the bone. Open it there and draw it out open. Go in again in another direction, so that no pocket is left. Suck off the pus.',
      instruments: ['Curved haemostat', 'Suction'],
      risks: 'Never close the clamp inside: it could grip a nerve or a vessel you cannot see.',
      pearl:
        'In closed, out open. No pus? Opening the tissue early can still help. Do not keep searching blindly: check for danger signs again and ask a senior.',
      atRisk: [MENTAL],
      scene: {
        title: 'Open it with a clamp',
        caption: 'The clamp goes in closed and comes out open. The pus runs out, the swelling sinks.',
        look: 'buccal@36',
        radius: 1.5,
        groups: [T36, ...NEXT],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'Rinse',
      requires: { pus: 'opened' },
      sets: { pus: 'rinsed' },
      goal: 'Wash out what is left.',
      actions: 'Rinse the hollow gently with sterile saline until what comes back is clear. Keep the suction at the cut, so that the patient swallows nothing.',
      instruments: ['Saline syringe', 'Suction'],
      risks: 'Too much pressure pushes infected fluid into healthy tissue. The saline must always be able to run out again.',
      pearl:
        'What goes in must come out: watch that as much saline returns as you give.',
      atRisk: [],
      scene: {
        title: 'Rinse',
        caption: 'Saline, gently, until it comes back clear.',
        look: 'buccal@36',
        radius: 1.5,
        groups: [T36, ...NEXT],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'PlaceDrain',
      requires: { pus: 'rinsed', drain: 'none' },
      sets: { drain: 'fixed' },
      goal:
        'Keep the cut open long enough for the rest of the pus to run out.',
      actions:
        'Not every small abscess needs a drain. Here one is shown because it keeps the cut from closing too early. Slide a soft strip, up to about 1 cm wide, down to the bottom of the hollow. Leave a short end outside, so that it can be found and taken out. Hold it with one stitch that passes through the strip and through healthy tissue beside the cut. Do not sew the cut shut. Look at it again after one or two days. Books differ on when the drain comes out: after 1 to 2 days, after 2 to 7 days, or when nothing more runs.',
      instruments: ['Rubber drain (latex-free if allergic)', 'Needle holder', 'Sutures'],
      risks:
        'A drain without a stitch can slip into the hollow, or be swallowed or breathed in.',
      pearl:
        'A stitch through infected tissue cuts out: take a bite of healthy tissue.',
      atRisk: [MENTAL],
      scene: {
        title: 'Place the drain',
        caption: 'A rubber strip keeps the cut open. One stitch holds it.',
        look: 'buccal@36',
        radius: 1.5,
        groups: [T36, ...NEXT],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'TreatTheCause',
      requires: { drain: 'fixed', tooth: 'infected' },
      sets: { tooth: 'treated' },
      goal: 'Take away the source: the dead pulp, or the whole tooth.',
      actions:
        'Without this the abscess usually comes back. If the tooth can be kept, open it and clean the canals (root canal treatment); if not, take it out, often in the same session. Antibiotics do not replace this. Guidelines from Scotland and the USA give them only if the infection spreads or the patient is unwell; also if the pus could not be let out, or if defences are weak. Some books give them more often. Aftercare: rinse with warm salt water several times a day, drink enough, a painkiller that is safe for this patient. See the patient again after one or two days.',
      instruments: ['High-speed handpiece', 'K-files'],
      risks:
        'The patient must know: trouble breathing or swallowing, or swelling that grows towards the neck or the eye, is an emergency (call the emergency services). Come back the same day with a fever, if you feel worse, or if the mouth opens less. Come back too if it is not clearly better after two days.',
      pearl: 'Pus needs a way out. A tablet does not make one.',
      risksInside: true,
      atRisk: [IAN],
      scene: {
        title: 'Treat the tooth',
        caption: 'The canals are cleaned and filled, or the tooth is taken out: only then can it heal.',
        look: 'buccal@36',
        radius: 1.9,
        groups: [T36, ...NEXT],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
  ],

  injections: [NERVE_BLOCK, BUCCAL_BLOCK],
  sources: [
    { title: 'Oral and Maxillofacial Surgery for the Clinician (Springer/AOMSI 2021, CC BY 4.0), chapter 20', url: 'https://link.springer.com/chapter/10.1007/978-981-15-1346-6_20' },
    { title: 'Oral and Maxillofacial Surgery for the Clinician (Springer/AOMSI 2021, CC BY 4.0), chapter 21', url: 'https://link.springer.com/chapter/10.1007/978-981-15-1346-6_21' },
    { title: 'Management of odontogenic infections (InTech 2013, CC BY 3.0)', url: 'https://www.intechopen.com/chapters/44950' },
    { title: 'Dental infections (Médecins Sans Frontières, clinical guidelines)', url: 'https://medicalguidelines.msf.org/en/viewport/CG/english/dental-infections-18482435.html' },
    { title: 'How to drain a tooth abscess (MSD Manual, professional version)', url: 'https://www.msdmanuals.com/professional/dental-disorders/how-to-do-dental-procedures/how-to-drain-a-tooth-abscess' },
    { title: 'Dental abscess (SDCEP, Drug Prescribing for Dentistry)', url: 'https://www.sdcepdentalprescribing.nhs.scot/guidance/bacterial-infections/dental-abscess/' },
    { title: 'Antibiotics for dental pain and swelling (American Dental Association, 2019)', url: 'https://ada.org/resources/research/science/evidence-based-dental-research/antibiotics-for-dental-pain-and-swelling' },
  ],
};
