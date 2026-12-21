// Settings (system-design.md §10): CLI flags > user config > the repository's play-anything.json
// > defaults. Config files are JSON only. The repository's file is untrusted: it may only set
// include / exclude and the tsconfig to use; anything else it sets (limits, AI) is ignored with
// a warning, so a repository can never relax a limit.
import type { Diagnostic } from '@play-anything/model';

export interface Settings {
  include: string[];
  exclude: string[];
  tsconfig?: string;
  maxFiles?: number;
  maxFileSize?: number;
  /** Seconds. */
  timeLimit?: number;
}

export type SettingsPatch = { [K in keyof Settings]?: Settings[K] };

/** A config file or flag value the user wrote is wrong: the CLI stops with exit code 1. */
export class ConfigError extends Error {}

const MAX_PATTERNS = 200;
const MAX_PATTERN = 1024;
const REPO_KEYS = new Set(['include', 'exclude', 'tsconfig']);
const USER_KEYS = new Set([...REPO_KEYS, 'limits']);
const LIMIT_KEYS = new Set(['maxFiles', 'maxFileSize', 'timeLimit']);

const isPatterns = (v: unknown): v is string[] =>
  Array.isArray(v) &&
  v.length <= MAX_PATTERNS &&
  v.every((p) => typeof p === 'string' && p.length > 0 && p.length <= MAX_PATTERN);
const isRelativePath = (v: unknown): v is string =>
  typeof v === 'string' &&
  v.length > 0 &&
  v.length <= MAX_PATTERN &&
  !v.startsWith('/') &&
  !v.split('/').includes('..');
const isPositive = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0;

function parseObject(text: string, source: string): Record<string, unknown> {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new ConfigError(`${source}: not valid JSON`);
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new ConfigError(`${source}: must be a JSON object`);
  return value as Record<string, unknown>;
}

/** The user's own config file: any mistake is an error the user can fix. */
export function parseUserConfig(text: string, source: string): SettingsPatch {
  const raw = parseObject(text, source);
  const out: SettingsPatch = {};
  for (const key of Object.keys(raw)) {
    if (!USER_KEYS.has(key)) throw new ConfigError(`${source}: unknown setting "${key}"`);
  }
  if ('include' in raw) out.include = checkPatterns(raw.include, `${source}: include`);
  if ('exclude' in raw) out.exclude = checkPatterns(raw.exclude, `${source}: exclude`);
  if ('tsconfig' in raw) {
    if (!isRelativePath(raw.tsconfig))
      throw new ConfigError(`${source}: tsconfig must be a path inside the repository`);
    out.tsconfig = raw.tsconfig;
  }
  if ('limits' in raw) {
    const limits = raw.limits;
    if (typeof limits !== 'object' || limits === null || Array.isArray(limits))
      throw new ConfigError(`${source}: limits must be an object`);
    for (const [key, value] of Object.entries(limits)) {
      if (!LIMIT_KEYS.has(key)) throw new ConfigError(`${source}: unknown limit "${key}"`);
      if (!isPositive(value))
        throw new ConfigError(`${source}: limits.${key} must be a positive number`);
      out[key as 'maxFiles' | 'maxFileSize' | 'timeLimit'] = value;
    }
  }
  return out;
}

/**
 * The repository's play-anything.json. Never fails: what it may not set, or sets wrongly,
 * becomes a warning diagnostic and is ignored.
 */
export function parseRepoConfig(text: string): {
  settings: SettingsPatch;
  diagnostics: Diagnostic[];
} {
  const diagnostics: Diagnostic[] = [];
  const ignore = (message: string) =>
    diagnostics.push({
      code: 'config-ignored',
      severity: 'warning',
      message: message.slice(0, 200),
      location: { file: 'play-anything.json', startLine: 1, startCol: 1, endLine: 1, endCol: 1 },
    });
  let raw: Record<string, unknown>;
  try {
    raw = parseObject(text, 'play-anything.json');
  } catch (error) {
    ignore(`${(error as Error).message}; file ignored`);
    return { settings: {}, diagnostics };
  }
  const settings: SettingsPatch = {};
  for (const key of Object.keys(raw).sort()) {
    const value = raw[key];
    if (!REPO_KEYS.has(key)) {
      ignore(
        `"${key.slice(0, 50)}" ignored: a repository's config may only set include, exclude and tsconfig`,
      );
    } else if (key === 'tsconfig') {
      if (isRelativePath(value)) settings.tsconfig = value;
      else ignore('"tsconfig" ignored: must be a path inside the repository');
    } else if (isPatterns(value)) {
      settings[key as 'include' | 'exclude'] = value;
    } else {
      ignore(`"${key}" ignored: must be a list of patterns`);
    }
  }
  return { settings, diagnostics };
}

export function checkPatterns(value: unknown, source: string): string[] {
  if (!isPatterns(value))
    throw new ConfigError(`${source} must be a list of at most ${MAX_PATTERNS} non-empty patterns`);
  return value;
}

/** Earlier sources win, key by key: flags, then user config, then the repository's file. */
export function merge(...sources: SettingsPatch[]): Settings {
  const out: Settings = { include: [], exclude: [] };
  for (const source of [...sources].reverse()) {
    for (const [key, value] of Object.entries(source)) {
      if (value !== undefined) (out as unknown as Record<string, unknown>)[key] = value;
    }
  }
  return out;
}
