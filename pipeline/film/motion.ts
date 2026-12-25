import fs from 'node:fs';
import { jawMotion, discMatrix } from '../../src/atlas/jawMotion.ts';
const d = JSON.parse(fs.readFileSync(new URL('../../src/atlas/jaw.json', import.meta.url), 'utf8'));
const FPS = 24, N = Number(process.argv[2]);
const e = (a: number, b: number, t: number) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
// jaw score (s): opens, closes; chews twice under the muscles; opens again for the nerves, half
const open = (t: number) => 0.92 * (e(1.4, 2.9, t) - e(3.3, 4.5, t)) + 0.62 * (e(5.6, 6.6, t) - e(6.9, 7.8, t)) + 0.55 * (e(8.0, 8.8, t) - e(9.0, 9.7, t)) + 0.7 * e(10.6, 12.4, t);
const side = (t: number) => 0.55 * (e(6.4, 7.0, t) - e(7.2, 7.8, t)) - 0.5 * (e(8.6, 9.0, t) - e(9.2, 9.7, t));
const out = [];
for (let f = 0; f < N; f++) {
  const t = f / FPS, m = jawMotion(d, { open: open(t), forward: 0, side: side(t) });
  out.push({ jaw: m.matrix.elements, L: discMatrix(d, m.glideL, 'left').elements, R: discMatrix(d, m.glideR, 'right').elements });
}
fs.writeFileSync('motion.json', JSON.stringify(out));
