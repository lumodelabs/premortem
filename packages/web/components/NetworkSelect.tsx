import { type Network, networkReady } from '../lib/network';
const options = [['mainnet', 'Mainnet'], ['devnet', 'Devnet'], ['custom', 'Custom URL']] as const;
const demo = ['demo', 'Demo chain'] as const;

export function NetworkSelect({ value, onChange }: { value: Network; onChange: (n: Network) => void }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="sr-only">Network</legend>
      <div className="flex gap-5">
        {(value.kind === 'demo' ? [...options, demo] : options).map(([kind, text]) => (
          <button key={kind} type="button" aria-pressed={value.kind === kind} onClick={() => onChange(kind === 'custom' ? { kind, url: '' } : { kind })}
            className={`min-h-11 border-b-2 label transition-colors duration-150 motion-safe:active:translate-y-px ${value.kind === kind ? 'border-ink text-ink' : 'border-transparent text-mute hover:border-edge hover:text-ink'}`}>{text}</button>
        ))}
      </div>
      {value.kind === 'custom' && (<>
        <input type="url" value={value.url} onChange={(e) => onChange({ kind: 'custom', url: e.target.value })} placeholder="https://…/graphql" aria-label="GraphQL endpoint"
          className="min-h-12 w-full rounded-panel border-[1.5px] border-edge bg-panel px-4 code transition-colors duration-150 placeholder:text-mute hover:border-ink" aria-invalid={value.url !== '' && !networkReady(value)} aria-describedby="url-status" />
        <p id="url-status" role="status" className="text-mute">{networkReady(value) ? '' : 'Use the full address, starting with https://'}</p>
      </>)}
    </fieldset>
  );
}
