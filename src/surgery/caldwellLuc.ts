// Caldwell-Luc approach to the left maxillary sinus, here to retrieve a root tip of 26 that was pushed into the sinus
// during its extraction. Text: written from standard oral-surgery teaching (paraphrased, see sources). Needs the
// owner's review (docs/CONTENT.md) — nothing here is presented as verified clinical guidance.
// The atlas model has no maxillary sinus (no free model does): the kit derives it from the maxilla's body
// (tools/surgery/sinus.ts) and the app marks it schematic. 26 is not drawn (extracted); the root tip is the apical
// part of its palatal root.
import type { SurgeryDef } from './types';

const UPPER_LEFT = { bones: 'ghost', teeth: 'ghost' } as const;
const ION = 'infra_orbital_nerve_left';
const ASA = 'anterior_superior_alveolar_nerve_left';
const MSA = 'middle_superior_alveolar_nerve_left';

export const CALDWELL_LUC: SurgeryDef = {
  id: 'caldwell-luc',
  status: 'draft',
  title: 'Caldwell-Luc: root tip out of the maxillary sinus',
  summary:
    'A root tip of 26 lies in the left maxillary sinus after the tooth was extracted. The sinus is opened from the mouth through its front wall: incision in the vestibule, flap up to the infra-orbital nerve, a bony window in the canine fossa, the root tip lifted out, the flap closed over sound bone.',

  state: {
    plan: ['none', 'done'],
    anaesthesia: ['none', 'given'],
    flap: ['closed', 'incised', 'raised', 'sutured'],
    window: ['closed', 'open'],
    root: ['inSinus', 'removed'],
  },
  done: { flap: 'sutured' },

  rules: [
    { id: 'NoTreatmentWithoutImaging', text: 'Nothing is done before the root tip has been located on a 3D scan', when: { anaesthesia: 'given' }, then: { plan: 'done' } },
    { id: 'NoSurgeryWithoutImaging', text: 'Nothing is cut before the root tip has been located on a 3D scan', when: { flap: ['incised', 'raised', 'sutured'] }, then: { plan: 'done' } },
    { id: 'NoCutWithoutAnaesthesia', text: 'Nothing is cut before the area is anaesthetised', when: { flap: ['incised', 'raised', 'sutured'] }, then: { anaesthesia: 'given' } },
    { id: 'WindowUnderRaisedFlap', text: 'Bone is removed only under a raised flap', when: { window: 'open' }, then: { flap: ['raised', 'sutured'] } },
    { id: 'RetrieveThroughWindow', text: 'The root tip is retrieved only through the bony window', when: { root: 'removed' }, then: { window: 'open' } },
    { id: 'NoClosureOverRoot', text: 'The wound is never closed with the root tip still in the sinus', when: { flap: 'sutured' }, then: { root: 'removed' } },
  ],

  // 3D (kit: npm run surgery -- kit caldwell-luc) — tools/surgery/antrum.ts
  antrum: { tooth: 26, teeth: [23, 24, 25, 27] },
  visual: (s) => ({
    // planning view: bone see-through, the sinus and the root tip in it
    solid: s.anaesthesia === 'given' ? 1 : 0,
    xray: s.plan === 'done' && s.anaesthesia === 'none' ? 1 : 0,
    needle: 0,
    numb: s.anaesthesia === 'given' ? 1 : 0,
    incision: s.flap === 'closed' ? 0 : 1,
    flap: s.flap === 'raised' ? 1 : 0,
    bone: s.window === 'open' ? 1 : 0,
    cut: 0,
    crownOut: 0,
    rootsOut: 0,
    retrieve: s.root === 'removed' ? 1 : 0,
    sutures: s.flap === 'sutured' ? 1 : 0,
  }),

  describe: (s) =>
    s.flap === 'sutured'
      ? 'Closed — finished'
      : s.root === 'removed'
        ? 'Root tip out'
        : s.window === 'open'
          ? 'Sinus opened'
          : s.flap === 'raised'
            ? 'Flap raised'
            : s.flap === 'incised'
              ? 'Incised'
              : s.anaesthesia === 'given'
                ? 'Anaesthetised'
                : s.plan === 'done'
                  ? 'Root tip located'
                  : 'Not yet assessed',

  steps: [
    {
      action: 'Locate',
      requires: { plan: 'none' },
      sets: { plan: 'done' },
      goal: 'Find exactly where the root tip lies in the sinus, and plan the way in.',
      actions:
        'A cone-beam CT (3D scan) shows the root tip, the sinus floor and walls, the roots of the neighbouring teeth and the infra-orbital foramen. If the tip lies close to the socket it may be reached through the socket instead; when it lies away from it, the sinus is opened through its front wall.',
      instruments: ['Cone-beam CT'],
      risks: 'Searching blindly through the socket can push the tip further in and leaves a large opening into the sinus.',
      pearl: 'The sinus in this model is computed from the shape of the maxilla (no free 3D model includes it): a schematic, about 9 ml — adult sinuses vary widely, often 10–20 ml.',
      scene: {
        title: 'Locate the root tip',
        caption: 'The root tip of 26 (glowing) lies on the floor of the left maxillary sinus (blue: the sinus, schematic).',
        look: 'anterior+left',
        radius: 2.2,
        groups: [{ label: 'Infra-orbital foramen', color: 'orange', landmarks: ['lm_infra_orbital_foramen_left'] }],
        context: UPPER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'Anaesthetise',
      requires: { plan: 'done', anaesthesia: 'none' },
      sets: { anaesthesia: 'given' },
      goal: 'Numb the front wall of the maxilla, the sinus lining and the overlying mucosa.',
      actions:
        'Often done under general anaesthesia. Under local anaesthesia: an infra-orbital nerve block and a posterior superior alveolar block, a greater palatine block, and infiltration along the vestibule (the vasoconstrictor also reduces bleeding).',
      instruments: ['Aspirating syringe', 'Short needle', 'Cartridges with vasoconstrictor'],
      risks: 'Injection into a vessel (aspirate first); a haematoma after a posterior superior alveolar block.',
      atRisk: [ION],
      scene: {
        title: 'Anaesthesia',
        caption: 'The upper left teeth, the front of the maxilla and the infra-orbital nerve go numb.',
        look: 'anterior+left',
        radius: 2.2,
        groups: [
          { label: 'Infra-orbital nerve', color: 'orange', ids: [ION] },
          { label: 'Superior alveolar nerves', color: 'yellow', ids: [ASA, MSA] },
        ],
        context: UPPER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'Incise',
      requires: { anaesthesia: 'given', flap: 'closed' },
      sets: { flap: 'incised' },
      goal: 'Open the mucosa and periosteum over the canine fossa, along a line that will lie on sound bone once closed.',
      actions:
        'A horizontal incision in the vestibule from the canine to the first molar region, a few millimetres above the attached gum (enough tissue below it to suture to), straight through mucosa and periosteum down to bone.',
      instruments: ['Scalpel (No. 15 blade)', 'Retractor for the cheek and lip'],
      risks: 'An incision too close to the gum margin, or right over the planned window, heals poorly and can leave an opening into the sinus.',
      pearl: 'Alternatively a trapezoidal flap with vertical releases from the gum margin is used; either way, the suture line must not lie over the bony window.',
      scene: {
        title: 'Incision in the vestibule',
        caption: 'Above the attached gum, from the canine to the first molar.',
        look: 'anterior+left',
        radius: 1.6,
        groups: [{ label: 'Canine and premolars', color: 'grey', fdi: [23, 24, 25] }],
        context: UPPER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'RaiseFlap',
      requires: { flap: 'incised' },
      sets: { flap: 'raised' },
      goal: 'Expose the canine fossa, and find and protect the infra-orbital nerve.',
      actions:
        'The mucoperiosteum is lifted off the bone with a periosteal elevator, upwards to the infra-orbital foramen; the nerve, leaving the foramen, stays in the flap and is held away under a broad retractor.',
      instruments: ['Periosteal elevator', 'Broad retractor (Minnesota or Langenbeck)'],
      risks: 'Stretching or crushing the infra-orbital nerve under the retractor: numb cheek, side of the nose and upper lip (usually temporary).',
      pearl: 'The foramen lies roughly in line with the pupil, about 6–10 mm below the rim of the orbit. (The 3D shows the foramen only: the nerve\'s branches below it run in the raised flap.)',
      scene: {
        title: 'Raise the flap',
        caption: 'Up to the infra-orbital foramen — the nerve leaves it into the flap and is held away under the retractor.',
        look: 'anterior+left',
        radius: 1.8,
        groups: [{ label: 'Infra-orbital foramen', color: 'orange', landmarks: ['lm_infra_orbital_foramen_left'] }],
        context: UPPER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'OpenWindow',
      requires: { flap: 'raised', window: 'closed' },
      sets: { window: 'open' },
      goal: 'Open the sinus through the thin bone of the canine fossa, clear of the tooth roots and the nerve.',
      actions:
        'A round bur (or a chisel) makes a small opening in the canine fossa, above the premolar roots and below the infra-orbital foramen; bone rongeurs (Kerrison) enlarge it until the root tip can be seen and reached.',
      instruments: ['Round bur with saline cooling', 'Kerrison rongeurs', 'Suction'],
      risks: 'The roots of the canine and premolars (cutting into them kills their pulp), the anterior superior alveolar nerve in the front wall (numb front teeth), the infra-orbital nerve above.',
      pearl: 'Keep the window small and above the root tips; the bone is often only about a millimetre thick here.',
      scene: {
        title: 'Bony window',
        caption: 'Into the sinus through the canine fossa, between the root tips and the infra-orbital foramen.',
        look: 'anterior+left',
        radius: 1.4,
        groups: [{ label: 'Infra-orbital foramen', color: 'orange', landmarks: ['lm_infra_orbital_foramen_left'] }],
        context: UPPER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'Retrieve',
      requires: { window: 'open', root: 'inSinus' },
      sets: { root: 'removed' },
      goal: 'Lift the root tip out without tearing the sinus lining.',
      actions:
        'Under good light and suction the tip is found where the scan placed it and lifted out with a fine suction tip, a curette or mosquito forceps; the sinus is rinsed with saline and checked for anything left.',
      instruments: ['Fine suction tip', 'Curette', 'Mosquito forceps', 'Saline'],
      risks: 'Tearing the sinus lining; losing sight of the tip in blood (suction, saline, patience).',
      pearl: 'Count the root tip against the extracted tooth: is the whole missing piece out?',
      scene: {
        title: 'Retrieve the root tip',
        caption: 'Lifted out through the window.',
        look: 'anterior+left',
        radius: 1.4,
        groups: [{ label: 'Canine and premolars', color: 'grey', fdi: [23, 24, 25] }],
        context: UPPER_LEFT,
        frameOn: [0],
      },
    },
    {
      action: 'Close',
      requires: { root: 'removed', flap: 'raised' },
      sets: { flap: 'sutured' },
      goal: 'Close the mouth wound over sound bone so the sinus heals sealed off.',
      actions:
        'The flap goes back and is sutured along the incision; the bony window is left open (it fills with scar tissue). Aftercare: no nose-blowing and sneezing with the mouth open for about two weeks, cold packs, painkillers, and decongestant drops and antibiotics where prescribed.',
      instruments: ['Needle holder', 'Resorbable sutures', 'Scissors'],
      risks: 'Swelling and bruising of the cheek are common; a wound that breaks down can leave an opening between the mouth and the sinus (oroantral fistula); numbness of the cheek, lip or front teeth.',
      scene: {
        title: 'Close',
        caption: 'The flap sutured back along the incision — over sound bone.',
        look: 'anterior+left',
        radius: 1.6,
        groups: [{ label: 'Canine and premolars', color: 'grey', fdi: [23, 24, 25] }],
        context: UPPER_LEFT,
        frameOn: [0],
      },
    },
  ],

  sources: [
    { title: "Peterson's Principles of Oral and Maxillofacial Surgery — the maxillary sinus, displaced roots", url: 'https://link.springer.com/referencework/10.1007/978-3-030-91920-7' },
    { title: 'Wikipedia — Caldwell-Luc surgery (CC BY-SA)', url: 'https://en.wikipedia.org/wiki/Caldwell-Luc_surgery' },
    { title: 'Wikipedia — Maxillary sinus (CC BY-SA)', url: 'https://en.wikipedia.org/wiki/Maxillary_sinus' },
  ],
};
