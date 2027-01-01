// A dental implant in place of the lower left first molar (36), lost long ago: healed ridge, one-stage surgery, crown
// after healing. Text: written from standard teaching (paraphrased, see sources). Needs the owner's review
// (docs/CONTENT.md) — nothing here is presented as verified clinical guidance.
// The atlas has every tooth: the gap is made by leaving 36 out and closing its socket with bone (schematic).
import { NERVE_BLOCK, CHEEK_36 } from './injections.ts';
import type { GroupDef } from '../atlas/guides';
import type { SurgeryDef } from './types';

const LOWER_LEFT = { bones: 'ghost', teeth: 'ghost' } as const;
const IAN = 'inferior_alveolar_nerve_left';
const LINGUAL = 'lingual_nerve_left';
const MENTAL = 'mental_nerve_left';
const NEIGHBOURS: GroupDef = { label: '35 and 37', color: 'grey', fdi: [35, 37] };

export const IMPLANT: SurgeryDef = {
  id: 'implant',
  status: 'reviewed', // owner 2026-12-26 ("they look good"), after the review fixes
  title: 'Dental implant in place of a lower molar (36)',
  summary:
    'A lower left first molar was lost long ago and the gap has healed. A titanium implant replaces its root: plan on a 3D scan, open the gum on the ridge, drill step by step under saline, screw the implant in above the nerve, cover it with a healing cap, and fit the crown once the bone has grown onto it.',

  state: {
    plan: ['none', 'done'],
    anaesthesia: ['none', 'given'],
    flap: ['closed', 'incised', 'raised', 'sutured'],
    bed: ['none', 'pilot', 'full'],
    implant: ['none', 'placed', 'capped'],
    healed: ['no', 'crown'],
  },
  done: { healed: 'crown' },

  rules: [
    { id: 'NoTreatmentWithoutPlan', text: 'Nothing is done before the bone, the nerve and the neighbours have been measured on a scan', when: { anaesthesia: 'given' }, then: { plan: 'done' } },
    { id: 'NoCutWithoutAnaesthesia', text: 'Nothing is cut before the area is numb', when: { flap: ['incised', 'raised', 'sutured'] }, then: { anaesthesia: 'given' } },
    { id: 'DrillUnderRaisedFlap', text: 'In this operation the bone is drilled only under a raised flap, where it can be seen (drilling without a flap is a different technique)', when: { bed: ['pilot', 'full'] }, then: { flap: ['raised', 'sutured'] } },
    { id: 'ImplantOnlyInFinishedBed', text: 'The implant goes only into a fully prepared bed', when: { implant: ['placed', 'capped'] }, then: { bed: 'full' } },
    { id: 'NoClosureBeforeCap', text: 'The gum is closed only once the implant carries its cap', when: { flap: 'sutured' }, then: { implant: 'capped' } },
    { id: 'NoCrownBeforeHealing', text: 'The crown follows only after the wound has been closed and has healed', when: { healed: 'crown' }, then: { flap: 'sutured', implant: 'capped' } },
  ],

  // 3D (kit: npm run surgery -- kit implant) — tools/surgery/implant.ts
  implant: { tooth: 36, neighbours: [35, 37] },
  visual: (s) => ({
    solid: s.anaesthesia === 'given' ? 1 : 0,
    xray: s.plan === 'done' && s.anaesthesia === 'none' ? 1 : 0,
    needle: s.anaesthesia === 'given' ? 1 : 0,
    numb: s.anaesthesia === 'given' ? 1 : 0,
    incision: s.flap === 'closed' ? 0 : 1,
    flap: s.flap === 'raised' ? 1 : 0,
    bone: 0,
    cut: 0,
    crownOut: 0,
    rootsOut: 0,
    drill: s.bed === 'none' ? 0 : 1,
    widen: s.bed === 'full' ? 1 : 0,
    fixture: s.implant === 'none' ? 0 : 1,
    cap: s.implant === 'capped' ? 1 : 0,
    sutures: s.flap === 'sutured' ? 1 : 0,
    healed: s.healed === 'crown' ? 1 : 0,
    crown: s.healed === 'crown' ? 1 : 0,
  }),

  describe: (s) =>
    s.healed === 'crown'
      ? 'Crown fitted — finished'
      : s.flap === 'sutured'
        ? 'Closed, healing'
        : s.implant === 'capped'
          ? 'Healing cap on'
          : s.implant === 'placed'
            ? 'Implant placed'
            : s.bed === 'full'
              ? 'Bed prepared'
              : s.bed === 'pilot'
                ? 'Pilot hole drilled'
                : s.flap === 'raised'
                  ? 'Flap raised'
                  : s.flap === 'incised'
                    ? 'Incised'
                    : s.anaesthesia === 'given'
                      ? 'Numb'
                      : s.plan === 'done'
                        ? 'Planned'
                        : 'Not yet assessed',

  steps: [
    {
      action: 'Plan',
      requires: { plan: 'none' },
      sets: { plan: 'done' },
      goal: 'Choose an implant that fits the bone and stays clear of the nerve and the neighbouring roots.',
      actions:
        'First the patient: medicines that act on bone, radiation to the jaw, poorly controlled diabetes, smoking, untreated gum disease and a jaw that is still growing speak against surgery or need care first. A cone-beam CT shows how high and wide the ridge is and where the mandibular canal runs. The crown is planned first, then the implant under it. Common limits: at least 2 mm of bone above the canal, about 1.5 mm to each neighbouring root, and at least 1.5 mm of bone left on the cheek side and 1 mm on the tongue side. A guide made from the plan can lead the drill. Often one dose of an antibiotic is given an hour before surgery (ask about allergy); national guidelines differ.',
      instruments: ['Cone-beam CT', 'Mirror and probe', 'Drill guide'],
      risks: 'A canal closer than it looks on a flat X-ray; a hollow on the tongue side under the ridge that the drill can break through.',
      pearl: 'Drill tips cut deeper than their mark: 0.4 to 1.5 mm, depending on the system. Look it up and add it to the 2 mm.',
      atRisk: [IAN],
      scene: {
        title: 'Plan on the scan',
        caption: 'The planned implant (blue) in the healed gap: how far it stays from the nerve and from the roots of 35 and 37.',
        look: 'buccal@36',
        radius: 1.6,
        groups: [NEIGHBOURS],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'Anaesthetise',
      requires: { plan: 'done', anaesthesia: 'none' },
      sets: { anaesthesia: 'given' },
      goal: 'Numb the bone and the gum on both sides of the ridge.',
      actions:
        'Inferior alveolar nerve block (shown; the lingual nerve goes numb with it) and infiltration of the cheek-side gum for the buccal nerve. Some surgeons only infiltrate next to the ridge. Do not count on pain as a warning: in a trial, drilling closer to the nerve did not hurt more. Only measuring protects the nerve.',
      instruments: ['Aspirating syringe', 'Long needle', 'Cartridges with vasoconstrictor'],
      risks: 'Injection into a vessel (aspirate first); the needle touching a nerve.',
      atRisk: [IAN, LINGUAL],
      scene: {
        title: 'Numb the area',
        caption: 'Inferior alveolar nerve block; the cheek-side gum of the molars needs its own small injection (buccal nerve).',
        look: '-0.45,0.65,0.6',
        radius: 1.4,
        groups: [
          { label: 'Inferior alveolar nerve', color: 'red', ids: [IAN] },
          { label: 'Lingual nerve', color: 'green', ids: [LINGUAL] },
        ],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'Incise',
      requires: { anaesthesia: 'given', flap: 'closed' },
      sets: { flap: 'incised' },
      goal: 'Open the gum on top of the ridge, inside the firm (keratinised) gum.',
      actions:
        'One cut along the middle of the ridge from 35 to 37, down to bone, then a short release down the cheek side at each end. Often the cut is only carried on along the gum margins of the neighbours instead (no releases).',
      instruments: ['Scalpel, No. 15 blade', 'Cheek retractor'],
      risks: 'A cut outside the firm gum leaves the implant with thin, movable gum around it. No release on the tongue side: the lingual nerve runs there. Keep the front release short and clear of the mental nerve, which leaves the bone near the premolar roots.',
      atRisk: [MENTAL],
      scene: {
        title: 'Cut along the ridge',
        caption: 'On the crest from 35 to 37, with a short release down the cheek side at each end.',
        look: 'buccal+occlusal@36',
        radius: 1.3,
        groups: [NEIGHBOURS],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'RaiseFlap',
      requires: { flap: 'incised' },
      sets: { flap: 'raised' },
      goal: 'See the ridge: its width, its slope and any soft or sharp spots.',
      actions: 'The periosteal elevator lifts gum and periosteum together off the bone, more on the cheek side, only a little on the tongue side. Soft tissue left on the ridge is scraped off.',
      instruments: ['Periosteal elevator', 'Minnesota or Austin retractor', 'Curette'],
      risks: 'Tearing the flap; pressing the elevator into the floor of the mouth on the tongue side; stretching the mental nerve in front.',
      atRisk: [MENTAL],
      scene: {
        title: 'Raise the flap',
        caption: 'Gum and periosteum are folded back: the bare ridge between 35 and 37.',
        look: 'buccal+occlusal@36',
        radius: 1.3,
        groups: [NEIGHBOURS],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'DrillPilot',
      requires: { flap: 'raised', bed: 'none' },
      sets: { bed: 'pilot' },
      goal: 'Set the place, the direction and the depth: every later drill follows this hole.',
      actions:
        'The point is marked with a small round bur. The thin pilot drill (about 2 mm) goes down to the planned depth, read off its marks, with light pressure, in and out, under plenty of saline. Then a pin is put in the hole: is it upright under the planned crown, and midway between the neighbours? An X-ray with the pin in place checks the way to the nerve.',
      instruments: ['Implant drills with depth marks', 'Contra-angle handpiece with saline', 'Direction pin'],
      risks: 'Going too deep (nerve), too close to a root, or through the tongue-side bone (bleeding in the floor of the mouth can push the tongue back and block the airway: an emergency). Heat: bone is harmed when it stays above about 47 °C for a minute.',
      pearl: 'This is the last moment to correct the direction easily. Sudden sharp pain or strong bleeding from the hole: stop, and check where you are.',
      atRisk: [IAN],
      scene: {
        title: 'Pilot drill',
        caption: 'Thin drill first, down to the depth mark, cooled with saline. Tap “See inside” to watch it stop above the nerve.',
        look: 'buccal+occlusal@36',
        radius: 1.3,
        groups: [NEIGHBOURS],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'WidenBed',
      requires: { bed: 'pilot' },
      sets: { bed: 'full' },
      goal: 'Widen the hole in small steps to just under the width of the implant.',
      actions:
        'Wider drills follow one after the other, all to the same depth (here 2.8, 3.5 and 4.2 mm for an implant of 4.8 mm). The last one is a little narrower than the implant, so that its threads bite. In very hard bone the entrance is widened or a thread is cut first. The hole is rinsed, and its walls are felt with a probe: bone all round and at the bottom?',
      instruments: ['Implant drills with depth marks', 'Contra-angle handpiece with saline', 'Depth gauge'],
      risks: 'Heat from blunt drills or too little saline; an oval hole from wobbling, in which the implant sits loose.',
      scene: {
        title: 'Widen step by step',
        caption: 'Three wider drills, same depth, same direction: 2.8, 3.5 and 4.2 mm.',
        look: 'buccal+occlusal@36',
        radius: 1.3,
        groups: [NEIGHBOURS],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'PlaceImplant',
      requires: { bed: 'full', implant: 'none' },
      sets: { implant: 'placed' },
      goal: 'A firm implant, with its shoulder level with the bone.',
      actions:
        'The sterile implant is screwed in slowly, without touching it by hand or against the gum, until its shoulder is level with the ridge. The turning force at the end tells how firmly it sits (often about 35 Ncm is aimed for). If it reaches that before it is fully down, do not force it: back it out and widen the bed.',
      instruments: ['Implant', 'Implant driver', 'Torque wrench'],
      risks: 'Too loose: it moves and does not heal in. Too tight: the bone may be over-compressed.',
      pearl: 'The first grip is mechanical. It is weakest about 2 to 6 weeks after surgery, before new bone takes over.',
      scene: {
        title: 'Screw the implant in',
        caption: '4.8 mm wide, 10 mm long, turned in slowly until its shoulder is level with the bone.',
        look: 'buccal+occlusal@36',
        radius: 1.3,
        groups: [NEIGHBOURS],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'FitCap',
      requires: { implant: 'placed', flap: 'raised' },
      sets: { implant: 'capped' },
      goal: 'Keep the implant closed, and shape the gum around the future crown.',
      actions:
        'A healing cap is screwed on by hand; it stands up through the gum (one-stage). When the implant sits less firmly or bone was added, a flat cover screw is used instead, the gum is closed over it, and it is uncovered in a second small operation (two-stage).',
      instruments: ['Healing cap', 'Implant driver'],
      risks: 'Gum or bone trapped under the cap; a dropped screw (tie it with floss, keep a gauze in the throat).',
      scene: {
        title: 'Healing cap',
        caption: 'It closes the implant and stands just above the gum while everything heals.',
        look: 'buccal+occlusal@36',
        radius: 1.3,
        groups: [NEIGHBOURS],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'Close',
      requires: { implant: 'capped', flap: 'raised' },
      sets: { flap: 'sutured' },
      goal: 'Gum lying snugly around the cap, without tension.',
      actions:
        'The flap goes back and is stitched in front of and behind the cap and along the releases. An X-ray records where the bone stands. Aftercare: cold packs, painkillers, chlorhexidine rinses, soft food, no smoking; the stitches come out after 7–10 days.',
      instruments: ['Needle holder', 'Sutures', 'Scissors'],
      risks: 'Numb lip or chin after the injection has worn off is an emergency: call the patient about 6 hours after surgery, take a scan, and if the implant touches the canal take it out, best within 36 hours (the evidence is a few cases). Bleeding, infection, a wound that opens.',
      scene: {
        title: 'Close around the cap',
        caption: 'Stitches in front of and behind the cap and along the releases.',
        look: 'buccal+occlusal@36',
        radius: 1.3,
        groups: [NEIGHBOURS],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'FitCrown',
      requires: { flap: 'sutured', healed: 'no' },
      sets: { healed: 'crown' },
      goal: 'Load the implant only once bone has grown onto it.',
      actions:
        'Bone grows onto the titanium (osseointegration); in the lower jaw the crown is often made after about two to three months. The healing cap is unscrewed, an impression or scan is taken, and an abutment with the crown is screwed or cemented on. The bite is set light. Then: check-ups for life, with cleaning and X-rays.',
      instruments: ['Implant driver', 'Torque wrench', 'Articulating paper'],
      risks: 'Cement left under the gum; overload (an implant has no ligament and does not give); later inflammation around the implant (peri-implantitis), more often after periodontitis, with poor cleaning and without regular check-ups; smoking probably adds to it.',
      pearl: 'If something moves, first check for a loose crown or screw. An implant that itself moves in the bone has failed and is taken out.',
      scene: {
        title: 'Crown after healing',
        caption: 'About two to three months later the cap comes off and the crown is fitted. “See inside” shows the implant carrying it.',
        look: 'buccal+occlusal@36',
        radius: 1.4,
        groups: [NEIGHBOURS],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
  ],

  injections: [NERVE_BLOCK, CHEEK_36],
  sources: [
    { title: 'Injury of the Inferior Alveolar Nerve during Implant Placement: a Literature Review (removal within 36 hours)', url: 'https://pubmed.ncbi.nlm.nih.gov/24421983/' },
    { title: 'Distance to the mandibular canal, 2 mm safety zone; drill tips cut deeper than the implant (open access)', url: 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8470513/' },
    { title: 'Nerve injury in implant surgery: early removal (open access)', url: 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC4306320/' },
    { title: 'Infiltration or nerve block: pain and distance to the nerve (trial)', url: 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC6203906/' },
    { title: 'ITI consensus — thickness of the bone on the cheek side (1.5 mm)', url: 'https://network.iti.org/academy/consensus-database/consensus-statement/-/consensus/influence-of-buccal-bone-wall-thickness-on-the-peri-implant-hard-and-soft-tissue-dimensional-changes/1901' },
    { title: 'Straumann — Basic information on the surgical procedures (1.5 mm to a neighbouring tooth at bone level)', url: 'https://www.straumann.com/content/dam/media-center/straumann/en-us/documents/brochure/product-information/USLIT.1017-Basic-Information-on-the-Surgical-Procedures.pdf' },
    { title: 'Stability of implants in the first weeks', url: 'https://pubmed.ncbi.nlm.nih.gov/16018748/' },
    { title: 'Peri-implantitis: who is at risk', url: 'https://pubmed.ncbi.nlm.nih.gov/29926484/' },
    { title: 'Effect of Irrigation, Bur Size and Rotational Speed on Heat at the Implant Site (47 °C)', url: 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12423576/' },
    { title: 'Wikipedia — Dental implant (CC BY-SA)', url: 'https://en.wikipedia.org/wiki/Dental_implant' },
  ],
};
