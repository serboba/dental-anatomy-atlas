import type { StructureEntry } from './types';

// Dental notes written for this atlas (the imported definitions are general anatomy).
// Standard textbook facts — please review; numbers are typical values, with variation.

interface ToothFacts {
  roots: string;
  cusps: string;
  eruption: string;
  note: string;
}

// Key: "upper|lower" + tooth type
export const TEETH_FACTS: Record<string, ToothFacts> = {
  'upper third molar': { roots: 'Very variable — often 3 roots fused into one cone', cusps: 'Variable, usually 3–4 (often small)', eruption: '17–21 years (often impacted or missing)', note: 'Most variable tooth in the mouth; often missing or impacted. Sits against the maxillary tuberosity — extraction can fracture the tuberosity or open into the maxillary sinus.' },
  'upper medial incisor': { roots: '1 conical root', cusps: 'Incisal edge with mamelons when newly erupted', eruption: '7–8 years', note: 'Largest incisor; often the first tooth injured in facial trauma.' },
  'upper lateral incisor': { roots: '1 root', cusps: 'Incisal edge', eruption: '8–9 years', note: 'Most variable tooth in shape after the third molars — peg-shaped or congenitally missing laterals are common anomalies.' },
  'upper canine': { roots: '1 root — the longest in the mouth', cusps: '1 cusp', eruption: '11–12 years', note: 'Cornerstone of the arch; frequently impacted palatally, second only to third molars.' },
  'upper first premolar': { roots: 'Usually 2 roots (buccal and palatal)', cusps: '2 cusps (buccal larger)', eruption: '10–11 years', note: 'Commonly extracted for orthodontic space; two canals in most cases.' },
  'upper second premolar': { roots: 'Usually 1 root', cusps: '2 cusps of similar height', eruption: '10–12 years', note: 'Roots lie close to the floor of the maxillary sinus.' },
  'upper first molar': { roots: '3 roots (mesiobuccal, distobuccal, palatal)', cusps: '4 main cusps; a fifth cusp of Carabelli (palatal) in many people — roughly half to two-thirds, depending on ancestry', eruption: '6–7 years', note: 'Mesiobuccal root frequently has a second canal (MB2). Roots can project into the maxillary sinus.' },
  'upper second molar': { roots: '3 roots, often closer together or fused', cusps: '4 cusps (distolingual often small)', eruption: '12–13 years', note: 'Parotid duct opens in the cheek opposite this tooth.' },
  'lower medial incisor': { roots: '1 root, flattened mesiodistally', cusps: 'Incisal edge', eruption: '6–7 years', note: 'Smallest permanent tooth; may have a second (lingual) canal.' },
  'lower lateral incisor': { roots: '1 root', cusps: 'Incisal edge', eruption: '7–8 years', note: 'Slightly larger than the central incisor.' },
  'lower canine': { roots: '1 long root (occasionally bifid)', cusps: '1 cusp', eruption: '9–10 years', note: 'Long root raises the canine eminence on the labial bone. Supplied by the incisive nerve, which is anaesthetised by the incisive block at the mental foramen.' },
  'lower first premolar': { roots: '1 root', cusps: '2 cusps (lingual cusp very small)', eruption: '10–12 years', note: 'The mental foramen usually lies near the apices of the premolars.' },
  'lower second premolar': { roots: '1 root', cusps: '2 or 3 cusps', eruption: '11–12 years', note: 'Mental foramen most often lies below or just in front of this tooth.' },
  'lower first molar': { roots: '2 roots (mesial and distal)', cusps: '5 cusps', eruption: '6–7 years', note: 'Usually among the first permanent teeth to erupt (with the lower central incisors); mesial root usually has two canals. Commonly needs root canal treatment.' },
  'lower third molar': { roots: 'Usually 2 roots, often fused or curved', cusps: 'Variable, usually 4–5', eruption: '17–21 years (often impacted)', note: 'The tooth most often impacted. Its roots can lie close to the inferior alveolar canal, and the lingual nerve runs in the soft tissue just inside the lingual bone plate, a few millimetres away (at or above the bone crest in about 10–18% of people) — both are at risk in third molar surgery.' },
  'lower second molar': { roots: '2 roots, closer together', cusps: '4 cusps', eruption: '11–13 years', note: 'Distal surface is at risk from a mesioangular impacted third molar.' },
};

