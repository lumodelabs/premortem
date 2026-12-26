import type { ReactNode } from 'react';
import { VerdictBanner } from './VerdictBanner';

type Props =
  | { kind: 'network'; network: string; endpoint: string; message: string; actions: ReactNode }
  | { kind: 'unexpected'; message: string; actions: ReactNode; onCopy: ReactNode };

/** Not a result, and it says so. The line is cut, not flat: nothing died, we just cannot see. */
export function ErrorState(p: Props) {
  return (
    <VerdictBanner title={p.kind === 'network' ? `${p.network} did not answer` : 'We broke, not your transaction'} beat="cut" actions={p.actions}>
      <p className="max-w-[620px] text-pretty">{p.kind === 'network' ? 'Nothing was simulated, so this says nothing about your transaction. It is still here.' : 'Something failed on our side. This says nothing about your transaction. It is still here.'}</p>
      <div role="alert" className="mt-5 flex flex-col gap-1 rounded-panel bg-panel px-5 py-4 code [overflow-wrap:anywhere]">
        {p.kind === 'network' && <span>{p.endpoint}</span>}
        <span className="text-mute">{p.message}</span>
        {p.kind === 'unexpected' && <span className="font-sans">{p.onCopy}</span>}
      </div>
    </VerdictBanner>
  );
}
