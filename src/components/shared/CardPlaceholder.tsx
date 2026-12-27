import { Bone } from "@/components/ui/Skeleton";

/**
 * Holds the space of a dashboard card whose data arrives after the first paint, so the cards below it do not
 * jump when it appears (layout shift). `className` carries the min-heights measured for the loaded card
 * (mobile first, `sm:` and up for the wider layout).
 *
 * A placeholder must not wait for anything itself, not even for its own translation: the page passes the label. When the
 * card is ready before its placeholder, the browser is told to fill a placeholder that is already gone, and the page
 * throws "Cannot read properties of null (reading 'parentNode')".
 */
export default function CardPlaceholder({ label, className }: { label: string; className: string }) {
  return (
    <section aria-busy="true" aria-label={label} className={`bg-white rounded-xl border border-primary/5 shadow-sm p-5 space-y-3 ${className}`}>
      <Bone className="h-6 w-1/2" />
      <Bone className="h-4 w-full" />
      <Bone className="h-4 w-5/6" />
    </section>
  );
}