function toothKey(base: string) {
  return base.toLowerCase().replace(' tooth', '');
}

export function toothFacts(s: StructureEntry): ToothFacts | null {
  if (s.system !== 'teeth') return null;
  return TEETH_FACTS[toothKey(s.base)] ?? null;
}

export function fdiLabel(s: StructureEntry) {
  if (!s.fdi) return null;
  const q = Math.floor(s.fdi / 10);
  const quadrant = { 1: 'upper right', 2: 'upper left', 3: 'lower left', 4: 'lower right' }[q];
  return `FDI ${s.fdi} · ${quadrant}`;
}

/** Why it matters to a dentist — short notes keyed by structure base name. */
export const DENTAL_NOTES: Record<string, string> = {
  Mandible:
    'Holds the lower teeth. Key dental landmarks: mental foramen (below the premolars), mandibular foramen and lingula on the inner ramus (target of the inferior alveolar nerve block), external oblique ridge and retromolar area behind the last molar.',
  Maxilla:
    'Carries the upper teeth and forms most of the hard palate. Thin buccal bone allows infiltration anaesthesia for upper teeth. Molar and premolar roots relate closely to the maxillary sinus — risk of oro-antral communication after extraction.',
  'Palatine bone': 'Forms the back of the hard palate; the greater palatine foramen (near the upper third molar) transmits the greater palatine nerve and vessels. The greater palatine block is given just in front of this foramen, and the lesser palatine foramina behind it carry the nerves to the soft palate. Its pyramidal process gives origin to part of the medial pterygoid.',
  'Inferior alveolar nerve':
    'Supplies all lower teeth on its side and, through the mental nerve, the lower lip and chin. Blocked for lower tooth anaesthesia (IANB). Close to lower third molar roots — injury causes lip/chin numbness.',
  'Lingual nerve':
    'Sensation (and taste, via chorda tympani) to the front two thirds of the tongue and lingual gingiva. Often lies close under the mucosa on the lingual side of the lower third molar (position varies) — at risk in third molar surgery and lingual incisions.',
  'Mental nerve': 'Exits the mental foramen, usually below the second premolar, to supply lower lip and chin. Avoid it with incisions and implants in the premolar region.',
  'Buccal nerve': 'Supplies buccal gingiva of the lower molars; not covered by the IAN block, so it needs a separate long buccal injection.',
  'Maxillary nerve': 'V2: supplies the upper teeth, palate, upper lip and cheek through its superior alveolar, palatine and infra-orbital branches.',
  'Posterior division of mandibular nerve': 'Mostly sensory branch of V3 that gives off the inferior alveolar, lingual and auriculotemporal nerves. Its only motor fibres travel in the nerve to mylohyoid (mylohyoid and anterior digastric). The Gow-Gates block deposits anaesthetic higher up, near the condylar neck, to reach these branches together.',
  'Anterior division of mandibular nerve': 'Mostly motor branch of V3 (muscles of mastication); its only sensory branch is the buccal nerve.',
  'Trigeminal nerve (V)': 'The main sensory nerve of the face and all teeth, and motor to the muscles of mastication. Divisions: ophthalmic (V1), maxillary (V2), mandibular (V3).',
  'Facial nerve (VII)': 'Motor to the muscles of facial expression. Passes through the parotid gland — anaesthetic injected too far posteriorly in an IAN block can cause temporary facial palsy.',
  'Chorda tympani': 'Branch of the facial nerve joining the lingual nerve: taste from the front of the tongue and secretomotor supply to the submandibular and sublingual glands.',
  'Nerve to mylohyoid muscle': 'Branches from the IAN before it enters the mandibular foramen; can give accessory sensory supply to lower teeth, a cause of incomplete IAN blocks. It runs in the mylohyoid groove on the inner surface of the mandible to supply the mylohyoid and the anterior belly of the digastric. A lingual infiltration below the lower molars can cover this accessory supply.',
  'Hypoglossal nerve (XII)': 'Motor to the tongue muscles.',
  'Superficial part of masseter': 'Powerful elevator of the mandible. Masseter hypertrophy is linked to bruxism; spasm contributes to trismus after third molar surgery. It runs from the zygomatic arch down and back to the angle of the mandible and is supplied by the masseteric nerve (V3); you can feel it harden over the ramus when the patient clenches.',
  'Deep part of masseter': 'Deep layer of the masseter, inserted higher on the ramus; elevates the mandible.',
  'Temporalis muscle': 'Elevates and retracts the mandible; inserts on the coronoid process. Tender in temporomandibular disorders and bruxism.',
  'Medial pterygoid muscle': 'Elevates the mandible; lies on the inner ramus. The IAN block needle passes through the pterygomandibular space just lateral to it — injection into it can cause trismus.',
  'Superior head of lateral pterygoid muscle': 'Inserts mainly into the condylar neck (pterygoid fovea), with some fibres into the TMJ capsule and disc. Classically described as steadying the condyle and disc during closing and the chewing power stroke; the two heads probably work together with graded activity.',
  'Inferior head of lateral pterygoid muscle': 'Protrudes the mandible and opens the mouth; acts on the condyle. It arises from the outer surface of the lateral pterygoid plate and inserts into the pterygoid fovea on the condylar neck, pulling the condyle forward onto the articular eminence. One side working alone moves the jaw to the opposite side.',
  'Mylohyoid muscle': 'Forms the floor of the mouth. Its attachment (mylohyoid line) divides sublingual and submandibular spaces — important for the spread of dental infections.',
  Buccinator: 'Muscle of the cheek; keeps food between the teeth. Pierced by the parotid duct opposite the upper second molar. Its attachment influences spread of molar infections.',
  'Articular disc of temporomandibular joint': 'Fibrous disc between the condyle and the mandibular fossa / articular eminence of the temporal bone (it sits on top of the condyle and slides forward onto the eminence when the mouth opens). Anterior disc displacement causes clicking and locking in temporomandibular disorders.',
  'Parotid gland': 'Largest salivary gland; its duct opens opposite the upper second molar. The facial nerve runs through it.',
  'Submandibular gland':
    'Lies mostly in the neck (submandibular triangle) below the mylohyoid, with a small deep part that wraps round the back edge of the muscle into the floor of the mouth; feel it bimanually (one finger in the mouth, the other under the jaw). Its duct opens beside the lingual frenum and is crossed by the lingual nerve; the facial artery grooves the gland. Most salivary stones form here. Infection from lower molars can spread into the submandibular space.',
  'Pterygomandibular raphe':
    'Tendinous band from the pterygoid hamulus to the back end of the mylohyoid line, behind the last lower molar; buccinator attaches in front, superior pharyngeal constrictor behind. Seen in the mouth as a fold when the mouth is wide open — the medial landmark for the IAN block needle.',
  'Sublingual gland': 'Lies in the floor of the mouth above the mylohyoid; source of ranula.',
  Gingiva: 'Gum tissue around the teeth: attached gingiva is firmly bound to bone; marginal gingiva forms the sulcus.',
  Tongue: 'Sensation of the front two thirds via the lingual nerve; taste of the front two thirds via chorda tympani; motor via the hypoglossal nerve (except palatoglossus — vagus).',
  'Inferior alveolar artery': 'Runs with the IAN in the mandibular canal; aspiration before an IAN block reduces the risk of injecting into a vessel.',
  'Maxillary artery': 'Main arterial supply to the teeth and jaws (inferior and posterior superior alveolar, palatine branches). A terminal branch of the external carotid, it runs forward deep (medial) to the condylar neck, through the infratemporal fossa to the pterygopalatine fossa. The pterygoid venous plexus and the posterior superior alveolar vessels lie close to the needle path of a PSA block, which is why that injection can cause a haematoma.',
  'Posterior superior alveolar artery': 'Supplies upper molars and the maxillary sinus; the pterygoid venous plexus nearby can cause haematoma after a PSA block.',
  'Greater palatine artery': 'Runs forward in the palate from the greater palatine foramen — avoid it when harvesting palatal grafts.',
  'Facial artery': 'Arches over (or through) the back of the submandibular gland, then crosses the lower border of the mandible just in front of the masseter, where its pulse can be felt. Can bleed in surgery near the submandibular gland.',

  // --- nerves added from the dental syllabus ---
  'Posterior superior alveolar nerve':
    'Supplies the upper molars and their buccal gingiva; in some people (roughly a quarter) the mesiobuccal root of the first molar is supplied by the MSA instead. Blocked with the PSA injection behind the maxillary tuberosity — beware the pterygoid venous plexus (haematoma).',
  'Middle superior alveolar nerve':
    'Supplies the upper premolars and often the mesiobuccal root of the first molar. Present in only some people (reported figures vary widely); when absent, the ASA or PSA takes over. Path drawn schematically.',
  'Anterior superior alveolar nerve':
    'Leaves the infra-orbital nerve inside its canal and supplies the upper incisors and canine and their labial gingiva. Reached by infiltration or the infra-orbital block. Path drawn schematically.',
  'Infra-orbital nerve':
    'Continuation of the maxillary nerve through the orbital floor, exiting at the infra-orbital foramen to supply the lower eyelid, side of the nose and upper lip. Infra-orbital block anaesthetises upper incisors to premolars via the ASA/MSA.',
  'Greater palatine nerve':
    'Leaves the greater palatine foramen (opposite the upper second/third molar) and runs forward to supply the palatal mucosa and gingiva back from the canine. Greater palatine block.',
  'Lesser palatine nerve': 'Supplies the soft palate and tonsil region; touching it can trigger the gag reflex. Path drawn schematically.',
  'Nasopalatine nerve':
    'Runs down the nasal septum to the incisive foramen and supplies the palatal mucosa behind the upper incisors and canines. Nasopalatine block at the incisive papilla is one of the most painful dental injections.',
  'Incisive nerve': 'Continuation of the inferior alveolar nerve beyond the mental foramen, supplying the first premolar, canine and incisors (often the second premolar too). Incisive block is given at the mental foramen. Its fibres can cross the midline to the other side’s incisors.',
  'Temporal branches of facial nerve': 'Supply the frontalis and upper orbicularis oculi. A misplaced IAN block in the parotid can paralyse them temporarily (cannot raise the eyebrow). They leave the upper border of the parotid gland and cross the zygomatic arch, where they lie superficially and are at risk in surgery of the temple and TMJ.',
  'Zygomatic branches of facial nerve': 'Supply orbicularis oculi — temporary inability to close the eye after an anaesthetic diffuses into the parotid requires eye protection. They run forward across the zygomatic bone from the parotid gland. Testing eye closure is a quick check of these branches after an injection that went too far back.',
  'Buccal branches of facial nerve': 'Supply buccinator, upper lip and nose muscles; at risk with cheek and parotid surgery. They run forward across the masseter with the parotid duct. Weakness of the buccinator lets food collect in the cheek pouch, and smiling becomes one-sided.',
  'Marginal mandibular branch of facial nerve':
    'Runs along (sometimes below) the lower border of the mandible to the lower-lip depressors — at risk in submandibular incisions, e.g. draining a submandibular abscess. That is why such incisions are placed well below the lower border of the mandible. Injury makes the lower lip on that side unable to move down and out, so the smile looks uneven.',
  'Cervical branch of facial nerve': 'Supplies the platysma. It leaves the lower end of the parotid gland and runs down behind the angle of the mandible into the neck. Injury in neck incisions weakens the platysma, which can look like a mild lower-lip weakness (a pseudo-palsy of the marginal mandibular branch).',
  'Glossopharyngeal nerve (IX)': 'Sensation and taste from the posterior third of the tongue and oropharynx; afferent limb of the gag reflex.',
  'Vagus nerve (X)': 'Motor to the soft palate (except tensor veli palatini), pharynx and larynx; efferent limb of the gag reflex.',

  // --- other additions ---
  'Parotid duct': 'Crosses the masseter and pierces the buccinator to open at the parotid papilla opposite the upper second molar.',
  'Submandibular duct': 'Runs forward in the floor of the mouth, crossed by the lingual nerve, to open at the sublingual caruncle beside the lingual frenum. Common site of salivary stones.',
  'Soft palate': 'Movable back part of the palate; the posterior limit of an upper denture lies at the vibrating line, just behind the junction of hard and soft palate.',
  'Platysma': 'Thin muscle of the neck supplied by the cervical branch of the facial nerve.',
  'Sternocleidomastoid muscle': 'Key landmark dividing the anterior and posterior triangles of the neck; deep cervical lymph nodes lie along it.',
  // --- muscles referenced by attachment areas ---
  Masseter:
    'Arises from the zygomatic arch and inserts on the lateral ramus and angle. Its attachment explains why angle fractures are displaced (or held) by muscle pull, and why infections of lower molars can spread to the masseteric (submasseteric) space and cause trismus.',
  'Lateral pterygoid muscle':
    'Arises from the lateral pterygoid plate and greater wing of the sphenoid; inserts into the condylar neck (pterygoid fovea) and TMJ disc. Pulls a fractured condyle forward and medially.',
  'Geniohyoid muscle': 'Arises from the inferior genial tubercle; elevates the hyoid and helps open the mouth.',
  'Anterior belly of digastric muscle': 'Attaches in the digastric fossa of the mandible; with the posterior belly it bounds the submandibular triangle. Depresses the mandible.',

  // --- regions & triangles (stand-ins for fascial spaces) ---
  'Submandibular triangle':
    'Bounded by the mandible and the two bellies of digastric; contains the submandibular gland, facial vessels and lymph nodes. The submandibular space lies here — infections from lower molars whose apices are below the mylohyoid line spread into it.',
  'Submental triangle':
    'Between the anterior bellies of digastric and the hyoid; contains submental nodes (drain the lower lip, chin and lower incisors). Bilateral submandibular + submental + sublingual involvement is Ludwig’s angina — an airway emergency.',
  'Carotid triangle': 'Contains the carotid bifurcation, internal jugular vein and the hypoglossal and vagus nerves; deep cervical (jugulodigastric) nodes are palpated here. It is bounded by the sternocleidomastoid, the posterior belly of the digastric and the superior belly of the omohyoid. The carotid pulse is felt here, at the level of the upper border of the thyroid cartilage.',
  'Muscular triangle': 'Lower part of the anterior triangle, containing the infrahyoid muscles over the thyroid gland and larynx.',
  'Investing layer of deep cervical fascia':
    'Outermost layer of the deep cervical fascia, lying deep to platysma and enclosing sternocleidomastoid, trapezius, the submandibular and parotid glands. Its layers define the fascial spaces through which odontogenic infections spread.',
  'Buccal region': 'Cheek region over the buccinator. A buccal-space infection (from upper molars or premolars whose root tips lie above the buccinator attachment, or lower molars whose root tips lie below it — otherwise pus points into the vestibule) causes cheek swelling.',
  'Infra-orbital region': 'Below the orbit; a canine-space infection from the upper canine causes swelling here and can obliterate the nasolabial fold.',
  'Mental region': 'Chin region; mental nerve emerges here. Infections of lower incisors can spread to the submental space.',
  'Oral region': 'Lips and surrounding area — the entrance of the mouth.',
  'Parotideomasseteric region': 'Over the parotid gland and masseter. Swelling here suggests parotitis or a masseteric-space infection.',
  'Nasal region': 'External nose.',
  'Zygomatic region': 'Over the zygomatic bone; zygomatic (cheekbone) fractures cause flattening here and may numb the infra-orbital nerve area.',
  'Orbital region': 'Around the eye; periorbital swelling can follow spread of upper canine or premolar infections (risk of cavernous sinus thrombosis).',

  'Superior pharyngeal constrictor': 'Arises partly from the pterygomandibular raphe, which it shares with buccinator — the medial landmark for the IAN block.',
};

