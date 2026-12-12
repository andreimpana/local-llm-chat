const fmtK = (n: number) => (n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'K' : String(n));

// A small ring showing how much of the model's context window this chat uses.
export function ContextMeter({ used, max }: { used: number; max: number }) {
  if (!used) return null;
  const pct = Math.min(1, used / max);
  const warn = pct > 0.8;
  const r = 7, c = 2 * Math.PI * r;
  const title = warn
    ? 'This chat is nearly filling the context window. Older messages will soon be forgotten: start a new chat or raise the context size in Settings.'
    : `This chat uses ${used.toLocaleString()} of ${max.toLocaleString()} tokens of context.`;
  return (
    <div className={`ctx-meter ${warn ? 'warn' : ''}`} title={title}>
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
        <circle cx="9" cy="9" r={r} className="track" />
        <circle cx="9" cy="9" r={r} className="fill" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} transform="rotate(-90 9 9)" />
      </svg>
      <span>{fmtK(used)} / {fmtK(max)}</span>
    </div>
  );
}
