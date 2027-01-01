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

export const IconShare = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden {...P}>
    <path d="M12 15V3.5" />
    <path d="m7.5 8 4.5-4.5L16.5 8" />
    <path d="M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5" />
  </svg>
);
export const IconPage = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden {...P}>
    <path d="M6.5 3h7l4 4v12.5a1.5 1.5 0 0 1-1.5 1.5H6.5A1.5 1.5 0 0 1 5 19.5v-15A1.5 1.5 0 0 1 6.5 3Z" />
    <path d="M13.5 3v4h4M8.5 12h7M8.5 15.5h7" />
  </svg>
);
export const IconNeighbours = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden {...P}>
    <circle cx="12" cy="12" r="3.2" />
    <circle cx="5" cy="6" r="1.8" />
    <circle cx="19" cy="7" r="1.8" />
    <circle cx="17.5" cy="18.5" r="1.8" />
    <circle cx="5.5" cy="17.5" r="1.8" />
  </svg>
);
export const IconPlay = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden fill="currentColor">
    <path d="M8 5.5v13a1 1 0 0 0 1.53.85l10.4-6.5a1 1 0 0 0 0-1.7L9.53 4.65A1 1 0 0 0 8 5.5Z" />
  </svg>
);
export const IconPause = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden fill="currentColor">
    <rect x="6" y="5" width="4.2" height="14" rx="1.2" />
    <rect x="13.8" y="5" width="4.2" height="14" rx="1.2" />
  </svg>
);
export const IconCheck = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden {...P}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);
export const IconSound = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden {...P}>
    <path d="M4 9.5v5h3.2L12 18.5v-13L7.2 9.5H4ZM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" />
  </svg>
);
export const IconReplay = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden {...P}>
    <path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 4.5v4h4" />
  </svg>
);
