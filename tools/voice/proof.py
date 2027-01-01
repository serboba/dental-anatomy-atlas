"""Proof-listening: a speech recogniser writes down what it hears in each recording, and the words it did not hear as
written are listed. Dental words are often misspelt by the recogniser: a list to look through, not a pass or fail.

  python proof.py <folder of sherpa-onnx-whisper-base.en> texts.json [only this guide] """
import difflib, json, re, subprocess, sys
from multiprocessing import Pool
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import words

ROOT = Path(__file__).resolve().parents[2]
asr = None


def start(m):
    global asr
    import sherpa_onnx
    asr = sherpa_onnx.OfflineRecognizer.from_whisper(encoder=f'{m}/base.en-encoder.int8.onnx', decoder=f'{m}/base.en-decoder.int8.onnx', tokens=f'{m}/base.en-tokens.txt', num_threads=1)


def plain(t):
    t = t.lower().replace('-', ' ').replace('’', "'")
    t = re.sub(r'(\d+(?:\.\d+)?)\s*%', r'\1 percent', t)
    for a, b in [('millimetre', 'millimeter'), ('centimetre', 'centimeter'), ('millilitre', 'milliliter'), ('anaesth', 'anesth'), ('haem', 'hem'), ('fibre', 'fiber'), ('mould', 'mold'), ('colour', 'color'), ('ise', 'ize')]:
        t = t.replace(a, b)
    for i, w in enumerate('one two three four five six seven eight nine ten'.split(), 1):
        t = re.sub(rf'\b{w}\b', str(i), t)
    return re.findall(r"[a-z0-9.']*[a-z0-9]", t)


def hear(x):
    import numpy as np
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(ROOT / 'public/voice' / x['file']), '-f', 'f32le', '-ar', '16000', '-ac', '1', '-'], capture_output=True, check=True).stdout
    a = np.frombuffer(raw, dtype=np.float32)
    out = []
    for i, t in enumerate(x['parts']):
        b = a[int(16000 * x['starts'][i]) : int(16000 * x['starts'][i + 1]) if i + 1 < len(x['starts']) else None]
        if len(b) > 16000 * 29:
            out.append((i, 'too long for the recogniser', f'{len(b) / 16000:.0f} s'))
            b = b[: 16000 * 29]
        s = asr.create_stream()
        s.accept_waveform(16000, np.concatenate([b, np.zeros(8000, dtype=np.float32)]))
        asr.decode_stream(s)
        w, h = plain(words.written(t)), plain(s.result.text)
        for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, w, h, autojunk=False).get_opcodes():
            if tag != 'equal' and ''.join(w[i1:i2]) != ''.join(h[j1:j2]):
                out.append((i, ' '.join(w[i1:i2]), ' '.join(h[j1:j2])))
    return x, out


if __name__ == '__main__':
    if not Path(sys.argv[1], 'base.en-tokens.txt').exists():
        raise SystemExit(f'no recogniser in {sys.argv[1]}')  # (a worker that cannot start would be started again for ever)
    index = json.loads((ROOT / 'src/atlas/voice.json').read_text())
    todo = []
    for x in json.loads(Path(sys.argv[2]).read_text()):
        if len(sys.argv) > 3 and x['guide'] != sys.argv[3]:
            continue
        todo.append({**x, **index[x['guide']][x['step'] - 1]})
    seen = {}
    with Pool(4, start, (sys.argv[1],)) as pool:
        for x, out in pool.imap_unordered(hear, todo):
            for i, a, b in out:
                seen.setdefault((a, b), []).append(f"{x['guide'].removeprefix('surgery-')}/{x['step']}.{i}")
    for (a, b), at in sorted(seen.items(), key=lambda s: (-len(s[1]), s[0])):
        print(f'{len(at)}×  "{a}" → "{b}"   {" ".join(at[:3])}')
