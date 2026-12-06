// Quick tour for first-time visitors: five picture cards, one short line each.
// Shared by the in-app tour (Tour.tsx) and the static page /how-to-use/ (src/seo/generate.ts).

export type TourArt = 'hero' | 'gestures' | 'search' | 'details' | 'guides';
/** Which on-screen control the card points at (it gets a soft highlight ring). */
export type TourTarget = 'search' | 'guides' | 'toolbar' | null;

export interface TourStep {
  title: string;
  /** touch screens */
  touch: string;
  /** mouse */
  mouse: string;
  art: TourArt;
  target: TourTarget;
}

export const TOUR: TourStep[] = [
  {
    title: 'Dental anatomy in 3D',
    touch: 'Teeth, jaws, nerves and muscles you can turn and take apart. Free, no account. A study tool — not medical advice.',
    mouse: 'Teeth, jaws, nerves and muscles you can turn and take apart. Free, no account. A study tool — not medical advice.',
    art: 'hero',
    target: null,
  },
  {
    title: 'Turn and zoom',
    touch: 'Drag to turn · pinch to zoom · two fingers to move. Tap anything to select it.',
    mouse: 'Drag to turn · scroll to zoom · right-drag to move. Click anything to select it.',
    art: 'gestures',
    target: 'toolbar',
  },
  {
    title: 'Find anything',
    touch: 'Search a name, a tooth number (36 or #30), an abbreviation (IAN) or a word like “numb”.',
    mouse: 'Search a name, a tooth number (36 or #30), an abbreviation (IAN) or a word like “numb”. Press / to search.',
    art: 'search',
    target: 'search',
  },
  {
    title: 'Everything about it',
    touch: 'Each structure shows why it matters to dentists, what lies next to it — and for teeth, which nerve to numb.',
    mouse: 'Each structure shows why it matters to dentists, what lies next to it — and for teeth, which nerve to numb.',
    art: 'details',
    target: null,
  },
  {
    title: 'Learn with pictures',
    touch: 'Guides are short picture stories. Colours link each nerve to the teeth it supplies.',
    mouse: 'Guides are short picture stories. Colours link each nerve to the teeth it supplies.',
    art: 'guides',
    target: 'guides',
  },
];

/** Pictures used by the cards (served from public/). */
export const TOUR_IMAGES: Partial<Record<TourArt, string>> = {
  hero: '/tour-hero.jpg',
  details: '/shots/lower_first_molar_tooth_left.jpg',
  guides: '/shots/guides/nerve-supply-of-the-teeth-1.jpg',
};
