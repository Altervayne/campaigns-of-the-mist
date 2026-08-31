// -- React Imports --
import { memo, useEffect, useMemo } from 'react';

// -- Hook Imports --
import { useMapTileLoader } from './useMapTileLoader';

// -- Tiling Imports --
import { showFullRes, tileGrid, tileKey, visibleTiles } from '@/lib/maps/mapTiling';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapNode, MapTileset } from '@/lib/types/map';
import type { TilePlacement } from '@/lib/maps/mapTiling';

/*
 * The full-res tile overlay for a tiled map, mounted inside the world-transform layer over the overview
 * base. It renders NOTHING until the camera zooms past the overview's resolution; then it mounts only the
 * tiles covering the viewport (center-out), so the element count tracks the view, not the map. A tile not
 * yet loaded simply doesn't render - the overview shows through as its placeholder. Object-URL tiles are
 * LRU-capped and revoked by the loader.
 */

interface MapTilesProps {
   map: MapNode & { dims: NonNullable<MapNode['dims']>; tileset: MapTileset; imageAssetHash: string };
   viewport: Viewport;
   clip: { width: number; height: number };
}

export const MapTiles = memo(function MapTiles({ map, viewport, clip }: MapTilesProps) {
   const { dims, tileset, imageAssetHash: sourceHash } = map;
   const loader = useMapTileLoader();
   const { request, getUrl, version } = loader;

   const grid = useMemo(() => tileGrid(dims), [dims]);

   // The visible full-res tiles, only once zoomed past the overview resolution.
   const placements = useMemo<TilePlacement[]>(() => {
      if (!showFullRes(viewport.zoom, dims, tileset.overview)) return [];
      return visibleTiles(viewport, clip, dims, grid);
   }, [viewport, clip, dims, tileset.overview, grid]);

   // Fetch whatever is visible (loaded/in-flight keys are skipped inside the loader).
   useEffect(() => {
      if (placements.length > 0) request(placements.map((tile) => tileKey(sourceHash, tile.col, tile.row)));
   }, [placements, request, sourceHash]);

   // Re-derive on tile arrival (`version`) so newly-loaded tiles mount.
   const rendered = useMemo(
      () =>
         placements.map((tile) => {
            const url = getUrl(tileKey(sourceHash, tile.col, tile.row));
            return url ? <Tile key={`${tile.col}_${tile.row}`} placement={tile} url={url} /> : null;
         }),
      // `version` is intentionally a dependency: it changes as urls resolve.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [placements, sourceHash, getUrl, version],
   );

   return <>{rendered}</>;
});

const Tile = memo(function Tile({ placement, url }: { placement: TilePlacement; url: string }) {
   return (
      <img
         src={url}
         alt=""
         draggable={false}
         className="pointer-events-none absolute max-w-none select-none"
         style={{ left: placement.worldX, top: placement.worldY, width: placement.worldW, height: placement.worldH }}
      />
   );
});
