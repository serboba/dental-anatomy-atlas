// Small stroke icons (24px grid, currentColor).
const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export const IconSearch = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden {...P}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);
export const IconEye = ({ off = false }: { off?: boolean }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden {...P}>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="3" />
    {off && <path d="M4 4l16 16" />}
  </svg>
);
export const IconChevron = ({ open }: { open: boolean }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden {...P} style={{ transform: open ? 'rotate(90deg)' : undefined, transition: 'transform 150ms' }}>
    <path d="m9 6 6 6-6 6" />
  </svg>
);
export const IconClose = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden {...P}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);
export const IconFocus = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden {...P}>
    <path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4" />
    <circle cx="12" cy="12" r="2.5" />
  </svg>
);
export const IconIsolate = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden {...P}>
    <circle cx="12" cy="12" r="4" />
    <circle cx="12" cy="12" r="9" strokeDasharray="2.5 3" />
  </svg>
);
export const IconReset = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden {...P}>
    <path d="M4 12a8 8 0 1 0 2.4-5.7" />
    <path d="M4 4v4h4" />
  </svg>
);
export const IconBack = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden {...P}>
    <path d="M15 6l-6 6 6 6" />
  </svg>
);

export function IconGuides() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="4" width="18" height="14" rx="3" />
      <path d="M10 8.5v5l4-2.5-4-2.5Z" fill="currentColor" stroke="none" />
      <path d="M8 21h8" />
    </svg>
  );
}
