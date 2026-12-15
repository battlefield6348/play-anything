// Dependency rules from docs/architecture/system-design.md §5.
// Paths match both packages/ and tests/dep-fixtures/packages/ so the rule tests exercise these exact rules.
const P = '(^|/)packages/';
const NET = '^(node:)?(https?|http2|net|tls|dgram)$|^undici$';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'model-no-internal-deps',
      comment: 'Rule 1: model depends on no internal package.',
      severity: 'error',
      from: { path: `${P}model/` },
      to: { path: `${P}(?!model/)[^/]+/` },
    },
    {
      name: 'viewer-only-model',
      comment: 'Rule 2: viewer may depend only on model.',
      severity: 'error',
      from: { path: `${P}viewer/` },
      to: { path: `${P}(?!viewer/|model/)[^/]+/` },
    },
    {
      name: 'lang-no-cross-deps',
      comment: 'Rule 3: lang-* packages do not depend on each other.',
      severity: 'error',
      from: { path: `${P}(lang-[^/]+)/` },
      to: { path: `${P}lang-[^/]+/`, pathNot: `${P}$2/` },
    },
    {
      name: 'nothing-depends-on-cli',
      comment: 'Rule 4: no package depends on cli.',
      severity: 'error',
      from: { path: P, pathNot: `${P}cli/` },
      to: { path: `${P}cli/` },
    },
    {
      name: 'fs-only-in-safe-fs',
      comment: 'Rule 5 / security rule 3: only analyzer-core SafeFs imports fs.',
      severity: 'error',
      from: { path: P, pathNot: `${P}analyzer-core/src/safe-fs\\.ts$` },
      to: { dependencyTypes: ['core'], path: '^(node:)?fs(/promises)?$' },
    },
    {
      name: 'network-only-in-ai',
      comment:
        'Rule 6: only ai makes network requests (cli may use node:http for the local serve server).',
      severity: 'error',
      from: { path: P, pathNot: `${P}(ai|cli)/` },
      to: { path: NET },
    },
    {
      name: 'cli-no-outbound-network',
      comment: 'Rule 6: cli may serve over node:http but not open outbound connections.',
      severity: 'error',
      from: { path: `${P}cli/` },
      to: { path: '^(node:)?(https|http2|net|tls|dgram)$|^undici$' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '(^|/)(dist|node_modules)/' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.base.json' },
  },
};
