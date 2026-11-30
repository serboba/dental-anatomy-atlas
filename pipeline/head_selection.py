"""Shared selection rules: which Z-Anatomy objects go into the dental head atlas.

Used by build_head.py (inside Blender) and runnable standalone on the inventory TSV
to preview the selection:  python3 pipeline/head_selection.py inv.tsv
"""
import re

HEAD = 'Main divisions/Head'
NECK_KEEP = re.compile(
    r'hyoid|digastric|mylohyoid|geniohyoid|stylohyoid|submandibular gland|sublingual gland|'
    r'platysma|sternocleidomastoid|sternothyroid|pharyngeal constrictor|stylopharyngeus|palatopharyngeus|'
    r'glossopharyngeal|vagus nerve|accessory nerve|middle meningeal|'
    r'hypoglossal nerve|lingual nerve|facial artery|lingual artery|external carotid|internal carotid|'
    r'common carotid|retromandibular vein|facial vein|internal jugular|external jugular', re.I)
# Muscle origin/insertion patches (.o1l, .el …) and 2-vertex label anchors are not structures.
PATCH = re.compile(r'\.(o\d*|e\d*|i\d*)[lr]?$')

SYSTEM = {
    '1': 'bones',
    '4': 'muscles',
    '5': 'vessels',
    '7': 'nerves',
    '8': 'glands',
    '6': 'lymph',
}
# Viscera we keep (soft tissue of the oral region)
VISCERA = re.compile(r'tongue|parotid|submandibular gland|sublingual gland|palat|gingiv|lip|cheek|uvula|tonsil', re.I)
EXCLUDE = re.compile(r'brain|cerebr|cerebell|ventric|eyeball|retina|lens|cochlea|semicircular|vestibul|'
                     r'olfactory|optic|oculomotor|trochlea|abducens|ciliary|lacrimal gland|'
                     r'dura|arachnoid|pia mater|sinus|nasal concha|meningeal|incus|malleus|stapes|'
                     r'rectus muscle|oblique muscle|tarsus|levator palpebrae|tendinous ring|cartilage|'
                     r'laryngopharynx|nasopharynx|oropharynx|\?x', re.I)
# Vessels: only the face / jaw territory (external carotid branches, facial veins).
VESSEL_KEEP = re.compile(r'carotid|facial|lingual|maxillary|alveolar|palatine|labial|mental|submental|buccal|'
                         r'temporal artery|temporal vein|deep temporal|retromandibular|jugular|infra-orbital|'
                         r'sphenopalatine|pterygoid|masseteric|angular|ascending pharyngeal|supra-orbital|'
                         r'middle meningeal|^occipital artery', re.I)
VESSEL_DROP = re.compile(r'ophthalmic|ethmoidal|basilar|communicating|callos|sulcus|gyrus|pontine|striate|'
                         r'frontobasal|parieto|prefrontal|temporal branch$|temporo-occipital|postcentral|'
                         r'(lateral|medial) occipital artery|spinal|vertebral|anterior jugular', re.I)
SOFT_KEEP = re.compile(r'^(tongue|gingiva|parotid gland|submandibular gland|sublingual gland|palatine tonsil|'
                       r'parotid duct|submandibular duct|soft palate|uvula of palate|\(accessory parotid gland\))', re.I)
LYMPH_KEEP = re.compile(r'(submental|submandibular|bucinator|mandibular|nasolabial|parotid|pre-auricular|infra-auricular|'
                        r'mastoid|occipital|retropharyngeal|jugulodigastric|jugulo-omohyoid|jugular|deep lateral cervical|'
                        r'superficial lateral cervical|facial) (nodes?|lymph)', re.I)
# Muscle origin (.o) / insertion (.e) patches for the jaw, floor of mouth and facial muscles.
ATTACH = re.compile(r'^(.*)\.(o|e)(\d*)([lr]?)$')
ATTACH_KEEP = re.compile(r'masseter|temporalis|pterygoid|bucinator|mylohyoid|digastric|geniohyoid|genioglossus|'
                         r'hyoglossus|stylohyoid|mentalis|orbicularis oris|depressor anguli|depressor labii|'
                         r'levator labii|levator anguli|levator nasolabialis|zygomaticus|risorius|platysma|'
                         r'sternocleidomastoid|stylopharyngeus|pharyngeal constrictor', re.I)
