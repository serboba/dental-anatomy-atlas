// "What if it goes wrong?": the sign you see during a step, what it means, and what to do next, in order.
// Our own words, from the sources listed here. Shown only in the preview (?drafts) until the owner has read it (docs/CONTENT.md).
export interface Trouble {
  /** number of the step (1 = first) */
  step: number;
  /** "What if …?" */
  what: string;
  /** what it means */
  means: string;
  /** what to do, in this order */
  now: string[];
  /** the mistake that makes it worse */
  never?: string;
  /** keys of TROUBLE_SOURCES */
  from: string[];
}

export const TROUBLE_SOURCES: Record<string, { title: string; url: string }> = {
  exodontia: { title: 'Oral and Maxillofacial Surgery for the Clinician (2021, CC BY 4.0), chapter 13: exodontia', url: 'https://link.springer.com/chapter/10.1007/978-981-15-1346-6_13' },
  sinus: { title: 'Oral and Maxillofacial Surgery for the Clinician (2021, CC BY 4.0), chapter 24: opening into the sinus', url: 'https://link.springer.com/chapter/10.1007/978-981-15-1346-6_24' },
  anaesthesia: { title: 'Oral and Maxillofacial Surgery for the Clinician (2021, CC BY 4.0), chapter 5: local anaesthesia', url: 'https://link.springer.com/chapter/10.1007/978-981-15-1346-6_5' },
  infection: { title: 'Oral and Maxillofacial Surgery for the Clinician (2021, CC BY 4.0), chapter 21: infections', url: 'https://link.springer.com/chapter/10.1007/978-981-15-1346-6_21' },
};

const VESSEL: Trouble = {
  step: 2,
  what: 'What if blood comes back into the syringe?',
  means: 'The needle tip lies in a vessel. Anaesthetic put there works badly and can cause a fast heartbeat or worse.',
  now: ['Do not inject.', 'Draw the needle back a little and change its direction.', 'Aspirate again. If the blood clouds the cartridge, take a new one.'],
  from: ['anaesthesia'],
};
const NOT_NUMB: Trouble = {
  step: 2,
  what: 'What if the lip is numb but the tooth still hurts?',
  means: 'The block works, but other small nerves still reach the tooth, or the tissue is inflamed.',
  now: ['Stop and believe the patient.', 'Wait a few more minutes and test again.', 'Add an injection beside the tooth or into the ligament. Keep count of the total amount.'],
  never: 'Do not carry on through the pain.',
  from: ['anaesthesia'],
};
const ROOT_BREAKS = (step: number): Trouble => ({
  step,
  what: 'What if a root tip breaks off?',
  means: 'A cracking sound, and the root in your hand ends in a flat, sharp face instead of a smooth tip.',
  now: ['Stop, rinse, use suction and light until you see the piece.', 'If it is loose, lift it out with a fine root elevator beside it, not on top of it.', 'If it is not seen or not loose, open the gum and take away a little bone on the cheek side.', 'A tiny healthy tip close to the nerve or the sinus may stay. Tell the patient, write it down, take an X-ray.'],
  never: 'Do not push towards the tip: that drives the piece deeper.',
  from: ['exodontia'],
});
const BLEEDING = (step: number): Trouble => ({
  step,
  what: 'What if it does not stop bleeding?',
  means: 'Most often a small vessel in gum or bone, or loose inflamed tissue in the socket. Sometimes a medicine or a bleeding disorder.',
  now: ['Press a folded gauze firmly for several minutes without looking.', 'Then find the place: gum, socket or bone.', 'Gum: stitch it. Socket: pack it with a material that helps clotting and stitch over it. Bone: press or wax the small hole.', 'Ask again about medicines and illnesses. If it goes on, send the patient to hospital.'],
  from: ['exodontia'],
});
const LOST_PIECE = (step: number): Trouble => ({
  step,
  what: 'What if a piece disappears?',
  means: 'It may be in the gauze or the suction, under the gum, swallowed, or in the airway.',
  now: ['Stop. If the patient coughs or cannot breathe, treat it as an emergency.', 'Search mouth, gauze and suction jar.', 'Not found: X-rays of the area in two directions.', 'If it may have been inhaled: to hospital for a chest X-ray, even if the patient feels well.'],
  from: ['exodontia'],
});
const LINING_TORN = (step: number): Trouble => ({
  step,
  what: 'What if the sinus lining tears?',
  means: 'You see a dark hole, or the lining no longer moves when the patient breathes.',
  now: ['Stop lifting at that place.', 'Free the lining all round the tear first, so that the pull on it goes away.', 'Small tear: cover it with a collagen membrane, then go on gently.', 'Large tear: stop, close, and plan again after it has healed.'],
  never: 'Do not pack graft against an open tear: grains get into the sinus.',
  from: ['sinus'],
});

