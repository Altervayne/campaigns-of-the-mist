/*
 * The board's Tools and Creation palette groups. The canvas owns the selection, the active tool and the drop
 * point, so most entries go through the one-shot board action request.
 */

// -- Hook Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Palette, SwatchBook, Layers, Combine, Skull, NotebookText, MousePointer2, Pen, Slash, Waypoints, Pentagon, Shapes, BoxSelect, Eraser, Brush, Highlighter, Square, Grip, Grid3x3, Rows3, Columns3, Hexagon, LocateFixed, RotateCcw, AlignStartVertical, AlignCenterVertical, AlignEndVertical, AlignStartHorizontal, AlignCenterHorizontal, AlignEndHorizontal, AlignHorizontalDistributeCenter, AlignVerticalDistributeCenter } from 'lucide-react';

// -- Store and Hook Imports --
import { useAppSettingsActions } from '@/lib/stores/appSettingsStore';
import { useAppGeneralStateActions } from '@/lib/stores/appGeneralStateStore';
import { CREATABLE_REGISTRY } from '@/lib/creation/creatableRegistry';
import { CHALLENGE_GAME_OPTIONS } from '@/lib/constants/gameVisuals';

// -- Type Imports --
import type { ScopedCommand } from '@/hooks/useCommandPaletteActions';

/** PascalCases a hyphenated creatable kind for a stable command id (`post-it` -> `PostIt`, `zone` -> `Zone`). */
function boardCommandId(kind: string): string {
   return kind.split('-').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join('');
}

