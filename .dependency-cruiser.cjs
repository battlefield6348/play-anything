// Dependency rules from docs/architecture/system-design.md §5.
// Paths match both packages/ and tests/dep-fixtures/packages/ so the rule tests exercise these exact rules.
// Workspace packages resolve through the `source` export condition to src/, so imports by
// package name are checked against the same paths as relative imports.
const P = '(^|/)packages/';
const NM = '(^|/)node_modules/';
// Denylist of npm packages that open network connections or touch the file system.
// shortcut: a denylist cannot be complete; upgrade to a per-package npm allowlist once packages have runtime deps.
const NET_NPM = `${NM}(undici|axios|node-fetch|got|ky|superagent|ws|openai|@anthropic-ai/sdk)/`;
const FS_NPM = `${NM}(fs-extra|graceful-fs)/`;
const NET_CORE = '^(node:)?(https?|http2|net|tls|dgram|dns)$';
const OUTBOUND_CORE = '^(node:)?(https|http2|net|tls|dgram|dns)$';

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
      comment: 'Rule 5 / security rule 3: only analyzer-core SafeFs touches the file system.',
      severity: 'error',
      from: { path: P, pathNot: `${P}analyzer-core/src/safe-fs\\.ts$` },
      to: { path: [`^(node:)?fs(/promises)?$`, FS_NPM] },
    },
    {
      name: 'network-only-in-ai',
      comment: 'Rule 6: only ai makes network requests.',
      severity: 'error',
      from: { path: P, pathNot: `${P}(ai|cli)/` },
      to: { path: [NET_CORE, NET_NPM] },
    },
    {
      name: 'cli-no-outbound-network',
      comment:
        'Rule 6: cli opens no outbound connections; node:http only for the local serve server.',
      severity: 'error',
      from: { path: `${P}cli/` },
      to: { path: [OUTBOUND_CORE, NET_NPM] },
    },
    {
      name: 'cli-http-only-in-serve',
      comment: 'Rule 6: within cli, node:http is limited to the serve module.',
      severity: 'error',
      from: { path: `${P}cli/`, pathNot: `${P}cli/src/serve(\\.ts$|/)` },
      to: { path: '^(node:)?http$' },
    },
    {
      name: 'no-unresolvable',
      comment: 'An unresolved import would silently escape every rule above.',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '(^|/)dist/' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.base.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['source', 'import', 'types', 'default'],
    },
  },
};
