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
const TEETH: Record<string, ToothFacts> = {
  'upper medial incisor': { roots: '1 conical root', cusps: 'Incisal edge with mamelons when newly erupted', eruption: '7–8 years', note: 'Largest incisor; often the first tooth injured in facial trauma.' },
  'upper lateral incisor': { roots: '1 root', cusps: 'Incisal edge', eruption: '8–9 years', note: 'Most variable tooth in shape — peg-shaped or congenitally missing laterals are common anomalies.' },
  'upper canine': { roots: '1 root — the longest in the mouth', cusps: '1 cusp', eruption: '11–12 years', note: 'Cornerstone of the arch; frequently impacted palatally, second only to third molars.' },
  'upper first premolar': { roots: 'Usually 2 roots (buccal and palatal)', cusps: '2 cusps (buccal larger)', eruption: '10–11 years', note: 'Commonly extracted for orthodontic space; two canals in most cases.' },
  'upper second premolar': { roots: 'Usually 1 root', cusps: '2 cusps of similar height', eruption: '10–12 years', note: 'Roots lie close to the floor of the maxillary sinus.' },
  'upper first molar': { roots: '3 roots (mesiobuccal, distobuccal, palatal)', cusps: '4 cusps, often a cusp of Carabelli', eruption: '6–7 years', note: 'Mesiobuccal root frequently has a second canal (MB2). Roots can project into the maxillary sinus.' },
  'upper second molar': { roots: '3 roots, often closer together or fused', cusps: '4 cusps (distolingual often small)', eruption: '12–13 years', note: 'Parotid duct opens in the cheek opposite this tooth.' },
  'lower medial incisor': { roots: '1 root, flattened mesiodistally', cusps: 'Incisal edge', eruption: '6–7 years', note: 'Smallest permanent tooth; may have a second (lingual) canal.' },
  'lower lateral incisor': { roots: '1 root', cusps: 'Incisal edge', eruption: '7–8 years', note: 'Slightly larger than the central incisor.' },
  'lower canine': { roots: '1 long root (occasionally bifid)', cusps: '1 cusp', eruption: '9–10 years', note: 'Lies close to the mental region; key landmark for incisive nerve anaesthesia.' },
  'lower first premolar': { roots: '1 root', cusps: '2 cusps (lingual cusp very small)', eruption: '10–12 years', note: 'The mental foramen usually lies near the apices of the premolars.' },
  'lower second premolar': { roots: '1 root', cusps: '2 or 3 cusps', eruption: '11–12 years', note: 'Mental foramen most often lies below or just in front of this tooth.' },
  'lower first molar': { roots: '2 roots (mesial and distal)', cusps: '5 cusps', eruption: '6–7 years', note: 'First permanent tooth to erupt; mesial root usually has two canals. Commonly needs root canal treatment.' },
  'lower second molar': { roots: '2 roots, closer together', cusps: '4 cusps', eruption: '11–13 years', note: 'Distal surface is at risk from a mesioangular impacted third molar.' },
};

function toothKey(base: string) {
  return base.toLowerCase().replace(' tooth', '');
}

