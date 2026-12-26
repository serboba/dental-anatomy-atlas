// Root-end surgery (apicoectomy, apical microsurgery) on a root-filled upper left canine (23) whose tip stays inflamed.
// Text: written from the sources below (paraphrased). Needs the owner's review (docs/CONTENT.md) — nothing here is
// presented as verified clinical guidance.
// Why the canine: in the atlas model sound bone lies all round its root tip; above the lateral incisor's tip the
// bone ends at the floor of the nose after about a millimetre.
import type { GroupDef } from '../atlas/guides';
import type { SurgeryDef } from './types';

const UPPER_LEFT = { bones: 'ghost', teeth: 'ghost' } as const;
const ASA = 'anterior_superior_alveolar_nerve_left';
// (named on their crowns: the roots lie in the bone, the gum margin is where one cuts)
const NEIGHBOURS: GroupDef[] = [
  { label: '22', color: 'grey', fdi: [22], labelAt: { p: [1.23, -0.42, 4.66] } },
  { label: '24', color: 'grey', fdi: [24], labelAt: { p: [2.443, -0.446, 3.322] } },
];

export const APICAL: SurgeryDef = {
  id: 'apicoectomy',
  status: 'draft',
  title: 'Root-end surgery (apicoectomy) of an upper canine (23)',
  summary:
    'A root-filled upper canine stays inflamed at its tip, and repeating the root canal treatment is not possible or has not helped. The tip is reached from outside: fold back the gum, open a small window in the bone, scrape out the inflamed tissue, cut off the last 3 mm of the root and seal the canal from its cut end.',

  state: {
    plan: ['none', 'done'],
    anaesthesia: ['none', 'given'],
    flap: ['closed', 'incised', 'raised', 'sutured'],
    bone: ['closed', 'open'],
    lesion: ['present', 'removed'],
    root: ['whole', 'cut'],
    cavity: ['none', 'prepared', 'filled'],
  },
  done: { flap: 'sutured' },

  rules: [
    { id: 'NoTreatmentWithoutPlan', text: 'Nothing is done before root tip, bone and neighbours have been studied on an X-ray or 3D scan', when: { anaesthesia: 'given' }, then: { plan: 'done' } },
    { id: 'NoCutWithoutAnaesthesia', text: 'Nothing is cut before the area is numb', when: { flap: ['incised', 'raised', 'sutured'] }, then: { anaesthesia: 'given' } },
    { id: 'WindowUnderRaisedFlap', text: 'Bone is removed only under a raised flap', when: { bone: 'open' }, then: { flap: ['raised', 'sutured'] } },
    { id: 'ScrapeThroughWindow', text: 'The inflamed tissue is removed only through the open window', when: { lesion: 'removed' }, then: { bone: 'open' } },
    { id: 'CutOnlyAVisibleTip', text: 'The root is cut only once its tip lies free and can be seen', when: { root: 'cut' }, then: { lesion: 'removed' } },
    { id: 'CavityInCutRoot', text: 'The root end is hollowed out only after the tip has been cut off', when: { cavity: ['prepared', 'filled'] }, then: { root: 'cut' } },
    { id: 'NoClosureOverOpenCanal', text: 'The gum is never closed over an unsealed root end', when: { flap: 'sutured' }, then: { cavity: 'filled' } },
  ],

  // 3D (kit: npm run surgery -- kit apicoectomy) — tools/surgery/apical.ts
  apical: { tooth: 23, neighbours: [22, 24] },
  visual: (s) => ({
    solid: s.anaesthesia === 'given' ? 1 : 0,
    xray: s.plan === 'done' && s.anaesthesia === 'none' ? 1 : 0,
    needle: s.anaesthesia === 'given' ? 1 : 0,
    numb: s.anaesthesia === 'given' ? 1 : 0,
    incision: s.flap === 'closed' ? 0 : 1,
    flap: s.flap === 'raised' ? 1 : 0,
    bone: s.bone === 'open' ? 1 : 0,
    cut: 0,
    crownOut: 0,
    rootsOut: 0,
    curette: s.lesion === 'removed' ? 1 : 0,
    resect: s.root === 'cut' ? 1 : 0,
    retro: s.cavity === 'none' ? 0 : 1,
    retrofill: s.cavity === 'filled' ? 1 : 0,
    sutures: s.flap === 'sutured' ? 1 : 0,
  }),

  describe: (s) =>
    s.flap === 'sutured'
      ? 'Closed — finished'
      : s.cavity === 'filled'
        ? 'Root end sealed'
        : s.cavity === 'prepared'
          ? 'Root end hollowed out'
          : s.root === 'cut'
            ? 'Tip cut off'
            : s.lesion === 'removed'
              ? 'Root tip free'
              : s.bone === 'open'
                ? 'Window open'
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
      goal: 'Decide whether surgery is the right way, and measure where the root tip lies.',
      actions:
        'The tooth has a root filling, but the bone round its tip has not healed. First ask whether the root canal treatment can be repeated from above: that usually comes before surgery. X-ray or cone-beam CT show the length of the root, the size of the inflamed area and what lies near it: the neighbouring roots, the floor of the nose, the maxillary sinus. Check for a cracked root and for deep gum pockets: such a tooth is not saved by this operation.',
      instruments: ['Cone-beam CT or periapical X-ray', 'Mirror and probe'],
      risks: 'Operating on a cracked root, or on a tooth whose root canal could have been treated again.',
      pearl: 'Why 3 mm? Most side branches of the canal lie in the last few millimetres of the root. Cutting them off removes the places that files and rinsing do not reach.',
      scene: {
        title: 'Find the root tip',
        caption: 'Red: inflamed tissue round the tip of 23. Orange line: the old root filling. Blue: the 3 mm to be cut off, and the distance to the roots beside it.',
        look: 'buccal@23',
        radius: 1.7,
        groups: NEIGHBOURS,
        context: UPPER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'Anaesthetise',
      requires: { plan: 'done', anaesthesia: 'none' },
      sets: { anaesthesia: 'given' },
      goal: 'Numb the tooth, bone and gum, and keep the field nearly free of blood.',
      actions:
        'Shown: infiltration in the vestibule, the needle tip beside the bone at the height of the root tip. The solution spreads through the thin bone to the branches of the anterior superior alveolar nerve. A little more is given on the palatal side. The vasoconstrictor also squeezes the small vessels shut: wait until the gum turns pale.',
      instruments: ['Aspirating syringe', 'Short needle', 'Cartridges with vasoconstrictor'],
      risks: 'Injecting into a vessel (aspirate first). Starting too soon: without pale gum, bleeding hides the root tip.',
      scene: {
        title: 'Numb the area',
        caption: 'The needle ends beside the bone, level with the root tip. The nerve branches to the front teeth (yellow) run inside this bone.',
        look: 'buccal@23',
        radius: 2.0,
        groups: [...NEIGHBOURS, { label: 'Anterior superior alveolar nerve', color: 'yellow', ids: [ASA] }],
        context: UPPER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'Incise',
      requires: { anaesthesia: 'given', flap: 'closed' },
      sets: { flap: 'incised' },
      goal: 'Open the gum so that it heals without a visible change at the front teeth.',
      actions:
        'Shown: a cut in the firm, attached gum 3 to 4 mm above the gum margin, following its curves, with a release upwards at each end (submarginal or Ochsenbein-Luebke flap). The gum margins and papillae stay untouched. The cut goes straight down to bone.',
      instruments: ['Scalpel (No. 15 blade)', 'Cheek retractor'],
      risks: 'Too close to the margin, or not over sound bone: the edge can die off. This design can leave a fine scar.',
      pearl: 'It needs a broad band of firm gum and healthy pockets. Otherwise the cut runs in the gum pocket round the teeth (sulcular flap) or along the base of the papillae.',
      scene: {
        title: 'Cut in the firm gum',
        caption: 'Along the curves of the gum, 3 to 4 mm above its margin, with a release upwards at each end.',
        look: 'buccal@23',
        radius: 1.9,
        groups: NEIGHBOURS,
        context: UPPER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'RaiseFlap',
      requires: { flap: 'incised' },
      sets: { flap: 'raised' },
      goal: 'Bare the bone over the root tip.',
      actions:
        'The periosteal elevator lifts gum and periosteum together, starting at the cut. The flap is folded up and held there by a retractor that rests on bone, not on the flap. Keep the flap moist.',
      instruments: ['Periosteal elevator', 'Minnesota or Austin retractor', 'Suction'],
      risks: 'Tearing the periosteum, or squeezing the flap under the retractor: more swelling and slower healing. Further up lies the infra-orbital nerve.',
      scene: {
        title: 'Raise the flap',
        caption: 'Gum and periosteum are folded up: the bone over the root of 23 lies bare.',
        look: 'buccal@23',
        radius: 2.2,
        groups: NEIGHBOURS,
        context: UPPER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'OpenBone',
      requires: { flap: 'raised', bone: 'closed' },
      sets: { bone: 'open' },
      goal: 'A small round window exactly over the root tip.',
      actions:
        'A round bur under saline wears the bone away with light strokes until the root tip and the inflamed tissue show. The place comes from the length of the root measured on the X-ray. If the inflammation has already broken through the bone, the hole only has to be widened. Under a microscope a window of about 3 to 4 mm can be enough. Here it is drawn 4.8 mm wide, so that the next steps can be seen.',
      instruments: ['Round bur with saline', 'High-speed handpiece without air into the wound', 'Suction'],
      risks: 'Losing the way and damaging a neighbouring root; heat without cooling; opening the nose or the sinus.',
      pearl: 'Root or bone? The root is yellower, harder and smooth, and it does not bleed. A dye (methylene blue) marks the ligament as a fine line all round it.',
      scene: {
        title: 'Open a window in the bone',
        caption: 'The round bur opens the bone right over the root tip. Tap “See inside” to see why it is exactly here.',
        look: 'buccal@23',
        radius: 1.6,
        groups: NEIGHBOURS,
        context: UPPER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'Curette',
      requires: { bone: 'open', lesion: 'present' },
      sets: { lesion: 'removed' },
      goal: 'Remove the inflamed tissue and see the root tip from all sides.',
      actions:
        'A curette scoops the soft tissue out of the hollow in the bone, back of the spoon towards the bone. It is sent to the laboratory. Then bleeding is stopped, for example with a pellet soaked in epinephrine: the next steps need a dry field.',
      instruments: ['Curette', 'Suction', 'Pellets with epinephrine'],
      risks: 'Tissue left behind the root. A pellet forgotten in the hollow: count them.',
      scene: {
        title: 'Scoop out the inflamed tissue',
        caption: 'The curette clears the hollow. What remains is clean bone, with the root tip standing free in it.',
        look: 'buccal@23',
        radius: 1.4,
        groups: NEIGHBOURS,
        context: UPPER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'ResectTip',
      requires: { lesion: 'removed', root: 'whole' },
      sets: { root: 'cut' },
      goal: 'Remove the last 3 mm of the root.',
      actions:
        'A fissure bur cuts straight across the root, at a right angle to its long axis, and the tip is lifted out. The cut face is stained and looked at under magnification with a tiny mirror: is the whole outline of the root visible? Is there a second canal, or a crack?',
      instruments: ['Fissure bur with saline', 'Micro-mirror', 'Methylene blue'],
      risks: 'Cutting at a slant: it opens more dentin tubules, and the far side of the root is easily left uncut.',
      pearl: 'Older books show a bevel of 45° so that the cut could be seen. With a micro-mirror and an ultrasonic tip it is no longer needed.',
      scene: {
        title: 'Cut off 3 mm of the root',
        caption: 'Straight across the root, not at a slant. In the cut face you see the old root filling as a small orange dot.',
        look: 'buccal@23',
        radius: 1.3,
        groups: NEIGHBOURS,
        context: UPPER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'PrepareRootEnd',
      requires: { root: 'cut', cavity: 'none' },
      sets: { cavity: 'prepared' },
      goal: 'A clean cavity, 3 mm deep, inside the canal.',
      actions:
        'A bent ultrasonic tip follows the canal from the cut face, in line with the root, under saline. It takes out the old root filling and any tissue in side grooves. The cavity is rinsed, dried and checked with the mirror.',
      instruments: ['Ultrasonic root-end tip', 'Micro-mirror', 'Suction'],
      risks: 'Leaving the line of the canal and breaking through the side of the root; pressing hard, which can start cracks.',
      scene: {
        title: 'Hollow out the canal from its end',
        caption: 'The ultrasonic tip is 3 mm long and bent, so it fits through the window. Tap “See inside” to watch it follow the canal.',
        look: 'buccal@23',
        radius: 1.3,
        groups: NEIGHBOURS,
        context: UPPER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'FillRootEnd',
      requires: { cavity: 'prepared' },
      sets: { cavity: 'filled' },
      goal: 'Close the canal tightly, so that nothing leaks out into the bone.',
      actions:
        'A cement such as MTA or another calcium silicate (“bioceramic”) is put in, in small portions, and pressed down with a micro-plugger until it is level with the cut face. An X-ray checks that the filling is dense and deep enough. The hollow in the bone is left to fill with blood, and new bone grows in from its walls.',
      instruments: ['Micro-plugger', 'MTA or bioceramic putty', 'Micro-mirror'],
      risks: 'Blood in the cavity while filling; cement or pellets left in the hollow.',
      scene: {
        title: 'Seal the root end',
        caption: 'The cement (blue-grey) fills the 3 mm cavity up to the cut face. “See inside” shows it sitting on the old root filling.',
        look: 'buccal@23',
        radius: 1.3,
        groups: NEIGHBOURS,
        context: UPPER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'Close',
      requires: { cavity: 'filled', flap: 'raised' },
      sets: { flap: 'sutured' },
      goal: 'Put the flap back exactly where it was.',
      actions:
        'The flap is laid back and pressed gently with moist gauze for a few minutes, then held with fine stitches (5-0 or thinner). Cold packs, no pulling at the lip to look, a chlorhexidine rinse and pain relief. The stitches come out after about 5 to 7 days. X-rays, usually after a year, show whether the bone has filled in.',
      instruments: ['Needle holder', 'Fine sutures (5-0 or 6-0)', 'Moist gauze'],
      risks: 'Swelling and bruising for some days, infection, a numb spot on the gum, a visible scar, shrinking gum, no healing.',
      pearl: 'Reported success depends on how it is measured. In one study followed for more than five years, about 8 in 10 teeth had healed fully or mostly.',
      scene: {
        title: 'Close the gum',
        caption: 'The flap lies back in place. Fine stitches hold it along the cut and at both releases.',
        look: 'buccal@23',
        radius: 1.9,
        groups: NEIGHBOURS,
        context: UPPER_LEFT,
        frameOn: [0],
      },
    },
  ],

  sources: [
    { title: 'Prognostic factors of long-term outcomes in endodontic microsurgery (J Clin Med 2020, open access)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7409012/' },
    { title: 'Apical surgery: a review of current techniques and outcome (Saudi Dental Journal 2011)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3770245/' },
    { title: 'Periradicular surgery (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Periradicular_surgery' },
  ],
};
