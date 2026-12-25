// What belongs to each feature a build can leave out. The build's own guard, the lint rule and the tests of a reduced
// version all read it, so they agree on what ties shared code to a feature.
//
// Paths are relative to the repository, with `*` inside one folder and `**` across folders. A file matching
// `gated` and not `shared` belongs to the feature.
//
// `shared` lists the model, which every build keeps so stored rows and imported files stay readable: the record
// shapes, the storage of image and pdf bytes, the pure readers of a document, the import and export transforms, and
// the table reads that tell the image sweep which covers to keep. Types in `src/lib/types/` and the Dexie schema are
// shared by not being listed at all.
//
// `libraries` lists the packages nothing but the feature uses.

import { readFileSync, readdirSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));

const FEATURES = {
   maps: {
      definition: 'src/features/maps.ts',
      gated: [
         'src/features/ui/maps.ts',
         'src/lib/maps/**',
         'src/lib/stores/mapStore.ts',
         'src/lib/workspaceKind/mapKind.ts',
         'src/lib/tutorial/definitions/desktop.maps.ts',
         'src/lib/tutorial/demo/demoMap*',
         'src/lib/tutorial/runMapTutorialAction.ts',
         'src/components/organisms/map/**',
         'src/components/organisms/drawer/MapPreview.tsx',
         'src/components/organisms/sidebar/MapModeToggle.tsx',
         'src/components/organisms/tabs/MapTab*',
         'src/components/molecules/MapUndoRedoControls.tsx',
         'src/components/molecules/links/Map*',
         'src/components/molecules/workspace-picker/Map*',
         'src/hooks/command-palette/useMapCommands.ts',
         'src/hooks/sidebar/useMap*',
         'src/hooks/useSaveMapToDrawer.ts',
      ],
      shared: [
         'src/lib/maps/listAllPlaces.ts',
         'src/lib/maps/mapAssetCollect.ts',
         'src/lib/maps/mapAssetRecords.ts',
         'src/lib/maps/mapAssetRepository.ts',
         'src/lib/maps/mapErrors.ts',
         'src/lib/maps/mapPortalRewrite.ts',
         'src/lib/maps/mapTileRecords.ts',
         'src/lib/maps/normalizeFullMap.ts',
         'src/lib/maps/reIdMapTree.ts',
         'src/lib/maps/regionTarget.ts',
      ],
   },
   pdf: {
      definition: 'src/features/pdf.ts',
      gated: [
         'src/features/ui/pdf.ts',
         'src/lib/pdf/**',
         'src/lib/stores/pdfStore.ts',
         'src/lib/workspaceKind/pdfKind.ts',
         'src/components/organisms/pdf/**',
         'src/components/organisms/drawer/PdfPreview.tsx',
         'src/components/organisms/tabs/PdfTab*',
         'src/components/molecules/PdfUndoRedoControls.tsx',
         'src/components/molecules/links/Pdf*',
         'src/components/molecules/workspace-picker/Pdf*',
         'src/hooks/command-palette/usePdfCommands.ts',
         'src/hooks/drawer/usePdfCoverBackfill.ts',
         'src/hooks/sidebar/usePdf*',
         'src/hooks/useSavePdfToDrawer.ts',
      ],
      shared: [
         'src/lib/pdf/annotations.ts',
         'src/lib/pdf/isPdfContent.ts',
         'src/lib/pdf/listAllPdfs.ts',
         'src/lib/pdf/pdfAssetRecords.ts',
         'src/lib/pdf/pdfAssetRepository.ts',
         'src/lib/pdf/pdfErrors.ts',
         'src/lib/pdf/pdfPlaceholder.ts',
         'src/lib/pdf/pdfRecords.ts',
      ],
      libraries: ['pdfjs-dist'],
   },
};

const toRegExp = (glob) => new RegExp(`^${glob.split('**').map((part) => part.split('*').map(escape).join('[^/]*')).join('.*')}$`);

function escape(text) {
   return text.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
}

const matchers = Object.entries(FEATURES).map(([name, { definition, gated, shared, libraries = [] }]) => ({
   name,
   libraries,
   gated: [definition, ...gated].map(toRegExp),
   shared: new Set(shared),
}));

/** The features the list `src/features/<list>.ts` leaves out. */
export function absentFeatures(list) {
   const source = readFileSync(join(ROOT, 'src/features', `${list}.ts`), 'utf8');
   return Object.entries(FEATURES)
      .filter(([, { definition }]) => !source.includes(`'./${basename(definition, '.ts')}'`))
      .map(([name]) => name);
}

/** The feature `path` belongs to, or `null` for shared code. */
export function featureOf(path) {
   return matchers.find(({ gated, shared }) => !shared.has(path) && gated.some((pattern) => pattern.test(path)))?.name ?? null;
}

/** The feature the package `library` belongs to, or `null` for one shared code uses too. */
export function featureOfLibrary(library) {
   return matchers.find(({ libraries }) => libraries.includes(library))?.name ?? null;
}

/** The packages of each feature, by feature name. */
export const FEATURE_LIBRARIES = Object.fromEntries(matchers.map(({ name, libraries }) => [name, libraries]));

const listSourceFiles = () =>
   readdirSync(join(ROOT, 'src'), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
      .map((entry) => relative(ROOT, join(entry.parentPath, entry.name)).replaceAll('\\', '/'));

const TEST = /(\.[^./]+)*\.test(?=\.tsx?$)/;

/** Every code file under `src/` of each feature, by feature name. Tests are left out. */
export function listGatedFiles() {
   const files = Object.fromEntries(Object.keys(FEATURES).map((name) => [name, []]));
   for (const path of listSourceFiles()) {
      const feature = TEST.test(path) ? null : featureOf(path);
      if (feature) files[feature].push(path);
   }
   return files;
}

/** The tests of `features`. A test belongs to the file it is named after, so the shared model keeps its own. */
export function listGatedTests(features) {
   const files = listSourceFiles();
   const sources = new Set(files);
   const subjectOf = (test) => {
      const name = test.replace(TEST, '').replace(/\.tsx?$/, '');
      return [`${name}.ts`, `${name}.tsx`].find((path) => sources.has(path)) ?? `${name}.ts`;
   };
   return files.filter((path) => TEST.test(path) && features.includes(featureOf(subjectOf(path))));
}