/** Notes for bony landmarks, keyed by name without the side suffix. */
export const LANDMARK_NOTES: Record<string, string> = {
  'Mandibular foramen': 'Opening on the inner ramus where the inferior alveolar nerve and vessels enter the mandibular canal — the target of the IAN block (needle tip just above it, near the lingula). It lies roughly in the middle of the ramus from front to back, at or slightly above the level of the lower occlusal plane in adults (variable); in children it sits lower, so the needle is aimed lower too.',
  'Lingula of mandible': 'Bony tongue in front of the mandibular foramen; the sphenomandibular ligament attaches to it.',
  'Coronoid process': 'Front upward projection of the ramus where temporalis inserts. Its anterior border (coronoid notch) is palpated with the thumb during an IAN block. When the mouth opens wide it moves forward under the zygomatic arch, and on upper posterior radiographs it can appear as a triangular shadow behind the maxillary tuberosity.',
  'Condylar process — head of mandible': 'Articulates with the temporal bone at the TMJ; the lateral pterygoid inserts on its neck. Condylar neck fractures are common after a blow to the chin. Early opening is mainly rotation; wider opening adds a forward glide onto the articular eminence — you can feel it move just in front of the ear.',
  'Mandibular notch': 'Concavity between coronoid and condyle; the masseteric nerve and vessels pass through it.',
  'Angle of mandible — gonion': 'Junction of body and ramus; masseter and medial pterygoid attach here. A weak point for fractures, especially with an impacted lower third molar.',
  'Pterygoid hamulus': 'Hook at the lower end of the medial pterygoid plate, just behind and inside the maxillary tuberosity; the pterygomandibular raphe hangs from it. Palpable in the mouth; the posterior edge of an upper denture should not press on it.',
  'Retromolar triangle': 'Area behind the last lower molar. The distal relieving incision for third molar surgery runs from the back of the second molar back and outwards, towards the cheek (external oblique ridge) — never towards the tongue, because the lingual nerve lies close on the lingual side.',
  'Infra-orbital foramen': 'About 1 cm below the orbital rim in line with the pupil; site of the infra-orbital block.',
  'Greater palatine foramen': 'Usually opposite the upper second/third molar, about 1 cm from the gingival margin toward the midline — site of the greater palatine block.',
  'Incisive foramen': 'Lies under the incisive papilla behind the upper central incisors; transmits the nasopalatine nerves — site of the nasopalatine block.',
  'Maxillary tuberosity': 'Rounded back end of the maxillary alveolar process behind the last molar; PSA block landmark. Can fracture during upper molar extraction.',
  'Anterior nasal spine': 'Midline projection at the base of the nasal aperture; cephalometric landmark (ANS).',
  'Mental foramen': 'Usually below the second premolar or between the premolars; exit of the mental nerve. Avoid it with incisions and implants; incisive/mental block is given here.',
  'Mylohyoid line': 'Ridge on the inner mandible for the mylohyoid muscle. Infections of teeth whose apices lie above it spread to the sublingual space; below it, to the submandibular space.',
  'Oblique line of mandible': 'External oblique ridge running from the ramus onto the body; buccal bone is thick here. Landmark for the distal incision in lower third molar surgery. It continues up into the front border of the ramus and the coronoid process, and the buccinator attaches along it next to the molars.',
};

