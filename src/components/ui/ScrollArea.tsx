/**
 * A box that scrolls sideways, for tables wider than a phone. It takes the keyboard focus, so the part outside the
 * screen can also be reached without a mouse or a finger; `label` says what it holds.
 */
export default function ScrollArea({ label, className = "", children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className={`overflow-x-auto focus-visible:outline-2 focus-visible:outline-secondary ${className}`}>
      {children}
    </div>
  );
}
