// Coronectomy of an impacted lower left wisdom tooth (38) whose roots touch the nerve canal: the crown is taken off, the
// roots stay. In the model 38 lies almost flat; here it is set more upright (`pose`), because a tooth lying along the
// canal is a reason NOT to do this operation.
// Text: written for Odont after the sources below (textbook and articles are CC BY). Needs the owner's review (docs/CONTENT.md).
import { NERVE_BLOCK, CHEEK_38 } from './injections.ts';
import type { GroupDef } from '../atlas/guides';
import type { SurgeryDef } from './types';

const LOWER_LEFT = { bones: 'ghost', teeth: 'ghost' } as const;
const IAN = 'inferior_alveolar_nerve_left';
const LINGUAL = 'lingual_nerve_left';
const BUCCAL = 'buccal_nerve_left';
const T38: GroupDef = { label: '38', color: 'sky', fdi: [38] };
const T37: GroupDef = { label: '37', color: 'grey', fdi: [37] };

export const CORONECTOMY: SurgeryDef = {
  id: 'coronectomy',
  status: 'draft',
  title: 'Coronectomy of a lower wisdom tooth (38)',
  summary:
    'The roots of an impacted wisdom tooth touch the nerve in the jaw. Instead of the whole tooth, only its crown is taken out. The healthy roots stay, are ground down below the edge of the bone and covered with gum, which lowers the risk to the nerve.',

  state: {
    plan: ['none', 'done'],
    anaesthesia: ['none', 'given'],
    flap: ['closed', 'incised', 'raised', 'sutured'],
    bone: ['intact', 'removed'],
    tooth: ['inPlace', 'sectioned', 'crownOut', 'trimmed'],
    roots: ['notChecked', 'checked'],
  },
  done: { flap: 'sutured' },

  rules: [
    { id: 'NoTreatmentWithoutPlan', text: 'Nothing is done before the roots and the nerve have been studied on an X-ray and the patient has agreed, also to losing the roots if they come loose', when: { anaesthesia: 'given' }, then: { plan: 'done' } },
    { id: 'NoCutWithoutAnaesthesia', text: 'Nothing is cut before the area is numb', when: { flap: ['incised', 'raised', 'sutured'] }, then: { anaesthesia: 'given' } },
    { id: 'NoBoneWorkWithoutFlap', text: 'Bone is removed only under a raised flap', when: { bone: 'removed' }, then: { flap: ['raised', 'sutured'] } },
    { id: 'NoToothWorkWithoutAccess', text: 'The tooth is cut only once the bone beside its neck is off', when: { tooth: ['sectioned', 'crownOut', 'trimmed'] }, then: { bone: 'removed' } },
    { id: 'CheckOnlyATrimmedStump', text: 'The roots are checked once they lie below the edge of the bone', when: { roots: 'checked' }, then: { tooth: 'trimmed' } },
    { id: 'NoClosingOverUncheckedRoots', text: 'The gum is never closed before it is certain that the roots sit firmly and no enamel is left', when: { flap: 'sutured' }, then: { tooth: 'trimmed', roots: 'checked' } },
  ],

  anatomy: [
    { a: 'lower_third_molar_tooth_left', b: LINGUAL, minMm: 1, why: 'the lingual nerve lies in the soft tissue on the tongue side' },
  ],

  // 3D (kit: npm run surgery -- kit coronectomy) — tools/surgery/wisdom.ts
  wisdom: { tooth: 38, neighbours: [37, 36], pose: { upright: 48, up: 0.24, back: 0.08, cheek: 0.05, roots: 1.4 }, stumpBelow: 0.3 },
  words: { curette: ['Loose tissue is rinsed and scooped out', 'The space is as before'], bone: ['The bur uncovers the crown', 'The bone is closed'] },
  visual: (s) => ({
    solid: s.anaesthesia === 'given' ? 1 : 0,
    xray: s.plan === 'done' && s.anaesthesia === 'none' ? 1 : 0,
    needle: s.anaesthesia === 'given' ? 1 : 0,
    numb: s.anaesthesia === 'given' ? 1 : 0,
    incision: s.flap === 'closed' ? 0 : 1,
    flap: s.flap === 'raised' ? 1 : 0,
    bone: s.bone === 'removed' ? 1 : 0,
    cut: s.tooth === 'inPlace' ? 0 : 1,
    crownOut: s.tooth === 'crownOut' || s.tooth === 'trimmed' ? 1 : 0,
    rootsOut: 0,
    trim: s.tooth === 'trimmed' ? 1 : 0,
    curette: s.roots === 'checked' ? 1 : 0,
    sutures: s.flap === 'sutured' ? 1 : 0,
  }),

  describe: (s) =>
    s.flap === 'sutured'
      ? 'Closed — the roots stay'
      : s.roots === 'checked'
        ? 'Roots checked'
        : s.tooth === 'trimmed'
          ? 'Stump below the bone'
          : s.tooth === 'crownOut'
            ? 'Crown out'
            : s.tooth === 'sectioned'
              ? 'Crown cut off'
              : s.bone === 'removed'
                ? 'Crown uncovered'
                : s.flap === 'raised'
                  ? 'Flap raised'
                  : s.flap === 'incised'
                    ? 'Gum cut'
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
      goal: 'Decide whether the roots are better left: they must be healthy, and close to the nerve.',
      actions:
        'The tooth itself needs a reason to be treated, such as repeated gum infection. Warning signs on the panoramic X-ray: a darker root where the canal crosses it, a broken white line of the canal, a bend in the canal. If they are there and the answer could change the plan, a 3D scan (CBCT) shows how the two touch. Not suitable: decay or infection reaching the roots, a diseased pulp, loose or dissolving roots, a large cyst, a tooth lying flat along the canal, enamel that cannot all be reached, or 37 waiting to be moved by braces. Be very careful with weak immunity, radiotherapy to the jaw or medicines that act on bone. Explain before you start: if the roots come loose (about 6 in 100, more in some studies) they come out, and the risk to the nerve is again that of a full removal. Infection, or roots that show through the gum, can come months or years later. It does not have to hurt less than a full removal. Leaving the tooth alone can also be a choice.',
      instruments: ['Panoramic radiograph (OPG)', 'CBCT only if indicated'],
      risks: 'Taking out roots that touch the nerve can leave the lip and chin numb, sometimes for good.',
      pearl: 'In a review of 16 studies the lip nerve was injured in about 0.6% of coronectomies and 6.5% of full removals; for good in 0.13% and 1.18%. The studies differ a lot: take this as a rough guide.',
      atRisk: [IAN],
      scene: {
        title: 'Look at the roots and the nerve',
        caption: 'The roots reach down to the nerve canal. Here the tooth is drawn more upright than in the atlas.',
        look: 'buccal@38',
        radius: 1.8,
        groups: [{ ...T38, label: '38 (impacted)' }, T37],
        context: LOWER_LEFT,
        frameOn: [0, 1],
      },
    },
    {
      action: 'Anaesthetise',
      requires: { plan: 'done', anaesthesia: 'none' },
      sets: { anaesthesia: 'given' },
      goal: 'Numb the tooth, the bone and the gum on both sides.',
      actions:
        'The same as for taking the whole tooth out: inferior alveolar nerve block, which numbs the lingual nerve on the way, and a second injection for the buccal nerve on the cheek side. Draw back before injecting.',
      instruments: ['Aspirating syringe', 'Long needle', 'Cartridges with vasoconstrictor'],
      risks: 'Injecting into a vessel; touching the inferior alveolar or the lingual nerve with the needle.',
      pearl: 'Ask about a numb lip, then test the gum on both sides before you cut.',
      atRisk: [IAN, LINGUAL],
      scene: {
        title: 'Numb the area',
        caption: 'First the nerve block, then a small injection on the cheek side.',
        look: '-0.45,0.65,0.6',
        radius: 1.4,
        groups: [
          { label: 'Teeth going numb', color: 'blue', fdi: [31, 32, 33, 34, 35, 36, 37, 38] },
          { label: 'Inferior alveolar nerve', color: 'red', ids: [IAN] },
          { label: 'Lingual nerve', color: 'green', ids: [LINGUAL] },
          { label: 'Buccal nerve', color: 'sky', ids: [BUCCAL] },
        ],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'Incise',
      requires: { anaesthesia: 'given', flap: 'closed' },
      sets: { flap: 'incised' },
      goal: 'Reach the bone over the crown, with gum that will cover everything again at the end.',
      actions:
        'Cut along the gum margin on the cheek side of 37, then backwards and outwards towards the cheek, over bone the whole way and down to the bone. Shown here is an envelope flap. Other surgeons add one or two relieving cuts; for coronectomy the protocols differ.',
      instruments: ['Scalpel, No. 15 blade', 'Cheek retractor'],
      risks: 'A cut that runs straight back or towards the tongue leaves the bone and can reach the lingual nerve.',
      pearl: 'Think of the last step now: the flap must close over the roots without tension.',
      risksInside: true,
      atRisk: [LINGUAL],
      scene: {
        title: 'Cut the gum',
        caption: 'Along the margin of 37, then backwards and outwards to the cheek.',
        look: 'occlusal+buccal@38',
        radius: 1.8,
        groups: [T37],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'RaiseFlap',
      requires: { flap: 'incised' },
      sets: { flap: 'raised' },
      goal: 'Lift gum and periosteum together off the bone, towards the cheek.',
      actions: 'Start at the cut behind 37 with the periosteal elevator, its edge on the bone all the time, and work outwards. Hold the flap back with a retractor that rests on bone.',
      instruments: ['Periosteal elevator', 'Minnesota or Austin retractor'],
      risks: 'An instrument that slips to the tongue side can injure the lingual nerve.',
      pearl: 'A flap in one piece, with its periosteum, is the one that will close tightly later.',
      risksInside: true,
      atRisk: [LINGUAL],
      scene: {
        title: 'Fold the gum back',
        caption: 'Gum and periosteum come off the bone together.',
        look: 'buccal+occlusal@38',
        radius: 1.8,
        groups: [T37],
        context: { teeth: 'ghost' },
        frameOn: [0],
      },
    },
    {
      action: 'RemoveBone',
      requires: { flap: 'raised', bone: 'intact' },
      sets: { bone: 'removed' },
      goal: 'See where the crown ends and the roots begin.',
      actions: 'Round bur in a straight surgical handpiece, cooled with sterile saline all the time. Take the bone off over the crown and along its cheek side, just down to the neck of the tooth. The bone on the tongue side stays.',
      instruments: ['Straight surgical handpiece', 'Round bur', 'Sterile saline'],
      risks: 'A bur that slips to the tongue side endangers the lingual nerve; one that slips forwards cuts into 37.',
      pearl: 'Do not dig a deep groove beside the roots: the bone around them is what keeps them still.',
      risksInside: true,
      atRisk: [LINGUAL, 'lower_second_molar_tooth_left'],
      scene: {
        title: 'Uncover the crown',
        caption: 'Bone is taken off only as far as the neck of the tooth.',
        look: 'buccal+occlusal@38',
        radius: 1.8,
        groups: [T38],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'Section',
      requires: { bone: 'removed', tooth: 'inPlace' },
      sets: { tooth: 'sectioned' },
      goal: 'Separate the crown from the roots without moving the roots.',
      actions: 'With a fissure bur, cooled with saline, cut across the neck from the cheek side, at or just below the line where the enamel ends. Cut through the pulp chamber and a little beyond, but stop inside the tooth, before its tongue side. Then split off the rest with a light turn of the elevator. A shallow cut means force, and force loosens the roots.',
      instruments: ['Fissure bur', 'Straight surgical handpiece', 'Sterile saline', 'Straight elevator'],
      risks: 'Drilling through to the tongue side can injure the lingual nerve. Twisting hard on a half-cut tooth rocks the roots against the nerve.',
      pearl: 'This is the difference from a normal removal: there you want the roots to move, here they must not.',
      risksInside: true,
      atRisk: [LINGUAL, IAN],
      scene: {
        title: 'Cut off the crown',
        caption: 'The bur crosses the neck of the tooth, just below the enamel.',
        look: '0.63,0.75,0.23',
        radius: 1.4,
        groups: [T38],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'TakeOutCrown',
      requires: { tooth: 'sectioned' },
      sets: { tooth: 'crownOut' },
      goal: 'Lift out the crown; the roots stay still.',
      actions: 'Ease the crown up and out with a straight elevator, without pressing on the roots or on 37. Then look at the roots: if they move, the coronectomy has failed and they are taken out in the same operation.',
      instruments: ['Straight elevator', 'Forceps'],
      risks: 'Loose roots lose their blood supply and can become infected if they are left.',
      pearl: 'Roots shaped like a cone come loose most easily. Tell these patients beforehand.',
      risksInside: true,
      atRisk: [IAN, 'lower_second_molar_tooth_left'],
      scene: {
        title: 'Take out the crown',
        caption: 'The crown comes out. The roots do not move.',
        look: '0.67,0.49,0.56',
        radius: 1.4,
        groups: [T38, { ...T37, label: '37 (do not lever against it)' }],
        context: LOWER_LEFT,
        frameOn: [0, 1],
      },
    },
    {
      action: 'TrimRoots',
      requires: { tooth: 'crownOut' },
      sets: { tooth: 'trimmed' },
      goal: 'Bring the whole stump at least 3 mm below the edge of the bone, so that bone can grow over it.',
      actions: 'A larger round bur, cooled with saline, grinds the stump down in light strokes until it is flat and lies below the bone on the cheek side and on the tongue side. Every bit of enamel must go. The protocols differ: 2–3 mm, 3 mm or about 4 mm below the bone. Measure on the scan first how much root lies above the nerve, and do not go deeper than needed.',
      instruments: ['Round bur', 'Straight surgical handpiece', 'Sterile saline'],
      risks: 'Enamel left behind disturbs the healing and is an avoidable reason for a second operation. Grinding too deep or pressing hard can loosen the roots or reach the nerve.',
      pearl: 'Enamel looks white and glassy, dentin yellowish and dull. Look all the way round, also on the tongue side.',
      risksInside: true,
      atRisk: [LINGUAL, IAN],
      scene: {
        title: 'Grind the roots down',
        caption: 'Aim for about 3 mm below the edge of the bone. This tooth sits deep, so the stump here lies at about 7 mm: do not copy that depth.',
        look: '0.67,0.49,0.56',
        radius: 1.4,
        groups: [T38, T37],
        context: LOWER_LEFT,
        frameOn: [0, 1],
      },
    },
    {
      action: 'CheckRoots',
      requires: { tooth: 'trimmed', roots: 'notChecked' },
      sets: { roots: 'checked' },
      goal: 'Firm roots, no enamel, a clean space: three checks before closing.',
      actions: 'Scoop out what is left of the tooth’s follicle and loose chips, and rinse with sterile saline, also under the flap. Watch the roots while you rinse, and touch them lightly: they must not move. Look once more for enamel. The opened pulp is left alone: no root filling, no medicine on it. Then let the space fill with blood.',
      instruments: ['Curette', 'Saline syringe', 'Suction'],
      risks: 'Never pull or lever at the roots to test them: that can loosen them.',
      pearl: 'The pulp of a healthy root usually stays alive under the blood clot.',
      risksInside: true,
      atRisk: [IAN],
      scene: {
        title: 'Check and rinse',
        caption: 'The flat stump lies deep in the bone; the space above it fills with blood.',
        look: 'occlusal+buccal@38',
        radius: 1.8,
        groups: [T37],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'Close',
      requires: { roots: 'checked', flap: 'raised' },
      sets: { flap: 'sutured' },
      goal: 'Cover the roots completely: the edges of the gum meet all the way, without being pulled.',
      actions: 'First stitch right behind 37, then the others along the cut, until no gap is left. If the flap does not reach, free it by cutting through its periosteum on the inside. The patient bites on gauze. Aftercare as after a wisdom tooth removal: cooling, painkillers the patient may take, no smoking. Antibiotics: no agreed rule. Take an X-ray to record where the roots lie. Check after 7–10 days, at about 6 months, and after a year or later.',
      instruments: ['Needle holder', 'Tissue forceps', 'Sutures', 'Scissors', 'Gauze'],
      risks: 'The patient must know: a lip, chin or tongue that is still numb after the anaesthetic should have worn off (about 6 hours) means calling the clinic. Growing swelling, pus or fever means coming back the same day. Trouble breathing or swallowing is an emergency (call the emergency services). Later pain, swelling or a hard edge in the gum: come back, even after years.',
      pearl: 'Many roots move up, on average about 3 mm in the first year, usually away from the nerve, and slow down by about two years. If they ever have to come out, take a new X-ray: the nerve is often further away, but not always.',
      risksInside: true,
      atRisk: [LINGUAL, IAN],
      scene: {
        title: 'Close the gum over the roots',
        caption: 'Tightly closed. “See inside” shows the roots that stay in the bone.',
        look: 'occlusal+buccal@38',
        radius: 1.8,
        groups: [T37],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
  ],

  injections: [NERVE_BLOCK, CHEEK_38],
  sources: [
    { title: 'Oral and Maxillofacial Surgery for the Clinician (Springer/AOMSI 2021, CC BY 4.0), chapter 14: impacted third molars', url: 'https://link.springer.com/chapter/10.1007/978-981-15-1346-6_14' },
    { title: 'Coronectomy and full removal compared, systematic review (Med Oral, CC BY)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12743382/' },
    { title: 'Coronectomy of lower third molars, a Norwegian series (Acta Odontol Scand 2025, CC BY)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12138385/' },
    { title: 'A standardised coronectomy protocol (Front Oral Health 2025, CC BY)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12361201/' },
    { title: 'Coronectomy, narrative review (Cureus 2026, CC BY)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC13797910/' },
    { title: 'Coronectomy with dynamic navigation, case report (Case Rep Dent 2025, CC BY)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12638138/' },
    { title: 'Coronectomy: techniques, pitfalls and suggested guidelines (Bolt et al., Dental Update 2021, free author manuscript)', url: 'https://eprints.whiterose.ac.uk/id/eprint/188399/' },
  ],
};
