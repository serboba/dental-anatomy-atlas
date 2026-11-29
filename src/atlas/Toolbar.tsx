import { IconReset } from './icons';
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
  return (
    <div className="atlas-toolbar" role="toolbar" aria-label="View">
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
        X-ray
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
      <button onClick={() => dispatch({ type: 'reset' })} title="Reset view and layers" aria-label="Reset">
        <IconReset />
      </button>
    </div>
  );
}
