// Name labels on points of the 3D picture: they keep clear of each other and of a guide's card.
import { Html } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { guideLayout } from '../anatomy/camera';
import { carryPoint } from './jaw';
import { spot } from './spotlight';
import { SHOT_MODE } from './store';

export interface ScreenLabel {
  key: string;
  p: THREE.Vector3;
  /** carried along with the lower jaw: its point at rest and how firmly it hangs on it */
  rest?: THREE.Vector3;
  jaw?: number;
  content: React.ReactNode;
  className: string;
}
/** where the lit-up word's label stands (it is laid out on its own): the other labels keep clear of it */
let spotBox: { l: number; r: number; t: number; b: number } | null = null;

/**
 * 3D-anchored labels laid out in screen space every frame: pushed apart when they would overlap and kept
 * inside the visible canvas (a label near the edge is not cut off).
 */
export function LabelLayer({ items, covered }: { items: ScreenLabel[]; covered?: boolean }) {
  const refs = useRef<Record<string, HTMLDivElement | null>>({});
  const holders = useRef<Record<string, THREE.Group | null>>({});
  const { camera, size } = useThree();
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const boxes: { key: string; x: number; y: number; w: number; h: number }[] = [];
    // a guide's card covers part of the picture: labels stay out from under it, and a thing out of sight has no label
    const screen = covered && !SHOT_MODE ? guideLayout(size, window.innerHeight) : null;
    const cov = screen?.covered ?? { left: 0, right: 0, top: 0, bottom: 0 };
    const area = { l: cov.left + 8, r: size.width - cov.right - 8, t: cov.top + 8, b: Math.min(size.height, (screen?.height ?? size.height) - cov.bottom) - 8 };
    for (const it of items) {
      const el = refs.current[it.key];
      if (!el) continue;
      if (it.rest && it.jaw) carryPoint(it.rest, it.jaw, it.p);
      holders.current[it.key]?.position.copy(it.p); // (the point may move: the jaw, a lit-up part)
      v.copy(it.p).project(camera);
      const x = ((v.x + 1) / 2) * size.width;
      const y = ((1 - v.y) / 2) * size.height;
      const inside = !covered || (v.z < 1 && x > area.l - 8 && x < area.r + 8 && y > area.t - 8 && y < area.b + 8);
      // (the lit-up part has its own label: no second one with the same name)
      const twin = spot.seen === 'lit' && !spot.outside && !it.className.includes('is-spot') && el.textContent?.trim().toLowerCase() === spot.term?.name.toLowerCase();
      const seen = inside && !twin;
      el.style.visibility = seen ? '' : 'hidden';
      if (seen) boxes.push({ key: it.key, x, y, w: el.offsetWidth, h: el.offsetHeight });
    }
    // top to bottom; each label moves down until it no longer overlaps one already placed
    boxes.sort((a, b) => a.y - b.y);
    const own = items.some((x) => x.className.includes('is-spot'));
    const placed: { l: number; r: number; t: number; b: number }[] = !own && spotBox && spot.term ? [spotBox] : [];
    for (const bx of boxes) {
      // up and to the right of its point, so the label never covers what it names
      let left = bx.x + 10;
      if (left + bx.w > area.r) left = bx.x - 10 - bx.w; // flip to the left near the right edge
      left = Math.max(area.l, Math.min(area.r - bx.w, left));
      let top = bx.y - bx.h - 6;
      for (let guard = 0; guard < 8; guard++) {
        const hit = placed.find((q) => left < q.r + 4 && left + bx.w > q.l - 4 && top < q.b + 4 && top + bx.h > q.t - 4);
        if (!hit) break;
        top = hit.b + 6;
      }
      top = Math.max(area.t, Math.min(area.b - bx.h, top));
      placed.push({ l: left, r: left + bx.w, t: top, b: top + bx.h });
      const el = refs.current[bx.key];
      if (el) el.style.transform = `translate(${left - bx.x}px, ${top - bx.y}px)`;
    }
    if (own) spotBox = boxes.length ? placed[0] : null;
  });
  return (
    <>
      {items.map((it) => (
        <group key={it.key} position={it.p} ref={(g) => void (holders.current[it.key] = g)}>
        <Html style={{ pointerEvents: 'none' }} zIndexRange={[18, 0]}>
          <div
            ref={(el) => {
              refs.current[it.key] = el;
            }}
            className={it.className}
          >
            {it.content}
          </div>
        </Html>
        </group>
      ))}
    </>
  );
}
