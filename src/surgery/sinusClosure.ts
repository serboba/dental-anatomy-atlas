// A hole into the maxillary sinus after an upper molar was taken out (26), closed with a sliding flap from the cheek side.
// Text: our own words after the sources below. The sinus, the size of the hole and the way the gum stretches are schematic.
// Needs the owner's review (docs/CONTENT.md).
import { BEHIND_MOLARS, CHEEK_FRONT, PALATE } from './injections.ts';
import type { GroupDef } from '../atlas/guides';
import type { SurgeryDef } from './types';

const UPPER_LEFT = { bones: 'ghost', teeth: 'ghost' } as const;
const NEXT: GroupDef[] = [
  { label: '25', color: 'grey', fdi: [25] },
  { label: '27', color: 'grey', fdi: [27] },
];
const PSA = 'posterior_superior_alveolar_nerve_left';
const scene = (title: string, caption: string, radius = 1.6) => ({ title, caption, look: 'anterior+left', radius, groups: NEXT, context: UPPER_LEFT, frameOn: [0, 1] });

export const SINUS_CLOSURE: SurgeryDef = {
  id: 'sinus-closure',
  status: 'draft',
  title: 'Closing a hole into the sinus after an upper molar was taken out (26)',
  summary:
    'The roots of the upper molars reach up to the maxillary sinus. Sometimes a piece of the thin floor comes away with them, and mouth and sinus are joined. A large hole is closed soon: a flap of gum from the cheek side is raised, made longer by cutting its stiff inner layer, drawn over the socket and stitched to the palate.',

  state: {
    plan: ['none', 'done'],
    anaesthesia: ['none', 'given'],
    flap: ['attached', 'cut', 'raised', 'loosened', 'drawn', 'stitched'],
    advice: ['none', 'given'],
  },
  done: { advice: 'given' },

  rules: [
    { id: 'NoTreatmentWithoutPlan', text: 'Nothing is done before the hole has been recognised and a diseased sinus ruled out', when: { anaesthesia: 'given' }, then: { plan: 'done' } },
    { id: 'NoCutWithoutAnaesthesia', text: 'The gum is only cut once the area is numb', when: { flap: ['cut', 'raised', 'loosened', 'drawn', 'stitched'] }, then: { anaesthesia: 'given' } },
    { id: 'NoEndWithoutAdvice', text: 'The patient only goes home after the hole is closed and the rules for the nose are explained', when: { advice: 'given' }, then: { flap: 'stitched' } },
  ],

  // 3D (kit: npm run surgery -- kit sinus-closure) — tools/surgery/closure.ts
  closure: { tooth: 26, neighbours: [25, 27] },
  words: {
    blow: ['Air from the sinus bubbles through the socket', 'The test is over'],
    needle: ['Three injections', 'The needle comes out'],
    incision: ['Two cuts that spread apart, up into the fold', 'The gum is whole'],
    flap: ['The flap is lifted off the bone', 'The flap lies back'],
    sutures: ['The edge is stitched to the palate', 'The stitches are taken out'],
  },
  visual: (s) => ({
    solid: s.anaesthesia === 'given' && s.advice === 'none' ? 1 : 0,
    xray: (s.plan === 'done' && s.anaesthesia === 'none') || s.advice === 'given' ? 1 : 0,
    blow: s.plan === 'done' ? 1 : 0,
    needle: s.anaesthesia === 'given' ? 1 : 0,
    numb: s.anaesthesia === 'given' ? 1 : 0,
    incision: s.flap === 'attached' ? 0 : 1,
    flap: s.flap === 'attached' || s.flap === 'cut' ? 0 : 1,
    bone: 0,
    cut: 0,
    crownOut: 0,
    rootsOut: 0,
    score: s.flap === 'loosened' || s.flap === 'drawn' || s.flap === 'stitched' ? 1 : 0,
    draw: s.flap === 'drawn' || s.flap === 'stitched' ? 1 : 0,
    sutures: s.flap === 'stitched' ? 1 : 0,
  }),

  describe: (s) =>
    s.advice === 'given'
      ? 'Closed, rules explained'
      : s.flap === 'stitched'
        ? 'Stitched to the palate'
        : s.flap === 'drawn'
          ? 'Flap over the hole, not yet stitched'
          : s.flap === 'loosened'
            ? 'Stiff inner layer cut'
            : s.flap === 'raised'
              ? 'Flap raised'
              : s.flap === 'cut'
                ? 'Gum cut'
                : s.anaesthesia === 'given'
                  ? 'Numb'
                  : s.plan === 'done'
                    ? 'Hole recognised'
                    : 'Tooth out, socket not yet checked',

  steps: [
    {
      action: 'Recognise',
      requires: { plan: 'none' },
      sets: { plan: 'done' },
      goal: 'Notice the hole at once, and decide whether it must be closed.',
      actions:
        'Look at the roots you have just taken out: does a thin piece of bone stick to them? Look into the socket with good light and suction: a dark hole, a hollow sound of the suction, or blood from the nose on that side are signs. If you can see the hole, no test is needed. If in doubt, test once: the patient pinches the nose and blows gently with the mouth open, and bubbles rise in the socket. Check that every root is out, and tell the patient what happened. Then estimate the size. A hole of about 2 mm or less usually closes by itself under the clot; this patient also gets the rules for the nose and is checked again. One over 5 mm, as here, is closed, best within one or two days. In between, books differ: it is a judgement. Do not close now if the sinus is ill or the gum is torn and swollen: protect the socket, treat or wait, and refer if unsure.',
      instruments: ['Mirror and light', 'Suction', 'X-ray'],
      risks: 'Do not push an instrument through the hole, and keep the tip of the suction away from it: both can tear the lining. Left open, the sinus can become infected within days.',
      pearl: 'No bubbles does not prove that the floor is whole. If you are not sure, treat it as open.',
      atRisk: [],
      scene: scene('Recognise the hole', 'Blue: the sinus above the socket of 26 (schematic). Air from the nose bubbles through the hole.', 1.8),
    },
    {
      action: 'Anaesthetise',
      requires: { plan: 'done', anaesthesia: 'none' },
      sets: { anaesthesia: 'given' },
      goal: 'Numb the cheek side and the palate.',
      actions: 'Three injections: high behind the molars, beside the bone in front of the gap, and into the palate. Aspirate each time. Count what was already given for the extraction. Wait, then test with a probe on both sides of the socket.',
      instruments: ['Aspirating syringe', 'Short needle'],
      risks: 'Behind the molars lies a net of veins: a needle that goes too deep causes a large bruise.',
      pearl: 'Explain the operation and its price before you start: the fold beside the cheek becomes shallower.',
      atRisk: [PSA],
      scene: scene('Numb both sides', 'Behind the molars, in front of the gap, and into the palate.', 2.4),
    },
    {
      action: 'Incise',
      requires: { anaesthesia: 'given', flap: 'attached' },
      sets: { flap: 'cut' },
      goal: 'Outline a flap that is wider at its base than at its edge.',
      actions:
        'Start at the front and at the back corner of the socket. Make one cut from each corner up into the fold, down to the bone. The two cuts move apart as they go up, so that the base of the flap is wider than its edge. Many also trim a narrow strip of gum from the palate side of the socket, so that the flap meets a fresh edge (already done here).',
      instruments: ['Scalpel, No. 15 blade', 'Cheek retractor', 'Suction'],
      risks: 'A flap with a narrow base gets too little blood and its edge can die.',
      pearl: 'Both cuts must lie on sound bone over their whole length, never over the hole.',
      atRisk: [],
      scene: scene('Two cuts that spread apart', 'From the corners of the socket up into the fold: the base is wider than the edge.'),
    },
    {
      action: 'RaiseFlap',
      requires: { flap: 'cut' },
      sets: { flap: 'raised' },
      goal: 'Lift gum and periosteum off the bone in one layer.',
      actions: 'Push the periosteal elevator under the edge, its blade on the bone, and work upwards until the whole flap is free. Remove only infected tissue from the walls of the socket, gently, and keep the curette away from the hole. A sharp edge of bone on the cheek side may be smoothed, so that the flap lies over it without a kink.',
      instruments: ['Periosteal elevator', 'Curette', 'Suction'],
      risks: 'A torn flap closes badly. Keep the elevator on the bone.',
      pearl: 'Lay the flap over the hole now: it does not reach. That is normal, and the next step shows why.',
      atRisk: [],
      scene: scene('Lift the flap', 'Gum and periosteum come off the bone in one layer. Below: the socket with the hole.'),
    },
    {
      action: 'CutPeriosteum',
      requires: { flap: 'raised' },
      sets: { flap: 'loosened' },
      goal: 'Make the flap longer.',
      actions:
        'The inner side of the flap is the periosteum, a layer that does not stretch. Turn the flap up and draw one shallow cut across its whole width, near the base, only through this layer. The soft tissue below it gives way at once and the flap can be pulled further. Test it. If it still holds, look for strands of periosteum that are not yet cut, and cut only those.',
      instruments: ['Scalpel, No. 15 blade', 'Tissue forceps', 'Suction'],
      risks: 'Too deep a cut goes through the vessels that feed the flap, or through the flap itself. The duct of the parotid gland opens in the cheek near the upper molars: do not cut or stitch it.',
      pearl: 'The periosteum does not stretch. Cut it, and the flap moves.',
      atRisk: [],
      scene: scene('Cut the stiff inner layer', 'Inner side of the flap: one shallow cut across the periosteum near the base.', 1.4),
    },
    {
      action: 'DrawOver',
      requires: { flap: 'loosened' },
      sets: { flap: 'drawn' },
      goal: 'Cover the hole without any pull on the flap.',
      actions: 'Draw the flap over the socket until its edge lies on the bone of the palate. Let go: it must stay there by itself. If it slides back, cut the strands of periosteum that still hold.',
      instruments: ['Tissue forceps'],
      risks: 'A flap under tension can open again. Tension and an infected sinus are two main reasons for failure.',
      pearl: 'The line of stitches must rest on bone, never over the hole.',
      atRisk: [],
      scene: scene('Draw it over the hole', 'The flap covers the socket, and its edge rests on the bone of the palate.'),
    },
    {
      action: 'Stitch',
      requires: { flap: 'drawn' },
      sets: { flap: 'stitched' },
      goal: 'Hold the flap still while it heals.',
      actions: 'First stitch the edge to the gum of the palate, often with mattress stitches, which press the two raw sides together. Then close the front cut, and the back cut if it gapes. Books differ on the thread: one that dissolves, or silk that is taken out after about 10 days.',
      instruments: ['Needle holder', 'Sutures'],
      risks: 'Stitches that are pulled too tight cut off the blood at the edge.',
      pearl: 'After closing, do not ask the patient to blow through the nose to test it.',
      atRisk: [],
      scene: scene('Stitch it to the palate', 'The edge first, then the two side cuts.'),
    },
    {
      action: 'ExplainRules',
      requires: { flap: 'stitched', advice: 'none' },
      sets: { advice: 'given' },
      goal: 'Keep pressure away from the flap until it has healed.',
      actions:
        'For about two weeks: do not blow the nose, sneeze with the mouth open and never hold a sneeze in, no straws, no smoking, no hard rinsing. No flying, diving, wind instruments or heavy exercise. Eat soft food on the other side. Nose drops only if prescribed, for a few days. Whether an antibiotic is needed is decided for each patient: there is no common guideline. See the patient within the first days, and again at about two weeks.',
      instruments: ['Written advice'],
      risks: 'The patient must know: fluid or air passing between mouth and nose, a bad taste, pus, fever, or pain in the cheek means coming back at once.',
      pearl: 'A fresh hole is a communication. Once a skin has grown along its walls, which takes about a week, it is a fistula: that lining must be cut out first. Large or failed cases need more tissue, for example the fat pad of the cheek.',
      risksInside: true,
      atRisk: [],
      scene: scene('Protect it', 'Closed: the sinus above, the flap below. Two weeks without pressure from the nose.', 1.8),
    },
  ],

  injections: [BEHIND_MOLARS, CHEEK_FRONT, PALATE],
  sources: [
    { title: 'Oral and Maxillofacial Surgery for the Clinician (Springer/AOMSI 2021, CC BY 4.0), chapter 24', url: 'https://link.springer.com/chapter/10.1007/978-981-15-1346-6_24' },
    { title: 'Oral and Maxillofacial Surgery for the Clinician (Springer/AOMSI 2021, CC BY 4.0), chapter 13', url: 'https://link.springer.com/chapter/10.1007/978-981-15-1346-6_13' },
    { title: 'Oroantral communications: treatment (systematic review, Diagnostics 2025, CC BY 4.0)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11765130/' },
    { title: 'Antibiotics after closing an oroantral communication (Clinical Oral Investigations 2026, CC BY 4.0)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC13627183/' },
    { title: 'Oroantral communications and fistulas: causes and management (2017)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5339603/' },
    { title: 'Oroantral fistula and its management (A Textbook of Advanced Oral and Maxillofacial Surgery, InTech 2016, CC BY 3.0)', url: 'https://www.intechopen.com/chapters/50900' },
  ],
};
