// Topic pages for search (static pages only, built by src/seo/generate.ts): tables that dental students look up
// — muscles of mastication, tooth comparisons, pterygomandibular space, mandibular nerve.
// Written by Claude (2026-12-10) from standard dental anatomy textbooks (Wheeler's Dental Anatomy, Gray's Anatomy,
// Malamed's Handbook of Local Anesthesia — paraphrased, no text copied). ALL CLINICAL TEXT HERE NEEDS THE OWNER'S
// REVIEW: listed in docs/CONTENT.md ("Topic pages, 2026-12-10").
//
// Cell text can link to a structure page with [[Name]] or [[label|Name]] (Name = page name, e.g. a manifest base
// name or "Lower first molar"); unknown names are shown as plain text.
import type { StepDef } from './guides';
import { universalOf } from './dental';

export interface TopicTable {
  caption?: string;
  head: string[];
  rows: string[][];
}
export interface TopicSection {
  h2: string;
  paras?: string[];
  table?: TopicTable;
  list?: string[];
}
export interface Topic {
  /** URL path, with trailing slash */
  path: string;
  /** <title> without " | Odont" (≤ ~58 characters) */
  title: string;
  h1: string;
  alt: string;
  description: string;
  lead: string;
  /** picture (1200×630 from the app: /shots/topics/<slug>.jpg) and the "Open in 3D" link */
  scene: StepDef;
  sections: TopicSection[];
  /** structure pages to link at the end ("In 3D") */
  related: string[];
  /** breadcrumb parent */
  parent: { name: string; path: string };
  sources: { title: string; url: string }[];
}

const WHEELER = { title: "Nelson — Wheeler's Dental Anatomy, Physiology and Occlusion", url: 'https://www.sciencedirect.com/book/9780323638784/wheelers-dental-anatomy-physiology-and-occlusion' };
const GRAY = { title: "Gray's Anatomy — head and neck chapters", url: 'https://www.sciencedirect.com/book/9780702077050/grays-anatomy' };
const MALAMED = { title: 'Malamed — Handbook of Local Anesthesia', url: 'https://www.sciencedirect.com/book/9780323582070/handbook-of-local-anesthesia' };
const WIKI = (t: string, slug: string) => ({ title: `Wikipedia — ${t} (CC BY-SA)`, url: `https://en.wikipedia.org/wiki/${slug}` });

const MASSETER = ['Superficial part of masseter', 'Deep part of masseter'];
const LAT_PT = ['Superior head of lateral pterygoid muscle', 'Inferior head of lateral pterygoid muscle'];

// ---------------------------------------------------------------- muscles of mastication

