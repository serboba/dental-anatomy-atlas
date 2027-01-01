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
  endoSurgery: { title: 'Oral and Maxillofacial Surgery for the Clinician (2021, CC BY 4.0), chapter 16: surgery of the root end', url: 'https://link.springer.com/chapter/10.1007/978-981-15-1346-6_16' },
  infection: { title: 'Oral and Maxillofacial Surgery for the Clinician (2021, CC BY 4.0), chapter 21: infections', url: 'https://link.springer.com/chapter/10.1007/978-981-15-1346-6_21' },
  sinus: { title: 'Oral and Maxillofacial Surgery for the Clinician (2021, CC BY 4.0), chapter 24: opening into the sinus', url: 'https://link.springer.com/chapter/10.1007/978-981-15-1346-6_24' },
  block: { title: 'How to do an inferior alveolar nerve block (MSD Manual)', url: 'https://www.msdmanuals.com/professional/dental-disorders/how-to-do-dental-procedures/how-to-do-an-inferior-alveolar-nerve-block' },
  extraAnaesthesia: { title: 'Injection into the ligament after a block that did not work', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12049097/' },
  bleeding: { title: 'Bleeding after an extraction (SDCEP, Management of Acute Dental Problems)', url: 'https://www.acutedentalproblems.sdcep.org.uk/guidance/management-of-oral-conditions/common-oral-conditions/post-extraction-haemorrhage/' },
  lingualRoot: { title: 'Roots displaced to the tongue side', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4121943/' },
  lingualRoot2: { title: 'Displaced roots: inform and refer', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4934085/' },
  coronectomy: { title: 'Coronectomy: roots that move', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12138385/' },
  lining: { title: 'Tears of the sinus lining and their repair', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8273047/' },
  lining2: { title: 'Large tears: waiting before the next attempt', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11789845/' },
  floorBleeding: { title: 'Severe bleeding in the floor of the mouth after implant surgery', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4393988/' },
  canalBleeding: { title: 'Bleeding from the nerve canal while drilling for an implant', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3886063/' },
  noGrip: { title: 'Implants placed without firm grip', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5899809/' },
  perforation: { title: 'The management of root perforation', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11500726/' },
  file: { title: 'Expert consensus on separated instruments', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12146410/' },
  hypochlorite: { title: 'Hypochlorite accidents', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5109866/' },
  haemostasis: { title: 'Blood-stopping agents in root-end surgery', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5005106/' },
  pulp: { title: 'Vital pulp treatment: present status and future directions', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9306596/' },
  msf: { title: 'Dental infections (Médecins Sans Frontières, clinical guidelines)', url: 'https://medicalguidelines.msf.org/en/viewport/CG/english/dental-infections-18482435.html' },
};

const VESSEL: Trouble = {
  step: 2,
  what: 'What if blood comes back into the syringe?',
  means: 'The needle tip lies in a vessel. Anaesthetic put there works badly and can cause a fast heartbeat or worse.',
  now: ['Do not inject.', 'Draw the needle back a little and change its direction.', 'Aspirate again. If the blood clouds the cartridge, take a new one.'],
  from: ['block'],
};
const NOT_NUMB: Trouble = {
  step: 2,
  what: 'What if the lip is numb but the tooth still hurts?',
  means: 'A numb lip does not prove that the tooth is numb. Other small nerves may still reach it, or the tissue is inflamed.',
  now: ['Stop and believe the patient.', 'Wait a few more minutes and test again.', 'Add an injection beside the tooth or into the ligament. Keep count of the total amount.'],
  never: 'Do not carry on through the pain.',
  from: ['block', 'extraAnaesthesia'],
};
const ROOT_BREAKS = (step: number): Trouble => ({
  step,
  what: 'What if a root tip breaks off?',
  means: 'A cracking sound, and the root in your hand ends in a flat, sharp face instead of a smooth tip.',
  now: ['Stop, rinse, use suction and light until you see the piece.', 'If it is loose, lift it out with a fine root elevator beside it, not on top of it.', 'Not seen or not loose: take an X-ray and decide. A tiny healthy tip close to the nerve or the sinus may stay. Tell the patient and write it down.', 'Otherwise open the gum and take away a little bone on the cheek side.'],
  never: 'Do not push towards the tip: that drives the piece deeper.',
  from: ['exodontia', 'sinus'],
});
const BLEEDING = (step: number, nearNerve = false): Trouble => ({
  step,
  what: 'What if it does not stop bleeding?',
  means: 'Most often a small vessel in gum or bone, or loose inflamed tissue in the socket. Sometimes a medicine or a bleeding disorder.',
  now: [
    'Press a folded gauze firmly for about 20 minutes without looking.',
    'Then find the place: gum, socket or bone. Scoop out loose inflamed tissue.',
    nearNerve
      ? 'Gum: stitch it. Deep in the socket, near the nerve: press with gauze and lay in a soft material that helps clotting.'
      : 'Gum: stitch it. Socket: pack it with a material that helps clotting and stitch over it. Bone: press or wax the small hole.',
    'Ask again about medicines and illnesses. If it goes on, send the patient to hospital.',
  ],
  never: nearNerve ? 'Do not press wax into the canal of the nerve.' : undefined,
  from: ['bleeding', 'exodontia'],
});
const LOST_PIECE = (step: number): Trouble => ({
  step,
  what: 'What if a piece disappears?',
  means: 'It may be in the gauze or the suction, under the gum, swallowed, or in the airway.',
  now: ['Stop. If the patient coughs, let them cough. If they cannot breathe: back blows, then abdominal thrusts, and call the emergency services.', 'Search mouth, gauze and suction jar.', 'Not found: X-rays of the area in two directions.', 'Still not found: to hospital for a chest X-ray, even if the patient feels well.'],
  from: ['exodontia'],
});
const LINING_TORN = (step: number): Trouble => ({
  step,
  what: 'What if the sinus lining tears?',
  means: 'You see a dark hole, or the lining no longer moves when the patient breathes.',
  now: ['Stop lifting at that place.', 'Free the lining all round the tear first, so that the pull on it goes away.', 'Small tear: cover it with a collagen membrane, then go on gently.', 'Large tear (over about 10 mm): do not lift further. Close, and plan again after some weeks.', 'Tell the patient not to blow the nose.'],
  never: 'Do not pack graft against an open tear: grains get into the sinus.',
  from: ['lining', 'lining2'],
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
      now: ['Stop at once and do not reach for it blindly.', 'Press with a finger from below, on the inner side of the jaw: this can hold it or bring it back.', 'If it does not come back, stop. Tell the patient, close, and send them to a surgeon the same day. A scan shows where it lies.'],
      never: 'Do not probe with an instrument: it goes deeper, and the lingual nerve lies there.',
      from: ['lingualRoot', 'lingualRoot2'],
    },
    BLEEDING(9, true),
  ],
  coronectomy: [
    VESSEL,
    NOT_NUMB,
    {
      step: 7,
      what: 'What if the roots move with the crown?',
      means: 'They are loose. Loose roots lose their blood supply and can become infected.',
      now: ['Change the plan now: the roots must come out in this operation.', 'Divide them if they spread, and lift each one along its own curve, away from the nerve.', 'Tell the patient. Call them after about 6 hours: is the lip still numb?'],
      never: 'Do not leave loose roots behind.',
      from: ['coronectomy'],
    },
    BLEEDING(9, true),
  ],
  'caldwell-luc': [
    VESSEL,
    {
      step: 6,
      what: 'What if the root tip cannot be seen?',
      means: 'It moves with blood and saline, or it lies between the bone and the lining, not in the sinus itself.',
      now: ['Lower the suction and wait until the view is clear.', 'Rinse with saline and watch the suction filter: the tip can be washed out.', 'Look under the lining near the socket.', 'Still not found: search mouth, gauze and suction jar, and take a new X-ray or scan before you close.', 'If you must stop, tell the patient and plan a second operation.'],
      never: 'Do not scrape the lining out blindly.',
      from: ['sinus'],
    },
  ],
  'sinus-lift': [VESSEL, LINING_TORN(5)],
  'sinus-closure': [
    VESSEL,
    {
      step: 1,
      what: 'What if a root tip has gone into the sinus?',
      means: 'It lies under the lining or free in the sinus. Left there, it can keep the sinus infected.',
      now: ['Stop. Do not search blindly through the hole.', 'Look for it in the suction jar and the mouth, and take an X-ray.', 'If you see it, it can sometimes be sucked or washed out through the socket.', 'Otherwise tell the patient and refer them: it is taken out through a window in the bone.', 'Not in the jar, the mouth or the X-ray of the sinus: it may have been swallowed or inhaled. Refer for a chest X-ray.'],
      never: 'Do not push an instrument up after it.',
      from: ['sinus'],
    },
    {
      step: 8,
      what: 'What if the wound opens again after some days?',
      means: 'The flap was under tension, the sinus is infected, or the patient blew the nose.',
      now: ['Look for infection of the sinus, and treat it first.', 'Do not simply stitch the swollen edges together again.', 'A small opening may still close: go on with the rules for the nose and watch it.', 'If it stays open, it is closed again later, sometimes with more tissue, for example the fat pad of the cheek. Refer if needed.'],
      from: ['sinus'],
    },
  ],
  implant: [
    VESSEL,
    {
      step: 5,
      what: 'What if the patient feels a sudden sharp pain, or it bleeds strongly from the hole?',
      means: 'The drill may have reached the nerve canal. Or it has gone through the bone on the tongue side and hit a vessel there. No pain does not mean that the nerve is safe.',
      now: [
        'Stop drilling. Look at the floor of the mouth and press on the bleeding.',
        'The floor of the mouth swells, the tongue rises or breathing is hard: call the emergency services.',
        'Bleeding under control: take an X-ray with a pin in the hole.',
        'It bled from the canal: no implant today. Only too close, without bleeding: a shorter implant may be possible.',
        'Call the patient after about 6 hours. Is the lip still numb?',
      ],
      never: 'Do not press an implant or graft into a hole that bleeds from the canal.',
      from: ['floorBleeding', 'canalBleeding'],
    },
    {
      step: 7,
      what: 'What if the implant turns without any resistance?',
      means: 'It is not held firmly. If it moves while it heals, it may be lost.',
      now: ['Do not load it, and do not put a healing cap on it.', 'Change it for a slightly wider or longer one, if bone and nerve allow it.', 'If it turns but does not wobble, some leave it, close the gum over it and wait longer.', 'If it wobbles, take it out and come back after healing.'],
      from: ['noGrip'],
    },
  ],
  'root-canal': [
    VESSEL,
    NOT_NUMB,
    {
      step: 4,
      what: 'What if there is sudden bleeding from the floor of the chamber?',
      means: 'The bur may have gone through the floor into the bone between the roots (perforation).',
      now: ['Stop. Keep the rubber dam on. Rinse gently with saline and press with a moist pellet.', 'Check the place with a file and an electronic measuring device or an X-ray.', 'Close a small hole as soon as possible with a calcium silicate cement. A large hole: send the patient to a specialist.', 'Tell the patient and write it down.'],
      from: ['perforation'],
    },
    {
      step: 6,
      what: 'What if a file breaks in the canal?',
      means: 'The file comes out shorter than it went in. Strongly curved canals and worn files are the usual reason.',
      now: ['Stop and take an X-ray.', 'Tell the patient and write it down.', 'Try to get past it with a fine file. If that fails, clean and fill down to it, or refer.', 'Follow the tooth with X-rays: many of these teeth heal, above all if the canal was already clean.'],
      never: 'Do not drill after it with force: that breaks through the root.',
      from: ['file'],
    },
    {
      step: 6,
      what: 'What if the patient feels sudden strong pain and swells while you rinse?',
      means: 'Hypochlorite has passed the root tip into the tissue.',
      now: ['Stop. Suck the liquid out of the canal and let it bleed.', 'Rinse gently with saline.', 'Trouble breathing or swallowing, or swelling that grows fast or reaches the eye or throat: hospital at once.', 'Otherwise explain it. Cold pads on the first day, a painkiller that is safe for this patient.', 'Do not fill the canal today. See the patient the next day.'],
      from: ['hypochlorite'],
    },
  ],
  apicoectomy: [
    VESSEL,
    {
      step: 6,
      what: 'What if bleeding hides the root tip?',
      means: 'Inflamed tissue is still there, or the medicine that narrows the vessels is wearing off.',
      now: ['Scoop out the rest of the soft tissue first: most of the bleeding comes from it.', 'Pack small pellets with a blood-stopping agent and wait a few minutes.', 'Take every pellet out before you close, and count them.'],
      never: 'Do not fill the root end in a wet hollow.',
      from: ['haemostasis', 'endoSurgery'],
    },
  ],
  filling: [
    VESSEL,
    NOT_NUMB,
    {
      step: 4,
      what: 'What if a red point appears in the floor of the cavity?',
      means: 'The pulp is open.',
      now: ['Stop drilling. Keep saliva away.', 'Press gently with a moist sterile pellet for a few minutes.', 'If the bleeding stops and the tooth had no lasting pain: cover it with a calcium silicate cement and seal the tooth the same day.', 'If it does not stop, or the tooth hurt by itself before: the pulp must be treated.', 'Tell the patient, and test the tooth again later.'],
      never: 'Do not put bond or composite straight onto the bleeding pulp.',
      from: ['pulp'],
    },
  ],
  'abscess-drainage': [
    {
      step: 4,
      what: 'What if no pus comes out?',
      means: 'The cut missed the hollow, or the infection is still at the stage without pus.',
      now: ['Look for the danger signs again. Any of them: hospital.', 'Open once more with the clamp in another direction, close to the bone. Then stop searching.', 'Ask a senior, and look at the X-ray again.', 'Rinse, place a drain, treat the tooth, and see the patient the next day.'],
      from: ['infection'],
    },
    {
      step: 7,
      what: 'What if it is no better after two days?',
      means: 'A pocket has not been opened, the source is still there, or the infection is spreading.',
      now: ['Look for the danger signs. Fever, spreading swelling, or a mouth that hardly opens: hospital.', 'Otherwise open and rinse again. Take a sample of the pus.', 'Treat the tooth now if that has not been done.'],
      never: 'Do not only change the antibiotic.',
      from: ['msf', 'infection'],
    },
  ],
};
