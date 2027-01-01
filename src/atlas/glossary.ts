// The underlined words in the step texts: what a word means, how to recognise the thing, and where it is in the 3D view.
// Written for Odont — clinical wording is on the review list in docs/CONTENT.md. Checked by `npm run glossary`
// (every structure exists, every word is used somewhere, where each word is underlined).

/** Where a word points in the 3D view. Several may be given: all that are in the picture light up. */
export interface Show {
  /** structures of the model by name (the side of the procedure; the left otherwise) */
  bases?: string[];
  /** landmarks by id (without _left/_right) */
  marks?: string[];
  /** a point on the bone (model coordinates), where no landmark exists */
  at?: [number, number, number];
  /** that point moves with the lower jaw */
  jaw?: boolean;
  /** things a procedure draws itself (userData.seen in SurgeryLayer.tsx); only while they are in the picture */
  parts?: string[];
  /** places a procedure's kit knows */
  kit?: 'sinus' | 'ridge' | 'apex' | 'window' | 'flap';
  /** a tooth by FDI number */
  fdi?: number;
  /** a direction at the operated tooth, drawn as an arrow (src/anatomy/frame.ts) */
  dir?: string;
}
export interface Term {
  id: string;
  name: string;
  /** the words it is known by; the longest match wins */
  re: RegExp;
  /** what it is, one or two sentences */
  what: string;
  /** how to recognise it */
  look?: string;
  show?: Show;
  /** only in these guides (a word with another meaning elsewhere) */
  only?: RegExp;
  /** a thing of the body that the 3D model does not have (the box says so) */
  missing?: boolean;
  /** picture of an instrument (src/surgery/instruments.ts) */
  pic?: string;
}

const SINUS_OPS = /sinus-lift|caldwell/;

