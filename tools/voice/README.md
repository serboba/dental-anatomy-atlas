# The voice that reads the steps

Every step of the public guides and procedures has a recording: `public/voice/<guide>-<step>-<hash>.mp3`, listed in
`src/atlas/voice.json` (length, when each part starts, fingerprint of the words). The step card offers **Listen** only
while the recording says exactly what stands on the card: after a change of the text the button disappears until the
step is recorded again.

- What is read, and in which order: `src/atlas/voiceScript.ts` (shared by the app and by this tool).
- Voice: Kokoro-82M, `af_heart` (American woman; chosen by the owner on 2027-01-01). Model and weights: Apache 2.0.
  It runs on our own computer; nothing is sent anywhere, and visitors load the sound from our own site.
- How numbers, units, tooth numbers (36 = "three six") and dental words are said: `words.py`. A word said wrongly: add
  its IPA to `FIX` and record again (only the steps that change are made anew).

## Record
```bash
mkdir voice && cd voice && python3 -m venv v && v/bin/pip install kokoro-onnx sherpa-onnx    # ffmpeg is needed too
curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx   # 325 MB
curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
mv kokoro-v1.0.onnx kokoro.onnx; mv voices-v1.0.bin voices.bin
(cd <repo> && npm run -s voice -- texts) > texts.json
v/bin/python <repo>/tools/voice/speak.py . texts.json            # one procedure takes about 2 minutes on 4 cores
(cd <repo> && npm run -s voice -- check)
```

## Proof-listen
`proof.py` lets a speech recogniser (Whisper, offline) write down every recording and lists the words it did not hear as
written. It misspells dental words, so read the list with that in mind; a common word on it is a real mistake.
```bash
curl -L https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-base.en.tar.bz2 | tar xj
v/bin/python <repo>/tools/voice/proof.py sherpa-onnx-whisper-base.en texts.json
```