const MASTICATION: Topic = {
  path: '/anatomy/muscles-of-mastication/',
  title: 'Muscles of Mastication: Origin, Insertion, Action, Nerve',
  h1: 'Muscles of mastication',
  alt: 'Origin, insertion, action, nerve and blood supply of the four chewing muscles — with every muscle in 3D',
  description:
    'Masseter, temporalis, medial and lateral pterygoid: origin, insertion, action, nerve and blood supply in one table, plus which muscles open, close and move the jaw. Free 3D.',
  lead: 'Four paired muscles move the mandible when we chew: the masseter, the temporalis and the medial and lateral pterygoids. All four develop from the first pharyngeal arch and are supplied by the mandibular nerve (V3), the only branch of the trigeminal nerve that carries motor fibres. Three of them close the jaw; the lateral pterygoid pulls it forward and helps open it.',
  scene: {
    title: 'Muscles of mastication',
    caption: 'Masseter and temporalis outside the ramus, the pterygoids behind it.',
    view: 'left',
    groups: [
      { label: 'Masseter', color: 'orange', bases: MASSETER },
      { label: 'Temporalis', color: 'yellow', bases: ['Temporalis muscle'] },
      { label: 'Medial pterygoid', color: 'pink', bases: ['Medial pterygoid muscle'] },
      { label: 'Lateral pterygoid', color: 'sky', bases: LAT_PT },
    ],
    context: { bones: 'ghost', teeth: 'ghost' },
  },
  sections: [
    {
      h2: 'Origin, insertion, action and nerve',
      table: {
        head: ['Muscle', 'Origin', 'Insertion', 'Main action', 'Nerve'],
        rows: [
          [
            '[[Masseter|Superficial part of masseter]] (superficial and [[deep part|Deep part of masseter]])',
            'Superficial part: zygomatic process of the maxilla and the front two thirds of the lower border of the zygomatic arch. Deep part: back third and inner surface of the zygomatic arch.',
            'Outer (lateral) surface of the ramus and the angle of the mandible, up to the coronoid process (deep part higher).',
            'Elevates the mandible (closes the jaw) — one of the two strongest closers, with the temporalis. Superficial fibres help protrusion, deep fibres help retrusion.',
            'Masseteric nerve (anterior division of V3), through the mandibular notch',
          ],
          [
            '[[Temporalis|Temporalis muscle]]',
            'Floor of the temporal fossa (below the inferior temporal line) and the deep surface of the temporal fascia.',
            'Coronoid process (tip, inner surface and front border) and the front border of the ramus down towards the last molar.',
            'Elevates the mandible; its back, almost horizontal fibres retrude it (pull it back).',
            'Deep temporal nerves (anterior division of V3)',
          ],
          [
            '[[Medial pterygoid|Medial pterygoid muscle]]',
            'Deep head: inner surface of the lateral pterygoid plate (and the pyramidal process of the palatine bone). Superficial head: maxillary tuberosity and pyramidal process.',
            'Inner (medial) surface of the ramus and angle of the mandible, below the mandibular foramen.',
            'Elevates the mandible; helps protrusion; one side alone moves the jaw to the opposite side.',
            'Nerve to medial pterygoid (from the main trunk of V3)',
          ],
          [
            '[[Lateral pterygoid|Inferior head of lateral pterygoid muscle]] ([[superior|Superior head of lateral pterygoid muscle]] and inferior head)',
            'Superior head: infratemporal surface and crest of the greater wing of the sphenoid. Inferior head: outer surface of the lateral pterygoid plate.',
            'Pterygoid fovea on the neck of the condyle; some upper fibres reach the capsule and articular disc of the temporomandibular joint.',
            'Protrudes the mandible and helps open it (pulls the condyle forward onto the articular eminence); one side alone moves the jaw to the opposite side.',
            'Nerve to lateral pterygoid (anterior division of V3)',
          ],
        ],
      },
    },
    {
      h2: 'Blood supply',
      paras: [
        'All four are supplied mainly by branches of the maxillary artery in the infratemporal fossa: the masseteric artery, the deep temporal arteries and pterygoid branches. The masseter also receives branches of the facial and transverse facial arteries, and the temporalis the middle temporal artery from the superficial temporal artery.',
      ],
    },
    {
      h2: 'Which muscles open, close and move the jaw',
      table: {
        head: ['Movement', 'Muscles'],
        rows: [
          ['Closing (elevation)', '[[Masseter|Superficial part of masseter]], [[temporalis|Temporalis muscle]], [[medial pterygoid|Medial pterygoid muscle]] — both sides'],
          ['Opening (depression)', '[[Lateral pterygoid|Inferior head of lateral pterygoid muscle]] (inferior head), helped by the suprahyoid muscles — [[digastric|Anterior belly of digastric muscle]], [[mylohyoid|Mylohyoid muscle]], [[geniohyoid|Geniohyoid muscle]] — and gravity'],
          ['Protrusion (jaw forward)', 'Lateral pterygoids (main), medial pterygoids, superficial masseter — both sides'],
          ['Retrusion (jaw back)', 'Back fibres of the temporalis, deep part of the masseter; digastric and geniohyoid help'],
          ['Side to side (e.g. to the left)', 'Lateral and medial pterygoid of the opposite (right) side pull that condyle forward; the back fibres of the temporalis on the same (left) side steady the left condyle'],
        ],
      },
    },
    {
      h2: 'Why it matters in dentistry',
      list: [
        'Trismus after an inferior alveolar nerve block: the needle passes close to (sometimes through) the medial pterygoid; bleeding or injury there can make opening painful and limited for days.',
        'Bruxism and clenching enlarge and tire the masseter and temporalis — both are easy to palpate (the masseter over the ramus, the temporalis at the temple) when the patient clenches.',
        'The lateral pterygoid is attached near the TMJ disc, so it is discussed in jaw clicking and disc displacement; its exact role there is still debated.',
        'Mouth opening is limited by these muscles in infections of the masticator spaces, for example around a lower third molar.',
      ],
    },
  ],
  related: [...MASSETER, 'Temporalis muscle', 'Medial pterygoid muscle', ...LAT_PT, 'Anterior division of mandibular nerve', 'Temporomandibular joint'],
  parent: { name: 'Muscles', path: '/anatomy/muscles/' },
  sources: [GRAY, WIKI('Muscles of mastication', 'Muscles_of_mastication'), MALAMED],
};

