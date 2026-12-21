// IR v0 (docs/architecture/codebase-model.md, the ★ items). These types are the source of
// schemas/graph.schema.json: `pnpm schema:generate` derives it, `pnpm schema:check` fails on drift.

/** IR schema version. SemVer: a new optional field is minor; removing, renaming or changing meaning is major. */
export const SCHEMA_VERSION = '0.1.0';

/** The whole analysis result, stored as `.play-anything/graph.json`. */
export interface Graph {
  /** @pattern ^0\.\d+\.\d+$ */
  schemaVersion: string;
  repository: Repository;
  analysis: Analysis;
  nodes: Node[];
  edges: Edge[];
  flows: Flow[];
  diagnostics: Diagnostic[];
}

/** A short identifier or label; the IR never stores source text (security-design §4 rule 4). @maxLength 200 */
export type Label = string;

/** A node, edge or flow id. @maxLength 1500 */
export type Id = string;

export interface Repository {
  name: Label;
  /** HEAD at analysis time; absent outside git. @maxLength 64 */
  commit?: string;
  /** True when the working tree had uncommitted changes. */
  dirty: boolean;
  /** Always repo-relative; absolute paths are never stored (privacy). */
  root: '.';
}

export interface Analysis {
  tool: 'play-anything';
  toolVersion: string;
  /** @format date-time */
  startedAt: string;
  analyzers: AnalyzerInfo[];
  config: { include: Glob[]; exclude: Glob[] };
  /** True when a resource limit stopped analysis early (system-design.md, resource limits). */
  partial?: boolean;
}

/** @maxLength 1024 */
export type Glob = string;

export interface AnalyzerInfo {
  /** Referenced by `Evidence.analyzer`. */
  id: Id;
  version: string;
}

/** 1-based, inclusive at both ends; `file` is repo-relative. */
export interface Location {
  /**
   * Repo-relative: no absolute path, drive letter or `..` segment (privacy).
   * @maxLength 1024
   * @pattern ^(?![A-Za-z]:|[\\/])(?!(.*[\\/])?\.\.([\\/]|$)).+$
   */
  file: string;
  /** @minimum 1 */
  startLine: number;
  /** @minimum 1 */
  startCol: number;
  /** @minimum 1 */
  endLine: number;
  /** @minimum 1 */
  endCol: number;
}

export type Confidence = 'confirmed' | 'inferred' | 'observed' | 'generated' | 'unknown';

export interface Evidence {
  type: 'syntax' | 'semantic' | 'heuristic' | 'runtime' | 'llm';
  location: Location;
  /** An `analysis.analyzers[].id`. */
  analyzer: string;
  detail?: Label;
}

interface Fact {
  confidence: Confidence;
  /** @minItems 1 */
  evidence: Evidence[];
}

interface NodeBase extends Fact {
  /** `<prefix>:<repo-relative path>#<qualified name>[@<disambiguator>]`; see `ID_PREFIX`. */
  id: Id;
  name: Label;
  location?: Location;
}

export interface RepositoryNode extends NodeBase {
  kind: 'repository';
}
export interface ModuleNode extends NodeBase {
  kind: 'module';
}
export interface FileNode extends NodeBase {
  kind: 'file';
}
export interface SymbolNode extends NodeBase {
  kind: 'symbol';
  symbolKind: 'function' | 'class' | 'method' | 'interface' | 'variable';
  /** False for overloads and anonymous functions, whose id uses a position-based disambiguator. */
  stableId?: boolean;
}
export interface EntrypointNode extends NodeBase {
  kind: 'entrypoint';
  entryKind: 'http-route' | 'cli-main' | 'job' | 'event-handler';
  /** Upper-case HTTP method of an `http-route` (`ALL` for `app.all`). @pattern ^[A-Z]+$ */
  method?: string;
  /** Full mounted path of an `http-route`; non-literal parts as `${<expression>}`. */
  path?: Label;
  /** True when the path has a non-literal part. */
  dynamic?: boolean;
}
export interface ExternalNode extends NodeBase {
  kind: 'external';
}

export type Node =
  RepositoryNode | ModuleNode | FileNode | SymbolNode | EntrypointNode | ExternalNode;
export type NodeKind = Node['kind'];

/** The id prefix of each node kind. */
export const ID_PREFIX: Record<NodeKind, string> = {
  repository: 'repo',
  module: 'mod',
  file: 'file',
  symbol: 'sym',
  entrypoint: 'ep',
  external: 'ext',
};

export type EdgeKind =
  | 'contains'
  | 'imports'
  | 'calls'
  | 'handles'
  | 'middleware'
  | 'uses-external'
  | 'implements'
  | 'extends';

export interface Edge extends Fact {
  id: Id;
  kind: EdgeKind;
  /** Node id. */
  from: string;
  /** Node id. */
  to: string;
  /** Position in request order, for `middleware` edges only. @minimum 0 */
  order?: number;
}

/** An ordered walk from one entrypoint, computed by the Flow Builder. */
export interface Flow {
  id: Id;
  /** Entrypoint node id. */
  entry: string;
  steps: FlowStep[];
  /** Present when the walk stopped early; truncation is always explicit. */
  truncated?: { reason: 'max-depth' | 'max-nodes' | 'cycle'; at: string };
  unresolved: Unresolved[];
}

export interface FlowStep {
  /** Node id. */
  node: string;
  /** Edge id that led here; absent on the first step. */
  via?: string;
  /** The handler is depth 1; middleware are 0. @minimum 0 */
  depth: number;
}

/** A call that exists but cannot be resolved; never dropped silently. */
export interface Unresolved {
  /** Node id of the caller: a symbol, or a file for module-level code. */
  at: string;
  callSite: Location;
  reason: UnresolvedReason;
}

export type UnresolvedReason =
  'dynamic-dispatch' | 'dynamic-import' | 'callback' | 'any-typed' | 'event' | 'container';

export interface Diagnostic {
  /** Stable machine-readable code, such as `unresolved-call` or `file-too-large`. */
  code: Label;
  severity: 'info' | 'warning' | 'error';
  message: Label;
  /** For `unresolved-call`: why, so flows can be rebuilt from graph.json alone. */
  reason?: UnresolvedReason;
  location?: Location;
  /** Node id this concerns, if any. */
  node?: string;
}