export const TROUBLE: Record<string, Trouble[]> = {
  'simple-extraction': [
    VESSEL,
    NOT_NUMB,
    {
      step: 4,
      what: 'What if the tooth does not move at all?',
      means: 'The roots are curved or thick, the bone is dense, or the tooth has grown together with the bone.',
      now: ['Stop adding force.', 'Look at the X-ray again.', 'Change the plan: open the gum, take away a little bone, or divide the tooth.'],
      never: 'Do not simply pull harder: the crown, the bone wall or even the jaw can break.',
      from: ['exodontia'],
    },
    ROOT_BREAKS(6),
    BLEEDING(8),
  ],
  'sectioned-molar': [
    VESSEL,
    NOT_NUMB,
    {
      step: 5,
      what: 'What if the crown breaks off above the roots?',
      means: 'The cut was too shallow. The two roots are still joined and there is nothing left to grip.',
      now: ['Rinse and look for the fork of the roots.', 'Deepen the cut with the bur until the roots are apart.', 'Take out one root with a fine elevator, then the other into the space.', 'If you do not see enough, raise a small flap first.'],
      from: ['exodontia'],
    },
    LOST_PIECE(6),
    ROOT_BREAKS(8),
    BLEEDING(10),
  ],
  'wisdom-tooth': [
    VESSEL,
    NOT_NUMB,
    {
      step: 7,
      what: 'What if the crown does not come out?',
      means: 'Something still holds it: bone over its widest part, or a cut that is not deep enough.',
      now: ['Stop turning the elevator.', 'Look where it is caught.', 'Free that place: a little more bone, a deeper cut, or divide the crown again.'],
      never: 'Do not lever against 37.',
      from: ['exodontia'],
    },
    {
      step: 8,
      what: 'What if a root slips away towards the tongue side?',
      means: 'It may have gone through the thin bone into the soft tissue on the inner side of the jaw.',
      now: ['Stop at once and do not reach for it blindly.', 'Press with a finger from below, on the inner side of the jaw: this can hold it or bring it back.', 'If it does not come back, close, take a scan and refer to a surgeon.'],
      never: 'Do not probe with an instrument: it goes deeper, and the lingual nerve lies there.',
      from: ['exodontia'],
    },
    BLEEDING(9),
  ],
  coronectomy: [
    VESSEL,
    NOT_NUMB,
    {
      step: 7,
      what: 'What if the roots move with the crown?',
      means: 'They are loose. Loose roots lose their blood supply and can become infected.',
      now: ['Change the plan now: the roots must come out in this operation.', 'Divide them if they spread, and lift each one along its own curve, away from the nerve.', 'Tell the patient afterwards, and check the feeling of the lip the next day.'],
      never: 'Do not leave loose roots behind.',
      from: ['exodontia'],
    },
    BLEEDING(9),
  ],
  'caldwell-luc': [
    VESSEL,
    {
      step: 6,
      what: 'What if the root tip cannot be seen?',
      means: 'It moves with blood and saline, or it lies between the bone and the lining, not in the sinus itself.',
      now: ['Lower the suction and wait until the view is clear.', 'Rinse with saline and watch the suction filter: the tip is often washed out.', 'Look under the lining near the socket.', 'Still not found: close, take a scan, and plan again.'],
      never: 'Do not scrape the lining out blindly.',
      from: ['sinus'],
    },
  ],
  'sinus-lift': [VESSEL, LINING_TORN(5)],
  implant: [
    VESSEL,
    {
      step: 5,
      what: 'What if the patient feels a sudden sharp pain, or it bleeds strongly from the hole?',
      means: 'The drill may have reached the roof of the nerve canal.',
      now: ['Stop drilling.', 'Take an X-ray with a pin in the hole.', 'Too close: choose a shorter implant, or none today.', 'Write down the feeling of the lip and call the patient the same evening.'],
      never: 'Do not press an implant into a hole that bleeds from the canal.',
      from: ['anaesthesia'],
    },
    {
      step: 7,
      what: 'What if the implant turns without any resistance?',
      means: 'It is not held firmly. An implant that moves does not heal in.',
      now: ['Take it out.', 'Use a slightly wider or longer one, if the bone and the nerve allow it.', 'Otherwise close the gum over it and wait longer, or fill the hole and come back after healing.'],
      from: [],
    },
  ],
  'root-canal': [
    VESSEL,
    NOT_NUMB,
    {
      step: 4,
      what: 'What if there is sudden bleeding from the floor of the chamber?',
      means: 'The bur may have gone through the floor into the bone between the roots (perforation).',
      now: ['Stop. Rinse gently and stop the bleeding.', 'Check the place with a file and an electronic measuring device or an X-ray.', 'Close the hole as soon as possible with a calcium silicate cement.', 'Tell the patient. Consider sending them to a specialist.'],
      from: [],
    },
    {
      step: 6,
      what: 'What if a file breaks in the canal?',
      means: 'The file comes out shorter than it went in. Strongly curved canals and worn files are the usual reason.',
      now: ['Stop and take an X-ray.', 'Tell the patient and write it down.', 'Try to get past it with a fine file. If that fails, clean and fill down to it, or refer.', 'Follow the tooth with X-rays: many of these teeth heal, above all if the canal was already clean.'],
      never: 'Do not drill after it with force: that breaks through the root.',
      from: [],
    },
    {
      step: 6,
      what: 'What if the patient feels sudden strong pain and swells while you rinse?',
      means: 'Hypochlorite has passed the root tip into the tissue.',
      now: ['Stop, and let the canal bleed and drain.', 'Rinse gently with saline.', 'Explain it and calm the patient. Cold pads on the first day, painkillers.', 'See the patient the next day. Swelling towards the eye or the throat, or trouble breathing: hospital.'],
      from: [],
    },
  ],
  apicoectomy: [
    VESSEL,
    {
      step: 6,
      what: 'What if bleeding hides the root tip?',
      means: 'Inflamed tissue is still there, or the anaesthetic has worn off.',
      now: ['Scoop out the rest of the soft tissue first: most of the bleeding comes from it.', 'Pack small pellets with a blood-stopping agent and wait a few minutes.', 'Take every pellet out again and count them.'],
      never: 'Do not fill the root end in a wet hollow.',
      from: [],
    },
  ],
  filling: [
    VESSEL,
    NOT_NUMB,
    {
      step: 4,
      what: 'What if a red point appears in the floor of the cavity?',
      means: 'The pulp is open.',
      now: ['Stop drilling. Keep saliva away.', 'Press gently with a moist sterile pellet for a few minutes.', 'If the bleeding stops and the tooth had no lasting pain: cover it with a calcium silicate cement and seal the tooth the same day.', 'If it does not stop, or the tooth hurt by itself before: the pulp must be treated.'],
      never: 'Do not put bond or composite straight onto the bleeding pulp.',
      from: [],
    },
  ],
  'abscess-drainage': [
    {
      step: 4,
      what: 'What if no pus comes out?',
      means: 'The cut missed the hollow, or the infection is still at the stage without pus.',
      now: ['Open with the clamp in another direction, down to the bone.', 'Look at the X-ray again: where is the root tip?', 'Still none: rinse, place the drain, treat the tooth, and see the patient the next day.', 'Ask again about the danger signs.'],
      from: ['infection'],
    },
    {
      step: 7,
      what: 'What if it is no better after two days?',
      means: 'A pocket has not been opened, the source is still there, or the infection is spreading.',
      now: ['Look for the danger signs again.', 'Open and rinse again.', 'Treat the tooth now if that has not been done.', 'Fever, spreading swelling or a mouth that hardly opens: hospital.'],
      never: 'Do not only change the antibiotic.',
      from: ['infection'],
    },
  ],
};