// ---------------------------------------------------------------- pterygomandibular space

const PTM_SPACE: Topic = {
  path: '/anatomy/pterygomandibular-space/',
  title: 'Pterygomandibular Space: Boundaries & Contents',
  h1: 'Pterygomandibular space',
  alt: 'Boundaries and contents of the space where the inferior alveolar nerve block is given — in 3D',
  description:
    'Pterygomandibular space: its boundaries (ramus, medial and lateral pterygoid, pterygomandibular raphe, parotid) and contents (inferior alveolar and lingual nerves and vessels) — the target of the IAN block.',
  lead: 'The pterygomandibular space is a narrow, fat-filled gap between the inner surface of the mandibular ramus and the medial pterygoid muscle. The inferior alveolar and lingual nerves run through it on their way to the teeth and tongue, which makes it the target of the inferior alveolar nerve block — and a route by which infection spreads.',
  scene: {
    title: 'Pterygomandibular space',
    caption: 'Between the ramus and the medial pterygoid, with the IAN and the lingual nerve.',
    view: 'inside',
    groups: [
      { label: 'Medial pterygoid', color: 'pink', bases: ['Medial pterygoid muscle'] },
      { label: 'Lateral pterygoid', color: 'sky', bases: LAT_PT },
      { label: 'Inferior alveolar nerve', color: 'yellow', bases: ['Inferior alveolar nerve'] },
      { label: 'Lingual nerve', color: 'green', bases: ['Lingual nerve'] },
      { label: 'Pterygomandibular raphe', color: 'orange', bases: ['Pterygomandibular raphe'] },
    ],
    context: { bones: 'ghost', teeth: 'ghost' },
  },
  sections: [
    {
      h2: 'Boundaries',
      table: {
        head: ['Side', 'Boundary'],
        rows: [
          ['Lateral (outside)', 'Inner (medial) surface of the [[ramus of the mandible|Mandible]]'],
          ['Medial (inside)', '[[Medial pterygoid muscle]]'],
          ['Roof (above)', '[[Lateral pterygoid muscle|Inferior head of lateral pterygoid muscle]]'],
          ['Front', '[[Pterygomandibular raphe]], where the buccinator and the superior pharyngeal constrictor meet'],
          ['Back', 'Deep part of the [[parotid gland|Parotid gland]], wrapping round the back of the ramus'],
          ['Floor (below)', 'Where the medial pterygoid inserts on the inner surface of the angle of the mandible'],
        ],
      },
    },
    {
      h2: 'Contents',
      list: [
        '[[Inferior alveolar nerve]], artery and vein — entering the [[mandibular foramen|Mandibular foramen]] behind the [[lingula|Lingula of mandible]]',
        '[[Lingual nerve]] — in front of and slightly inside the inferior alveolar nerve, already carrying fibres of the [[chorda tympani|Chorda tympani]], which joined it higher up under the lateral pterygoid',
        '[[Nerve to mylohyoid|Nerve to mylohyoid muscle]] — leaves the inferior alveolar nerve just before the foramen',
        'Sphenomandibular ligament — from the spine of the sphenoid to the lingula',
        'Loose fat and connective tissue',
      ],
    },
    {
      h2: 'Why it matters in dentistry',
      list: [
        'Inferior alveolar nerve block: the needle enters through the mucosa just lateral to the pterygomandibular raphe, at about the level of the coronoid notch, and the solution is deposited in this space near the mandibular foramen. The lingual nerve lies in the same space, so it usually goes numb too.',
        'If the needle goes too far back it can reach the parotid gland and the facial nerve inside it — a temporary facial palsy.',
        'A needle that injures the medial pterygoid or a vessel here can cause trismus or a haematoma.',
        'Infection from lower molars (especially third molars) can spread into this space and onwards to the lateral pharyngeal space; it limits mouth opening.',
      ],
    },
  ],
  related: ['Medial pterygoid muscle', 'Inferior head of lateral pterygoid muscle', 'Inferior alveolar nerve', 'Lingual nerve', 'Pterygomandibular raphe', 'Mandibular foramen', 'Lingula of mandible', 'Mandible'],
  parent: { name: 'Anatomy', path: '/anatomy/' },
  sources: [MALAMED, GRAY, WIKI('Pterygomandibular space', 'Pterygomandibular_space')],
};