export const TERMS: Term[] = [
  // ---- bone and sinus
  { id: 'sinus', name: 'Maxillary sinus', re: /\bmaxillary sinus\b|\bsinus(?! (?:infection|lift|elevator|disease|tract))\b/, what: 'The air-filled hollow in the upper jaw, above the back teeth. It drains into the nose through an opening high on its inner wall.', look: 'On an X-ray a dark space above the roots of the upper back teeth, with a thin white line as its floor.', show: { kit: 'sinus' } },
  { id: 'lining', name: 'Sinus lining', re: /\b(?:sinus )?lining\b/, only: SINUS_OPS, what: 'The thin moist membrane that covers the inside of the sinus (Schneiderian membrane).', look: 'Through a window in the bone it shimmers bluish and, unhurt, moves with the breath.', show: { parts: ['lining'], kit: 'sinus' } },
  { id: 'septa', missing: true, name: 'Septa', re: /\bsepta\b/, what: 'Thin walls of bone that stand up from the floor of the sinus and divide it in part. The lining tears easily over their edges.', look: 'On a CT, a thin white ridge that rises from the floor.' },
  { id: 'cheek-wall', name: 'Cheek wall of the sinus', re: /\bcheek wall\b/, what: 'The thin outer wall of the sinus, on the cheek side. In a sinus lift the window is cut here.', look: 'A smooth, slightly curved plate of bone above the back teeth.', show: { kit: 'window' } },
  { id: 'sinus-floor', name: 'Floor of the sinus', re: /\bsinus floor\b/, what: 'The lowest part of the sinus. The roots of the back teeth can reach close to it or stand up into it.', look: 'On an X-ray the thin white line above the roots.', show: { kit: 'sinus' } },
  { id: 'canine-fossa', name: 'Canine fossa', re: /\bcanine fossa\b/, what: 'A shallow hollow on the front of the upper jaw, beside the long root of the canine. The bone is thin here.', look: 'You can feel the dip high above the premolars, through the lip.', show: { kit: 'window' }, only: /caldwell/ },
  { id: 'ridge', name: 'Ridge', re: /(?<!marginal )\b(?:alveolar )?ridge\b/, what: 'The edge of the jaw that carries the teeth. Where teeth are missing it is covered by gum and shrinks, fastest in the first months.', look: 'A rounded crest in the gap between the neighbours.', show: { kit: 'ridge' } },
  { id: 'mandible', name: 'Mandible', re: /\bmandible\b/, what: 'The lower jaw: the only skull bone that moves freely.', show: { bases: ['Mandible'] } },
  { id: 'maxilla', name: 'Maxilla', re: /\bmaxilla\b/, what: 'The upper jaw. It carries the upper teeth and holds the maxillary sinus.', show: { bases: ['Maxilla'] } },
  { id: 'ramus', name: 'Ramus', re: /\bramus\b/, what: 'The flat part of the lower jaw that rises behind the last molar up to the joint.', show: { at: [3.77, 0.39, -1.99], jaw: true } },
  { id: 'tuberosity', name: 'Maxillary tuberosity', re: /\b(?:maxillary )?tuberosity\b/, what: 'The rounded back end of the upper jaw, behind the last molar.', show: { marks: ['lm_maxillary_tuberosity'] } },
  { id: 'mandibular-canal', name: 'Mandibular canal', re: /\bmandibular canal\b|\bcanal of the nerve\b/, what: 'The tunnel in the lower jaw in which the inferior alveolar nerve and its vessels run.', look: 'On an X-ray a dark band between two fine white lines, below the roots. In 3D the nerve inside it lights up.', show: { bases: ['Inferior alveolar nerve'] } },
  { id: 'mandibular-foramen', name: 'Mandibular foramen', re: /\bmandibular foramen\b/, what: 'The opening on the inner side of the ramus where the inferior alveolar nerve enters the jaw. The nerve block is given just above it.', show: { marks: ['lm_mandibular_foramen'] } },
  { id: 'mental-foramen', name: 'Mental foramen', re: /\bmental foramen\b/, what: 'The opening on the cheek side of the lower jaw where the mental nerve comes out.', look: 'On an X-ray a small round shadow near the tips of the lower premolars. It can be mistaken for inflammation. In 3D the nerve that comes out of it lights up.', show: { bases: ['Mental nerve'] } },
  { id: 'infraorbital-foramen', name: 'Infra-orbital foramen', re: /\binfra-orbital foramen\b/, what: 'The opening a little below the rim of the eye socket where the infra-orbital nerve comes out.', show: { marks: ['lm_infra_orbital_foramen'] } },
  { id: 'coronoid-notch', name: 'Coronoid notch', re: /\bcoronoid notch\b/, what: 'The hollow in the front edge of the ramus. The thumb rests here during the inferior alveolar nerve block.' },
  { id: 'condyle', name: 'Condyle', re: /\bcondyles?\b/, what: 'The rounded head of the lower jaw. It turns and glides in the jaw joint.', show: { marks: ['lm_condylar_process_head_of_mandible'] } },
  { id: 'eminence', name: 'Articular eminence', re: /\b(?:articular )?eminence\b/, what: 'The bump of the temporal bone in front of the joint socket. The condyle glides down it when the mouth opens wide.', show: { at: [4.5, 4.2, -2.55] } },
  { id: 'disc', name: 'Articular disc', re: /\bdisc\b/, what: 'A firm, slightly bendable plate between the condyle and the skull. It travels along when the mouth opens.', show: { bases: ['Articular disc of temporomandibular joint'] } },
  { id: 'temporal-bone', name: 'Temporal bone', re: /\btemporal bone\b/, what: 'The skull bone around the ear. It carries the socket of the jaw joint.', show: { bases: ['Temporal bone'] } },

  // ---- teeth
  { id: 'socket', name: 'Socket', re: /\bsockets?\b/, what: 'The hollow in the jaw in which a root sits (alveolus). After an extraction it fills with blood, then with new bone.', look: 'Its wall is a thin white line around the root on an X-ray.', show: { parts: ['socket'] } },
  { id: 'apex', name: 'Root tip (apex)', re: /\b(?:root tips?|apex|apices)\b/, what: 'The end of the root. Nerve and vessels enter the tooth here.', look: 'A complete tip is smooth and rounded. A flat, sharp end means that a piece has broken off.', show: { kit: 'apex', parts: ['fragment'] } },
  { id: 'fork', name: 'Fork of the roots (furcation)', re: /\bfurcation\b|\bfork of the roots\b/, what: 'The place where the trunk of a back tooth divides into its roots.', look: 'On an X-ray of a lower molar, the arch between the two roots.' },
  { id: 'ligament', missing: true, name: 'Periodontal ligament', re: /\b(?:periodontal )?ligament\b/, only: /extraction|sectioned|apico|implant/, what: 'The thin layer of fibres that hangs the root in its socket and lets the tooth give a little.', look: 'On an X-ray a fine dark line round the root.' },
  { id: 'enamel', name: 'Enamel', re: /\benamel\b/, what: 'The hard white outer layer of the crown, the hardest tissue of the body. It has no nerve and cannot grow back.', look: 'The whitest layer of a tooth on an X-ray.' },
  { id: 'dentin', name: 'Dentin', re: /\bdentin(?: tubules)?\b/, what: 'The yellowish tissue under the enamel that makes up most of the tooth. Fine tubes (tubules) run through it towards the pulp, so it can hurt.' },
  { id: 'pulp', name: 'Pulp', re: /\bpulp(?! chamber)\b/, what: 'The soft inside of the tooth, with nerves and blood vessels.', look: 'On an X-ray the dark space in the middle of the tooth.', show: { parts: ['pulp'] } },
  { id: 'chamber', name: 'Pulp chamber', re: /\bpulp chamber\b/, what: 'The wide part of the pulp space, inside the crown. The root canals start from its floor.', show: { parts: ['access', 'pulp'] } },
  { id: 'orifices', name: 'Canal openings (orifices)', re: /\bcanal openings(?: \(orifices\))?|\borifices\b/, what: 'The places on the floor of the pulp chamber where the root canals begin.', look: 'Small dark points at the ends of darker lines in the floor.', show: { parts: ['access'] } },
  { id: 'fissures', name: 'Fissures', re: /\bfissures?\b(?! bur)/, what: 'The narrow grooves in the biting surface of back teeth. Brushes do not reach their bottom, so decay often starts there.' },
  { id: 'cusps', name: 'Cusps', re: /\bcusps?\b/, what: 'The raised points on the biting surface of a tooth.' },
  { id: 'marginal-ridge', name: 'Marginal ridges', re: /\bmarginal ridges?\b/, what: 'The raised edges at the front and back of the biting surface. They hold the tooth together: without them it breaks more easily.' },
  { id: 'caries', name: 'Caries (decay)', re: /\bcaries\b/, what: 'Tooth decay: acids made by bacteria dissolve enamel and dentin.', look: 'Chalky white at first, later brown and soft. On an X-ray a dark spot.' },
  { id: 'lesion', name: 'Inflamed tissue at the root tip', re: /\binflamed tissue\b|\blesion at the root tips?\b/, what: 'The body’s answer to bacteria that leak out of the root canal: bone is replaced by soft tissue.', look: 'On an X-ray a dark, rounded area around the root tip.', show: { parts: ['lesion'] } },

  // ---- gum
  { id: 'periosteum', missing: true, name: 'Periosteum', re: /\bperiosteum\b/, what: 'The thin, tough skin of the bone. It feeds the bone and is lifted together with the gum.', look: 'A whitish sheet on the underside of a raised flap.' },
  { id: 'mucosa', name: 'Mucosa', re: /\bmucosa\b/, what: 'The moist lining of the mouth.' },
  { id: 'attached-gum', name: 'Attached (firm) gum', re: /\b(?:firm, )?attached gum\b|\bfirm (?:\(keratinised\) )?gum\b/, what: 'The firm, pale pink gum that is fixed to the bone. It holds stitches well and does not move with the cheek.', look: 'Below it (above it in the upper jaw) the gum is darker, shiny and movable.' },
  { id: 'vestibule', name: 'Vestibule', re: /\bvestibule\b/, what: 'The space between the teeth and the cheek or lip. Many injections are given at its deepest line.' },
  { id: 'papilla', name: 'Papillae', re: /\bpapillae?\b/, what: 'The points of gum between two teeth.' },
  { id: 'gum-pocket', name: 'Gum pocket (sulcus)', re: /\bgum pockets?(?: \(sulcus\))?/, what: 'The narrow gap between tooth and gum. In healthy gums (then called sulcus) it is up to about 3 mm deep; a deeper one is a sign of gum disease.' },
  { id: 'flap', name: 'Flap', re: /\b(?:envelope |triangular |trapezoid |sulcular )?flap\b/, what: 'Gum (with the periosteum) that is cut on some sides, lifted off the bone and later laid back. It keeps its blood supply through the side that is not cut.', look: 'Lit up: the part of the gum that is lifted in this operation.', show: { kit: 'flap' } },
  { id: 'release', name: 'Releasing cut', re: /\b(?:releasing|relieving) cuts?\b|\b(?:short |vertical )?releases?\b(?= (?:at|down|up|on|upwards|short))/, what: 'A short cut from the end of the main cut towards the fold between gum and cheek, so that the flap can be opened further without tearing.', show: { parts: ['incision'] } },
  { id: 'clot', name: 'Blood clot', re: /\b(?:blood )?clot\b/, what: 'The plug of blood that fills the wound. It protects the bone and healing starts from it, so it must not be rinsed or sucked out.', look: 'Dark red and jelly-like.', show: { parts: ['socket'] } },

  // ---- nerves
  { id: 'ian', name: 'Inferior alveolar nerve', re: /\binferior alveolar nerve(?! block)\b|\bIAN(?! block)\b/, what: 'The nerve of the lower teeth. It runs through the lower jaw and ends at the lower lip and chin.', show: { bases: ['Inferior alveolar nerve'] } },
  { id: 'ianb', name: 'Inferior alveolar nerve block', re: /\binferior alveolar nerve block\b|\bIAN block\b/, what: 'An injection on the inner side of the ramus, where the nerve enters the jaw. It numbs the lower teeth of that side, the lower lip and the chin, and usually the lingual nerve too. The cheek-side gum of the molars is not included.', show: { bases: ['Inferior alveolar nerve'], marks: ['lm_mandibular_foramen'] } },
  { id: 'lingual', name: 'Lingual nerve', re: /\blingual nerve\b/, what: 'It gives feeling to the front two thirds of the tongue and the gum on the tongue side. It runs close to the lower wisdom tooth.', show: { bases: ['Lingual nerve'] } },
  { id: 'mental-nerve', name: 'Mental nerve', re: /\bmental nerve(?! block)\b/, what: 'The end branch of the inferior alveolar nerve. It leaves the jaw at the mental foramen and gives feeling to the lower lip and chin.', show: { bases: ['Mental nerve'] } },
  { id: 'buccal-nerve', name: 'Buccal nerve', re: /\bbuccal nerve\b/, what: 'It gives feeling to the cheek and the gum on the cheek side of the lower molars. The inferior alveolar nerve block does not reach it.', show: { bases: ['Buccal nerve'] } },
  { id: 'infraorbital-nerve', name: 'Infra-orbital nerve', re: /\binfra-orbital nerve(?! block)\b|\bnerve below the eye\b/, what: 'The nerve that comes out below the eye. It gives feeling to the lower eyelid, the side of the nose, the cheek and the upper lip.', show: { bases: ['Infra-orbital nerve'] } },
  { id: 'psa', name: 'Posterior superior alveolar nerve', re: /\bposterior superior alveolar nerve\b/, what: 'The nerve of the upper molars. It enters the bone at the back of the upper jaw. The front cheek-side root of the first molar often has another nerve (middle superior alveolar).', show: { bases: ['Posterior superior alveolar nerve'] } },
  { id: 'msa', name: 'Middle superior alveolar nerve', re: /\bmiddle superior alveolar nerve\b/, what: 'Supplies the upper premolars and often the front of the first molar. Many people do not have it; its neighbours then take over.', look: 'Its path is drawn schematically in this model.', show: { bases: ['Middle superior alveolar nerve'] } },
  { id: 'asa', name: 'Anterior superior alveolar nerve', re: /\banterior superior alveolar nerve\b/, what: 'The nerve of the upper front teeth. It runs in the front wall of the upper jaw.', look: 'Its path is drawn schematically in this model.', show: { bases: ['Anterior superior alveolar nerve'] } },
  { id: 'greater-palatine', name: 'Greater palatine nerve', re: /\bgreater palatine nerve\b/, what: 'The nerve of the back of the palate. It comes out of an opening beside the upper molars and runs forwards.', show: { bases: ['Greater palatine nerve'] } },
  { id: 'facial-nerve', name: 'Facial nerve', re: /\bfacial nerve\b/, what: 'The nerve that moves the muscles of the face. It branches inside the parotid gland.', show: { bases: ['Facial nerve (VII)'] } },

  // ---- vessels, muscles, glands
  { id: 'wall-artery', name: 'Artery in the cheek wall', re: /\bartery in the cheek wall\b/, what: 'A vessel that runs forwards in or on the cheek wall of the sinus (from the posterior superior and infra-orbital arteries). It can bleed when the window is cut.', look: 'On a CT a tiny round hole or notch in the wall. In 3D the posterior superior alveolar artery lights up; its part inside the wall is not in this model.', show: { bases: ['Posterior superior alveolar artery'] } },
  { id: 'venous-plexus', missing: true, name: 'Plexus of veins', re: /\bplexus of veins\b/, what: 'A net of veins behind the upper jaw and between the chewing muscles (pterygoid plexus). A needle that hurts it causes a bruise that swells quickly.' },
  { id: 'masseter', name: 'Masseter', re: /\bmasseter\b/, what: 'The strong chewing muscle on the outside of the jaw. It closes the mouth.', look: 'You can feel it harden in the cheek when you clench.', show: { bases: ['Superficial part of masseter', 'Deep part of masseter'] } },
  { id: 'temporalis', name: 'Temporalis', re: /\btemporalis\b/, what: 'The fan-shaped chewing muscle on the temple. It closes the mouth and pulls the jaw back.', show: { bases: ['Temporalis muscle'] } },
  { id: 'medial-pterygoid', name: 'Medial pterygoid', re: /\bmedial pterygoid\b/, what: 'The chewing muscle on the inner side of the ramus. It closes the mouth.', show: { bases: ['Medial pterygoid muscle'] } },
  { id: 'lateral-pterygoid', name: 'Lateral pterygoid', re: /\b(?:lateral pterygoids?)\b/, what: 'The short muscle that runs from the skull base back to the condyle. It pulls the jaw forwards and helps to open the mouth.', show: { bases: ['Superior head of lateral pterygoid muscle', 'Inferior head of lateral pterygoid muscle'] } },
  { id: 'mylohyoid', name: 'Mylohyoid muscle', re: /\bmylohyoid(?: muscle)?\b/, what: 'The sheet of muscle that forms the floor of the mouth.', show: { bases: ['Mylohyoid muscle'] } },
  { id: 'raphe', name: 'Pterygomandibular raphe', re: /\bpterygomandibular raphe\b/, what: 'A band behind the last molars, between the cheek muscle and the throat muscle.', look: 'With the mouth wide open it stands out as a fold that runs down to the lower jaw.', show: { bases: ['Pterygomandibular raphe'] } },
  { id: 'parotid', name: 'Parotid gland', re: /\bparotid(?: gland)?\b/, what: 'The largest salivary gland, in front of the ear. The facial nerve runs through it.', show: { bases: ['Parotid gland'] } },
  { id: 'floor-mouth', name: 'Floor of the mouth', re: /\bfloor of the mouth\b/, what: 'The soft area under the tongue. Vessels, the lingual nerve and a gland lie close under it: bleeding here can push the tongue back.', show: { bases: ['Mylohyoid muscle'] } },

  // ---- directions
  { id: 'mesial', name: 'Mesial', re: /\bmesial(?:ly)?\b/, what: 'Towards the midline, along the row of teeth. At the back teeth this means towards the front.', show: { dir: 'mesial' } },
  { id: 'distal', name: 'Distal', re: /\bdistal(?:ly)?\b/, what: 'Away from the midline, along the row of teeth. At the back teeth this means towards the throat.', show: { dir: 'distal' } },
  { id: 'palatal', name: 'Palatal', re: /\bpalatal\b/, what: 'Towards the palate (upper jaw). In the lower jaw the same side is called lingual.', show: { dir: 'palatal' } },

  // ---- anaesthesia, medicine, findings
  { id: 'infiltration', name: 'Infiltration', re: /\b(?:buccal )?infiltration\b/, what: 'An injection right beside the tooth or into the gum. Beside the tooth the solution soaks through the bone to the root tip, best where the bone is thin.' },
  { id: 'aspirate', name: 'Aspirate', re: /\baspirat(?:e|ion)\b|\b(?:draw|pull the plunger) back\b/i, what: 'Pulling the plunger back a little before injecting. If blood comes into the cartridge, the needle lies in a vessel and must be moved.' },
  { id: 'vasoconstrictor', name: 'Vasoconstrictor', re: /\bvasoconstrictor\b/, what: 'An addition such as epinephrine that narrows the small vessels: less bleeding, and the numbness lasts longer.', look: 'The gum turns pale where it works.' },
  { id: 'articaine', name: 'Articaine', re: /\barticaine\b/, what: 'A local anaesthetic that spreads well through bone. Often used for infiltration.' },
  { id: 'cbct', name: 'Cone-beam CT', re: /\bcone-beam CT\b|\bCBCT\b/, what: 'A 3D X-ray of the jaws. It shows bone, roots and canals in every direction, with more radiation than a small dental X-ray.' },
  { id: 'periapical', name: 'Periapical radiograph', re: /\bperiapical radiograph\b/, what: 'A small X-ray inside the mouth that shows one or a few whole teeth with the bone around their root tips.' },
  { id: 'bitewing', name: 'Bitewing', re: /\bbitewing(?: radiograph)?\b/, what: 'A small X-ray of the upper and lower crowns together. It shows decay between the teeth and under the biting surface.' },
  { id: 'panoramic', name: 'Panoramic X-ray', re: /\bpanoramic X-ray\b/, what: 'One flat picture of both jaws from joint to joint.' },
  { id: 'dry-socket', name: 'Dry socket', re: /\bdry socket\b/, what: 'The clot is lost and the bone lies bare. Strong pain starts one to a few days after the extraction.', look: 'An empty or greyish socket, often with a bad smell.' },
  { id: 'emphysema', name: 'Surgical emphysema', re: /\bsurgical emphysema\b/, what: 'Air that has been blown into the tissue. The face swells suddenly.', look: 'The swelling crackles under the finger.' },
  { id: 'haematoma', name: 'Haematoma', re: /\bhaematoma\b/, what: 'Blood that has collected in the tissue and makes a swelling, often with a bruise.' },
  { id: 'fistula', name: 'Oroantral fistula', re: /\boroantral fistula\b/, what: 'An opening between mouth and sinus that stays. Air or fluid can pass from the mouth to the nose.' },
  { id: 'bone-drugs', name: 'Medicines against bone loss', re: /\bbisphosphonates(?: or denosumab)?\b|\bdenosumab\b/, what: 'Bisphosphonates and denosumab slow the breakdown of bone. After surgery the jaw bone can heal badly or die off (osteonecrosis), so always ask about them.' },
  { id: 'follicle', missing: true, name: 'Follicle', re: /\bfollicle\b/, what: 'The soft sac around the crown of a tooth that has not come through.' },
  { id: 'coronectomy', name: 'Coronectomy', re: /\bcoronectomy\b/, what: 'Only the crown is removed. The roots stay in the bone because they lie too close to the nerve.' },
  { id: 'osseointegration', name: 'Osseointegration', re: /\bosseointegration\b/, what: 'Bone grows directly onto the surface of the implant, so that it stands firm without a ligament.' },
  { id: 'peri-implantitis', name: 'Peri-implantitis', re: /\bperi-implantitis\b/, what: 'Inflammation around an implant with loss of bone.', look: 'Bleeding or pus on probing, and a bowl-shaped dark area on the X-ray.' },

  { id: 'pulpitis', name: 'Irreversible pulpitis', re: /\birreversible(?:ly)? (?:pulpitis|inflamed)\b/, what: 'The pulp is so inflamed that it cannot recover. The tooth needs root canal treatment, or it comes out.' },
  { id: 'necrosis', name: 'Dead pulp (necrosis)', re: /\bnecro(?:sis|tic)\b/, only: /root-canal/, what: 'The pulp has died. The tooth no longer reacts to cold.' },
  { id: 'impacted', name: 'Impacted', re: /\bimpacted\b/, what: 'A tooth that cannot come through because bone, gum or another tooth is in its way.' },
  { id: 'winter', name: 'Winter’s classes', re: /\bWinter\b/, what: 'They name the tilt of a wisdom tooth compared with the second molar: mesial, distal, vertical or horizontal.' },
  { id: 'pell-gregory', name: 'Pell and Gregory’s classes', re: /\bPell & Gregory\b/, what: 'I to III: how much room there is in front of the ramus (III: none). A to C: how deep the tooth lies (C: deepest).' },
  { id: 'mucoperiosteum', name: 'Mucoperiosteum', re: /\bmucoperiost(?:eum|eal)\b/, what: 'Gum and periosteum, lifted together as one layer.' },
  { id: 'rongeur', name: 'Rongeur', re: /\brongeurs?\b/i, what: 'Strong pliers that nibble away bone.' },
  { id: 'edta', name: 'EDTA', re: /\bEDTA\b/, what: 'A rinse that dissolves the mineral part of the smear layer.' },

  // ---- materials
  { id: 'graft', name: 'Bone graft', re: /\b(?:bone )?graft\b/, what: 'Grains that hold the space open while new bone grows between them. Own bone, or a mineral from animals, people or the laboratory.', look: 'White grains, like coarse sand.', show: { parts: ['graft'] } },
  { id: 'membrane', name: 'Collagen membrane', re: /\bcollagen membrane\b/, what: 'A thin sheet that the body dissolves. It keeps soft tissue out while bone grows, or covers a tear.', look: 'White, like thin paper; soft when wet.', show: { parts: ['cover'] } },
  { id: 'cover-screw', name: 'Cover screw', re: /\b(?:flat )?cover screw\b/, what: 'A flat screw that closes the implant while it heals under the gum.', show: { parts: ['cap'] } },
  { id: 'healing-cap', name: 'Healing cap', re: /\bhealing cap\b/, pic: 'healing cap', what: 'A screw that closes the implant and stands just above the gum, so that the gum takes the shape for the crown.', show: { parts: ['cap'] } },
  { id: 'abutment', name: 'Abutment', re: /\babutment\b/, what: 'The piece between implant and crown.', look: 'A short metal or white ceramic post. It sits inside the crown: “See inside” shows it.', show: { parts: ['abutment'] }, only: /implant/ },
  { id: 'rubber-dam', name: 'Rubber dam', re: /\brubber dam(?: sheet)?\b/, what: 'A thin stretchy sheet with a hole for the tooth. It keeps saliva out and protects the throat.', show: { parts: ['dam'] } },
  { id: 'gutta-percha', name: 'Gutta-percha', re: /\bgutta-percha(?: cone)?\b/, what: 'A rubber-like natural material that fills the cleaned root canal.', look: 'Orange-pink cones; bright white on an X-ray.', show: { parts: ['gutta'] } },
  { id: 'sealer', name: 'Sealer', re: /\bsealer\b/, what: 'The paste that fills the gap between gutta-percha and canal wall.' },
  { id: 'hypochlorite', name: 'Sodium hypochlorite', re: /\b(?:sodium )?hypochlorite\b/, what: 'The usual rinse for root canals (diluted bleach). It dissolves soft tissue and kills bacteria, and burns if it gets out of the root.' },
  { id: 'smear-layer', name: 'Smear layer', re: /\bsmear layer\b/, what: 'The thin film of filings and debris that files leave on the canal wall.' },
  { id: 'working-length', name: 'Working length', re: /\bworking length\b/, what: 'The length to which a canal is cleaned and filled, measured from a fixed point on the crown to just short of the root tip.', show: { parts: ['files'] } },
  { id: 'apex-locator', name: 'Apex locator', re: /\bapex locator\b/, what: 'A device that finds the end of the canal by measuring electrical resistance through the file.' },
  { id: 'composite', name: 'Composite', re: /\bcomposite\b/, what: 'Tooth-coloured filling material: plastic with fine glass particles. It hardens under blue light.', show: { parts: ['filling', 'seal'] } },
  { id: 'bonding', name: 'Bonding agent', re: /\bbonding agent\b/, what: 'The thin liquid that glues composite to the tooth.' },
  { id: 'mta', name: 'MTA', re: /\bMTA\b/, what: 'A cement (mineral trioxide aggregate) that sets in moist surroundings, seals well and is tolerated by bone.' },
  { id: 'chlorhexidine', name: 'Chlorhexidine', re: /\bchlorhexidine\b/, what: 'A mouth rinse against bacteria. It can stain the teeth brown for a while. Serious allergic reactions are rare but known.' },

  // ---- instruments with a picture
  { id: 'periosteal-elevator', name: 'Periosteal elevator', re: /\bperiosteal elevator\b/, pic: 'periosteal elevator', what: '', show: { parts: ['elevator'] } },
  { id: 'straight-elevator', name: 'Straight elevator', re: /\bstraight elevator\b/i, pic: 'straight elevator', what: '', show: { parts: ['lever', 'elevator'] }, only: /extraction|sectioned|wisdom/ },
  { id: 'retractor', name: 'Retractor', re: /\b(?:broad )?retractor\b/, pic: 'retractor', what: '', show: { parts: ['retractor'] } },
  { id: 'forceps', name: 'Extraction forceps', re: /\b(?:lower (?:premolar )?)?forceps\b/i, only: /extraction|sectioned/, pic: 'forceps', what: '', show: { parts: ['forceps'] } },
  { id: 'curette', name: 'Curette', re: /\bcurette\b/, pic: 'curette', what: '', show: { parts: ['curette'] } },
  { id: 'fissure-bur', name: 'Fissure bur', re: /\bfissure bur\b/, pic: 'fissure bur', what: '', show: { parts: ['saw', 'bur'] } },
  { id: 'round-bur', name: 'Round bur', re: /\bround (?:diamond )?bur\b/i, pic: 'round bur', what: '', show: { parts: ['bur'] } },
  { id: 'pilot-drill', name: 'Pilot drill', re: /\bpilot drill\b/i, pic: 'implant drills', what: 'The first, thin drill (about 2 mm). It sets the place, the direction and the depth.', show: { parts: ['drill'] } },
  { id: 'ultrasonic-tip', name: 'Ultrasonic tip', re: /\bultrasonic tip\b/, pic: 'ultrasonic root-end', what: '', show: { parts: ['ultrasonic'] } },
  { id: 'piezo', name: 'Piezo tip', re: /\bultrasonic \(piezo\) tip\b|\bpiezo\b/, what: 'A tip that vibrates with ultrasound. It cuts hard bone and is gentler to soft tissue than a bur.' },
  { id: 'periotome', name: 'Periotome', re: /\bperiotome\b/, what: 'A thin, sharp blade that is pushed between root and bone to cut the fibres that hold the tooth.' },
  { id: 'cryer', name: 'Cryer elevator', re: /\bCryer elevator\b/, what: 'An elevator with a small triangular tip at an angle. It hooks a single root and turns it up out of its socket.' },
];

