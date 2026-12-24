# Self-hosted fonts

Every typeface the app uses. The faces are declared in `src/app/fonts.css` and precached by the service worker
(the `fonts/**/*.woff2` assets in `vite.config.ts`), so the app works offline from the first visit and asks no
other origin for type. Licence texts are in `licenses/` and in `THIRD_PARTY_LICENSES`.

| File | Font | Used for | Axes / weights | Coverage | Licence | Source |
| ---- | ---- | -------- | -------------- | -------- | ------- | ------ |
| `inter/inter-<subset>-<style>.woff2` | Inter | Interface and body text | `wght` 100-900, `opsz` 14-32; normal and italic | latin, latin-ext, cyrillic, cyrillic-ext, greek, greek-ext, vietnamese | OFL 1.1 | https://github.com/rsms/inter (subsets as served by Google Fonts) |
| `domitian.woff2` | Domitian | App titles | 400 | Latin, Latin Extended-A | OFL 1.1 | https://ctan.org/pkg/domitian |
| `caveat.woff2` | Caveat | Board text: handwriting | `wght` 400-700 | Latin | OFL 1.1 | https://fonts.google.com/specimen/Caveat |
| `permanent-marker.woff2` | Permanent Marker | Board text: marker | 400 | Latin | Apache 2.0 | https://fonts.google.com/specimen/Permanent+Marker |
| `fredoka.woff2` | Fredoka | Board text: rounded | `wght` 400-600 | Latin | OFL 1.1 | https://fonts.google.com/specimen/Fredoka |

## Inter

Fourteen files, one per subset and style. Each `@font-face` carries the `unicode-range` of its subset, so the
browser loads only the ranges a page uses; all fourteen are precached.

## Domitian

`domitian.woff2` is a fontTools subset of `Domitian-Roman.otf` 1.0.1 from CTAN, with unmodified outlines. The
capital sharp s (U+1E9E) is missing and renders in the next face of the title stack.

## Adding or replacing a face

Keep each file a subset, well under the 2 MiB per-file precache cap, and update `src/app/fonts.css`, this table,
`licenses/` and `THIRD_PARTY_LICENSES` together.