export function toothFacts(s: StructureEntry): ToothFacts | null {
  if (s.system !== 'teeth') return null;
  return TEETH[toothKey(s.base)] ?? null;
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
  'Palatine bone': 'Forms the back of the hard palate; the greater palatine foramen (near the upper third molar) transmits the greater palatine nerve and vessels.',
  'Inferior alveolar nerve':
    'Supplies all lower teeth on its side and, through the mental nerve, the lower lip and chin. Blocked for lower tooth anaesthesia (IANB). Close to lower third molar roots — injury causes lip/chin numbness.',
  'Lingual nerve':
    'Sensation (and taste, via chorda tympani) to the front two thirds of the tongue and lingual gingiva. Lies just under the mucosa on the lingual side of the lower third molar — at risk in third molar surgery and lingual incisions.',
  'Mental nerve': 'Exits the mental foramen, usually below the second premolar, to supply lower lip and chin. Avoid it with incisions and implants in the premolar region.',
  'Buccal nerve': 'Supplies buccal gingiva of the lower molars; not covered by the IAN block, so it needs a separate long buccal injection.',
  'Maxillary nerve': 'V2: supplies the upper teeth, palate, upper lip and cheek through its superior alveolar, palatine and infra-orbital branches.',
  'Posterior division of mandibular nerve': 'Mostly sensory branch of V3 that gives off the inferior alveolar, lingual and auriculotemporal nerves.',
  'Anterior division of mandibular nerve': 'Mostly motor branch of V3 (muscles of mastication); its only sensory branch is the buccal nerve.',
  'Trigeminal nerve (V)': 'The main sensory nerve of the face and all teeth, and motor to the muscles of mastication. Divisions: ophthalmic (V1), maxillary (V2), mandibular (V3).',
  'Facial nerve (VII)': 'Motor to the muscles of facial expression. Passes through the parotid gland — anaesthetic injected too far posteriorly in an IAN block can cause temporary facial palsy.',
  'Chorda tympani': 'Branch of the facial nerve joining the lingual nerve: taste from the front of the tongue and secretomotor supply to the submandibular and sublingual glands.',
  'Nerve to mylohyoid muscle': 'Branches from the IAN before it enters the mandibular foramen; can give accessory sensory supply to lower teeth, a cause of incomplete IAN blocks.',
  'Hypoglossal nerve (XII)': 'Motor to the tongue muscles.',
  'Superficial part of masseter': 'Powerful elevator of the mandible. Masseter hypertrophy is linked to bruxism; spasm contributes to trismus after third molar surgery.',
  'Deep part of masseter': 'Deep layer of the masseter, inserted higher on the ramus; elevates the mandible.',
  'Temporalis muscle': 'Elevates and retracts the mandible; inserts on the coronoid process. Tender in temporomandibular disorders and bruxism.',
  'Medial pterygoid muscle': 'Elevates the mandible; lies on the inner ramus. The IAN block needle passes through the pterygomandibular space just lateral to it — injection into it can cause trismus.',
  'Superior head of lateral pterygoid muscle': 'Attaches to the TMJ disc and capsule; stabilises the disc during closing.',
  'Inferior head of lateral pterygoid muscle': 'Protrudes the mandible and opens the mouth; acts on the condyle.',
  'Mylohyoid muscle': 'Forms the floor of the mouth. Its attachment (mylohyoid line) divides sublingual and submandibular spaces — important for the spread of dental infections.',
  Bucinator: 'Muscle of the cheek; keeps food between the teeth. Pierced by the parotid duct opposite the upper second molar. Its attachment influences spread of molar infections.',
  'Articular disc of temporomandibular joint': 'Fibrocartilage disc between condyle and articular eminence. Anterior disc displacement causes clicking and locking in temporomandibular disorders.',
  'Parotid gland': 'Largest salivary gland; its duct opens opposite the upper second molar. The facial nerve runs through it.',
  'Submandibular gland': 'Its duct opens beside the lingual frenum. Most salivary stones form here.',
  'Sublingual gland': 'Lies in the floor of the mouth above the mylohyoid; source of ranula.',
  Gingiva: 'Gum tissue around the teeth: attached gingiva is firmly bound to bone; marginal gingiva forms the sulcus.',
  Tongue: 'Sensation of the front two thirds via the lingual nerve; taste via chorda tympani; motor via hypoglossal nerve.',
  'Inferior alveolar artery': 'Runs with the IAN in the mandibular canal; aspiration before an IAN block avoids intravascular injection.',
  'Maxillary artery': 'Main arterial supply to the teeth and jaws (inferior and posterior superior alveolar, palatine branches).',
  'Posterior superior alveolar artery': 'Supplies upper molars and the maxillary sinus; the pterygoid venous plexus nearby can cause haematoma after a PSA block.',
  'Greater palatine artery': 'Runs forward in the palate from the greater palatine foramen — avoid it when harvesting palatal grafts.',
  'Facial artery': 'Crosses the lower border of the mandible just in front of the masseter, where its pulse can be felt.',
};
