import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { SurgeryParams } from '../content/types';

const KEYS: (keyof SurgeryParams)[] = ['incision', 'flapOpen', 'boneRemoved', 'crownSectioned', 'crownOut', 'rootsOut', 'sutured'];

/**
 * Smoothly moves the live surgery parameters toward the current step's targets.
 * Parameters animate one after another in surgical order (forward) or reverse
 * order (going back), so e.g. the flap opens *before* bone is removed.
 * Returns a ref that is mutated every frame (read it inside useFrame).
 */
export function useTweenedParams(target: SurgeryParams, secondsPerParam = 1.4) {
  const live = useRef<SurgeryParams>({ ...target });

  useFrame((_, dt) => {
    const cur = live.current;
    // Find the first parameter (in surgical order) that still differs, animate only that one.
    const forward = KEYS.some((k) => target[k] > cur[k] + 1e-4);
    const order = forward ? KEYS : [...KEYS].reverse();
    for (const k of order) {
      const diff = target[k] - cur[k];
      if (Math.abs(diff) < 1e-4) {
        cur[k] = target[k];
        continue;
      }
      const step = Math.min(Math.abs(diff), dt / secondsPerParam);
      cur[k] += Math.sign(diff) * step;
      break;
    }
  });

  return live;
}

/** Ease for nicer motion of a 0..1 parameter. */
export const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
