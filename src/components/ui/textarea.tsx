import * as React from "react"

import { cn } from "@/lib/utils"
import { useScrollerAttach } from "./useScrollerAttach"

function Textarea({ className, ref, ...props }: React.ComponentProps<"textarea">) {
  // The field owns its scroll, so the themed bar is attached directly (a <Scroller> can't wrap it). The
  // internal ref merges with any forwarded ref so callers still reach the element.
  const innerRef = React.useRef<HTMLTextAreaElement | null>(null)
  useScrollerAttach(innerRef)

  const setRef = React.useCallback(
    (node: HTMLTextAreaElement | null) => {
      innerRef.current = node
      if (typeof ref === "function") ref(node)
      else if (ref) ref.current = node
    },
    [ref],
  )

  return (
    <textarea
      ref={setRef}
      data-slot="textarea"
      className={cn(
        "border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:bg-input/30 flex field-sizing-content min-h-16 w-full rounded-md border bg-transparent px-3 py-2 text-base shadow-xs transition-[color,box-shadow] outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
