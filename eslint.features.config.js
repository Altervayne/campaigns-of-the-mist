import tseslint from 'typescript-eslint'
import { FEATURE_LIBRARIES, listGatedFiles } from './scripts/gated-features.mjs'

// Part of the main config: code every build has must not import a module, or a library, of a feature a build can
// leave out. An import() is not covered: the build reads it from its module graph and fails.

const gated = listGatedFiles()
const alternatives = (names) => names.map((name) => name.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('|')
const withoutExtension = (file) => file.replace(/\.tsx?$/, '')

/** Matches an import of `feature`: its files by path through `@/`, by file name through a relative import, and its libraries. */
function importsOf(feature) {
  const files = gated[feature].map(withoutExtension)
  const paths = alternatives(files.map((file) => file.replace(/^src\//, '')))
  const names = alternatives(files.map((file) => file.split('/').pop()))
  const libraries = FEATURE_LIBRARIES[feature].map((library) => `|${alternatives([library])}(/.*)?`).join('')
  return {
    regex: `^(@/(${paths})|\\.\\.?/(.*/)?(${names})${libraries})$`,
    allowTypeImports: true,
    message: `It belongs to the ${feature} feature, which a build can leave out.`,
  }
}

const restrict = (features) => ({
  '@typescript-eslint/no-restricted-imports': ['error', { patterns: features.map(importsOf) }],
})

const features = Object.keys(gated)

export default [
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}', 'src/features/{,ui/}{full,web,core}.ts'],
    plugins: { '@typescript-eslint': tseslint.plugin },
    rules: restrict(features),
  },
  // A feature imports its own modules freely, not those of another one.
  ...features.map((feature) => ({
    files: gated[feature],
    rules: restrict(features.filter((other) => other !== feature)),
  })),
]
