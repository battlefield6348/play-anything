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
// vitest's vi.mock / vi.importActual load real modules too; only test files may use them on fs.
const dynamicLoad = (names, message, { vitest = true } = {}) => {
  const re = `/^(${names.map((n) => n.replace('/', '\\/')).join('|')})$/`;
  return [
    { selector: `ImportExpression[source.value=${re}]`, message },
    { selector: `CallExpression[callee.name='require'][arguments.0.value=${re}]`, message },
    ...(vitest
      ? [
          {
            selector: `CallExpression[callee.object.name='vi'][callee.property.name=/^(mock|doMock|importActual|importMock)$/][arguments.0.value=${re}]`,
            message,
          },
        ]
      : []),
  ];
};

// Loaders that take a computed specifier or skip `import` entirely: banned everywhere,
// including the SafeFs / git.ts exceptions, because they defeat the rules above.
const LOADER_MSG = 'Load modules with a static import (security rules 1–3).';
const LOADERS = ['module', 'node:module'];
const loaderSyntax = [
  { selector: "ImportExpression[source.type!='Literal']", message: LOADER_MSG },
  {
    selector:
      "CallExpression[callee.object.name='vi'][callee.property.name=/^(mock|doMock|importActual|importMock)$/][arguments.0.type!='Literal']",
    message: LOADER_MSG,
  },
  {
    selector: 'MemberExpression[property.name=/^(getBuiltinModule|binding)$/]',
    message: LOADER_MSG,
  },
];

const HTML_MSG = 'Do not render HTML strings in the viewer (security rule 5).';
const viewerSyntax = [
  { selector: 'MemberExpression[property.name=/^(innerHTML|outerHTML)$/]', message: HTML_MSG },
  { selector: 'MemberExpression[property.value=/^(innerHTML|outerHTML)$/]', message: HTML_MSG },
  {
    selector: 'CallExpression[callee.property.name=/^(insertAdjacentHTML|setHTMLUnsafe)$/]',
    message: HTML_MSG,
  },
  {
    selector: "CallExpression[callee.object.name='document'][callee.property.name=/^write(ln)?$/]",
    message: HTML_MSG,
  },
  { selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']", message: HTML_MSG },
];

const rulesFor = ({ fs, child, viewer, test }) => ({
  'no-restricted-imports': [
    'error',
    {
      paths: [
        ...(fs ? restrictImports(FS, FS_MSG) : []),
        ...(child ? restrictImports(CHILD, CHILD_MSG) : []),
        ...restrictImports(LOADERS, LOADER_MSG),
      ],
    },
  ],
  'no-restricted-syntax': [
    'error',
    ...(fs ? dynamicLoad(FS, FS_MSG, { vitest: !test }) : []),
    ...(child ? dynamicLoad(CHILD, CHILD_MSG) : []),
    ...loaderSyntax,
    ...(viewer ? viewerSyntax : []),
  ],
});

// Security rule 6 (D14): only ai sends network requests; the viewer may fetch same-origin
// resources only, which CSP connect-src 'self' enforces at runtime.
const NET_MSG = 'Network requests are only allowed in packages/ai (security rule 6).';
const NET_NAMES = ['fetch', 'WebSocket', 'EventSource', 'XMLHttpRequest'];
const netRules = {
  'no-restricted-globals': ['error', ...NET_NAMES.map((name) => ({ name, message: NET_MSG }))],
  'no-restricted-properties': [
    'error',
    ...['globalThis', 'window', 'self'].flatMap((object) =>
      NET_NAMES.map((property) => ({ object, property, message: NET_MSG })),
    ),
    { object: 'navigator', property: 'sendBeacon', message: NET_MSG },
  ],
};
const NET_ALLOWED = ['packages/ai/**', 'packages/viewer/**'];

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
      'fixtures/**',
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
    rules: { ...rulesFor({ fs: true, child: true }), ...netRules },
  },
  // Turns off the whole rules: today they hold only network entries. Split them if that changes.
  {
    files: NET_ALLOWED,
    rules: { 'no-restricted-globals': 'off', 'no-restricted-properties': 'off' },
  },
  // Tests may build temp fixtures with the real fs through vitest (CR-016); static imports stay banned.
  { files: ['**/*.test.ts'], rules: rulesFor({ fs: true, child: true, test: true }) },
  { files: [SAFE_FS], rules: rulesFor({ fs: false, child: true }) },
  // Ground-truth validation reads only this repository's own GT files (CR-003, L3).
  // Tools that read third-party repositories must use SafeFs or get their own CR.
  { files: ['eval/src/gt-*.ts'], rules: rulesFor({ fs: false, child: true }) },
  { files: [GIT], rules: rulesFor({ fs: true, child: false }) },
  // T-P9-03 spike (CR-028, security-design §6 rule 9): the AI adapters start the user's AI tool and
  // send requests; system.ts makes our own folders and opens our own page. Repository files: SafeFs only.
  {
    files: ['spikes/p9/one-command/llm.ts'],
    rules: {
      ...rulesFor({ fs: true, child: false }),
      'no-restricted-globals': 'off',
      'no-restricted-properties': 'off',
    },
  },
  {
    files: ['spikes/p9/one-command/system.ts'],
    rules: rulesFor({ fs: false, child: false }),
  },
  { files: VIEWER, rules: rulesFor({ fs: true, child: true, viewer: true }) },
);
