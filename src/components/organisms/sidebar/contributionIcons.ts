// -- Icon Imports --
import { Download, Edit, Eraser, Eye, FileDown, FileUp, Highlighter, Layers, Pencil, RefreshCw, Save, SaveAll, Trash2, Upload } from 'lucide-react';

// -- Type Imports --
import type { LucideIcon } from 'lucide-react';
import type { ContributionIcon } from '@/lib/workspaceKind/contributions';

/** The glyph of each icon a contribution can name. */
export const CONTRIBUTION_ICONS: Record<ContributionIcon, LucideIcon> = {
   download: Download,
   edit: Edit,
   eraser: Eraser,
   eye: Eye,
   fileDown: FileDown,
   fileUp: FileUp,
   highlighter: Highlighter,
   layers: Layers,
   pencil: Pencil,
   refresh: RefreshCw,
   save: Save,
   saveAll: SaveAll,
   trash: Trash2,
   upload: Upload,
};