// ---------------------------------------------------------------- mandibular nerve

const V3: Topic = {
  path: '/anatomy/mandibular-nerve/',
  title: 'Mandibular Nerve (V3): Branches & Dental Supply',
  h1: 'Mandibular nerve (V3)',
  alt: 'The third division of the trigeminal nerve: its branches, what they supply and how they are anaesthetised',
  description:
    'Mandibular nerve (V3) branches in a table: inferior alveolar, lingual, buccal, auriculotemporal and the motor nerves to the chewing muscles — what each supplies and which block numbs it.',
  lead: 'The mandibular nerve is the third and largest division of the trigeminal nerve (V3), and the only one with motor fibres. It leaves the skull through the foramen ovale into the infratemporal fossa, gives two small branches from its short trunk, then splits into a mostly motor anterior division and a mostly sensory posterior division. It supplies all the lower teeth, their gums, the front of the tongue, the lower lip and chin, and the muscles of mastication.',
  scene: {
    title: 'Mandibular nerve',
    caption: 'Anterior division (mainly motor) and posterior division (mainly sensory).',
    view: 'inside',
    groups: [
      { label: 'Anterior division', color: 'orange', bases: ['Anterior division of mandibular nerve', 'Buccal nerve'] },
      { label: 'Posterior division', color: 'yellow', bases: ['Posterior division of mandibular nerve', 'Inferior alveolar nerve', 'Mental nerve', 'Incisive nerve', 'Nerve to mylohyoid muscle'] },
      { label: 'Lingual nerve', color: 'green', bases: ['Lingual nerve'] },
    ],
    context: { bones: 'ghost', teeth: 'ghost' },
  },
  sections: [
    {
      h2: 'Branches of the mandibular nerve',
      table: {
        head: ['Branch', 'From', 'Supplies'],
        rows: [
          ['Meningeal branch (nervus spinosus)', 'Main trunk', 'Dura of the middle cranial fossa'],
          ['Nerve to medial pterygoid', 'Main trunk', '[[Medial pterygoid muscle]]; also tensor veli palatini and tensor tympani'],
          ['Masseteric nerve', '[[Anterior division|Anterior division of mandibular nerve]]', '[[Masseter|Superficial part of masseter]] (and the TMJ)'],
          ['Deep temporal nerves', 'Anterior division', '[[Temporalis muscle]]'],
          ['Nerve to lateral pterygoid', 'Anterior division', '[[Lateral pterygoid|Inferior head of lateral pterygoid muscle]]'],
          ['[[Buccal nerve]] (long buccal)', 'Anterior division — its only sensory branch', 'Skin and mucosa of the cheek; cheek-side gum of the lower molars'],
          ['Auriculotemporal nerve', '[[Posterior division|Posterior division of mandibular nerve]]', 'Skin in front of the ear and temple, the TMJ; carries secretory fibres to the parotid gland'],
          ['[[Lingual nerve]]', 'Posterior division', 'Front two thirds of the tongue (touch; taste via the chorda tympani), floor of the mouth, tongue-side gum of all lower teeth'],
          ['[[Inferior alveolar nerve]]', 'Posterior division', 'All lower teeth on its side, through the mandibular canal'],
          ['[[Nerve to mylohyoid|Nerve to mylohyoid muscle]]', 'Inferior alveolar nerve, before the mandibular foramen', '[[Mylohyoid muscle]] and [[anterior belly of digastric|Anterior belly of digastric muscle]]'],
          ['[[Mental nerve]]', 'Inferior alveolar nerve, at the mental foramen', 'Lower lip, chin, cheek-side gum of the lower incisors, canine and premolars'],
          ['[[Incisive nerve]]', 'Inferior alveolar nerve, beyond the mental foramen', 'First premolar, canine and incisors (the second premolar varies with where the mental foramen lies)'],
        ],
      },
    },
    {
      h2: 'Which injection numbs which branch',
      table: {
        head: ['Injection', 'Branches it reaches', 'Numb area'],
        rows: [
          ['Inferior alveolar nerve block', 'Inferior alveolar (with mental and incisive) and, usually, lingual', 'Lower teeth to the midline, lip and chin, tongue-side gum, front of the tongue — on one side'],
          ['Buccal (long buccal) nerve block', 'Buccal nerve', 'Cheek-side gum of the lower molars — needed in addition to the IAN block for extractions there'],
          ['Mental / incisive nerve block', 'Mental (and incisive, if the solution reaches the canal)', 'Lip, chin, cheek-side gum of the front teeth; with incisive spread, the premolars reliably, the canine and incisors less predictably'],
          ['Gow-Gates and Vazirani-Akinosi blocks', 'The posterior division higher up (often the buccal nerve too)', 'Similar to the IAN block; Vazirani-Akinosi is a closed-mouth technique for patients who cannot open wide'],
        ],
      },
    },
  ],
  related: ['Trigeminal nerve (V)', 'Anterior division of mandibular nerve', 'Posterior division of mandibular nerve', 'Inferior alveolar nerve', 'Lingual nerve', 'Buccal nerve', 'Mental nerve', 'Incisive nerve', 'Nerve to mylohyoid muscle'],
  parent: { name: 'Nerves', path: '/anatomy/nerves/' },
  sources: [GRAY, MALAMED, WIKI('Mandibular nerve', 'Mandibular_nerve')],
};

