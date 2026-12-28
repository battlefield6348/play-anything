// The AI as a text generator: a prompt and a schema in, JSON out. It gets no tools (T14, T17).
import { spawn } from 'node:child_process';
import type { Schema } from './quiz.ts';
import { emptyFolder, onPath } from './system.ts';

export interface Request {
  system: string;
  prompt: string;
  schema: Schema;
  /** Upper limit for the answer, in tokens. */
  maxOutput: number;
  /** Aborted when the user stops the run. */
  signal?: AbortSignal | undefined;
}
export interface Answer {
  data: unknown;
  /** Tokens the provider reports, input and output together; undefined when it reports none. */
  tokens?: number;
  usd?: number;
  model?: string;
}
export interface LlmClient {
  name: string;
  /** What the user is told: the model asked for, and where the text goes. */
  model: string;
  destination: string;
  ask(request: Request): Promise<Answer>;
}
export type Env = Record<string, string | undefined>;
export type Kind = 'claude' | 'api' | 'local';

const TIMEOUT = 10 * 60_000;
const MAX_ANSWER = 8 * 1024 * 1024;
const GROUPS = process.platform !== 'win32';

/** The AI answered, but not with what was asked for: worth asking again. */
export class AnswerError extends Error {}

export function parseJson(text: string): unknown {
  // Small models wrap JSON in a code fence even when told not to.
  const body = /^\s*```(?:json)?\s*\n([\s\S]*?)\n\s*```\s*$/.exec(text)?.[1] ?? text;
  try {
    return JSON.parse(body) as unknown;
  } catch {
    throw new AnswerError('The AI did not answer with JSON');
  }
}

// ---- Claude Code, already installed and signed in

// Only what the tool needs to start, find its login and reach its service.
const CLAUDE_ENV = [
  ...['PATH', 'HOME', 'USER', 'LOGNAME', 'LANG', 'LC_ALL', 'TERM', 'TMPDIR', 'XDG_CONFIG_HOME'],
  ...['SYSTEMROOT', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'TEMP', 'TMP', 'PATHEXT'],
  ...['HTTPS_PROXY', 'HTTP_PROXY', 'NO_PROXY', 'https_proxy', 'http_proxy', 'no_proxy'],
  ...['NODE_EXTRA_CA_CERTS', 'CLAUDE_CONFIG_DIR', 'CLAUDE_CODE_OAUTH_TOKEN'],
  ...['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL'],
];
export const CLAUDE_ARGS = [
  ...['--print', '--output-format', 'stream-json', '--verbose', '--no-session-persistence'],
  // No tools, MCP servers, hooks, plugins, skills, project instructions or settings files.
  ...['--tools', '', '--strict-mcp-config', '--safe-mode', '--disable-slash-commands'],
  ...['--setting-sources', '', '--permission-mode', 'dontAsk'],
];
interface ClaudeEvent {
  type?: string;
  subtype?: string;
  tools?: unknown;
  mcp_servers?: unknown;
  is_error?: boolean;
  result?: unknown;
  structured_output?: unknown;
  total_cost_usd?: number;
  usage?: Record<string, unknown>;
  modelUsage?: Record<string, unknown>;
}

