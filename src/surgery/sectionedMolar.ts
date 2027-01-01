// A lower left first molar (36) taken out by cutting its roots apart: gum released, tooth cut from cheek to tongue down to
// the fork of its roots, split with an elevator, the back half lifted out first, then the front half.
// Text: paraphrased from the sources below (one is CC BY-NC — never paste its wording) and from general knowledge.
// Needs the owner's review (docs/CONTENT.md) — nothing here is presented as verified clinical guidance.
import { NERVE_BLOCK, CHEEK_36 } from './injections.ts';
import type { GroupDef } from '../atlas/guides';
import type { SurgeryDef } from './types';

const LOWER_LEFT = { bones: 'ghost', teeth: 'ghost' } as const;
const IAN = 'inferior_alveolar_nerve_left';
const LINGUAL = 'lingual_nerve_left';
const BUCCAL = 'buccal_nerve_left';
const T36: GroupDef = { label: '36', color: 'sky', fdi: [36] };
const NEXT: GroupDef[] = [
  { label: '35', color: 'grey', fdi: [35], labelAt: { p: [2.19, -0.79, 2.5] } },
  { label: '37', color: 'grey', fdi: [37], labelAt: { p: [2.76, -0.14, 0.65] } },
];

export const SECTIONED_MOLAR: SurgeryDef = {
  id: 'sectioned-molar',
  status: 'draft', // (not listed until the owner says so)
  title: 'Taking out a lower first molar by dividing its roots (36)',
  summary:
    'A lower first molar holds on with two roots that spread apart. Instead of pulling harder, the tooth is cut in two down to the fork of its roots. Each half then has one root and comes out along its own way: here the back half first, then the front half.',

  state: {
    plan: ['none', 'done'],
    anaesthesia: ['none', 'given'],
    gum: ['attached', 'released'],
    tooth: ['whole', 'cut', 'split', 'backOut', 'out'],
    checked: ['no', 'roots', 'socket'],
    socket: ['open', 'gauze'],
  },
  done: { socket: 'gauze' },

  rules: [
    { id: 'NoTreatmentWithoutPlan', text: 'Nothing is done before the roots have been studied on an X-ray and the patient has agreed', when: { anaesthesia: 'given' }, then: { plan: 'done' } },
    { id: 'NoCutWithoutAnaesthesia', text: 'The gum is only released once the area is numb', when: { gum: 'released' }, then: { anaesthesia: 'given' } },
    { id: 'NoWorkOnAttachedGum', text: 'The tooth is only cut or moved once the gum round its neck is released (otherwise the gum tears)', when: { tooth: ['cut', 'split', 'backOut', 'out'] }, then: { gum: 'released' } },
    { id: 'CheckOnlyWhenOut', text: 'Roots and socket are checked once both halves are out', when: { checked: ['roots', 'socket'] }, then: { tooth: 'out' } },
    { id: 'NoGauzeBeforeCheck', text: 'Gauze goes on only after both root tips have been seen and the socket has been inspected', when: { socket: 'gauze' }, then: { checked: 'socket' } },
  ],

  // (no distance to the nerve in the canal: the model's nerve includes its branches, which enter every lower tooth)
  anatomy: [{ a: 'lower_first_molar_tooth_left', b: LINGUAL, minMm: 2, why: 'the lingual nerve runs in the soft tissue on the tongue side, not in the tooth' }],

  // 3D (kit: npm run surgery -- kit sectioned-molar) — tools/surgery/sectioned.ts
  sectioned: { tooth: 36, neighbours: [35, 37], first: 'distal' },
  words: {
    needle: ['First the nerve block, then the cheek side', 'The needle comes out'],
    cut: ['The bur cuts down to the fork of the roots', 'The tooth is whole'],
    luxate: ['The elevator turns: the tooth splits', 'The tooth is in one piece'],
    crownOut: ['The back half comes out', 'The back half goes back'],
    rootsOut: ['The front half comes out', 'The front half goes back'],
    inspect: ['Both root tips are checked', 'The halves are put down'],
    away: ['The halves are put away', 'The halves come back'],
  },
  visual: (s) => ({
    solid: s.anaesthesia === 'given' ? 1 : 0,
    xray: s.plan === 'done' && s.anaesthesia === 'none' ? 1 : 0,
    needle: s.anaesthesia === 'given' ? 1 : 0,
    numb: s.anaesthesia === 'given' ? 1 : 0,
    incision: s.gum === 'released' ? 1 : 0,
    flap: 0,
    bone: 0,
    cut: s.tooth === 'whole' ? 0 : 1,
    luxate: s.tooth === 'whole' || s.tooth === 'cut' ? 0 : 1,
    crownOut: s.tooth === 'backOut' || s.tooth === 'out' ? 1 : 0,
    rootsOut: s.tooth === 'out' ? 1 : 0,
    inspect: s.checked === 'no' ? 0 : 1,
    away: s.checked === 'socket' ? 1 : 0,
    gauze: s.socket === 'gauze' ? 1 : 0,
    sutures: 0,
  }),

  describe: (s) =>
    s.socket === 'gauze'
      ? 'Biting on gauze — finished'
      : s.checked === 'socket'
        ? 'Roots and socket checked'
        : s.checked === 'roots'
          ? 'Both roots checked'
          : s.tooth === 'out'
            ? 'Both halves out, not yet checked'
            : s.tooth === 'backOut'
              ? 'Back half out, front half still in'
              : s.tooth === 'split'
                ? 'Tooth in two halves'
                : s.tooth === 'cut'
                  ? 'Tooth cut, not yet split'
                  : s.gum === 'released'
                    ? 'Gum released round the neck'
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
      goal: 'See on the X-ray why this tooth may not come out in one piece.',
      actions:
        'On the X-ray look at the two roots (one in front, mesial; one behind, distal): do they spread, bend or thicken at the end? Is there an old root filling, which makes them brittle? Is the crown strong enough to grip? How far are the tips from the canal of the nerve? If the roots spread widely, or forceps and elevator bring no progress, divide the tooth early instead of using more force. Check illnesses and medicines, especially blood thinners and bone drugs such as bisphosphonates or denosumab. Explain the risks and the alternatives, get consent, and confirm the right tooth with a second person.',
      instruments: ['Periapical radiograph', 'Mirror and probe'],
      risks: 'Force on spreading roots can break a root or the thin bone around it.',
      pearl: 'Sparing the bone also matters for later: an implant needs it.',
      atRisk: [IAN],
      scene: {
        title: 'Study the roots',
        caption: 'Two roots with a wall of bone between them. The line shows how deep the cut must go to reach their fork.',
        look: 'buccal@36',
        radius: 1.5,
        groups: [T36, ...NEXT],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'Anaesthetise',
      requires: { plan: 'done', anaesthesia: 'none' },
      sets: { anaesthesia: 'given' },
      goal: 'Numb the tooth, its bone and the gum on both sides.',
      actions:
        'Inferior alveolar nerve block: it numbs the lower teeth of this side; the lingual nerve beside it usually goes numb on the same way in. The gum on the cheek side of the molars has its own nerve, the buccal nerve: it needs a second, small injection. Draw back before injecting. Then wait and test: ask whether the lower lip is numb, and probe the gum on both sides. A numb lip alone does not prove that the tooth is numb.',
      instruments: ['Aspirating syringe', 'Long needle', 'Cartridges with vasoconstrictor'],
      risks: 'Injecting into a vessel; touching the inferior alveolar or the lingual nerve with the needle.',
      pearl: 'Pressure is still felt when everything is numb. Tell the patient before you start, and stop if it hurts.',
      atRisk: [IAN, LINGUAL],
      scene: {
        title: 'Numb the area',
        caption: 'First the nerve block, then a small injection on the cheek side.',
        look: '-0.45,0.65,0.6',
        radius: 1.4,
        groups: [
          { label: 'Teeth going numb', color: 'blue', fdi: [31, 32, 33, 34, 35, 36, 37] },
          { label: 'Inferior alveolar nerve', color: 'red', ids: [IAN] },
          { label: 'Lingual nerve', color: 'green', ids: [LINGUAL] },
          { label: 'Buccal nerve', color: 'yellow', ids: [BUCCAL] },
        ],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'ReleaseGum',
      requires: { anaesthesia: 'given', gum: 'attached' },
      sets: { gum: 'released' },
      goal: 'Free the gum from the neck of the tooth so that it does not tear.',
      actions:
        'Run the blade or a periotome down into the gum pocket (sulcus) all the way round the neck. This is the version without a flap. Many textbooks lift a small envelope flap first and take a little bone off at the edge, to see the fork of the roots. Do that whenever you cannot see where you are cutting.',
      instruments: ['Scalpel, No. 15 blade', 'Periotome'],
      risks: 'Slipping off the tooth can cut the gum or the floor of the mouth on the tongue side.',
      scene: {
        title: 'Release the gum',
        caption: 'A cut inside the gum pocket, all the way round the neck. No flap in this version.',
        look: 'occlusal+buccal@36',
        radius: 1.3,
        groups: [T36],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'CutTooth',
      requires: { gum: 'released', tooth: 'whole' },
      sets: { tooth: 'cut' },
      goal: 'Divide the crown between the two roots, from the cheek side towards the tongue side.',
      actions:
        'First lay an opened gauze behind the tooth, so that no piece can fall into the throat, and hold tongue and cheek away. With a fissure bur in a motor-driven surgical handpiece, cooled with saline all the time, cut a groove across the middle of the crown and deepen it stroke by stroke to the fork of the roots. Stop short of the tongue side: a thin wall stays and is broken in the next step.',
      instruments: ['Opened gauze as throat protection', 'Fissure bur', 'Surgical contra-angle handpiece, motor-driven', 'Sterile saline', 'Suction'],
      risks: 'Drilling through to the tongue side can injure the gum and the lingual nerve there. A cut that runs off centre goes into a root or a neighbouring tooth.',
      pearl: 'No air turbine: its air can blow into the tissue (surgical emphysema), and lower molars are a typical place for it. For the same reason do not blow the air syringe into the wound.',
      risksInside: true,
      atRisk: [LINGUAL],
      scene: {
        title: 'Cut the tooth in two',
        caption: 'The groove runs from cheek to tongue, down to the fork of the roots. “See inside” shows how deep.',
        look: 'occlusal+buccal@36',
        radius: 1.3,
        groups: NEXT,
        context: LOWER_LEFT,
        omit: 'upper',
        frameOn: [0],
      },
    },
    {
      action: 'Split',
      requires: { tooth: 'cut' },
      sets: { tooth: 'split' },
      goal: 'Turn one tooth with two roots into two pieces with one root each.',
      actions: 'Set a straight elevator into the groove and turn it gently: the thin wall that is left breaks. Then test each half: they must move by themselves, not together.',
      instruments: ['Straight elevator (Coupland)'],
      risks: 'If the halves still move together, the cut is not deep enough. Forcing it breaks the crown off above the roots. Cut deeper instead.',
      pearl: 'The elevator turns inside the tooth, half against half, never against 35 or 37.',
      atRisk: ['lower_second_premolar_left', 'lower_second_molar_tooth_left'],
      scene: {
        title: 'Split it',
        caption: 'A small turn in the groove, and the halves move on their own.',
        look: 'occlusal+buccal@36',
        radius: 1.3,
        groups: NEXT,
        context: LOWER_LEFT,
        omit: 'upper',
        frameOn: [0],
      },
    },
    {
      action: 'TakeOutBackHalf',
      requires: { tooth: 'split' },
      sets: { tooth: 'backOut' },
      goal: 'Take out the first half along the line of its own root.',
      actions:
        'Loosen the back half with the straight elevator. Rest it on bone, never on 37 and never on the thin bone on the tongue side, and support the jaw with your other hand. Then grip the half with lower forceps and lift it out along its root. Back half first is one common order. Others start with the front half, or with whichever half is looser.',
      instruments: ['Straight elevator', 'Lower universal forceps'],
      risks: 'Levering on 37 can loosen it or break its filling.',
      pearl: 'If it does not follow, loosen it more. Do not pull harder.',
      atRisk: ['lower_second_molar_tooth_left'],
      scene: {
        title: 'Take out the back half',
        caption: 'One root, one direction: the half follows its own root.',
        look: 'buccal+occlusal@36',
        radius: 1.5,
        groups: NEXT,
        context: LOWER_LEFT,
        omit: 'upper',
        frameOn: [0],
      },
    },
    {
      action: 'TakeOutFrontHalf',
      requires: { tooth: 'backOut' },
      sets: { tooth: 'out' },
      goal: 'Bring the front half out into the space that is now free.',
      actions:
        'The front half has room to move backwards. Loosen it and lift it out with the forceps, following the curve of its root. If its crown breaks off, a Cryer elevator helps: its tip goes into the empty root socket, faces the root that is left and turns it up and out, through the thin wall of bone between them if necessary.',
      instruments: ['Straight elevator', 'Lower universal forceps', 'Cryer elevator'],
      risks: 'Pushing towards the root tip can drive a piece deeper, towards the canal of the nerve.',
      atRisk: [IAN],
      risksInside: true,
      scene: {
        title: 'Take out the front half',
        caption: 'It leans into the free space and comes out along its own curve.',
        look: 'buccal+occlusal@36',
        radius: 1.5,
        groups: NEXT,
        context: LOWER_LEFT,
        omit: 'upper',
        frameOn: [0],
      },
    },
    {
      action: 'CheckRoots',
      requires: { tooth: 'out', checked: 'no' },
      sets: { checked: 'roots' },
      goal: 'Make sure that both roots came out whole.',
      actions: 'Lay the halves side by side and look at both root tips: smooth and rounded means complete. A flat, sharp break means that a piece is still in the socket.',
      instruments: ['Good light', 'Gauze'],
      risks: 'A forgotten root tip can stop the socket from healing. You find it now, or the patient finds it later.',
      scene: {
        title: 'Check both roots',
        caption: 'Two smooth, rounded tips: the tooth is complete. The cut faces show enamel, dentin and the pulp.',
        look: 'buccal+occlusal@36',
        radius: 1.5,
        groups: NEXT,
        context: LOWER_LEFT,
        omit: 'upper',
        frameOn: [0],
      },
    },
    {
      action: 'CheckSocket',
      requires: { checked: 'roots' },
      sets: { checked: 'socket' },
      goal: 'Leave a clean socket that can fill with blood.',
      actions:
        'Rinse with sterile saline and take out loose chips of tooth or bone. Feel the edges with a finger: smooth sharp bone. Scrape only to remove chips or diseased tissue. If the walls were widened, press them gently back together with two fingers. Take the throat gauze out again.',
      instruments: ['Saline syringe', 'Suction', 'Curette', 'Bone file'],
      risks: 'Chips from the cut that stay in the socket can become infected.',
      scene: {
        title: 'Look into the socket',
        caption: 'Two root sockets, and between them the wall of bone that held the tooth.',
        look: 'occlusal@36',
        radius: 1.2,
        groups: NEXT,
        context: LOWER_LEFT,
        omit: 'upper',
        frameOn: [0],
      },
    },
    {
      action: 'Gauze',
      requires: { checked: 'socket', socket: 'open' },
      sets: { socket: 'gauze' },
      goal: 'Stop the bleeding so that a clot forms.',
      actions:
        'The patient bites firmly on folded gauze for at least 15 to 20 minutes. A stitch only if a flap was raised, the gum gapes or it keeps bleeding. Advice: no rinsing on the first day, then warm salt water; no smoking; soft food. Painkillers such as paracetamol or ibuprofen, if the patient may take them (ibuprofen is not for everyone: not with, for example, a stomach ulcer, blood thinners, asthma that reacts to such painkillers, kidney, heart or liver disease, in pregnancy, or with an allergy to them).',
      instruments: ['Sterile gauze'],
      risks: 'Trouble breathing or swallowing, or heavy bleeding that pressure does not stop: call the emergency services. Growing swelling or fever: contact the dentist the same day.',
      pearl: 'Strong pain that starts one to three days later, sometimes up to five, suggests a dry socket. Smoking makes it more likely.',
      scene: {
        title: 'Bite on gauze',
        caption: 'Firm pressure lets the clot form. It is the start of healing.',
        look: 'occlusal+buccal@36',
        radius: 1.4,
        groups: NEXT,
        context: LOWER_LEFT,
        omit: 'upper',
        frameOn: [0],
      },
    },
  ],

  injections: [NERVE_BLOCK, CHEEK_36],
  sources: [
    { title: 'MSD Manual — How to do an emergency tooth extraction', url: 'https://www.msdmanuals.com/professional/dental-disorders/how-to-do-dental-procedures/how-to-do-an-emergency-tooth-extraction' },
    { title: 'SDCEP — Dental patients taking anticoagulants or antiplatelet drugs', url: 'https://www.sdcep.org.uk/media/ypnl2cpz/sdcep-management-of-dental-patients-taking-anticoagulants-or-antiplatelet-drugs-2nd-edition.pdf' },
    { title: 'NHS — Dental abscess (when to call for help)', url: 'https://www.nhs.uk/conditions/dental-abscess/' },
    { title: 'Hupp, Ellis & Tucker — Contemporary Oral and Maxillofacial Surgery, principles of more complex exodontia', url: 'https://www.sciencedirect.com/book/9780323552219/contemporary-oral-and-maxillofacial-surgery' },
    { title: 'Mamoun 2017 — Use of elevator instruments when luxating and extracting teeth in dentistry: clinical techniques (JKAOMS)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5529197/' },
    { title: 'University of Anbar — Principles of complicated exodontia (lecture)', url: 'https://www.uoanbar.edu.iq/eStoreImages/Bank/10603.pdf' },
    { title: 'University of Basrah — Lecture on elevators', url: 'https://faculty.uobasrah.edu.iq/uploads/teaching/1663569373.pdf' },
    { title: 'Causes of subcutaneous emphysema following dental procedures: a systematic review of cases 1993–2020', url: 'https://eprints.whiterose.ac.uk/171424/' },
    { title: 'MSD Manual — Inferior alveolar nerve block', url: 'https://www.msdmanuals.com/professional/dental-disorders/how-to-do-dental-procedures/how-to-do-an-inferior-alveolar-nerve-block' },
    { title: 'MSD Manual — Postextraction problems', url: 'https://www.msdmanuals.com/professional/dental-disorders/dental-emergencies/postextraction-problems' },
    { title: 'Bristol Dental School — Advice after dental extractions and surgical procedures', url: 'https://www.bristol.ac.uk/media-library/sites/dental/patient-leaflets/D4379_Advice%20after%20dental%20extractions_DIGITAL.pdf' },
    { title: 'NHS — Ibuprofen for adults', url: 'https://www.nhs.uk/medicines/ibuprofen-for-adults/' },
  ],
};
