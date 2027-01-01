"""How the texts are said: numbers, units, abbreviations, and the dental words the engine gets wrong (American IPA)."""
import re

FIX = {
    'alveolar': 'ælvˈiːəlɚ', 'apicoectomy': 'ˌeɪpɪkoʊˈɛktəmi', 'chlorhexidine': 'klɔːɹhˈɛksᵻdˌiːn', 'condyle': 'kˈɑːndaɪl', 'condyles': 'kˈɑːndaɪlz',
    'distal': 'dˈɪstəl', 'emphysema': 'ˌɛmfəsˈiːmə', 'foramen': 'fɚɹˈeɪmən', 'gingiva': 'dʒˈɪndʒɪvə', 'gutta-percha': 'ɡˌʌɾə pˈɜːtʃə', 'masseter': 'mæsˈiːɾɚ',
    'mesiobuccal': 'mˌiːzioʊbˈʌkəl', 'mesiolingual': 'mˌiːzioʊlˈɪŋɡwəl', 'mucoperiosteum': 'mjˌuːkoʊpˌɛɹiˈɑːstiəm', 'mylohyoid': 'mˌaɪloʊhˈaɪɔɪd',
    'nasopalatine': 'nˌeɪzoʊpˈælətˌaɪn', 'ochsenbein-luebke': 'ˈɑːksənbˌaɪn lˈuːbkə', 'oroantral': 'ˌɔːɹoʊˈæntɹəl', 'palatine': 'pˈælətˌaɪn', 'papillae': 'pəpˈɪliː',
    'periapical': 'pˌɛɹiˈeɪpɪkəl', 'periodontitis': 'pˌɛɹioʊdɑːntˈaɪɾɪs', 'periodontal': 'pˌɛɹioʊdˈɑːntəl', 'periosteal': 'pˌɛɹiˈɑːstiəl', 'periosteum': 'pˌɛɹiˈɑːstiəm',
    'periotome': 'pˈɛɹiətˌoʊm', 'posselt’s': 'pˈɑːsəlts', 'pterygoid': 'tˈɛɹɪɡˌɔɪd', 'pterygoids': 'tˈɛɹɪɡˌɔɪdz', 'pterygomandibular': 'tˌɛɹɪɡoʊmændˈɪbjʊlɚ',
    'radiograph': 'ɹˈeɪdioʊɡɹˌæf', 'ramus': 'ɹˈeɪməs', 'raphe': 'ɹˈeɪfi', 'sinusitis': 'sˌaɪnəsˈaɪɾɪs', 'syndesmotome': 'sɪndˈɛzmətˌoʊm', 'temporalis': 'tˌɛmpɚɹˈeɪlɪs',
    'vasoconstrictor': 'vˌeɪzoʊkənstɹˈɪktɚ', 'tear': 'tˈɛɹ', 'tears': 'tˈɛɹz',
}
LETTERS = ['CBCT', 'CT', 'EDTA', 'MTA', 'PSA', 'MSA', 'IAN', 'ASA']
ONES = 'zero one two three four five six seven eight'.split()
UNIT = r'(?:mm|cm|ml|Ncm|%|°|×|s\b|hours|minutes|months|weeks|days|blade)'


def written(t):
    """The text with everything spelled out that is not an ordinary word."""
    t = t.replace('’', "'").replace('posselt\'s', 'posselt’s').replace("Posselt's", 'Posselt’s')
    t = re.sub(r'[“”]', '', t).replace('NOT', 'not').replace('I–III', 'one to three').replace('A–C', 'A to C').replace('cheek–tongue', 'cheek to tongue')
    t = t.replace('5-0', 'five oh').replace('No. 15 blade', 'number fifteen blade').replace('CT (3D scan)', 'CT, a 3D scan')
    t = re.sub(r'(\d)\s*[–-]\s*(\d)', r'\1 to \2', t)
    # teeth are said digit by digit: 36 = "three six". Not teeth: anything with a unit ("35 to 37 %"), sizes, amounts
    keep = re.compile(rf'\d+ to \d+\s*{UNIT}|size \d+ or \d+|(?:about|least|within|of) \d+(?=\s*{UNIT}|\.\d)|[\d.]+\s*{UNIT}|\d+\.\d+|\d{{3,}}')
    tooth = lambda x: re.sub(r'\b([1-4])([1-8])\b', lambda m: f'{ONES[int(m[1])]} {ONES[int(m[2])]}', x)
    out, at = '', 0
    for m in keep.finditer(t):
        out += tooth(t[at:m.start()]) + m[0]
        at = m.end()
    t = out + tooth(t[at:])
    t = t.replace('°C', ' degrees Celsius').replace('°', ' degrees').replace('×', ' by ')
    t = re.sub(r'\b1 mm\b', '1 millimetre', t)
    t = re.sub(r'\b1 cm\b', '1 centimetre', t)
    for a, b in [('mm', 'millimetres'), ('cm', 'centimetres'), ('ml', 'millilitres'), ('Ncm', 'newton centimetres')]:
        t = re.sub(rf'(?<=\d)\s*{a}\b', f' {b}', t)
    t = t.replace('millimetres cavity', 'millimetre cavity')
    t = re.sub(r'(?<=\d)\s*s\b', ' seconds', t)
    t = re.sub(r'\s*%', ' percent', t)
    for x in LETTERS:
        t = re.sub(rf'\b{x}\b', ' '.join(x), t)
    # brackets and dashes are heard as short breaks
    t = re.sub(r'\s*\(([^)]*)\)', r', \1,', t).replace(' — ', ', ').replace(' – ', ', ')
    t = re.sub(r',\s*([,.;:!?])', r'\1', t)
    return re.sub(r'\s+', ' ', t).strip()


CLOSE = r"(?<!how )(?<!too )(?<!is )\bclose\b(?! to\b)"  # the verb: "close the flap"


def phonemes(tokenizer, text):
    """IPA of a text. Words of FIX go in as a stand-in, so that the words round them are still said in context."""
    t, ipa = written(text), []

    def stand(x):
        ipa.append(x)
        return 'ibobab' if x.lstrip('ˈˌ')[0] in 'aeiouæɑɔəɛɪʊʌɐ' else 'bobobab'

    fix = re.compile(rf"(?P<close>{CLOSE})|(?P<read>\bread off\b)|\b(?P<w>{'|'.join(sorted(map(re.escape, FIX), key=len, reverse=True))})(?![\w-])", re.I)
    t = fix.sub(lambda m: stand('klˈoʊz') if m['close'] else stand('ɹˈɛd ˈɔf') if m['read'] else stand(FIX[m['w'].lower()]), t)
    p = tokenizer.phonemize(t, 'en-us')
    # what the two stand-ins sound like, whatever their stress
    marks = re.compile(r'[ˈˌ]?(?:b[ˈˌ]?[oɑəɐʌ][ʊː]?|[ɪᵻaiɐ]ː?[ɪ]?)[ˈˌ]?b[ˈˌ]?[oɑəɐʌ][ʊː]?[ˈˌ]?b[ˈˌ]?[æɐə]b')
    found = marks.findall(p)
    if len(found) != len(ipa):
        raise SystemExit(f'stand-ins: {len(found)} of {len(ipa)} found in "{t}" → {p}')
    it = iter(ipa)
    return marks.sub(lambda _: next(it), p)