export function landmarkNote(name: string) {
  return LANDMARK_NOTES[name.replace(/ \((left|right)\)$/, '')];
}

// FDI → Universal (US) and Palmer notation (permanent teeth).
export function universalOf(fdi: number) {
  const q = Math.floor(fdi / 10);
  const n = fdi % 10;
  return q === 1 ? 9 - n : q === 2 ? 8 + n : q === 3 ? 25 - n : 24 + n;
}
export function palmerOf(fdi: number) {
  const q = Math.floor(fdi / 10);
  const n = fdi % 10;
  return { 1: `${n}┘`, 2: `└${n}`, 3: `┌${n}`, 4: `${n}┐` }[q] ?? String(n);
}

/**
 * Nerve supply of a permanent tooth and its gingiva (typical pattern — variations exist; needs review).
 * Names are manifest base names. `guideStep` = step of the "Which nerve supplies which tooth?" guide.
 */
export interface ToothNerves {
  tooth: string[];
  toothNote?: string;
  outer: string[];
  inner: string[];
  innerLabel: string;
  guideStep: number;
}
export function toothNerves(fdi: number): ToothNerves {
  const q = Math.floor(fdi / 10);
  const n = fdi % 10;
  if (q === 3 || q === 4) {
    return {
      // in front of the mental foramen the IAN continues as the incisive nerve (first premolar forwards)
      tooth: n <= 4 ? ['Inferior alveolar nerve', 'Incisive nerve'] : ['Inferior alveolar nerve'],
      toothNote:
        n <= 2
          ? 'Incisive nerve fibres from the other side can cross the midline, so these incisors may also have some supply from the opposite side — one reason (besides the block not reaching them) a one-sided IAN block can leave them sensitive; a labial infiltration helps.'
          : n === 5
            ? 'The mental foramen usually lies below this tooth, so it is often supplied by the incisive nerve too.'
            : undefined,
      outer: n >= 6 ? ['Buccal nerve'] : ['Mental nerve'],
      inner: ['Lingual nerve'],
      innerLabel: 'Gum, tongue side',
      guideStep: 5,
    };
  }
  if (n >= 6)
    return {
      tooth: ['Posterior superior alveolar nerve'],
      toothNote: n === 6 ? 'The mesiobuccal root is sometimes supplied by the middle superior alveolar nerve (MSA).' : undefined,
      outer: ['Posterior superior alveolar nerve'],
      inner: ['Greater palatine nerve'],
      innerLabel: 'Gum, palate side',
      guideStep: 1,
    };
  if (n >= 4)
    return {
      tooth: ['Middle superior alveolar nerve'],
      toothNote: 'The middle superior alveolar nerve (MSA) is present in only some people (reported figures vary widely); otherwise the anterior (ASA) or posterior (PSA) superior alveolar nerve supplies these teeth.',
      outer: ['Middle superior alveolar nerve'],
      inner: ['Greater palatine nerve'],
      innerLabel: 'Gum, palate side',
      guideStep: 2,
    };
  return {
    tooth: ['Anterior superior alveolar nerve'],
    toothNote: n === 3 ? 'The palatal gum around the canine is where the nasopalatine (front) and greater palatine (back) nerve areas overlap, so both may need anaesthetising.' : undefined,
    outer: ['Anterior superior alveolar nerve'],
    inner: ['Nasopalatine nerve'],
    innerLabel: 'Gum, palate side',
    guideStep: 3,
  };
}
