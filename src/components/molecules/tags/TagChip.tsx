// -- Basic UI Imports --
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

// -- Component Imports --
import { TagGlyph } from './TagGlyph';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { readableTextColor } from '@/lib/color';

// -- Type Imports --
import type { CSSProperties } from 'react';
import type { TagRecord } from '@/lib/tags/tagRecords';

/** The tag fields a chip renders from; a full record satisfies it. */
export type TagChipTag = Pick<TagRecord, 'name' | 'icon' | 'imageAssetHash' | 'color' | 'display'> &
   Partial<Pick<TagRecord, 'description'>>;

export type TagChipSize = 'sm' | 'md';

/** Per-size geometry: the icon-only square, the pill padding, and the mark inside each. */
const SIZES: Record<TagChipSize, { chip: string; pill: string; glyph: string }> = {
   sm: { chip: 'h-5 w-5', pill: 'gap-1 px-1.5 py-0.5 text-[11px]', glyph: 'h-3 w-3' },
   md: { chip: 'h-6 w-6', pill: 'gap-1.5 px-2 py-0.5 text-xs', glyph: 'h-3.5 w-3.5' },
};

/*
 * The single component that renders a tag ON an element (the drawer, maps, and any future surface). It obeys the
 * tag's `display`: an icon-only chip whose name shows in a hover tooltip, a pill with the mark and label, or a
 * label-only pill. A set accent color fills the chip with a legible text color; an unset color falls back to a
 * neutral theme surface. Corners follow the app's theme radius, so a custom theme's roundness carries through.
 */
export function TagChip({ tag, size = 'md' }: { tag: TagChipTag; size?: TagChipSize }) {
   const geometry = SIZES[size];
   const mode = tag.display ?? 'full';
   const name = tag.name ?? '';

   // A set color fills the chip solid with a readable text color; an unset color rests on a neutral theme surface.
   const filled = Boolean(tag.color);
   const fillStyle: CSSProperties | undefined = tag.color
      ? { backgroundColor: tag.color, borderColor: tag.color, color: readableTextColor(tag.color) }
      : undefined;
   const neutralClass = 'border-border bg-muted text-foreground';

   if (mode === 'icon') {
      return (
         <Tooltip>
            <TooltipTrigger asChild>
               <span
                  className={cn(
                     'inline-flex shrink-0 items-center justify-center rounded-md border p-0.5',
                     !filled && neutralClass,
                     geometry.chip,
                  )}
                  style={fillStyle}
               >
                  <TagGlyph
                     tag={tag}
                     bare
                     iconColor={filled ? readableTextColor(tag.color as string) : undefined}
                     className="h-full w-full"
                  />
               </span>
            </TooltipTrigger>
            <TooltipContent>
               <span>{name}</span>
               {tag.description && <span className="mt-0.5 block text-xs opacity-80">{tag.description}</span>}
            </TooltipContent>
         </Tooltip>
      );
   }

   return (
      <span
         className={cn(
            'inline-flex min-w-0 shrink-0 items-center rounded-md border font-medium',
            !filled && neutralClass,
            geometry.pill,
         )}
         style={fillStyle}
      >
         {mode === 'full' && (
            <TagGlyph
               tag={tag}
               bare
               iconColor={filled ? readableTextColor(tag.color as string) : undefined}
               className={cn('shrink-0', geometry.glyph)}
            />
         )}
         <span className="truncate">{name}</span>
      </span>
   );
}
