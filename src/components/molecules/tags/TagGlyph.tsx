// -- Utils Imports --
import { cn } from '@/lib/utils';
import { resolvePortalIcon } from '@/lib/board/portalIcons';
import { readableTextColor } from '@/lib/color';

// -- Hook Imports --
import { useAssetObjectUrl } from '@/hooks/useAssetObjectUrl';

// -- Type Imports --
import type { TagRecord } from '@/lib/tags/tagRecords';

interface TagGlyphProps {
   tag: Pick<TagRecord, 'icon' | 'imageAssetHash' | 'color'>;
   className?: string;
   /** Drops the framed box (border + surface), rendering just the mark to fill the box; for use inside a tinted chip. */
   bare?: boolean;
   /** Overrides the icon color (an image is unaffected); defaults to the tag's own accent. */
   iconColor?: string;
}

/*
 * A tag's leading identity mark: its owned image when it has one, else its lucide icon glyph. A framed mark with
 * an accent fills the box with that accent and flips the icon to a readable contrast; without one it rests on a
 * neutral surface. Sized by the caller via `className`; the framed box is drawn here so every surface (rows,
 * editor, restore section) renders a tag identically. `bare` drops the frame - the mark sits directly inside a
 * host chip that owns the fill (icon color supplied via `iconColor`). An image ignores color entirely.
 */
export function TagGlyph({ tag, className, bare = false, iconColor }: TagGlyphProps) {
   const { url } = useAssetObjectUrl(tag.imageAssetHash);
   const Icon = resolvePortalIcon(tag.icon);
   const filled = !bare && !!tag.color;
   const color = iconColor ?? (filled ? readableTextColor(tag.color as string) : tag.color ?? undefined);

   return (
      <span
         className={cn(
            'flex shrink-0 items-center justify-center overflow-hidden text-foreground',
            bare ? 'rounded-sm' : filled ? 'rounded-md border' : 'rounded-md border border-border bg-muted',
            className,
         )}
         style={filled ? { backgroundColor: tag.color as string, borderColor: tag.color as string } : undefined}
      >
         {tag.imageAssetHash && url ? (
            <img src={url} alt="" className="h-full w-full object-cover" />
         ) : (
            // The glyph is dynamically resolved from the stored icon name (static-components is a false positive).
            // eslint-disable-next-line react-hooks/static-components
            <Icon className={bare ? 'h-full w-full' : 'h-1/2 w-1/2'} style={color ? { color } : undefined} />
         )}
      </span>
   );
}
