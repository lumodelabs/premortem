import { VerdictBanner } from './VerdictBanner';

/** The question every result answers. */
export function EmptyState() {
  return (
    <VerdictBanner title="Will it survive on-chain?" beat="solid" run="faint">
      <p className="max-w-[600px] text-pretty text-mute">Paste a Mina zkApp transaction. We run it against the real chain state and show you where it dies, before you send it.</p>
    </VerdictBanner>
  );
}
