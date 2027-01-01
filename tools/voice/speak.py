"""Makes the recordings of all steps: public/voice/<guide>-<step>-<hash>.mp3 and src/atlas/voice.json (see README.md here).

  npm run -s voice -- texts > texts.json
  python speak.py <folder with kokoro.onnx and voices.bin> texts.json [only this guide]

Only steps whose sound would change are made again; recordings no step uses any more are removed."""
import hashlib, json, os, re, subprocess, sys
from multiprocessing import Pool
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import words

ROOT = Path(__file__).resolve().parents[2]
OUT, INDEX = ROOT / 'public/voice', ROOT / 'src/atlas/voice.json'
VOICE, SPEED, WORKERS = 'af_heart', 0.95, 4
PAUSE = {'sentence': 0.3, 'part': 0.55}
k = None


def start(models):
    global k
    os.environ['OMP_NUM_THREADS'] = '1'
    import onnxruntime as ort
    from kokoro_onnx import Kokoro
    o = ort.SessionOptions()
    o.intra_op_num_threads = 1
    k = Kokoro.from_session(ort.InferenceSession(f'{models}/kokoro.onnx', o, providers=['CPUExecutionProvider']), f'{models}/voices.bin')


def chunks(p):
    """A part cut at its sentence ends into pieces the engine takes in one go; very short sentences stay with the next."""
    out = []
    for s in re.split(r'(?<=[.?!:]) +', p):
        if out and (len(out[-1]) < 40 or len(s) < 25) and len(out[-1]) + len(s) < 300:
            out[-1] += ' ' + s
        else:
            out.append(s)
    return out


def speak(x):
    import numpy as np
    parts = [chunks(words.phonemes(k.tokenizer, t if re.search(r'[.?!]$', t) else t + '.')) for t in x['parts']]
    name = f"{x['guide'].removeprefix('surgery-')}-{x['step']}-{hashlib.sha1(json.dumps([VOICE, SPEED, PAUSE, parts]).encode()).hexdigest()[:8]}.mp3"
    sound, starts, at, rate = [], [], 0.0, 24000
    f = OUT / name
    meta = OUT / (name + '.json')  # kept only while the run lasts
    if f.exists() and meta.exists():
        return x, name, *json.loads(meta.read_text())
    for p in parts:
        starts.append(round(at, 2))
        for i, c in enumerate(p):
            a, rate = k.create(c, voice=VOICE, speed=SPEED, lang='en-us', is_phonemes=True)
            gap = np.zeros(int(rate * PAUSE['part' if i == len(p) - 1 else 'sentence']), dtype=a.dtype)
            sound += [a, gap]
            at += (len(a) + len(gap)) / rate
    pcm = (np.clip(np.concatenate(sound), -1, 1) * 32767).astype('<i2').tobytes()
    # constant bit rate: the player can jump to the exact second
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(rate), '-ac', '1', '-i', '-', '-af', 'loudnorm=I=-18:TP=-2:LRA=7', '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', '40k', '-map_metadata', '-1', str(f)], input=pcm, check=True)
    meta.write_text(json.dumps([starts, round(at, 2)]))
    return x, name, starts, round(at, 2)


if __name__ == '__main__':
    texts = json.loads(Path(sys.argv[2]).read_text())
    only = sys.argv[3] if len(sys.argv) > 3 else None
    OUT.mkdir(parents=True, exist_ok=True)
    old = json.loads(INDEX.read_text()) if INDEX.exists() else {}
    todo = [x for x in texts if not only or x['guide'] == only]
    # recordings already in the index need no second run: give them their times back
    for steps in old.values():
        for s in steps:
            if s and (OUT / s['file']).exists():
                (OUT / (s['file'] + '.json')).write_text(json.dumps([s['starts'], s['seconds']]))
    done = {}
    with Pool(WORKERS, start, (sys.argv[1],)) as pool:
        for i, (x, name, starts, seconds) in enumerate(pool.imap_unordered(speak, todo)):
            done[x['guide'], x['step']] = {'key': x['key'], 'file': name, 'seconds': seconds, 'starts': starts}
            print(f"{i + 1}/{len(todo)} {name} {seconds:.0f} s", flush=True)
    index = {}
    for x in texts:
        before = old.get(x['guide'], [])
        index.setdefault(x['guide'], []).append(done.get((x['guide'], x['step'])) or (before[x['step'] - 1] if len(before) >= x['step'] else None))
    INDEX.write_text('{\n' + ',\n'.join(f' {json.dumps(g)}: [\n  ' + ',\n  '.join(json.dumps(s) for s in steps) + '\n ]' for g, steps in index.items()) + '\n}\n')
    used = {s['file'] for steps in index.values() for s in steps if s}
    for f in OUT.glob('*.mp3*'):
        if f.suffix == '.json' or f.name not in used:
            f.unlink()
    print(f'{len(used)} recordings, {sum(s["seconds"] for v in index.values() for s in v if s) / 60:.0f} min, {sum(f.stat().st_size for f in OUT.glob("*.mp3")) / 1e6:.1f} MB')
