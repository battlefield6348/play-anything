// Security rules: docs/architecture/security-design.md §4, docs/engineering/development-standards.md §6.
import tseslint from 'typescript-eslint';

const SAFE_FS = 'packages/analyzer-core/src/safe-fs.ts';
const GIT = 'packages/cli/src/git.ts';

const FS = ['fs', 'node:fs', 'fs/promises', 'node:fs/promises'];
const CHILD = ['child_process', 'node:child_process'];

const restrictImports = (names, message) => names.map((name) => ({ name, message }));
const FS_MSG = 'File access must go through SafeFs (security rule 3).';
const CHILD_MSG = 'Subprocesses are only allowed in cli/src/git.ts (security rule 1).';

// Dynamic import() and require() bypass no-restricted-imports, so ban them by syntax too.
const dynamicLoad = (names, message) => {
  const re = `/^(${names.map((n) => n.replace('/', '\\/')).join('|')})$/`;
  return [
    { selector: `ImportExpression[source.value=${re}]`, message },
    { selector: `CallExpression[callee.name='require'][arguments.0.value=${re}]`, message },
  ];
};

const HTML_MSG = 'Do not render HTML strings in the viewer (security rule 5).';
const viewerSyntax = [
  { selector: 'MemberExpression[property.name=/^(innerHTML|outerHTML)$/]', message: HTML_MSG },
  { selector: "CallExpression[callee.property.name='insertAdjacentHTML']", message: HTML_MSG },
  { selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']", message: HTML_MSG },
];

const rulesFor = ({ fs, child, viewer }) => ({
  'no-restricted-imports': [
    'error',
    {
      paths: [
        ...(fs ? restrictImports(FS, FS_MSG) : []),
        ...(child ? restrictImports(CHILD, CHILD_MSG) : []),
      ],
    },
  ],
  'no-restricted-syntax': [
    'error',
    ...(fs ? dynamicLoad(FS, FS_MSG) : []),
    ...(child ? dynamicLoad(CHILD, CHILD_MSG) : []),
    ...(viewer ? viewerSyntax : []),
  ],
});

const CODE = ['**/*.{ts,tsx,js,mjs,cjs}'];
const VIEWER = ['packages/viewer/**', 'tests/lint-fixtures/viewer/**'];

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      'coverage/**',
      'tests/lint-fixtures/**',
      'tests/dep-fixtures/**',
    ],
  },
  {
    files: ['packages/*/src/**/*.{ts,tsx}'],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    files: CODE,
    languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
    rules: rulesFor({ fs: true, child: true }),
  },
  { files: [SAFE_FS], rules: rulesFor({ fs: false, child: true }) },
  { files: [GIT], rules: rulesFor({ fs: true, child: false }) },
  { files: VIEWER, rules: rulesFor({ fs: true, child: true, viewer: true }) },
);
