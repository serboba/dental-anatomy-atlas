// The surgery library: where each procedure stands in the list, in the app and on /procedures/.
export const FIELDS = [
  { id: 'extraction', name: 'Taking out teeth' },
  { id: 'gum', name: 'Gum and soft tissue' },
  { id: 'root', name: 'Roots and infection' },
  { id: 'implant', name: 'Implants and bone' },
  { id: 'sinus', name: 'Maxillary sinus' },
  { id: 'filling', name: 'Fillings' },
] as const;
export type FieldId = (typeof FIELDS)[number]['id'];
/** who usually does it: a rough guide for students, not a licence (docs/CONTENT.md) */
export const LEVELS = { 1: 'Basic', 2: 'Advanced', 3: 'Specialist' } as const;
export type Level = keyof typeof LEVELS;

const SHELF: Record<string, [FieldId, Level]> = {
  'simple-extraction': ['extraction', 1],
  'sectioned-molar': ['extraction', 2],
  'wisdom-tooth': ['extraction', 2],
  coronectomy: ['extraction', 3],
  'abscess-drainage': ['root', 2],
  'root-canal': ['root', 2],
  apicoectomy: ['root', 3],
  implant: ['implant', 2],
  'sinus-closure': ['sinus', 2],
  'sinus-lift': ['sinus', 3],
  'caldwell-luc': ['sinus', 3],
  filling: ['filling', 1],
};
export const shelfOf = (id: string) => {
  const [field, level] = SHELF[id] ?? ['extraction', 2];
  return { field, level, levelName: LEVELS[level] };
};
/** Procedures sorted into their fields, easier ones first. */
export function byField<T>(items: T[], id: (x: T) => string) {
  return FIELDS.map((f) => ({ ...f, items: items.filter((x) => shelfOf(id(x)).field === f.id).sort((a, b) => shelfOf(id(a)).level - shelfOf(id(b)).level) })).filter((f) => f.items.length);
}
