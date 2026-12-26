import { Icon } from './Icon';
import { Pulse } from './Pulse';

const stages = ['Fetching accounts and network state', 'Mirroring state', 'Applying transaction'];

/** The same line as a result, while it is still being written. */
export function StageProgress({ current }: { current: 0 | 1 | 2 }) {
  return (
    <ol aria-label="Progress">
      {stages.map((name, i) => (
        <li key={name} className="lane" aria-current={i === current ? 'step' : undefined}>
          <Pulse beat={i < current ? 'solid' : i === current ? 'writing' : 'faint'} />
          <div className={`flex min-h-31 items-center justify-between gap-4 border-t border-rule ${i > current ? 'text-mute' : ''}`}>
            <span className="title-3">{name}</span>
            <span className={`inline-flex items-center gap-1.5 label whitespace-nowrap ${i < current ? 'text-alive' : ''}`}>{i < current ? <><Icon name="check" />Done</> : i === current ? 'Working' : 'Waiting'}</span>
          </div>
        </li>
      ))}
    </ol>
  );
}
