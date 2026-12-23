import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig } from 'eslint/config'
import { listGatedFiles } from './scripts/gated-features.mjs'

// Warns where code every build has imports a module of a feature a build can leave out. Run by `npm run
// lint:features`, apart from the main config, whose problem count it must not change. An import() is not covered:
// `npm run check:features` reads it from the module graph.

const gated = listGatedFiles()
const alternatives = (names) => names.map((name) => name.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('|')
const withoutExtension = (file) => file.replace(/\.tsx?$/, '')

/** Matches an import of `feature`: its files by path through `@/`, by file name through a relative import. */
function importsOf(feature) {
  const files = gated[feature].map(withoutExtension)
  const paths = alternatives(files.map((file) => file.replace(/^src\//, '')))
  const names = alternatives(files.map((file) => file.split('/').pop()))
  return {
    regex: `^(@/(${paths})|\\.\\.?/(.*/)?(${names}))$`,
    allowTypeImports: true,
    message: `It belongs to the ${feature} feature, which a build can leave out.`,
  }
}

const restrict = (features) => ({
  '@typescript-eslint/no-restricted-imports': ['warn', { patterns: features.map(importsOf) }],
})

const features = Object.keys(gated)

export default defineConfig([
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}', 'src/features/{,ui/}{full,web,core}.ts'],
    languageOptions: { parser: tseslint.parser },
    // The disable comments in the code name rules of the main config, so their plugins must be known here.
    plugins: { '@typescript-eslint': tseslint.plugin, 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    linterOptions: { reportUnusedDisableDirectives: 'off' },
    rules: restrict(features),
  },
  // A feature imports its own modules freely, not those of another one.
  ...features.map((feature) => ({
    files: gated[feature],
    rules: restrict(features.filter((other) => other !== feature)),
  })),
])
