// URL slugs for the static pages. Shared by the build-time generator and the app (Details → "Page").
import type { LandmarkEntry, StructureEntry } from '../atlas/types';

export const SITE_URL = 'https://odont.app';

export function slugify(text: string) {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\(([ivx]+)\)/g, '$1') // "Trigeminal nerve (V)" → "trigeminal-nerve-v"
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** "Lower first molar tooth" → "Lower first molar"; "medial incisor" → "central incisor" (dental usage). */
export function toothDisplayName(base: string) {
  return base.replace(/ tooth$/i, '').replace(/medial incisor/i, 'central incisor');
}

export function landmarkBase(name: string) {
  return name.replace(/ \((left|right)\)$/, '');
}

/** Path of the static page for a structure or landmark (null for attachment areas, which have none). */
export function pagePath(entry: StructureEntry | LandmarkEntry, landmark = false): string | null {
  if (landmark) return `/anatomy/landmarks/${slugify(landmarkBase(entry.name))}/`;
  const s = entry as StructureEntry;
  if (s.system === 'attachments') return null;
  if (s.system === 'teeth') return `/teeth/${slugify(toothDisplayName(s.base))}/`;
  return `/anatomy/${slugify(s.base)}/`;
}