// ---------------------------------------------------------------- tooth comparisons

interface Comparison {
  slug: string;
  a: { name: string; page: string; fdi: number };
  b: { name: string; page: string; fdi: number };
  /** search title (≤ ~58) */
  title: string;
  lead: string;
  /** [trait, a, b] */
  rows: [string, string, string][];
  /** the quickest way to tell them apart */
  tip: string;
}

export const COMPARISONS: Comparison[] = [
  {
    slug: 'maxillary-first-vs-second-premolar',
    a: { name: 'Maxillary first premolar', page: 'Upper first premolar', fdi: 14 },
    b: { name: 'Maxillary second premolar', page: 'Upper second premolar', fdi: 15 },
    title: 'Maxillary First vs Second Premolar: Differences',
    lead: 'The two upper premolars look alike — two cusps, one buccal and one palatal — but differ in cusp height, outline, the mesial surface and, above all, their roots.',
    rows: [
      ['Cusps', 'Buccal cusp clearly longer (about 1 mm) than the palatal cusp', 'Buccal and palatal cusps of almost equal height'],
      ['Occlusal outline', 'More angular, roughly hexagonal; tapers towards the palatal side', 'More rounded and oval, little taper'],
      ['Central groove', 'Long, well defined, few supplementary grooves', 'Short, often with many supplementary grooves (a wrinkled look)'],
      ['Mesial surface', 'A distinct depression (mesial concavity) on the crown running onto the root, and a groove crossing the mesial marginal ridge', 'No marked mesial concavity'],
      ['Roots', 'Usually 2 roots (buccal and palatal), split in the apical third or half', 'Usually 1 root'],
      ['Root canals', 'Usually 2', '1 or 2 — two canals are common (roughly a quarter to a half of teeth), so always look for a second'],
      ['Eruption', '10–11 years', '10–12 years'],
    ],
    tip: 'Look at the roots and the mesial surface: two roots and a mesial concavity mean a first premolar.',
  },
  {
    slug: 'mandibular-first-vs-second-premolar',
    a: { name: 'Mandibular first premolar', page: 'Lower first premolar', fdi: 34 },
    b: { name: 'Mandibular second premolar', page: 'Lower second premolar', fdi: 35 },
    title: 'Mandibular First vs Second Premolar: Differences',
    lead: 'The lower first premolar is a small, canine-like tooth with a tiny lingual cusp; the second premolar is larger and more molar-like, often with three cusps.',
    rows: [
      ['Cusps', '2 — a large buccal cusp and a very small, non-functional lingual cusp', '2 or 3 — the three-cusp form (one buccal, two lingual) is the most common'],
      ['Crown seen from the side', 'Tilted strongly towards the tongue; resembles a canine', 'Less tilt; lingual cusp(s) well developed'],
      ['Occlusal surface', 'Diamond-shaped outline; a transverse ridge separates small mesial and distal pits; often a mesiolingual groove', 'Square (three-cusp, Y-shaped grooves) or round (two-cusp, H- or U-shaped groove)'],
      ['Roots', '1 root', '1 root, usually a little larger'],
      ['Root canals', '1, sometimes 2', 'Usually 1'],
      ['Eruption', '10–12 years', '11–12 years'],
      ['Nearby', 'Mental foramen often near its apex', 'Mental foramen most often below or just in front of it'],
    ],
    tip: 'Look at the lingual cusp: a tiny, non-functional one and a crown tilted towards the tongue → first premolar; a well-developed lingual cusp, or two lingual cusps → second premolar.',
  },
  {
    slug: 'maxillary-vs-mandibular-first-molar',
    a: { name: 'Maxillary first molar', page: 'Upper first molar', fdi: 26 },
    b: { name: 'Mandibular first molar', page: 'Lower first molar', fdi: 36 },
    title: 'Maxillary vs Mandibular First Molar: Differences',
    lead: 'Both first molars erupt at about 6 years and are key teeth of the occlusion, but the upper one has three roots and four cusps, the lower one two roots and five cusps.',
    rows: [
      ['Cusps', '4 main cusps (2 buccal, 2 palatal), often a 5th cusp of Carabelli on the mesiopalatal cusp', '5 cusps — 3 buccal (mesiobuccal, distobuccal, distal) and 2 lingual'],
      ['Occlusal outline', 'Rhomboid; wider buccopalatally than mesiodistally', 'Pentagonal / rectangular; longer mesiodistally than buccolingually'],
      ['Ridges and grooves', 'Oblique ridge from the mesiopalatal to the distobuccal cusp', 'No oblique ridge; Y-shaped groove pattern with two buccal grooves'],
      ['Roots', '3 — mesiobuccal, distobuccal and palatal (the longest)', '2 — mesial and distal, well separated'],
      ['Root canals', 'Usually 3–4: the mesiobuccal root often has a second canal (MB2)', 'Usually 3 (2 in the mesial root, 1 distal), sometimes 4'],
      ['Nerve supply', 'Posterior superior alveolar nerve (mesiobuccal root sometimes the middle superior alveolar)', 'Inferior alveolar nerve'],
      ['Nearby', 'Roots close to the floor of the maxillary sinus', 'Mandibular canal below the roots'],
    ],
    tip: 'Three roots with a palatal root → upper; two roots and five cusps → lower.',
  },
  {
    slug: 'maxillary-central-vs-lateral-incisor',
    a: { name: 'Maxillary central incisor', page: 'Upper central incisor', fdi: 11 },
    b: { name: 'Maxillary lateral incisor', page: 'Upper lateral incisor', fdi: 12 },
    title: 'Maxillary Central vs Lateral Incisor: Differences',
    lead: 'The upper central incisor is the widest incisor; the lateral is smaller, more rounded and much more variable in shape.',
    rows: [
      ['Size', 'Largest incisor; crown wide mesiodistally', 'Smaller in every crown dimension'],
      ['Incisal corners', 'Mesioincisal angle almost a right angle; distoincisal slightly rounded', 'Both angles more rounded, the distoincisal markedly so'],
      ['Palatal surface', 'Shallower fossa, smooth cingulum', 'Deeper fossa; a palatal pit or a palatogingival groove is more common'],
      ['Root', '1 conical root', '1 root, relatively longer for its crown, often curving distally at the tip'],
      ['Variations', 'Rarely missing', 'The tooth most often peg-shaped; after third molars and lower second premolars, the most often congenitally missing'],
      ['Eruption', '7–8 years', '8–9 years'],
    ],
    tip: 'Square mesial corner and a wide crown → central; rounded corners and a narrow crown → lateral.',
  },
  {
    slug: 'mandibular-central-vs-lateral-incisor',
    a: { name: 'Mandibular central incisor', page: 'Lower central incisor', fdi: 31 },
    b: { name: 'Mandibular lateral incisor', page: 'Lower lateral incisor', fdi: 32 },
    title: 'Mandibular Central vs Lateral Incisor: Differences',
    lead: 'The lower incisors are the smallest teeth in the mouth and very alike; the central is symmetrical, the lateral slightly larger and twisted along the arch.',
    rows: [
      ['Size', 'The smallest permanent tooth', 'Slightly larger in all dimensions'],
      ['Symmetry', 'Crown almost symmetrical; mesial and distal incisal angles alike', 'Crown asymmetrical: distal side more rounded, distal contact lower'],
      ['Incisal edge', 'Straight, at right angles to the labiolingual axis', 'Twisted slightly distolingually, following the curve of the arch'],
      ['Root', '1 root, flattened mesiodistally', '1 root, flattened, a little longer'],
      ['Root canals', 'Often 1; a second (lingual) canal in a fair share', 'Often 1; a second (lingual) canal in a fair share'],
      ['Eruption', '6–7 years (among the first permanent teeth)', '7–8 years'],
    ],
    tip: 'A perfectly symmetrical small crown → central; a rounded distal corner and a twisted edge → lateral.',
  },
  {
    slug: 'maxillary-vs-mandibular-canine',
    a: { name: 'Maxillary canine', page: 'Upper canine', fdi: 23 },
    b: { name: 'Mandibular canine', page: 'Lower canine', fdi: 33 },
    title: 'Maxillary vs Mandibular Canine: Differences',
    lead: 'Both canines have one cusp and a long root, but the upper canine is bulkier with a sharper cusp, a stronger palatal ridge and the longest root of all teeth.',
    rows: [
      ['Crown', 'Wider mesiodistally; strong labial ridge', 'Narrower, looks longer; mesial outline almost straight in line with the root'],
      ['Cusp', 'Sharp, well-developed cusp tip', 'Less pointed cusp'],
      ['Lingual / palatal surface', 'Prominent lingual ridge and cingulum', 'Smoother; cingulum and ridge less marked'],
      ['Root', 'The longest root in the mouth', 'Long, but shorter; occasionally split into labial and lingual roots'],
      ['Eruption', '11–12 years', '9–10 years'],
      ['Clinical', 'Often impacted on the palatal side', 'Supplied by the incisive nerve'],
    ],
    tip: 'A broad crown with a sharp cusp and a strong palatal ridge → upper canine.',
  },
  {
    slug: 'mandibular-first-vs-second-molar',
    a: { name: 'Mandibular first molar', page: 'Lower first molar', fdi: 36 },
    b: { name: 'Mandibular second molar', page: 'Lower second molar', fdi: 37 },
    title: 'Mandibular First vs Second Molar: Differences',
    lead: 'The lower first molar has five cusps and widely spread roots; the second is smaller, with four cusps, a cross-shaped groove pattern and roots closer together.',
    rows: [
      ['Cusps', '5 (3 buccal, 2 lingual)', '4 (2 buccal, 2 lingual)'],
      ['Groove pattern', 'Y-shaped, with two buccal grooves', 'Cross-shaped (+), with one buccal groove'],
      ['Size', 'Larger, longer mesiodistally', 'Smaller'],
      ['Roots', '2, well separated; the mesial root curves distally', '2, closer together and more parallel; sometimes fused'],
      ['Root canals', 'Usually 3', 'Usually 3; fused roots can carry a C-shaped canal'],
      ['Eruption', '6–7 years', '11–13 years'],
    ],
    tip: 'Count the buccal cusps: three → first molar; two → second molar.',
  },
  {
    slug: 'maxillary-first-vs-second-molar',
    a: { name: 'Maxillary first molar', page: 'Upper first molar', fdi: 16 },
    b: { name: 'Maxillary second molar', page: 'Upper second molar', fdi: 17 },
    title: 'Maxillary First vs Second Molar: Differences',
    lead: 'The upper second molar is a smaller version of the first, with a reduced distopalatal cusp, no cusp of Carabelli as a rule, and roots closer together.',
    rows: [
      ['Cusps', '4 large cusps, often a cusp of Carabelli', '4 cusps, the distopalatal small or missing (heart-shaped three-cusp form); Carabelli rare'],
      ['Oblique ridge', 'Prominent', 'Smaller, sometimes crossed by a groove'],
      ['Occlusal outline', 'Rhomboid, close to square', 'More rhomboid or heart-shaped'],
      ['Roots', '3, well spread', '3, closer together, inclined distally; often partly fused'],
      ['Root canals', 'Usually 3–4 (MB2 common)', 'Usually 3; MB2 less common'],
      ['Eruption', '6–7 years', '12–13 years'],
      ['Nearby', 'Roots close to the maxillary sinus', 'The parotid duct opens in the cheek opposite this tooth'],
    ],
    tip: 'A small or missing distopalatal cusp and close-set roots → second molar.',
  },
];

