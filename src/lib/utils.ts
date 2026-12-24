// -- Other Library Imports --
import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

/*
 * The type roles of `app/type.css`. A title role carries family, size, line height, tracking and weight; an
 * Inter role carries size and line height only, so a weight class sits beside it.
 */
const twMerge = extendTailwindMerge<"type-title" | "type-text">({
   extend: {
      classGroups: {
         "type-title": ["type-page-title", "type-document-title", "type-section-title"],
         "type-text": ["type-name", "type-interface", "type-detail"],
      },
      conflictingClassGroups: {
         "type-title": ["type-text", "font-size", "leading", "tracking", "font-weight", "font-family"],
         "type-text": ["type-title", "font-size", "leading"],
         "font-size": ["type-title", "type-text"],
      },
   },
})

export function cn(...inputs: ClassValue[]) {
   return twMerge(clsx(inputs))
}

export function getCardTypeClass(type: string) {
   return `card-type-${type.toLowerCase().replace(/\s+/g, '-')}`;
}
