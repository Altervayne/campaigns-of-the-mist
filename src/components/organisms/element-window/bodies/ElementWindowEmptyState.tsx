/** Muted bracketed copy centered over an element that has nothing to show yet. Pointer-transparent. */
export function ElementWindowEmptyState({ label }: { label: string }) {
   return (
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4 text-center text-sm italic text-muted-foreground">
         {label}
      </div>
   );
}
