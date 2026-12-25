import { useState } from 'react';
import { IconReset, IconShare } from './icons';
import { shareView } from './share';
import { useAtlas, type ViewName } from './store';

const VIEWS: { id: ViewName; label: string }[] = [
  { id: 'front', label: 'Front' },
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
  { id: 'top', label: 'Top' },
  { id: 'bottom', label: 'Below' },
];

export function Toolbar() {
  const { state, dispatch } = useAtlas();
  const [shared, setShared] = useState<'' | 'copied' | 'failed'>('');
  return (
    <div className="atlas-toolbar" role="toolbar" aria-label="View">
      {/* Phone: one compact picker instead of five buttons */}
      <label className="atlas-tb-select">
        <span className="sr-only">Camera view</span>
        <select
          value=""
          onChange={(e) => {
            if (e.target.value) dispatch({ type: 'view', view: e.target.value as ViewName });
          }}
        >
          <option value="" disabled>
            View
          </option>
          {VIEWS.map((v) => (
            <option key={v.id} value={v.id}>
              {v.label}
            </option>
          ))}
        </select>
      </label>
      <div className="atlas-tb-group" aria-label="Camera views">
        {VIEWS.map((v) => (
          <button key={v.id} onClick={() => dispatch({ type: 'view', view: v.id })} title={`${v.label} view`}>
            {v.label}
          </button>
        ))}
      </div>
      <span className="atlas-tb-sep" />
      <button
        className="atlas-tb-toggle"
        aria-pressed={state.xray}
        onClick={() => dispatch({ type: 'xray', on: !state.xray })}
        title="Make bone, muscle and soft tissue see-through"
      >
        See-through
      </button>
      <button className="atlas-tb-toggle" aria-pressed={state.mouth} onClick={() => dispatch({ type: 'mouth', on: !state.mouth })} title="Open the mouth: look at the tongue side, the palate and the biting surfaces">
        Open mouth
      </button>
      <button
        className="atlas-tb-toggle"
        aria-pressed={state.landmarks}
        onClick={() => dispatch({ type: 'landmarks', on: !state.landmarks })}
        title="Show bony landmarks"
      >
        Landmarks
      </button>
      <span className="atlas-tb-sep" />
      <button
        onClick={async () => {
          const r = await shareView('Odont – 3D dental anatomy');
          if (r === 'copied' || r === 'failed') {
            setShared(r);
            setTimeout(() => setShared(''), 2200);
          }
        }}
        title="Share a link to exactly this view"
        aria-label="Share this view"
        className="atlas-tb-share"
      >
        <IconShare />
        <span className="atlas-tb-share-label">{shared === 'copied' ? 'Link copied' : shared === 'failed' ? 'Copy failed' : 'Share'}</span>
      </button>
      <button onClick={() => dispatch({ type: 'reset' })} title="Reset view and layers" aria-label="Reset">
        <IconReset />
      </button>
    </div>
  );
}
