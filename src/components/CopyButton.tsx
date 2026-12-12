import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

export function CopyButton({ getText, label = 'Copy', className = 'icon-btn' }: { getText: () => string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(getText());
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    } catch { /* clipboard blocked */ }
  };
  return (
    <button type="button" className={className} onClick={copy} title={label} aria-label={label}>
      {done ? <Check size={15} /> : <Copy size={15} />}
      {className.includes('with-text') && <span>{done ? 'Copied' : label}</span>}
    </button>
  );
}