export function claudeCode(env: Env, model?: string, command = 'claude'): LlmClient {
  const host = env.ANTHROPIC_BASE_URL;
  return {
    name: 'Claude Code',
    model: model ?? '工具預設',
    destination: host ? hostOf(host) : 'Anthropic 雲端（用你登入 Claude Code 的帳號）',
    ask: ({ system, prompt, schema, maxOutput, signal }) =>
      new Promise((resolve, reject) => {
        const folder = emptyFolder();
        const child = spawn(
          command,
          [
            ...CLAUDE_ARGS,
            ...['--system-prompt', system, '--json-schema', JSON.stringify(schema)],
            ...(model === undefined ? [] : ['--model', model]),
          ],
          {
            cwd: folder.path,
            shell: false,
            detached: GROUPS, // its own process group, so stopping it stops what it started
            env: {
              ...Object.fromEntries(CLAUDE_ENV.filter((k) => env[k]).map((k) => [k, env[k]])),
              CLAUDE_CODE_MAX_OUTPUT_TOKENS: String(maxOutput),
            },
            stdio: ['pipe', 'pipe', 'pipe'],
          },
        );
        let failure: Error | undefined;
        const stop = (message: string) => {
          failure ??= new Error(message);
          kill();
        };
        const kill = () => {
          try {
            if (GROUPS && child.pid) process.kill(-child.pid, 'SIGKILL');
            else child.kill('SIGKILL');
          } catch {
            // it has ended already
          }
        };
        // Ctrl-C reaches only our own process group, so the tool is stopped from here.
        const interrupted = () => stop('Interrupted');
        signal?.addEventListener('abort', interrupted);
        const timer = setTimeout(() => stop('Claude Code took too long'), TIMEOUT);
        let result: ClaudeEvent | undefined;
        let ready = false;
        const onLine = (line: string) => {
          if (line.trim() === '') return;
          let event: ClaudeEvent;
          try {
            event = JSON.parse(line) as ClaudeEvent;
          } catch {
            return;
          }
          if (event.type === 'system' && event.subtype === 'init') {
            // Checked on every run, not only in tests: a version that ignores a flag is not used.
            const tools = Array.isArray(event.tools) ? event.tools : ['unknown'];
            const servers = Array.isArray(event.mcp_servers) ? event.mcp_servers : ['unknown'];
            if (tools.some((t) => t !== 'StructuredOutput') || servers.length > 0)
              stop(
                'This version of Claude Code cannot turn all of its tools off, so it is not used',
              );
            else ready = true;
          }
          if (event.type === 'result') result = event;
        };
        let rest = '';
        let size = 0;
        child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
          size += chunk.length;
          if (size > MAX_ANSWER) return stop('The answer is too long');
          const lines = (rest + chunk).split('\n');
          rest = lines.pop()!;
          lines.forEach(onLine);
        });
        let stderr = '';
        child.stderr
          .setEncoding('utf8')
          .on('data', (chunk: string) => (stderr = (stderr + chunk).slice(-2000)));
        child.stdin.on('error', () => {}); // it quit early; the exit code tells why
        child.stdin.end(prompt);
        child.on('error', (error) => (failure ??= error));
        child.on('close', (code) => {
          clearTimeout(timer);
          signal?.removeEventListener('abort', interrupted);
          folder.remove();
          onLine(rest);
          if (failure) return reject(failure);
          if (!result || result.is_error || !ready) {
            const why = typeof result?.result === 'string' ? result.result : stderr.trim();
            return reject(
              new Error(`Claude Code failed (exit ${code}): ${hideKeys(why, env).slice(0, 500)}`),
            );
          }
          const used = Object.entries(result.usage ?? {}).filter(([k]) =>
            /^(input|output|cache_creation_input|cache_read_input)_tokens$/.test(k),
          );
          const models = Object.keys(result.modelUsage ?? {});
          try {
            resolve({
              data: result.structured_output ?? parseJson(String(result.result)),
              ...(used.length ? { tokens: used.reduce((n, [, v]) => n + Number(v), 0) } : {}),
              ...(result.total_cost_usd === undefined ? {} : { usd: result.total_cost_usd }),
              ...(models.length ? { model: models.join(', ') } : {}),
            });
          } catch (error) {
            reject(error as Error);
          }
        });
      }),
  };
}

// ---- Any OpenAI-compatible service, in the cloud or on this machine

const LOOPBACK = /^(localhost|127(\.\d{1,3}){3}|\[::1\])$/;
const hostOf = (url: string) => new URL(url).host;
export const isLocal = (url: string) => LOOPBACK.test(new URL(url).hostname);

