import type { Procedure, SurgeryParams } from '../types';
import { VIEWS } from '../views';

// Surgical removal of an impacted mandibular third molar (38), mesioangular.
// Text is paraphrased (not copied) from the sources at the bottom; several are
// CC BY-NC-ND, so do not paste their wording here.
// Items marked [verify] are standard teaching not spelled out step-by-step in
// the fetched sources — have them checked by a clinician/teacher.

const P = (p: Partial<SurgeryParams>): SurgeryParams => ({
  incision: 0,
  flapOpen: 0,
  boneRemoved: 0,
  crownSectioned: 0,
  crownOut: 0,
  rootsOut: 0,
  sutured: 0,
  ...p,
});

const SITE_BUCCAL = VIEWS.siteBuccal;
const SITE_OCCLUSAL = VIEWS.siteOcclusal;
const LINGUAL_VIEW = VIEWS.lingual;
const XRAY_SIDE = VIEWS.xraySide;

export const THIRD_MOLAR: Procedure = {
  id: 'third-molar',
  title: 'Surgical removal of an impacted lower wisdom tooth (38)',
  summary:
    'Mesioangular, partially bony impaction of the lower left third molar, removed via a buccal approach: flap, buccal guttering, crown sectioning, elevation, debridement and closure.',
  steps: [
    {
      id: 'assessment',
      title: 'Pre-operative assessment',
      goal: 'Classify the impaction and judge how close the roots are to the inferior alveolar canal before deciding how to operate.',
      actions:
        'Winter classification: this tooth is mesioangular (crown tipped toward 37). Pell & Gregory: limited space before the ramus (class II) and the crown sits between the occlusal plane and the cervical line of 37 (position B). On the panoramic radiograph look for the Rood & Shehab signs — the three most predictive are darkening of the root, interruption of the canal’s white line and diversion of the canal. CBCT is not routine; consider it only when the panoramic film suggests a close relationship and the result would change the plan (e.g. coronectomy).',
      instruments: ['Panoramic radiograph (OPG)', 'CBCT only if indicated'],
      atRisk: ['ian', 'lingual_nerve'],
      risksText:
        'Here the root apex is only ~2–3 mm from the canal. Close proximity, deep and horizontal impactions and older age raise the risk of IAN injury.',
      pearl:
        'Up to ~30% of teeth that look high-risk on a panoramic film turn out to be clear of the canal on CBCT — but routine CBCT has not been shown to reduce nerve injury.',
      params: P({}),
      instrument: null,
      camera: XRAY_SIDE,
      xray: ['mandible', 'gingiva', 'retromolar_mucosa', 'tooth_37', 'tooth_36', 'other_teeth'],
    },
    {
      id: 'anaesthesia',
      title: 'Local anaesthesia',
      goal: 'Numb the tooth, bone and both buccal and lingual soft tissues around 38.',
      actions:
        'Inferior alveolar nerve block from the opposite premolars: thumb in the coronoid notch, needle lateral to the pterygomandibular raphe, about 20–25 mm deep, aspirate before injecting. The lingual nerve is blocked on the same pass. Add a separate long buccal injection for the buccal mucosa. Supplementary buccal articaine infiltration improves success.',
      instruments: ['Aspirating syringe', 'Long needle', 'Cartridges with vasoconstrictor'],
      atRisk: ['ian', 'lingual_nerve', 'long_buccal_nerve'],
      risksText:
        'Needle contact with the IAN or lingual nerve; a positive aspiration means the tip is in the inferior alveolar vessels — reposition before injecting.',
      pearl:
        'The IAN block has the highest failure rate of all dental blocks. Pain during distal bone work or sectioning often means accessory supply — a small distolingual top-up helps.',
      params: P({}),
      instrument: 'syringe',
      camera: LINGUAL_VIEW,
      xray: ['mandible', 'gingiva', 'retromolar_mucosa'],
    },
    {
      id: 'incision',
      hide: ['long_buccal_nerve'],
      title: 'Incision',
      goal: 'Gain access to the crown and buccal bone while keeping well away from the lingual nerve.',
      actions:
        'The distal incision runs from the anterior ramus forward to the distobuccal corner of 37, angled buccally toward the external oblique ridge — never lingually. It then continues in the sulcus around 37 (envelope flap), or turns down into the buccal sulcus at the mesiobuccal corner of 37 as a relieving incision (triangular / Ward’s flap). Cut firmly through mucosa and periosteum onto bone.',
      instruments: ['Scalpel, No. 15 blade', 'Cheek retractor'],
      atRisk: ['lingual_nerve', 'external_oblique_ridge'],
      risksText:
        'An incision placed too far lingually can cut the lingual nerve, which may lie at or above the crest in ~10–18% of people.',
      pearl:
        'Evidence does not show that envelope vs triangular flap changes dry socket, infection or permanent nerve injury — choose for access.',
      params: P({ incision: 1 }),
      instrument: 'scalpel',
      camera: SITE_OCCLUSAL,
    },
    {
      id: 'flap',
      hide: ['long_buccal_nerve'],
      title: 'Raise the mucoperiosteal flap',
      goal: 'Lift a full-thickness flap without tearing it, exposing the buccal and distal bone.',
      actions:
        'Keeping the periosteal elevator on bone, lift gingiva and periosteum together buccally and distally. Hold the flap back with a retractor seated on bone. A lingual flap is not raised in the standard buccal approach.',
      instruments: ['Periosteal elevator (e.g. Howarth / Molt)', 'Minnesota or Austin retractor'],
      atRisk: ['lingual_nerve'],
      risksText:
        'Instruments slipping lingually can injure the lingual nerve. Routine lingual retraction is debated: one meta-analysis linked it to more temporary lingual nerve injury.',
      pearl: 'Stay on bone. A clean full-thickness flap bleeds less and heals better than a shredded one.',
      params: P({ incision: 1, flapOpen: 1 }),
      instrument: 'periosteal_elevator',
      camera: SITE_BUCCAL,
    },
    {
      id: 'bone',
      hide: ['long_buccal_nerve'],
      title: 'Bone removal (buccal guttering)',
      goal: 'Expose the crown to its widest point and create a purchase point and path for delivery — removing as little bone as possible.',
      actions:
        'With a round or fissure bur in a straight surgical handpiece under constant sterile saline, cut a trough along the buccal and distobuccal surface of the tooth and remove the bone over the crown. Leave the lingual plate intact. (Alternative for lingually placed teeth: the lingual split technique with chisel and mallet.)',
      instruments: ['Straight surgical handpiece', 'Round & 702 fissure burs', 'Sterile saline irrigation'],
      atRisk: ['lingual_nerve', 'lingual_plate', 'tooth_37'],
      risksText:
        'Distal and distolingual bone removal is a recognised risk factor for lingual nerve injury. Keep the bur off the second molar.',
      pearl:
        'Never use an air-driven turbine for surgical bone removal — it can blow air into the tissues (surgical emphysema). Irrigate constantly to avoid overheating bone.',
      params: P({ incision: 1, flapOpen: 1, boneRemoved: 1 }),
      instrument: 'bur',
      camera: SITE_BUCCAL,
    },
    {
      id: 'section',
      hide: ['long_buccal_nerve'],
      title: 'Section the tooth',
      goal: 'Divide the tooth so it can come out in pieces, with less bone removal and less force.',
      actions:
        'For this mesioangular tooth the crown is sectioned at the cervical level [verify], because it is locked under the distal of 37. Cut most of the way through with a fissure bur, then finish the split by twisting a straight elevator in the cut. Do not drill through to the lingual side.',
      instruments: ['Fissure bur (702/703)', 'Straight elevator to complete the split'],
      atRisk: ['lingual_plate', 'lingual_nerve', 'ian'],
      risksText: 'A bur through the lingual plate endangers the lingual nerve; cutting too deep toward the apices endangers the IAN.',
      pearl: 'Cut about three quarters through, then split with an elevator — this keeps the bur away from the lingual nerve.',
      params: P({ incision: 1, flapOpen: 1, boneRemoved: 1, crownSectioned: 1 }),
      instrument: 'bur',
      camera: SITE_BUCCAL,
    },
    {
      id: 'elevate',
      hide: ['long_buccal_nerve'],
      title: 'Elevation and delivery',
      goal: 'Deliver the crown, then the roots, along their path of withdrawal with controlled force.',
      actions:
        'Seat a straight elevator in the purchase point, lever against bone — not against 37 — and lift the crown out. Then tip the roots forward into the space the crown left and deliver them. Switch to forceps once a piece is mobile.',
      instruments: ['Straight elevators (Coupland / Bein)', 'Cryer / Warwick-James elevators', 'Forceps'],
      atRisk: ['tooth_37', 'ian', 'mandible'],
      risksText:
        'Loosening or fracturing 37; pushing a root toward the canal or through the lingual plate; mandibular fracture with excessive force (rare, ~1 in 22,000).',
      pearl: 'If it needs force, remove more bone or section further instead of pushing harder.',
      params: P({ incision: 1, flapOpen: 1, boneRemoved: 1, crownSectioned: 1, crownOut: 1, rootsOut: 1 }),
      instrument: 'straight_elevator',
      camera: SITE_BUCCAL,
      xray: ['mandible'],
    },
    {
      id: 'debride',
      hide: ['long_buccal_nerve'],
      title: 'Debridement and irrigation',
      goal: 'Leave a clean socket with smooth bony edges that fills with a healthy blood clot.',
      actions:
        'Curette out follicle remnants, granulation tissue and fragments. Smooth sharp bone edges with a bur or bone file. Irrigate generously with sterile saline under the flap and check bleeding is controlled.',
      instruments: ['Curette (e.g. Volkmann spoon)', 'Bone file', 'Saline irrigation syringe', 'Suction'],
      atRisk: ['ian', 'lingual_plate'],
      risksText: 'Aggressive curettage of the socket floor can injure an exposed IAN.',
      pearl:
        'Chlorhexidine gel or rinse reduces dry socket. Do not irrigate the socket with chlorhexidine mouthwash — serious reactions have been reported.',
      params: P({ incision: 1, flapOpen: 1, boneRemoved: 1, crownSectioned: 1, crownOut: 1, rootsOut: 1 }),
      instrument: 'irrigation',
      camera: SITE_OCCLUSAL,
    },
    {
      id: 'close',
      hide: ['long_buccal_nerve'],
      title: 'Closure and aftercare',
      goal: 'Reposition the flap, control bleeding and support healing.',
      actions:
        'Replace the flap and suture, starting at the key corner distal to 37 (e.g. 4-0 resorbable or 3-0 silk). Patient bites on gauze. Aftercare: ibuprofen plus paracetamol for pain; a perioperative steroid reduces swelling and trismus; antibiotics are not routine; written instructions; review at about 7 days.',
      instruments: ['Needle holder', 'Tissue forceps', 'Sutures', 'Scissors', 'Gauze'],
      atRisk: ['lingual_nerve'],
      risksText: 'Deep lingual bites when suturing the distal limb can catch the lingual nerve.',
      pearl:
        'Dry socket (alveolar osteitis) is the most common complication — up to ~30% after surgical third molar removal, typically 1–4 days post-op. Smoking raises the risk.',
      params: P({ incision: 1, flapOpen: 0, boneRemoved: 1, crownSectioned: 1, crownOut: 1, rootsOut: 1, sutured: 1 }),
      instrument: 'needle_holder',
      camera: SITE_OCCLUSAL,
    },
  ],
  sources: [
    {
      title: 'RCS England FDS — Parameters of care for patients undergoing mandibular third molar surgery (2020)',
      url: 'https://www.rcseng.ac.uk/-/media/Files/RCS/FDS/3rd-molar-guidelines--April-2021-v3.pdf',
    },
    { title: 'Kikuta et al. 2019 — Lingual nerve in the lower third molar area (Anat Cell Biol)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6624336/' },
    { title: 'Mendes et al. 2014 — Lingual nerve and the mandibular third molar region (JOMR)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3904728/' },
    { title: 'Sarikov & Juodzbalys 2014 — IAN injury after third molar extraction (JOMR)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4306319/' },
    { title: 'Lee et al. 2023 — Lingual flap retraction and lingual nerve damage, meta-analysis (PLoS One)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9970109/' },
    { title: 'Sayed et al. 2019 — Complications of third molar extraction (SQUMJ)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6839670/' },
    { title: 'Simons et al. 2024 — Pell & Gregory / Winter classifications and coronectomy (Oral Maxillofac Surg)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11144674/' },
    { title: 'Joseph et al. 2020 — Single-insertion IAN, lingual and long buccal block (JKAOMS)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7783187/' },
    { title: 'Mamoun 2018 — Dry socket etiology and treatment (JKAOMS)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5932271/' },
    { title: 'BodyParts3D 3D anatomy — © DBCLS, CC BY 4.0', url: 'https://dbarchive.biosciencedbc.jp/en/bodyparts3d/' },
  ],
};
