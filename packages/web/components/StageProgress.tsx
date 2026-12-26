import { useEffect, useState } from 'react';
import { Icon } from './Icon';
import { Pulse } from './Pulse';

/** After this long, say that waiting is normal. Checking a proof on a server that has just started takes about 40 s. */
export const SLOW_AFTER_MS = 8000;
export const slowNote = 'Still running. The first proof check on a new server can take up to 40 seconds.';

const stages = ['Fetching accounts and network state', 'Mirroring state', 'Applying transaction'];

/** The same line as a result, while it is still being written. */
export function StageProgress({ current }: { current: 0 | 1 | 2 }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  return (<>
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
    {slow && <div className="lane"><span /><p role="status" className="max-w-[620px] py-6 text-pretty text-mute">{slowNote}</p></div>}
  </>);
}
