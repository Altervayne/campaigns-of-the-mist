// -- Type Imports --
import type { ReactNode } from 'react';

/*
 * A carded block used to group the tag editor's fields into readable sections. Subtle framing on a faint
 * surface with consistent inner spacing; an optional uppercase title (omitted where the content carries its
 * own header).
 */
export function TagEditorSection({ title, children }: { title?: string; children: ReactNode }) {
   return (
      <section className="flex flex-col gap-3 rounded-md border border-border/60 bg-muted/30 p-4">
         {title && <h3 className="text-[0.6rem] font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3>}
         {children}
      </section>
   );
}
