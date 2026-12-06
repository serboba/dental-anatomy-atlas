// Share the exact view: selection / guide step, layers (in the hash already) + camera angle.
/** Set by the camera rig: current camera position and orbit target. */
export const cameraPose: { get?: () => { p: [number, number, number]; t: [number, number, number] } } = {};

const r2 = (v: number) => Math.round(v * 100) / 100;

export function shareUrl() {
  const base = window.location.href.split('#')[0];
  let hash = window.location.hash.replace(/[&#]c=[^&]*/, '');
  const pose = cameraPose.get?.();
  if (pose && !hash.startsWith('#g=')) {
    const c = `c=${[...pose.p, ...pose.t].map(r2).join(',')}`;
    hash = hash ? `${hash}&${c}` : `#${c}`;
  }
  return base + hash;
}

/** `&c=px,py,pz,tx,ty,tz` from a shared link. */
export function readCameraLink(): { p: [number, number, number]; t: [number, number, number] } | null {
  const m = window.location.hash.match(/[&#]c=([-\d.,]+)/);
  const v = m?.[1].split(',').map(Number);
  if (!v || v.length !== 6 || v.some((x) => !Number.isFinite(x))) return null;
  return { p: [v[0], v[1], v[2]], t: [v[3], v[4], v[5]] };
}

export async function shareView(title: string): Promise<'shared' | 'copied' | 'failed' | 'cancelled'> {
  const url = shareUrl();
  try {
    if (navigator.share) {
      await navigator.share({ title, url });
      return 'shared';
    }
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch (e) {
    return (e as Error).name === 'AbortError' ? 'cancelled' : 'failed';
  }
}