export function openAiCompatible(baseUrl: string, model: string, rawKey?: string): LlmClient {
  const key = rawKey?.trim(); // fetch trims it too, and hideKeys must look for what was sent
  const url = new URL(`${baseUrl.replace(/\/+$/, '')}/chat/completions`);
  const local = isLocal(baseUrl);
  if (url.username || url.password)
    throw new Error('Put the key in OPENAI_API_KEY, not in the address');
  if (url.protocol !== 'https:' && !local)
    throw new Error('An AI service that is not on this machine must use https');
  return {
    name: local ? '本機模型' : 'OpenAI 相容 API',
    model,
    destination: local ? `這台電腦（${url.host}）` : url.host,
    async ask({ system, prompt, schema, maxOutput, signal }) {
      // Its own message may quote the key or the address, so only the kind of error is told (rule 10).
      const unreachable = (error: unknown): never => {
        const { name, cause } = error as { name?: string; cause?: { code?: string } };
        throw new Error(`Could not reach ${url.host}: ${cause?.code ?? name ?? 'unknown error'}`);
      };
      const response = await fetch(url, {
        method: 'POST',
        redirect: 'error', // the user agreed to this host only
        signal: AbortSignal.any([AbortSignal.timeout(TIMEOUT), ...(signal ? [signal] : [])]),
        headers: {
          'content-type': 'application/json',
          ...(key ? { authorization: `Bearer ${key}` } : {}),
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: prompt },
          ],
          // OpenAI's newer models refuse max_tokens; most compatible servers only know that one.
          [url.hostname === 'api.openai.com' ? 'max_completion_tokens' : 'max_tokens']: maxOutput,
          response_format: {
            type: 'json_schema',
            json_schema: { name: 'answer', strict: true, schema },
          },
        }),
      }).catch(unreachable);
      const text = await response.text().catch(unreachable);
      if (!response.ok)
        throw new Error(
          `${url.host} answered ${response.status}: ${hideKeys(text, { key }).slice(0, 300)}`,
        );
      const body = parseJson(text) as {
        model?: string;
        choices?: { finish_reason?: string; message?: { content?: unknown } }[];
        usage?: { total_tokens?: number };
      };
      const choice = body.choices?.[0];
      if (choice?.finish_reason === 'length')
        throw new AnswerError('The answer was cut off at its limit');
      if (typeof choice?.message?.content !== 'string')
        throw new AnswerError('The AI gave no answer');
      return {
        data: parseJson(choice.message.content),
        ...(body.usage?.total_tokens === undefined ? {} : { tokens: body.usage.total_tokens }),
        ...(body.model === undefined ? {} : { model: body.model }),
      };
    },
  };
}

/** A service may quote the key it refused (rule 10). */
function hideKeys(text: string, env: Env) {
  let out = text;
  for (const [name, value] of Object.entries(env))
    if (value && value.length >= 8 && /key|token/i.test(name)) out = out.replaceAll(value, '[key]');
  return out;
}

const OLLAMA = 'http://localhost:11434/v1';
/** Which AIs can be used here, without contacting any outside this machine. */
export async function findClients(
  env: Env,
  model?: string,
): Promise<Partial<Record<Kind, LlmClient>>> {
  const found: Partial<Record<Kind, LlmClient>> = {};
  if (onPath('claude', env.PATH)) found.claude = claudeCode(env, model);
  const base =
    env.OPENAI_BASE_URL ?? (env.OPENAI_API_KEY ? 'https://api.openai.com/v1' : undefined);
  const named = model ?? env.OPENAI_MODEL;
  if (base && !isLocal(base) && named)
    found.api = openAiCompatible(base, named, env.OPENAI_API_KEY);
  const local = base && isLocal(base) ? base : OLLAMA;
  try {
    const response = await fetch(`${local}/models`, {
      signal: AbortSignal.timeout(1000),
      redirect: 'error',
    });
    const { data } = (await response.json()) as { data?: { id?: unknown }[] };
    const first = data?.[0]?.id;
    const chosen = named ?? (typeof first === 'string' ? first : undefined);
    if (chosen) found.local = openAiCompatible(local, chosen);
  } catch {
    // no model server on this machine
  }
  return found;
}