/** What a text is about: which guide it belongs to and which teeth it talks about by number. */
export interface TermContext {
  guide: string;
  teeth: Set<number>;
}
export interface Mark {
  text: string;
  term?: Term;
}

const ORDINAL = ['central incisor', 'lateral incisor', 'canine', 'first premolar', 'second premolar', 'first molar', 'second molar', 'wisdom tooth'];
const toothTerms = new Map<number, Term>();
/** A tooth number as a word: "37" → lower left second molar. */
export function toothTerm(fdi: number): Term {
  let t = toothTerms.get(fdi);
  if (!t) {
    const q = Math.floor(fdi / 10), jaw = q <= 2 ? 'Upper' : 'Lower', side = q === 1 || q === 4 ? 'right' : 'left';
    t = { id: `tooth-${fdi}`, name: `Tooth ${fdi}`, re: /$^/, what: `${jaw} ${side} ${ORDINAL[(fdi % 10) - 1]}. The first digit is the quarter of the mouth, the second counts from the middle backwards.`, show: { fdi } };
    toothTerms.set(fdi, t);
  }
  return t;
}
// a number is a tooth only if the step is about that tooth and no unit follows
const TOOTH = /(?<![\d.,–-]|No\. |size )\b[1-4][1-8]\b(?![.,]\d|\s?(?:%|°|[–-]\s?\d|mm\b|ml\b|s\b|Ncm|hours?\b|minutes?\b|days?\b|weeks?\b|months?\b|years?\b))/g;
const finders = TERMS.map((t) => ({ t, re: new RegExp(t.re.source, 'gi') }));

/** Cuts a text into plain pieces and explained words. Each word is marked once per `used` set. */
export function markTerms(text: string, ctx: TermContext, used: Set<string>): Mark[] {
  const hits: { at: number; end: number; term: Term }[] = [];
  for (const { t, re } of finders) {
    if (t.only && !t.only.test(ctx.guide)) continue;
    for (const m of text.matchAll(re)) hits.push({ at: m.index, end: m.index + m[0].length, term: t });
  }
  for (const m of text.matchAll(TOOTH)) if (ctx.teeth.has(+m[0])) hits.push({ at: m.index, end: m.index + 2, term: toothTerm(+m[0]) });
  hits.sort((a, b) => a.at - b.at || b.end - a.end);
  const out: Mark[] = [];
  let at = 0;
  for (const h of hits) {
    if (h.at < at || used.has(h.term.id)) continue;
    // (a longer word that begins a little later and covers this one wins)
    if (hits.some((o) => o !== h && o.at > h.at && o.at < h.end && o.end - o.at > h.end - h.at && !used.has(o.term.id))) continue;
    used.add(h.term.id);
    if (h.at > at) out.push({ text: text.slice(at, h.at) });
    out.push({ text: text.slice(h.at, h.end), term: h.term });
    at = h.end;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}
