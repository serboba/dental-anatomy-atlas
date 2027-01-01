// Surgical removal of an impacted lower left third molar (38), buccal approach.
// Text: paraphrased from the sources below (several are CC BY-NC-ND — never paste their wording) and from the
// reviewed prototype (src/content/procedures/thirdMolar.ts). Needs the owner's review (docs/CONTENT.md).
import { NERVE_BLOCK } from './injections.ts';
import type { SurgeryDef } from './types';

const LOWER_LEFT_BONE = { bones: 'ghost', teeth: 'ghost' } as const;
const RISK_IAN = 'inferior_alveolar_nerve_left';
const RISK_LINGUAL = 'lingual_nerve_left';
const RISK_BUCCAL = 'buccal_nerve_left';

export const THIRD_MOLAR: SurgeryDef = {
  id: 'third-molar',
  status: 'hidden', // uncommon technique for this case (owner, 2026-12-09): kept as the stress test of the kit builder
  title: 'Removing an impacted lower wisdom tooth (38)',
  summary:
    'A partly bony, mesioangular lower left third molar removed through a buccal flap: assessment, anaesthesia, incision, flap, bone removal, sectioning, delivery, clean-up and closure.',

  // What the operator can see at any moment. The first value of each is the start.
  state: {
    plan: ['none', 'done'],
    anaesthesia: ['none', 'given'],
    flap: ['closed', 'incised', 'raised', 'sutured'],
    bone: ['intact', 'removed'],
    tooth: ['inPlace', 'sectioned', 'out'],
    socket: ['notCleaned', 'cleaned'],
  },
  done: { flap: 'sutured' },

  rules: [
    { id: 'NoTreatmentWithoutPlan', text: 'Nothing is done before the tooth and its nerve risk have been assessed', when: { anaesthesia: 'given' }, then: { plan: 'done' } },
    { id: 'NoCutWithoutAnaesthesia', text: 'No incision before the area is numb', when: { flap: ['incised', 'raised', 'sutured'] }, then: { anaesthesia: 'given' } },
    { id: 'NoBoneWorkWithoutFlap', text: 'Bone is only removed under a raised flap', when: { bone: 'removed' }, then: { flap: ['raised', 'sutured'] } },
    { id: 'NoToothWorkWithoutAccess', text: 'The tooth is only sectioned or elevated once the bone over it is removed', when: { tooth: ['sectioned', 'out'] }, then: { bone: 'removed' } },
    { id: 'NoClosingOverAnUncleanedSocket', text: 'The flap is only sutured once the tooth is out and the socket cleaned', when: { flap: 'sutured' }, then: { tooth: 'out', socket: 'cleaned' } },
  ],

  // The 3D model must agree with these for the pictures to be truthful. Today the approximate 38 fails them
  // (it overlaps both nerves) — see docs/SURGERY.md "Model work before surgeries go public".
  anatomy: [
    { a: 'lower_third_molar_tooth_left', b: RISK_LINGUAL, minMm: 1, why: 'the lingual nerve lies in the soft tissue lingual to the tooth, a few mm away — it must not pass through the tooth' },
    { a: 'lower_third_molar_tooth_left', b: RISK_IAN, minMm: 0.5, why: 'the IAN runs in its canal below the roots; it may be close but not inside the tooth' },
    { a: 'lower_third_molar_tooth_left', b: 'lower_second_molar_tooth_left', maxMm: 2, why: 'a mesioangular 38 is tipped against the distal of 37' },
  ],

  // 3D animation (kit: npm run surgery -- kit third-molar). Each effect follows the state it shows.
  field: { tooth: 38, neighbours: [37, 36], vestibule: 1.5, distal: 0.5, margin: 0.1, sulcular: [37] },
  visual: (s) => ({
    solid: s.flap === 'closed' ? 0 : 1,
    needle: s.anaesthesia === 'given' ? 1 : 0,
    numb: s.anaesthesia === 'given' ? 1 : 0,
    incision: s.flap === 'closed' ? 0 : 1,
    flap: s.flap === 'raised' ? 1 : 0,
    bone: s.bone === 'removed' ? 1 : 0,
    cut: s.tooth === 'inPlace' ? 0 : 1,
    crownOut: s.tooth === 'out' ? 1 : 0,
    rootsOut: s.tooth === 'out' ? 1 : 0,
    sutures: s.flap === 'sutured' ? 1 : 0,
  }),

  describe: (s) =>
    s.flap === 'sutured'
      ? 'Flap sutured — finished'
      : s.socket === 'cleaned'
        ? 'Socket cleaned, flap still open'
        : s.tooth === 'out'
          ? 'Tooth out, socket not yet cleaned'
          : s.tooth === 'sectioned'
            ? 'Tooth sectioned'
            : s.bone === 'removed'
              ? 'Bone over the tooth removed'
              : s.flap === 'raised'
                ? 'Flap raised, bone intact'
                : s.flap === 'incised'
                  ? 'Incision made'
                  : s.anaesthesia === 'given'
                    ? 'Numb, not yet cut'
                    : s.plan === 'done'
                      ? 'Assessed, not yet numb'
                      : 'Not yet assessed',

  steps: [
    {
      action: 'Assess',
      requires: { plan: 'none' },
      sets: { plan: 'done' },
      goal: 'Classify the impaction and judge how close the roots are to the inferior alveolar canal.',
      actions:
        'Winter: mesioangular (crown tipped towards 37). Pell & Gregory: little space in front of the ramus (class II), crown between the biting surface and the neck of 37 (position B). On the panoramic film look for darkening of the root, interruption of the canal’s white lines and diversion of the canal. CBCT only when the film suggests a close relationship and the result would change the plan.',
      instruments: ['Panoramic radiograph (OPG)', 'CBCT only if indicated'],
      risks: 'Close root–canal relationship, deep or horizontal impactions and older age raise the risk of IAN injury.',
      pearl: 'Routine CBCT has not been shown to reduce nerve injury.',
      atRisk: [RISK_IAN],
      scene: {
        title: 'Assess the tooth and the nerve',
        caption: 'How the tooth lies and how close its roots are to the inferior alveolar canal decide the plan.',
        look: '0.63,0.75,0.23', // chosen by the visibility check (npm run surgery -- kit)
        radius: 1.8,
        groups: [
          { label: '38 (impacted)', color: 'sky', fdi: [38] },
          { label: '37', color: 'grey', fdi: [37] },
        ],
        context: LOWER_LEFT_BONE,
        frameOn: [0, 1],
      },
    },
    {
      action: 'Anaesthetise',
      requires: { plan: 'done', anaesthesia: 'none' },
      sets: { anaesthesia: 'given' },
      goal: 'Numb the tooth, the bone and the soft tissue on both the cheek and tongue side.',
      actions:
        'Inferior alveolar nerve block (the lingual nerve is blocked on the same pass) plus a long buccal injection for the cheek-side gum. Aspirate before injecting.',
      instruments: ['Aspirating syringe', 'Long needle', 'Cartridges with vasoconstrictor'],
      risks: 'Needle contact with the IAN or lingual nerve; a positive aspiration means the needle is in a vessel — reposition.',
      pearl: 'Pain during distal bone work often means accessory supply — a small distolingual top-up helps.',
      atRisk: [RISK_IAN, RISK_LINGUAL],
      scene: {
        title: 'Numb the area',
        caption: 'IAN block (lingual nerve with it) and a long buccal injection.',
        // from the opposite side, above and behind: along the needle's path, with the teeth it numbs in view
        look: '-0.45,0.65,0.6', // the dentist's side: from the opposite premolars, where the syringe comes from (checked by npm run surgery -- kit)
        radius: 1.4,
        groups: [
          { label: 'Teeth going numb', color: 'blue', fdi: [31, 32, 33, 34, 35, 36, 37, 38] },
          { label: 'Inferior alveolar nerve', color: 'orange', ids: [RISK_IAN] },
          { label: 'Lingual nerve', color: 'green', ids: [RISK_LINGUAL] },
          { label: 'Buccal nerve', color: 'sky', ids: [RISK_BUCCAL] },
          { label: 'Pterygomandibular raphe', color: 'yellow', ids: ['pterygomandibular_raphe_left'] },
        ],
        context: LOWER_LEFT_BONE,
        frameOn: [0], // the teeth: framing the whole nerve made them small on a phone
      },
    },
    {
      action: 'Incise',
      requires: { anaesthesia: 'given', flap: 'closed' },
      sets: { flap: 'incised' },
      goal: 'Get access to the crown and the cheek-side bone while staying away from the lingual nerve.',
      actions:
        'Distal incision from the front of the ramus to the distobuccal corner of 37, angled towards the cheek (external oblique ridge) — never towards the tongue — then around the neck of 37 (envelope flap), with or without a relieving cut down into the buccal sulcus.',
      instruments: ['Scalpel, No. 15 blade', 'Cheek retractor'],
      risks: 'An incision placed too far lingually can cut the lingual nerve, which lies at or above the bone crest in about 10–18% of people.',
      pearl: 'Envelope or triangular flap: neither changes dry socket or permanent nerve injury — choose for access.',
      atRisk: [RISK_LINGUAL],
      scene: {
        title: 'Incision',
        caption: 'Distal cut angled towards the cheek, then along the gum margin of 37 — away from the lingual nerve.',
        look: 'occlusal+buccal@38',
        radius: 1.8,
        groups: [
          { label: '38', color: 'sky', fdi: [38] },
          { label: '37', color: 'grey', fdi: [37] },
          { label: 'Retromolar area', color: 'yellow', landmarks: ['lm_retromolar_triangle_left'] },
        ],
        context: LOWER_LEFT_BONE,
        frameOn: [0, 1],
      },
    },
    {
      action: 'RaiseFlap',
      requires: { flap: 'incised' },
      sets: { flap: 'raised' },
      goal: 'Lift a full-thickness flap (gum and periosteum together) to expose the cheek-side and distal bone.',
      actions: 'Keep the periosteal elevator on bone; hold the flap back with a retractor seated on bone. No lingual flap in the standard buccal approach.',
      instruments: ['Periosteal elevator', 'Minnesota or Austin retractor'],
      risks: 'An instrument slipping to the tongue side can injure the lingual nerve.',
      pearl: 'Stay on bone: a clean full-thickness flap bleeds less and heals better.',
      atRisk: [RISK_LINGUAL],
      scene: {
        title: 'Raise the flap',
        caption: 'Gum and periosteum lifted together, exposing the bone over 38.',
        look: 'buccal+occlusal@38',
        radius: 1.8,
        groups: [
          { label: '38', color: 'sky', fdi: [38] },
          { label: 'Mandible (exposed buccal bone)', color: 'bone', ids: ['mandible'] },
        ],
        context: { teeth: 'ghost' },
        frameOn: [0],
      },
    },
    {
      action: 'RemoveBone',
      requires: { flap: 'raised', bone: 'intact' },
      sets: { bone: 'removed' },
      goal: 'Uncover the crown to its widest point and make a purchase point, removing as little bone as possible.',
      actions: 'Bur in a straight surgical handpiece under constant sterile saline: trough along the cheek side and distal of the tooth. Leave the lingual plate intact.',
      instruments: ['Straight surgical handpiece', 'Round and fissure burs', 'Sterile saline'],
      risks: 'Distal and distolingual bone removal is a known risk for lingual nerve injury; keep the bur off 37.',
      pearl: 'Never use an air turbine for bone removal — it can blow air into the tissues (surgical emphysema).',
      atRisk: [RISK_LINGUAL, 'lower_second_molar_tooth_left'],
      scene: {
        title: 'Remove bone',
        caption: 'A buccal and distal trough uncovers the crown; the lingual plate stays.',
        look: 'buccal+occlusal@38',
        radius: 1.8,
        groups: [{ label: '38', color: 'sky', fdi: [38] }],
        context: LOWER_LEFT_BONE,
        frameOn: [0],
      },
    },
    {
      action: 'Section',
      requires: { bone: 'removed', tooth: 'inPlace' },
      sets: { tooth: 'sectioned' },
      goal: 'Divide the tooth so it comes out in pieces with less bone removal and less force.',
      actions: 'Cut about three quarters through at the neck with a fissure bur, then split with a straight elevator twisted in the cut. Never drill through to the lingual side.',
      instruments: ['Fissure bur', 'Straight elevator'],
      risks: 'A bur through the lingual plate endangers the lingual nerve; cutting too deep towards the root tips endangers the IAN.',
      atRisk: [RISK_LINGUAL, RISK_IAN],
      scene: {
        title: 'Section the tooth',
        caption: 'Crown separated from the roots, so each comes out along its own path.',
        look: '0.63,0.75,0.23', // chosen by the visibility check (npm run surgery -- kit)
        radius: 1.4,
        groups: [{ label: '38', color: 'sky', fdi: [38] }],
        context: LOWER_LEFT_BONE,
        frameOn: [0],
      },
    },
    {
      action: 'ElevateWhole',
      optional: true,
      requires: { bone: 'removed', tooth: 'inPlace' },
      sets: { tooth: 'out' },
      goal: 'When nothing blocks its path out, the tooth can be elevated in one piece.',
      actions: 'Straight elevator in the purchase point, levering against bone, not against 37.',
      instruments: ['Straight elevator', 'Forceps'],
      risks: 'Force against 37 can loosen it; too much force risks a fracture.',
      atRisk: ['lower_second_molar_tooth_left'],
      scene: {
        title: 'Elevate in one piece',
        caption: 'Only when the tooth is not locked under 37.',
        look: 'buccal@38',
        radius: 1.8,
        groups: [{ label: '38', color: 'sky', fdi: [38] }],
        context: LOWER_LEFT_BONE,
        frameOn: [0],
      },
    },
    {
      action: 'Deliver',
      requires: { tooth: 'sectioned' },
      sets: { tooth: 'out' },
      goal: 'Deliver the crown, then the roots, along their path with controlled force.',
      actions: 'Elevator in the purchase point, levering against bone — not against 37. Then tip the roots forward into the space the crown left. Switch to forceps once a piece moves.',
      instruments: ['Straight elevators (Coupland, Bein)', 'Cryer elevators', 'Forceps'],
      risks: 'Loosening 37; pushing a root towards the canal or through the lingual plate; jaw fracture with excess force (rare).',
      pearl: 'If it needs force, remove more bone or section further instead of pushing harder.',
      atRisk: ['lower_second_molar_tooth_left', RISK_IAN],
      scene: {
        title: 'Deliver crown and roots',
        caption: 'Crown first, then the roots into the space it left.',
        look: '0.67,0.49,0.56', // chosen by the visibility check (npm run surgery -- kit)
        radius: 1.4,
        groups: [
          { label: '38', color: 'sky', fdi: [38] },
          { label: '37 (do not lever against it)', color: 'grey', fdi: [37] },
        ],
        context: LOWER_LEFT_BONE,
        frameOn: [0, 1],
      },
    },
    {
      action: 'CleanSocket',
      requires: { tooth: 'out', socket: 'notCleaned' },
      sets: { socket: 'cleaned' },
      goal: 'Leave a clean socket with smooth bone edges that fills with a healthy clot.',
      actions: 'Curette out follicle remnants and fragments, smooth sharp bone, irrigate with sterile saline under the flap, check bleeding.',
      instruments: ['Curette', 'Bone file', 'Saline syringe', 'Suction'],
      risks: 'Aggressive curettage of the socket floor can injure an exposed IAN.',
      pearl: 'Do not irrigate the socket with chlorhexidine mouthwash — serious reactions have been reported.',
      atRisk: [RISK_IAN],
      scene: {
        title: 'Clean the socket',
        caption: 'Gentle curettage — the canal can lie just below the socket floor.',
        look: 'occlusal+buccal@38',
        radius: 1.8,
        groups: [
          { label: 'Socket of 38', color: 'sky', fdi: [38] },
          { label: 'Inferior alveolar nerve', color: 'orange', ids: [RISK_IAN] },
        ],
        context: { bones: 'ghost', teeth: 'ghost' },
        frameOn: [0],
      },
    },
    {
      action: 'Close',
      requires: { socket: 'cleaned', flap: 'raised' },
      sets: { flap: 'sutured' },
      goal: 'Put the flap back, control bleeding and support healing.',
      actions: 'Suture starting at the corner distal to 37; the patient bites on gauze. Ibuprofen with paracetamol; steroid reduces swelling; antibiotics not routine; review at about a week.',
      instruments: ['Needle holder', 'Tissue forceps', 'Sutures', 'Scissors', 'Gauze'],
      risks: 'Deep bites on the tongue side of the distal limb can catch the lingual nerve.',
      pearl: 'Dry socket is the most common complication, typically 1–4 days after surgery; smoking raises the risk.',
      atRisk: [RISK_LINGUAL],
      scene: {
        title: 'Close',
        caption: 'Suture from the corner behind 37; keep stitches shallow on the tongue side.',
        look: 'occlusal+buccal@38',
        radius: 1.8,
        groups: [
          { label: '37', color: 'grey', fdi: [37] },
          { label: 'Retromolar area', color: 'yellow', landmarks: ['lm_retromolar_triangle_left'] },
        ],
        context: LOWER_LEFT_BONE,
        frameOn: [0, 1],
      },
    },
  ],

  injections: [NERVE_BLOCK],
  sources: [
    { title: 'RCS England FDS — Parameters of care for mandibular third molar surgery (2020)', url: 'https://www.rcseng.ac.uk/-/media/Files/RCS/FDS/3rd-molar-guidelines--April-2021-v3.pdf' },
    { title: 'Kikuta et al. 2019 — Lingual nerve in the lower third molar area (Anat Cell Biol)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6624336/' },
    { title: 'Sarikov & Juodzbalys 2014 — IAN injury after third molar extraction (JOMR)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4306319/' },
    { title: 'Lee et al. 2023 — Lingual flap retraction and lingual nerve damage, meta-analysis (PLoS One)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9970109/' },
    { title: 'Mamoun 2018 — Dry socket (JKAOMS)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5932271/' },
  ],
};
