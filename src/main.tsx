import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';

// The anatomy atlas is the public site. The surgery prototype stays available at #/surgery
// (not linked from the atlas) until its content has been reviewed.
const AtlasApp = lazy(() => import('./atlas/AtlasApp'));
const SurgeryApp = lazy(() => import('./App'));

const isSurgery = window.location.hash.startsWith('#/surgery');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={null}>{isSurgery ? <SurgeryApp /> : <AtlasApp />}</Suspense>
  </StrictMode>,
);
