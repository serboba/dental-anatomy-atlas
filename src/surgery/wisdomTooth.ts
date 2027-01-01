// Surgical removal of an impacted lower left wisdom tooth (38) through an envelope flap: cut along the gum margin of 37
// and backwards towards the cheek, bone taken off over the crown, crown and roots taken out one after the other.
// Text: paraphrased from the sources below (several are CC BY-NC-ND — never paste their wording) and from general
// knowledge. Needs the owner's review (docs/CONTENT.md) — nothing here is presented as verified clinical guidance.
import { NERVE_BLOCK, CHEEK_38 } from './injections.ts';
import type { GroupDef } from '../atlas/guides';
import type { SurgeryDef } from './types';

const LOWER_LEFT = { bones: 'ghost', teeth: 'ghost' } as const;
const IAN = 'inferior_alveolar_nerve_left';
const LINGUAL = 'lingual_nerve_left';
const BUCCAL = 'buccal_nerve_left';
const T38: GroupDef = { label: '38', color: 'sky', fdi: [38] };
const T37: GroupDef = { label: '37', color: 'grey', fdi: [37] };

export const WISDOM_TOOTH: SurgeryDef = {
  id: 'wisdom-tooth',
  status: 'reviewed', // owner 2026-12-27 ("publish the wisdom tooth"), after the review fixes
  title: 'Surgical removal of an impacted lower wisdom tooth (38)',
  summary:
    'A lower wisdom tooth lies on its side against 37, under gum and bone. The gum is folded back towards the cheek, a little bone is taken off over the crown, and the tooth is cut in two at its neck: first the crown comes out, then the roots follow into the space it leaves.',

  state: {
    plan: ['none', 'done'],
    anaesthesia: ['none', 'given'],
    flap: ['closed', 'incised', 'raised', 'sutured'],
    bone: ['intact', 'removed'],
    tooth: ['inPlace', 'sectioned', 'crownOut', 'out'],
    socket: ['notCleaned', 'cleaned'],
  },
  done: { flap: 'sutured' },

  rules: [
    { id: 'NoTreatmentWithoutPlan', text: 'Nothing is done before the tooth and the nerve below it have been studied on an X-ray and the patient has agreed', when: { anaesthesia: 'given' }, then: { plan: 'done' } },
    { id: 'NoCutWithoutAnaesthesia', text: 'Nothing is cut before the area is numb', when: { flap: ['incised', 'raised', 'sutured'] }, then: { anaesthesia: 'given' } },
    { id: 'NoBoneWorkWithoutFlap', text: 'Bone is removed only under a raised flap', when: { bone: 'removed' }, then: { flap: ['raised', 'sutured'] } },
    { id: 'NoToothWorkWithoutAccess', text: 'The tooth is cut only once the bone over its crown is off', when: { tooth: ['sectioned', 'crownOut', 'out'] }, then: { bone: 'removed' } },
    { id: 'CleanOnlyAnEmptySocket', text: 'The socket is cleaned once every piece of the tooth is out', when: { socket: 'cleaned' }, then: { tooth: 'out' } },
    { id: 'NoClosingOverAnUncleanedSocket', text: 'The gum is never closed over a socket that has not been cleaned', when: { flap: 'sutured' }, then: { tooth: 'out', socket: 'cleaned' } },
  ],

  anatomy: [
    { a: 'lower_third_molar_tooth_left', b: LINGUAL, minMm: 1, why: 'the lingual nerve lies in the soft tissue on the tongue side, not in the tooth' },
    { a: 'lower_third_molar_tooth_left', b: IAN, minMm: 0.5, why: 'the nerve runs in its canal below the roots: close, but not inside the tooth' },
    { a: 'lower_third_molar_tooth_left', b: 'lower_second_molar_tooth_left', maxMm: 2, why: 'the crown is tipped against the back of 37' },
  ],

  // 3D (kit: npm run surgery -- kit wisdom-tooth) — tools/surgery/wisdom.ts
  wisdom: { tooth: 38, neighbours: [37, 36] },
  words: { curette: ['Loose tissue is scooped out', 'The socket is as before'], bone: ['The bur uncovers the crown', 'The bone is closed'] },
  visual: (s) => ({
    solid: s.anaesthesia === 'given' ? 1 : 0,
    xray: s.plan === 'done' && s.anaesthesia === 'none' ? 1 : 0,
    needle: s.anaesthesia === 'given' ? 1 : 0,
    numb: s.anaesthesia === 'given' ? 1 : 0,
    incision: s.flap === 'closed' ? 0 : 1,
    flap: s.flap === 'raised' ? 1 : 0,
    bone: s.bone === 'removed' ? 1 : 0,
    cut: s.tooth === 'inPlace' ? 0 : 1,
    crownOut: s.tooth === 'crownOut' || s.tooth === 'out' ? 1 : 0,
    rootsOut: s.tooth === 'out' ? 1 : 0,
    curette: s.socket === 'cleaned' ? 1 : 0,
    sutures: s.flap === 'sutured' ? 1 : 0,
  }),

  describe: (s) =>
    s.flap === 'sutured'
      ? 'Closed — finished'
      : s.socket === 'cleaned'
        ? 'Socket cleaned'
        : s.tooth === 'out'
          ? 'Tooth out'
          : s.tooth === 'crownOut'
            ? 'Crown out, roots still in'
            : s.tooth === 'sectioned'
              ? 'Tooth cut in two'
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
      goal: 'Know how the tooth lies, what blocks its way out, and how close its roots are to the nerve in the jaw.',
      actions:
        'First ask whether the tooth must come out: decay, repeated gum infection, a cyst or damage to 37 are reasons; being impacted alone is not. Check illnesses and medicines (blood thinners, medicines acting on bone, radiation to the jaw). Explain the risks, above all a numb lip, chin or tongue that can stay, and the alternatives. If the roots touch the nerve, one is coronectomy: the crown is removed, healthy roots stay. Then name the angle against 37 (Winter: mesial, distal, vertical, horizontal), the room in front of the ramus (Pell & Gregory I–III) and the depth (A–C). On the panoramic X-ray look where the roots cross the canal: a darker root, a broken white line of the canal or a bend in it are warning signs. A 3D scan (CBCT) is taken when these signs are there and the answer would change the plan.',
      instruments: ['Panoramic radiograph (OPG)', 'CBCT only if indicated'],
      risks: 'Roots close to the canal, a deep position and older age make nerve injury more likely.',
      pearl: 'Routine CBCT has not been shown to reduce nerve injury.',
      atRisk: [IAN],
      scene: {
        title: 'Study the tooth and the nerve',
        caption: 'The tooth lies on its side, the crown locked behind 37; the roots end just above the nerve.',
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
        'Inferior alveolar nerve block: it numbs the lower teeth of this side, and the lingual nerve beside it is numbed on the same way in. The gum on the cheek side has its own nerve, the buccal nerve: it needs a second injection. Draw back before injecting.',
      instruments: ['Aspirating syringe', 'Long needle', 'Cartridges with vasoconstrictor'],
      risks: 'Injecting into a vessel; touching the inferior alveolar or the lingual nerve with the needle.',
      pearl: 'A numb lip shows that the block has reached the nerve, not that everything is numb: test the gum on both sides before you cut.',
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
      goal: 'Reach the bone over the crown and stay away from the lingual nerve.',
      actions:
        'Cut along the gum margin on the cheek side of 37. From its back corner go on backwards and outwards, towards the cheek, over bone the whole way. Cut down to the bone in one stroke. This is an envelope flap: it has no cut running down into the cheek. If more room is needed, a short relieving cut in front turns it into a triangular flap.',
      instruments: ['Scalpel, No. 15 blade', 'Cheek retractor'],
      risks: 'A cut that runs straight back or towards the tongue leaves the bone and can reach the lingual nerve; in some people it lies at the height of the bone crest or above it.',
      pearl: 'Behind the last molar the jaw turns outwards: feel the bone with a finger before you cut.',
      risksInside: true,
      atRisk: [LINGUAL],
      scene: {
        title: 'Cut the gum',
        caption: 'Along the margin of 37, then backwards and outwards to the cheek. “See inside” shows the lingual nerve on the tongue side.',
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
      actions: 'Start at the cut behind 37 with the periosteal elevator, its edge on the bone all the time, and work outwards. Hold the flap back with a retractor that rests on bone. On the tongue side the gum stays where it is.',
      instruments: ['Periosteal elevator', 'Minnesota or Austin retractor'],
      risks: 'An instrument that slips to the tongue side can injure the lingual nerve.',
      pearl: 'A flap lifted cleanly with its periosteum bleeds less and heals better than a torn one.',
      risksInside: true,
      atRisk: [LINGUAL],
      scene: {
        title: 'Fold the gum back',
        caption: 'Gum and periosteum come off together. The long dark edge is the free edge of the flap, not a second cut.',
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
      goal: 'Uncover the crown as far as the neck of the tooth, with as little bone lost as possible.',
      actions: 'Round bur in a surgical handpiece, cooled with sterile saline all the time. Take the bone off over the crown, then a narrow groove along its cheek side and, only as far as needed, behind it; stop well before the tongue side. The bone on the tongue side stays.',
      instruments: ['Straight surgical handpiece', 'Round bur', 'Sterile saline'],
      risks: 'A bur that slips to the tongue side endangers the lingual nerve; one that slips forwards cuts into 37.',
      pearl: 'No air turbine: its air stream can blow into the tissue (surgical emphysema).',
      risksInside: true,
      atRisk: [LINGUAL, 'lower_second_molar_tooth_left'],
      scene: {
        title: 'Uncover the crown',
        caption: 'Bone is taken off over the crown and a little beside it.',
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
      goal: 'Free the crown from the roots: in one piece the tooth is locked behind 37.',
      actions: 'With a fissure bur in the straight surgical handpiece, cooled with saline, cut across the neck from the cheek side, about three quarters of the way through. Set a straight elevator into the cut and twist: the rest breaks.',
      instruments: ['Fissure bur', 'Straight surgical handpiece', 'Sterile saline', 'Straight elevator'],
      risks: 'Drilling right through can injure the lingual nerve on the tongue side or the nerve in the canal below.',
      pearl: 'Make the cut a little wider at the top. A crown piece that is wider at its lower end than at the top stays stuck.',
      risksInside: true,
      atRisk: [LINGUAL, IAN],
      scene: {
        title: 'Cut the tooth in two',
        caption: 'The bur crosses the neck: crown in front, roots behind.',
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
      goal: 'Take out the crown and make room for the roots.',
      actions: 'The elevator lifts the crown up and out of the opening. It levers against bone, never against 37.',
      instruments: ['Straight elevator', 'Forceps'],
      risks: 'Levering against 37 can loosen it or break its filling.',
      pearl: 'If the crown does not move, take off a little more bone or cut it again. Do not push harder.',
      risksInside: true,
      atRisk: ['lower_second_molar_tooth_left'],
      scene: {
        title: 'Take out the crown',
        caption: 'The crown comes out first. Behind it the cut face of the roots appears.',
        look: '0.67,0.49,0.56',
        radius: 1.4,
        groups: [T38, { ...T37, label: '37 (do not lever against it)' }],
        context: LOWER_LEFT,
        frameOn: [0, 1],
      },
    },
    {
      action: 'TakeOutRoots',
      requires: { tooth: 'crownOut' },
      sets: { tooth: 'out' },
      goal: 'Bring the roots out along their own way: forwards into the empty space, then out.',
      actions: 'A thin elevator (or a Cryer elevator in a small hole drilled into the root) draws the roots forwards into the space of the crown. Roots that spread are cut apart and taken out one by one.',
      instruments: ['Straight elevator', 'Cryer elevators', 'Forceps'],
      risks: 'Force towards the root tips can push them into the canal or through the thin bone on the tongue side. The jaw can break if too much force is used (rare). A small healthy tip that breaks off close to the nerve may be safer left; tell the patient.',
      pearl: 'Follow the curve of the roots: they come out the way they are bent.',
      risksInside: true,
      atRisk: [IAN],
      scene: {
        title: 'Draw out the roots',
        caption: 'They slide forwards into the space of the crown, then out.',
        look: '0.67,0.49,0.56',
        radius: 1.4,
        groups: [T38, T37],
        context: LOWER_LEFT,
        frameOn: [0, 1],
      },
    },
    {
      action: 'CleanSocket',
      requires: { tooth: 'out', socket: 'notCleaned' },
      sets: { socket: 'cleaned' },
      goal: 'Leave a clean socket with smooth edges that can fill with blood.',
      actions: 'Scoop out what is left of the tooth’s follicle and all loose chips, smooth sharp bone, rinse with sterile saline, also under the flap. Check that all pieces of the tooth are there and look for bleeding. If it bleeds, press with gauze first; then stitch or place a haemostatic dressing.',
      instruments: ['Curette', 'Bone file', 'Saline syringe', 'Suction'],
      risks: 'Scraping hard on the floor of the socket can injure the nerve just below it.',
      pearl: 'Flush the open socket with saline, not chlorhexidine: two patients died of an allergic reaction after this. A mouth rinse before surgery is another matter.',
      risksInside: true,
      atRisk: [IAN],
      scene: {
        title: 'Clean the socket',
        caption: 'Loose tissue and bone chips come out. Gently at the bottom: the nerve is close (“See inside”).',
        look: 'occlusal+buccal@38',
        radius: 1.8,
        groups: [T37],
        context: LOWER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'Close',
      requires: { socket: 'cleaned', flap: 'raised' },
      sets: { flap: 'sutured' },
      goal: 'Lay the gum back and hold it in place.',
      actions: 'First stitch right behind 37, then one or two further back. The patient bites on gauze. Painkillers: ibuprofen with paracetamol, if the patient may take both (no ibuprofen with, for example, a stomach ulcer, kidney disease, blood thinners or an allergy to such painkillers). Cooling. Antibiotics are not routine for healthy patients. Call the patient when the anaesthetic should have worn off (about 6 hours). A lip, chin or tongue that is still numb is written down, followed closely and referred early if it does not improve; at once if a nerve was cut. Check after about a week.',
      instruments: ['Needle holder', 'Tissue forceps', 'Sutures', 'Scissors', 'Gauze'],
      risks: 'Deep stitches on the tongue side can catch the lingual nerve. The patient must know: trouble breathing or swallowing, or heavy bleeding that pressure does not stop, is an emergency (call the emergency services). Growing swelling or fever: contact the dentist the same day.',
      pearl: 'Pain that starts again after one to four days suggests a dry socket. Smoking makes it more likely.',
      risksInside: true,
      atRisk: [LINGUAL],
      scene: {
        title: 'Stitch the gum',
        caption: 'The first stitch sits right behind 37; the others follow the cut.',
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
    { title: 'NICE TA1 — Guidance on the extraction of wisdom teeth', url: 'https://www.nice.org.uk/guidance/ta1/chapter/1-Guidance' },
    { title: 'RCS England FDS — Parameters of care for mandibular third molar surgery (2020)', url: 'https://www.rcseng.ac.uk/-/media/Files/RCS/FDS/3rd-molar-guidelines--April-2021-v3.pdf' },
    { title: 'Kikuta et al. 2019 — Lingual nerve in the lower third molar area (Anat Cell Biol)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6624336/' },
    { title: 'Sarikov & Juodzbalys 2014 — IAN injury after third molar extraction (JOMR)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4306319/' },
    { title: 'Lee et al. 2023 — Lingual flap retraction and lingual nerve damage, meta-analysis (PLoS One)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9970109/' },
    { title: 'Mamoun 2018 — Dry socket: timing and smoking (JKAOMS)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5932271/' },
    { title: 'Management of anaphylaxis in the dental practice: an update (chlorhexidine)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7729689/' },
    { title: 'Nerve injury after dental surgery: follow-up and referral (narrative review)', url: 'https://fomm.amegroups.org/article/view/54437/html' },
    { title: 'When do we need more than local compression to control intraoral haemorrhage?', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6955419/' },
    { title: 'Antibiotics to prevent complications following tooth extractions (Cochrane)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8094158/' },
    { title: 'Surgical emphysema and air-driven handpieces', url: 'https://eprints.whiterose.ac.uk/171424/' },
    { title: 'NHS — Who can and cannot take ibuprofen', url: 'https://www.nhs.uk/medicines/ibuprofen-for-adults/who-can-and-cannot-take-ibuprofen/' },
  ],
};