export function useBoardCommands(): ScopedCommand[] {
   const { t: t } = useTranslation();
   const { toggleLayersPanel } = useAppSettingsActions();
   const { requestBoardAction } = useAppGeneralStateActions();

   return [
      // The board's sticky pointer tools, mirroring the top-left segment. Ephemeral (the canvas owns the
      // active tool), so both route through the same one-shot request bridge the creates use.
      { id: 'setToolSelect', scope: 'board', label: t('CommandPalette.commands.setToolSelect'), keywords: ['tool', 'select', 'pointer', 'move', 'board'], icon: MousePointer2, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('setTool:select') },
      { id: 'setToolPen', scope: 'board', label: t('CommandPalette.commands.setToolPen'), keywords: ['tool', 'pen', 'draw', 'pencil', 'sketch', 'ink', 'board'], icon: Pen, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('setTool:pen') },
      { id: 'setToolLine', scope: 'board', label: t('CommandPalette.commands.setToolLine'), keywords: ['tool', 'line', 'straight', 'segment', 'shape', 'draw', 'board'], icon: Slash, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('setTool:line') },
      { id: 'setToolFreeformPolygon', scope: 'board', label: t('CommandPalette.commands.setToolFreeformPolygon'), keywords: ['tool', 'freeform', 'polygon', 'shape', 'vertices', 'draw', 'board'], icon: Waypoints, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('setTool:freeformPolygon') },
      { id: 'setToolRegularPolygon', scope: 'board', label: t('CommandPalette.commands.setToolRegularPolygon'), keywords: ['tool', 'regular', 'polygon', 'shape', 'pentagon', 'hexagon', 'draw', 'board'], icon: Pentagon, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('setTool:regularPolygon') },
      { id: 'setToolShape', scope: 'board', label: t('CommandPalette.commands.setToolShape'), keywords: ['tool', 'shape', 'circle', 'square', 'ellipse', 'rectangle', 'fill', 'draw', 'board'], icon: Shapes, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('setTool:shape') },
      { id: 'setToolTransform', scope: 'board', label: t('CommandPalette.commands.setToolTransform'), keywords: ['tool', 'transform', 'select', 'move', 'strokes', 'draw', 'board'], icon: BoxSelect, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('setTool:transform') },
      { id: 'setToolEraser', scope: 'board', label: t('CommandPalette.commands.setToolEraser'), keywords: ['tool', 'eraser', 'erase', 'rub', 'delete', 'draw', 'board'], icon: Eraser, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('setTool:eraser') },
      // Brush picks double as the pen tool (the canvas switches to pen on a brush request).
      { id: 'setBrushPen', scope: 'board', label: t('CommandPalette.commands.setBrushPen'), keywords: ['brush', 'pen', 'draw', 'ink', 'thin', 'board'], icon: Pen, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('setBrush:pen') },
      { id: 'setBrushBrush', scope: 'board', label: t('CommandPalette.commands.setBrushBrush'), keywords: ['brush', 'calligraphy', 'nib', 'draw', 'ink', 'board'], icon: Brush, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('setBrush:brush') },
      { id: 'setBrushHighlighter', scope: 'board', label: t('CommandPalette.commands.setBrushHighlighter'), keywords: ['brush', 'highlighter', 'highlight', 'draw', 'ink', 'board'], icon: Highlighter, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('setBrush:highlighter') },
      // The background grid styles, mirroring the toolbar grid selector. Each swaps the whole grid via the
      // one-shot bridge (the canvas owns the board's grid state).
      { id: 'setGridNone', scope: 'board', label: t('CommandPalette.commands.setGridNone'), keywords: ['grid', 'none', 'off', 'blank', 'board'], icon: Square, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('setGrid:none') },
      { id: 'setGridDots', scope: 'board', label: t('CommandPalette.commands.setGridDots'), keywords: ['grid', 'dots', 'board'], icon: Grip, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('setGrid:dots') },
      { id: 'setGridCrosshatch', scope: 'board', label: t('CommandPalette.commands.setGridCrosshatch'), keywords: ['grid', 'crosshatch', 'lines', 'both', 'graph', 'board'], icon: Grid3x3, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('setGrid:lines') },
      { id: 'setGridHorizontalLines', scope: 'board', label: t('CommandPalette.commands.setGridHorizontalLines'), keywords: ['grid', 'horizontal', 'lines', 'rows', 'rules', 'board'], icon: Rows3, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('setGrid:h-lines') },
      { id: 'setGridVerticalLines', scope: 'board', label: t('CommandPalette.commands.setGridVerticalLines'), keywords: ['grid', 'vertical', 'lines', 'columns', 'rules', 'board'], icon: Columns3, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('setGrid:v-lines') },
      { id: 'setGridHex', scope: 'board', label: t('CommandPalette.commands.setGridHex'), keywords: ['grid', 'hex', 'hexagon', 'honeycomb', 'hive', 'board'], icon: Hexagon, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('setGrid:hex') },
      // The surface textures, mirroring the board-surface menu tiles. Each sets the board's texture (keeping any fill) via the bridge.
      { id: 'setTextureNone', scope: 'board', label: t('CommandPalette.commands.setTextureNone'), keywords: ['surface', 'texture', 'none', 'off', 'smooth', 'board'], icon: Palette, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('setTexture:none') },
      { id: 'setTexturePaper', scope: 'board', label: t('CommandPalette.commands.setTexturePaper'), keywords: ['surface', 'texture', 'paper', 'parchment', 'mottle', 'board'], icon: SwatchBook, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('setTexture:paper') },
      { id: 'setTextureLinen', scope: 'board', label: t('CommandPalette.commands.setTextureLinen'), keywords: ['surface', 'texture', 'linen', 'cloth', 'weave', 'fabric', 'board'], icon: SwatchBook, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('setTexture:linen') },
      // No coordinate rides the one-shot bridge, so this just focuses the bar's X field for the user to type.
      { id: 'jumpToCoordinate', scope: 'board', label: t('CommandPalette.commands.jumpToCoordinate'), keywords: ['jump', 'go', 'goto', 'coordinate', 'position', 'center', 'navigate', 'pan', 'board'], icon: LocateFixed, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('focusJumpToCoordinate') },
      // The layers panel is a plain appSettings toggle (no board instance needed), like the dice tray.
      { id: 'toggleLayersPanel', scope: 'board', label: t('CommandPalette.commands.toggleLayersPanel'), keywords: ['layers', 'panel', 'stack', 'z-order', 'order', 'elements', 'board'], icon: Layers, group: t('CommandPalette.groups.tools'), action: toggleLayersPanel },
      // Merge needs the live selection, so it rides the request bridge and reuses the footer's mergeable
      // reasoning (no-op + toast if the current selection isn't a contiguous drawing run).
      { id: 'mergeSelectedLayers', scope: 'board', label: t('CommandPalette.commands.mergeSelectedLayers'), keywords: ['merge', 'combine', 'flatten', 'layers', 'drawings', 'board'], icon: Combine, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('mergeSelectedLayers') },
      { id: 'resetRotation', scope: 'board', label: t('CommandPalette.commands.resetRotation'), keywords: ['reset', 'rotation', 'rotate', 'angle', 'orientation', 'straighten', 'unrotate', 'board'], icon: RotateCcw, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('resetRotation') },
      // Align / distribute the current multi-selection to its bounding box. The canvas owns the selection,
      // so each routes through the request bridge; align no-ops under 2 items, distribute under 3.
      { id: 'alignLeft', scope: 'board', label: t('CommandPalette.commands.alignLeft'), keywords: ['align', 'left', 'edge', 'selection', 'board'], icon: AlignStartVertical, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('align:left') },
      { id: 'alignCenterX', scope: 'board', label: t('CommandPalette.commands.alignCenterX'), keywords: ['align', 'center', 'horizontal', 'middle', 'selection', 'board'], icon: AlignCenterVertical, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('align:centerX') },
      { id: 'alignRight', scope: 'board', label: t('CommandPalette.commands.alignRight'), keywords: ['align', 'right', 'edge', 'selection', 'board'], icon: AlignEndVertical, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('align:right') },
      { id: 'alignTop', scope: 'board', label: t('CommandPalette.commands.alignTop'), keywords: ['align', 'top', 'edge', 'selection', 'board'], icon: AlignStartHorizontal, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('align:top') },
      { id: 'alignMiddleY', scope: 'board', label: t('CommandPalette.commands.alignMiddleY'), keywords: ['align', 'middle', 'vertical', 'center', 'selection', 'board'], icon: AlignCenterHorizontal, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('align:middleY') },
      { id: 'alignBottom', scope: 'board', label: t('CommandPalette.commands.alignBottom'), keywords: ['align', 'bottom', 'edge', 'selection', 'board'], icon: AlignEndHorizontal, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('align:bottom') },
      { id: 'distributeHorizontal', scope: 'board', label: t('CommandPalette.commands.distributeHorizontal'), keywords: ['distribute', 'spread', 'horizontal', 'space', 'gaps', 'even', 'selection', 'board'], icon: AlignHorizontalDistributeCenter, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('distribute:horizontal') },
      { id: 'distributeVertical', scope: 'board', label: t('CommandPalette.commands.distributeVertical'), keywords: ['distribute', 'spread', 'vertical', 'space', 'gaps', 'even', 'selection', 'board'], icon: AlignVerticalDistributeCenter, group: t('CommandPalette.groups.tools'), action: () => requestBoardAction('distribute:vertical') },
      // One board challenge command per game (mirroring the toolbar/radial submenu). The board mints its own
      // copy (no drawer source) and auto-opens the Expanded overlay; the active canvas consumes the request
      // since it owns the drop point + selection/expand state.
      ...CHALLENGE_GAME_OPTIONS.map((game) => ({
         id: `createChallengeOnBoard_${game}`,
         scope: 'board' as const,
         label: t('CommandPalette.commands.createChallengeCardForGame', { game: t(`Drawer.Types.${game}`) }),
         keywords: ['challenge', 'threat', 'adversary', 'card', 'create', 'new', 'board', game],
         icon: Skull,
         group: t('CommandPalette.groups.creation'),
         action: () => requestBoardAction(`createChallenge:${game}`),
      })),
      // The board-native element create commands, mirroring the toolbar/radial. Icon + label come from
      // the shared registry so the palette can't drift from the other surfaces; each drops at view center
      // via the same `create:<kind>` bridge (the canvas owns the drop point).
      ...CREATABLE_REGISTRY.map((entry) => ({
         id: `create${boardCommandId(entry.kind)}OnBoard`,
         scope: 'board' as const,
         label: t(`BoardView.${entry.labelKey}`),
         keywords: ['create', 'new', 'board', entry.kind],
         icon: entry.icon,
         group: t('CommandPalette.groups.creation'),
         action: () => requestBoardAction(`create:${entry.kind}`),
      })),
      // Embed an EXISTING saved note as a live reference tile: pick a note on the next page, then the canvas
      // drops it at view center (it owns the drop point, like the create commands).
      { id: 'embedNote', scope: 'board', label: t('CommandPalette.commands.embedNote'), keywords: ['embed', 'note', 'handout', 'document', 'reference', 'board'], icon: NotebookText, group: t('CommandPalette.groups.creation'), pageId: 'embedNote' },
   ];
}