# Surface regions of the face and the triangles of the neck (stand-ins for fascial spaces).
REGION_KEEP = re.compile(r'^((buccal|infra-orbital|mental|oral|parotideomasseteric|nasal|zygomatic|orbital) region|'
                         r'(submandibular|submental|carotid|muscular) triangle|superficial investing cervical fascia)', re.I)
JOINT_KEEP = re.compile(r'temporomandibular|sphenomandibular|stylomandibular|pterygomandibular', re.I)
LANDMARK_KEEP = re.compile(r'mandib|mental|genion|gnathion|mylohyoid|digastric|coronoid|condyl|ramus|angle of|'
                           r'oblique line|lingula|retromolar|alveolar|maxill|palat|incisive|infra-?orbital|zygom|'
                           r'pterygoid|foramen ovale|foramen rotundum|foramen spinosum|mastoid|styloid|'
                           r'articular tubercle|nasal spine|canine fossa|tuber|hamulus|infratemporal|'
                           r'sublingual fossa|submandibular fossa|masseteric|pterygopalatine|nasal notch', re.I)


def system_of(collection: str):
    first = collection.split('|')[0].strip()
    m = re.match(r'(\d+):', first)
    return SYSTEM.get(m.group(1)) if m else None


def is_label(name: str, verts: int, typ: str):
    return typ == 'MESH' and verts <= 2 and re.search(r'\.[ji]$', name)


def wanted(name: str, typ: str, verts: int, collection: str):
    """Return the system id for a structure to keep, or None."""
    if EXCLUDE.search(name):
        return None
    if typ == 'MESH' and verts <= 2:
        return None
    m = ATTACH.match(name)
    if m and ATTACH_KEEP.search(m.group(1)) and re.match(r'\s*[24]:', collection):
        return 'attachments'
    if REGION_KEEP.search(name):
        return 'regions'
    if SOFT_KEEP.search(name):
        return 'soft'
    if JOINT_KEEP.search(name):
        return 'joints'
    if collection.startswith('6:') or ' 6: ' in collection[:6]:
        return 'lymph' if LYMPH_KEEP.search(name) else None
    sys_ = system_of(collection)
    if sys_ is None:
        return None
    in_head = HEAD in collection or bool(NECK_KEEP.search(name))
    if not in_head:
        return None
    if typ == 'MESH' and verts <= 2:
        return None
    if PATCH.search(name):
        return None
    if sys_ == 'nerves' and 'Peripheral nervous system' not in collection:
        return None
    if sys_ == 'glands':
        return None  # handled by SOFT_KEEP
    if sys_ == 'vessels' and (not VESSEL_KEEP.search(name) or VESSEL_DROP.search(name)):
        return None
    if sys_ == 'bones' and re.search(r'vertebra|atlas|axis|cartilage of|larynx|thyroid|cricoid|arytenoid', name, re.I):
        return None
    if sys_ == 'bones' and re.search(r'tooth|incisor|canine|premolar|molar', name, re.I):
        return 'teeth'
    return sys_


def wanted_label(name: str, typ: str, verts: int, collection: str):
    """Bony landmarks (2-vertex anchors) on the skull / mandible."""
    if not is_label(name, verts, typ):
        return False
    return (name.endswith('.j') and HEAD in collection and system_of(collection) == 'bones' and LANDMARK_KEEP.search(name)
            and not re.search(r'tooth|dental arch|bones', name, re.I))


if __name__ == '__main__':
    import csv, sys, collections
    rows = list(csv.DictReader(open(sys.argv[1]), delimiter='\t'))
    keep = collections.defaultdict(list)
    labels = []
    for r in rows:
        s = wanted(r['name'], r['type'], int(r['verts']), r['collection'])
        if s:
            keep[s].append((r['name'], int(r['verts'])))
        if wanted_label(r['name'], r['type'], int(r['verts']), r['collection']):
            labels.append(r['name'])
    for s, items in keep.items():
        print(f'== {s}: {len(items)} objects, {sum(v for _, v in items)} verts')
        print('   ', ', '.join(n for n, _ in sorted(items)[:400]))
    print(f'== landmarks: {len(labels)}')
    print('   ', ', '.join(sorted(labels)))