function comparisonTopic(c: Comparison): Topic {
  return {
    path: `/teeth/compare/${c.slug}/`,
    title: c.title,
    h1: `${c.a.name} vs ${c.b.name.replace(/^(Maxillary|Mandibular) /, (m) => (c.a.name.startsWith(m.trim()) ? '' : m.toLowerCase()))}`,
    alt: `How to tell them apart: cusps, roots, canals and eruption, side by side — with both teeth in 3D (FDI ${c.a.fdi} and ${c.b.fdi})`,
    description: `${c.a.name} vs ${c.b.name}: cusps, outline, roots, canals and eruption compared in one table. ${c.tip}`.slice(0, 158).replace(/\s+\S*$/, (m) => (m.length > 15 ? '' : m)),
    lead: c.lead,
    scene: {
      title: c.title,
      caption: `${c.a.name} (blue) and ${c.b.name.charAt(0).toLowerCase() + c.b.name.slice(1)} (orange).`,
      look: Math.floor(c.a.fdi / 10) === Math.floor(c.b.fdi / 10) ? `buccal+occlusal@${c.a.fdi}` : `buccal@${c.a.fdi}`,
      radius: Math.floor(c.a.fdi / 10) === Math.floor(c.b.fdi / 10) ? 1.6 : 2.4,
      groups: [
        { label: `${c.a.fdi}`, color: 'sky', fdi: [c.a.fdi] },
        { label: `${c.b.fdi}`, color: 'orange', fdi: [c.b.fdi] },
      ],
      context: { bones: 'ghost', teeth: 'ghost' },
    },
    sections: [
      {
        h2: 'Side by side',
        table: {
          head: ['', `[[${c.a.name}|${c.a.page}]]`, `[[${c.b.name}|${c.b.page}]]`],
          rows: [['FDI · Universal', `${c.a.fdi} · #${universalOf(c.a.fdi)}`, `${c.b.fdi} · #${universalOf(c.b.fdi)}`], ...c.rows.map((r) => [...r])],
        },
      },
      { h2: 'Quickest way to tell them apart', paras: [c.tip] },
    ],
    related: [c.a.page, c.b.page],
    parent: { name: 'Teeth', path: '/teeth/' },
    sources: [WHEELER],
  };
}

export const TOPICS: Topic[] = [MASTICATION, PTM_SPACE, V3, ...COMPARISONS.map(comparisonTopic)];
