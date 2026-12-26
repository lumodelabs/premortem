'use client';
import { useEffect, useRef, useState } from 'react';
import { shortKey } from '../lib/format';
import { Icon } from './Icon';

export function KeyChip({ publicKey, plain }: { publicKey: string; /** No copy button, for use inside a clickable row. */ plain?: boolean }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const key = <code className="code whitespace-nowrap" title={publicKey}>{shortKey(publicKey)}</code>;
  if (plain) return key;
  async function copy() {
    try {
      await navigator.clipboard.writeText(publicKey);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1400);
    } catch { /* clipboard unavailable */ }
  }
  return (
    <span className="inline-flex items-center">
      {key}
      <button type="button" onClick={copy} data-copy={publicKey} aria-label={copied ? 'Copied' : 'Copy public key'} className="-my-2.5 grid size-11 place-items-center text-mute transition-[color,transform] duration-150 hover:text-ink motion-safe:active:scale-90">
        <Icon name={copied ? 'check' : 'copy'} />
      </button>
    </span>
  );
}
