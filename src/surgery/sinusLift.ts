// Sinus lift through the cheek wall (lateral window) with an implant in the same session, in place of the upper left first
// molar (26), lost long ago: 4 mm of bone left under the sinus. Text: written from the sources below (paraphrased). Needs
// the owner's review (docs/CONTENT.md) — nothing here is presented as verified clinical guidance.
// The atlas has every tooth and no sinus: the gap is made by leaving 26 out; the sinus is derived from the bone (schematic).
import { BEHIND_MOLARS, CHEEK_FRONT, PALATE } from './injections.ts';
import type { GroupDef, StepDef } from '../atlas/guides';
import type { SurgeryDef } from './types';

const UPPER_LEFT = { bones: 'ghost', teeth: 'ghost' } as const;
const N25: GroupDef = { label: '25', color: 'grey', fdi: [25] };
const N27: GroupDef = { label: '27', color: 'grey', fdi: [27] };
const NEIGHBOURS = [N25, N27];
const PSAN = 'posterior_superior_alveolar_nerve_left';
const base: Pick<StepDef, 'context' | 'omit' | 'frameOn'> = { context: UPPER_LEFT, omit: 'lower', frameOn: [0, 1] };

export const SINUS_LIFT: SurgeryDef = {
  id: 'sinus-lift',
  status: 'reviewed',
  title: 'Sinus lift with an implant (26)',
  summary:
    'An upper left first molar was lost long ago. The maxillary sinus has grown down into the gap and only 4 mm of bone are left: too little to hold an implant of 10 mm. Through a small window in the cheek wall the sinus lining is lifted off the floor, the space under it is filled with bone graft, and the implant is placed in the same session.',

  state: {
    plan: ['none', 'done'],
    anaesthesia: ['none', 'given'],
    flap: ['closed', 'raised', 'sutured'],
    window: ['closed', 'open'],
    lining: ['down', 'raised'],
    bed: ['none', 'full'],
    graft: ['none', 'inner', 'full'],
    implant: ['none', 'placed'],
    healed: ['no', 'yes'],
  },
  done: { healed: 'yes' },

  rules: [
    { id: 'NoTreatmentWithoutPlan', text: 'Nothing is done before sinus, bone height and walls have been seen on a 3D scan', when: { anaesthesia: 'given' }, then: { plan: 'done' } },
    { id: 'NoCutWithoutAnaesthesia', text: 'Nothing is cut before the area is numb', when: { flap: ['raised', 'sutured'] }, then: { anaesthesia: 'given' } },
    { id: 'WindowUnderRaisedFlap', text: 'The window is cut only in bone that has been laid bare', when: { window: 'open' }, then: { flap: ['raised', 'sutured'] } },
    { id: 'LiningThroughWindow', text: 'The lining is lifted only through the open window', when: { lining: 'raised' }, then: { window: 'open' } },
    { id: 'NoDrillingUnderLowLining', text: 'The bed is drilled through to the sinus only once the lining has been lifted out of the way', when: { bed: 'full' }, then: { lining: 'raised' } },
    { id: 'GraftUnderRaisedLining', text: 'Graft goes only under a raised lining', when: { graft: ['inner', 'full'] }, then: { lining: 'raised' } },
    { id: 'InnerGraftBeforeImplant', text: 'The inner side is filled before the implant blocks the way to it', when: { implant: 'placed' }, then: { bed: 'full', graft: ['inner', 'full'] } },
    { id: 'NoClosureBeforeGraft', text: 'The gum is closed only when implant and graft are complete', when: { flap: 'sutured' }, then: { graft: 'full', implant: 'placed' } },
  ],

  // 3D (kit: npm run surgery -- kit sinus-lift) — tools/surgery/lift.ts
  lift: { tooth: 26, neighbours: [25, 27] },
  words: {
    needle: ['Three injections', 'The needle comes out'],
    bone: ['The window is ground out of the cheek wall', 'The window closes again'],
    lift: ['The lining is lifted off the floor', 'The lining sinks back'],
    widen: ['Three wider drills, one after the other', 'Back to the narrow hole'],
    fixture: ['The implant is screwed in', 'The implant is turned back out'],
    cap: ['A flat cover screw closes it', 'The cover screw comes off'],
    graft: ['The graft is filled in', 'The graft comes out again'],
    cover: ['A collagen membrane covers the window', 'The membrane comes off'],
    healed: ['About 6 months later', 'Back to the day of surgery'],
  },
  injections: [BEHIND_MOLARS, CHEEK_FRONT, PALATE],
  visual: (s) => ({
    solid: s.anaesthesia === 'given' && s.healed === 'no' ? 1 : 0,
    xray: s.plan === 'done' && s.anaesthesia === 'none' ? 1 : 0,
    needle: s.anaesthesia === 'given' ? 1 : 0,
    numb: s.anaesthesia === 'given' ? 1 : 0,
    incision: s.flap === 'closed' ? 0 : 1,
    flap: s.flap === 'raised' ? 1 : 0,
    bone: s.window === 'open' ? 1 : 0,
    cut: 0,
    crownOut: 0,
    rootsOut: 0,
    lift: s.lining === 'raised' ? 1 : 0,
    drill: s.bed === 'full' ? 1 : 0,
    widen: s.bed === 'full' ? 1 : 0,
    graft: s.graft === 'full' ? 1 : s.graft === 'inner' ? 0.5 : 0,
    fixture: s.implant === 'placed' ? 1 : 0,
    cap: s.implant === 'placed' ? 1 : 0,
    cover: s.graft === 'full' ? 1 : 0,
    sutures: s.flap === 'sutured' ? 1 : 0,
    healed: s.healed === 'yes' ? 1 : 0,
  }),

  describe: (s) =>
    s.healed === 'yes' ? 'Healed: ready for the crown'
      : s.flap === 'sutured' ? 'Closed, healing'
      : s.graft === 'full' ? 'Graft complete, window covered'
      : s.implant === 'placed' ? 'Implant placed'
      : s.graft === 'inner' ? 'Inner side grafted'
      : s.bed === 'full' ? 'Bed prepared'
      : s.lining === 'raised' ? 'Lining raised'
      : s.window === 'open' ? 'Window open'
      : s.flap === 'raised' ? 'Flap raised'
      : s.anaesthesia === 'given' ? 'Numb'
      : s.plan === 'done' ? 'Planned' : 'Not yet assessed',

  steps: [
    {
      action: 'Plan',
      requires: { plan: 'none' },
      sets: { plan: 'done' },
      goal: 'Know the height of the bone, the walls of the sinus and what runs in them before opening anything.',
      actions:
        'A cone-beam CT shows how high and how wide the remaining bone is, how thick the cheek wall and the lining are, whether bony walls (septa) divide the sinus (about one sinus in three), where the artery in the cheek wall runs, and whether the sinus drains freely. A blocked or inflamed sinus is treated first (ear, nose and throat specialist). Smoking is stopped. With about 4 to 6 mm of bone or more, a smaller lift through the implant hole, or a short implant, are alternatives: there is no agreed limit, and for 4 to 9 mm of bone it is not proven that lifting gives better results than short implants, and the lift had more complications in the trials.',
      instruments: ['Cone-beam CT', 'Mirror and probe'],
      risks: 'Active sinus disease, a blocked outlet, heavy smoking, uncontrolled diabetes, medicines that act on bone.',
      scene: { title: 'Plan on the scan', caption: 'Blue: the sinus (schematic) and the planned implant. Only 4 mm of bone carry it; the rest would stand in the sinus.', look: 'buccal@26', radius: 1.7, groups: NEIGHBOURS, ...base },
    },
    {
      action: 'Anaesthetise',
      requires: { plan: 'done', anaesthesia: 'none' },
      sets: { anaesthesia: 'given' },
      goal: 'Numb the cheek side, the palate and the bone of the sinus wall.',
      actions:
        'Three places: high up behind the molars (posterior superior alveolar nerve), the cheek side in front of the gap, and the palate (greater palatine nerve). The first injection alone often misses the front of the first-molar region, which the middle superior alveolar nerve supplies. Pull the plunger back first to check that no blood comes (aspirate). Test the area before cutting.',
      instruments: ['Aspirating syringe', 'Needle', 'Cartridges with vasoconstrictor'],
      risks: 'Behind the molars lies a plexus of veins: a needle that goes too deep causes a large bruise.',
      atRisk: [PSAN],
      scene: { title: 'Numb the area', caption: 'Behind the molars, on the cheek side and on the palate.', look: 'buccal+occlusal@26', radius: 2.2, groups: NEIGHBOURS, ...base },
    },
    {
      action: 'RaiseFlap',
      requires: { anaesthesia: 'given', flap: 'closed' },
      sets: { flap: 'raised' },
      goal: 'Lay the cheek wall bare, with a flap that later closes over sound bone.',
      actions:
        'Cut along the ridge down to the bone, on its middle or slightly to the palatal side, and add a releasing cut at each end that runs outwards, so that the flap is widest at its base. Lift gum and periosteum together off the bone, higher than the planned window. A retractor resting on bone holds the flap.',
      instruments: ['Scalpel, No. 15 blade', 'Periosteal elevator', 'Retractor'],
      risks: 'A cut that later lies over the window opens more easily. The front releasing cut, or a retractor pressing on the nerve below the eye, can numb the cheek and lip.',
      scene: { title: 'Raise the flap', caption: 'Along the ridge, with two releasing cuts; the flap is folded up off the cheek wall.', look: 'buccal@26', radius: 1.6, groups: NEIGHBOURS, ...base },
    },
    {
      action: 'OpenWindow',
      requires: { flap: 'raised', window: 'closed' },
      sets: { window: 'open' },
      goal: 'An oval opening in the bone, with the lining behind it unhurt.',
      actions:
        'Grind an oval window with a round diamond bur or an ultrasonic (piezo) tip, with saline and light strokes, until the lining shimmers through bluish. Its lower edge stays about 3 mm above the sinus floor, and it keeps at least 1.5 mm from the roots beside it. No sharp corners: they tear the lining. The thin bone left on it is taken off or turned in with the lining.',
      instruments: ['Straight surgical handpiece', 'Round bur', 'Saline and suction'],
      risks: 'Tearing the lining (24 % with burs and 8 % with piezo in one comparison; randomised trials are less clear). Bleeding from the artery in the cheek wall. When little bone is left it runs lower, on average about 12 mm above the ridge, so it can lie at the upper edge of this window. Find it on the scan first.',
      scene: { title: 'Open the window', caption: 'An oval of about 6 × 4.5 mm. Behind it lies the lining of the sinus, often only about a millimetre thick.', look: 'buccal@26', radius: 1.2, groups: NEIGHBOURS, ...base },
    },
    {
      action: 'LiftLining',
      requires: { window: 'open', lining: 'down' },
      sets: { lining: 'raised' },
      inside: true,
      goal: 'A closed space between the bare floor and the raised lining.',
      actions:
        'Start at the lower edge of the window. The elevator always stays on the bone, its back to the lining: first over the floor, then to the front and the back, last up the inner wall. Never push the lining up in one place only. Then look: when the patient breathes, an unhurt lining moves with the breath. Blowing against a closed nose can miss a hole and can enlarge one.',
      instruments: ['Sinus elevators, blunt', 'Saline and suction'],
      risks: 'The lining tears in about one case in five, more often with septa and in smokers. Tears up to about 10 mm are usually covered with a collagen membrane and the operation goes on; with a larger one many stop, close, and try again after some weeks.',
      pearl: 'Keep the elevator on bone. If you cannot feel bone, you are on the lining.',
      scene: { title: 'Lift the lining', caption: 'Seen through the bone: the elevator slides along the floor, and the lining rises like a tent. Blue line: the old floor.', look: 'buccal@26', radius: 1.3, groups: NEIGHBOURS, ...base },
    },
    {
      action: 'PrepareBed',
      requires: { lining: 'raised', bed: 'none' },
      sets: { bed: 'full' },
      goal: 'A hole through the 4 mm of bone, a little narrower than the implant.',
      actions:
        'Protect the raised lining with a blunt instrument while drilling, because the drills come through the floor under it. Pilot drill first, then wider ones, with saline. In thin, soft bone the last hole is kept narrower than usual, so that the implant holds in the little bone there is.',
      instruments: ['Implant drills with depth marks', 'Contra-angle handpiece with saline', 'Sinus elevators, blunt'],
      risks: 'A drill that touches the lining tears it.',
      scene: { title: 'Drill the bed', caption: 'From the ridge up through 4 mm of bone, into the space under the raised lining.', look: 'buccal+occlusal@26', radius: 1.4, groups: NEIGHBOURS, ...base },
    },
    {
      action: 'GraftInside',
      requires: { bed: 'full', graft: 'none' },
      sets: { graft: 'inner' },
      inside: true,
      goal: 'Fill the side that can no longer be reached once the implant is in.',
      actions:
        'Moist grains of bone graft are placed through the window: first the corners in front and behind, then against the inner wall. Lay them in loosely; blood has to get between the grains. No material has proved best; bone mineral from cattle is used most.',
      instruments: ['Bone graft, moistened', 'Small plugger'],
      risks: 'Packing too hard keeps blood vessels out and can tear the lining.',
      scene: { title: 'Fill the inner side', caption: 'The far side first: behind the implant it cannot be reached any more (some place the implant first).', look: 'buccal@26', radius: 1.2, groups: NEIGHBOURS, ...base },
    },
    {
      action: 'PlaceImplant',
      requires: { bed: 'full', graft: 'inner', implant: 'none' },
      sets: { implant: 'placed' },
      goal: 'An implant that already sits firmly in the 4 mm of bone.',
      actions:
        'Screw the implant in slowly until its shoulder is level with the ridge, and close it with a flat cover screw. If it does not hold firmly, it is not left in: the graft is completed, and the implant follows after about 6 months (two-stage). Many place it in the same session from about 3 to 4 mm of bone.',
      instruments: ['Implant', 'Implant driver', 'Cover screw'],
      risks: 'A loose implant can wander into the sinus.',
      scene: { title: 'Place the implant', caption: '4.8 × 10 mm: 4 mm in bone, 6 mm in the space under the lining. “See inside” shows its tip.', look: 'buccal+occlusal@26', radius: 1.4, groups: NEIGHBOURS, ...base },
    },
    {
      action: 'GraftOutside',
      requires: { implant: 'placed', graft: 'inner' },
      sets: { graft: 'full' },
      goal: 'The implant surrounded by graft, the window covered.',
      actions:
        'Fill the rest up to the window, again loosely. Many then lay a collagen membrane over the window, a little wider than the opening; how much it adds is not clear.',
      instruments: ['Bone graft, moistened', 'Small plugger', 'Collagen membrane'],
      risks: 'Grains left under the flap disturb healing: rinse them away.',
      scene: { title: 'Fill up and cover', caption: 'Graft all round the implant, then a collagen membrane over the window.', look: 'buccal@26', radius: 1.2, groups: NEIGHBOURS, ...base },
    },
    {
      action: 'Close',
      requires: { graft: 'full', flap: 'raised' },
      sets: { flap: 'sutured' },
      goal: 'A tight closure without tension over sound bone.',
      actions:
        'If the flap does not reach without pulling, cut only the periosteum at its base. Stitch the ridge first, then the releases. Aftercare: do not blow the nose, sneeze with the mouth open, no straws (1 to 2 weeks, sources differ), no smoking, no pressure from a denture. Whether antibiotics are needed is disputed: an older consensus gives them before and for a week after surgery, a review of 2025 finds no routine need in simple cases, but a possible benefit after a tear or in patients at higher risk.',
      instruments: ['Needle holder', 'Sutures', 'Scissors'],
      risks: 'Some swelling, bruising and a little blood from the nose are normal at first. Contact the clinic the same day for fever, growing pain or swelling, pus, a blocked nose on that side, grains coming out of nose or wound, or a wound that opens. Infection follows in about 2 to 6 of 100 cases. Swelling around the eye, double or worse vision, trouble breathing, or bleeding that pressure does not stop: call the emergency services.',
      scene: { title: 'Close the flap', caption: 'Stitches along the ridge and on both releasing cuts, on sound bone away from the window.', look: 'buccal@26', radius: 1.6, groups: NEIGHBOURS, ...base },
    },
    {
      action: 'Heal',
      requires: { flap: 'sutured', healed: 'no' },
      sets: { healed: 'yes' },
      goal: 'New bone around the whole implant before it is loaded.',
      actions:
        'New bone grows in from the floor and the walls and between the grains: about 6 months. Then the implant is uncovered in a small second operation, and the crown is made. An X-ray shows the height that has been won.',
      instruments: ['Cone-beam CT or X-ray'],
      risks: 'A blocked or runny nose on one side, pus, or pain when bending down can mean a sinus infection: contact the clinic at once, do not wait for the next check. If it has not settled after 3 weeks, a CT is suggested.',
      scene: { title: 'Six months later', caption: 'Seen through the bone: implant, graft turning into bone, and above it the lining at its new height.', look: 'buccal@26', radius: 1.6, groups: NEIGHBOURS, ...base },
    },
  ],

  sources: [
    { title: 'Sinus floor elevation: techniques and bone height (open access)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10504247/' },
    { title: 'Sinus lift with implants in the same session: expert survey (open access)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12930134/' },
    { title: 'Small windows with implants in the same session: 30 patients (open access)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10336061/' },
    { title: 'Cochrane review — bone augmentation of the sinus or short implants', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10821778/' },
    { title: 'Consensus on complications after sinus lifts (2012; open access)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3423929/' },
    { title: 'Perforation of the lining: burs or piezo (open access)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5787532/' },
    { title: 'Where to place the window (open access)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7503740/' },
    { title: 'Testing the lining for a hole (open access)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11789845/' },
    { title: 'Risk factors for a torn lining (open access)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC13416667/' },
    { title: 'Antibiotics with sinus lifts: umbrella review 2025 (open access)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12829212/' },
    { title: 'The artery in the cheek wall when little bone is left (2026; open access)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC13449590/' },
    { title: 'Short implants or a lift: trials with 5 years of follow-up (open access)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9960634/' },
    { title: 'Septa in the maxillary sinus', url: 'https://pubmed.ncbi.nlm.nih.gov/34742634/' },
    { title: 'Sinusitis after sinus lifts and zygomatic implants', url: 'https://pubmed.ncbi.nlm.nih.gov/37266797/' },
    { title: 'StatPearls — Local Anesthesia Techniques in Dentistry and Oral Surgery', url: 'https://www.ncbi.nlm.nih.gov/books/NBK580480/' },
  ],
};
