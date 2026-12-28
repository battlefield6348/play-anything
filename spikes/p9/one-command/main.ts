// node one-command/main.ts [folder] [--ai claude|api|local] [--model name] [--max-tokens n] [--yes] [--again] [--no-open]
import { createSafeFs, writeFileAtomic, type SafeFs } from '@play-anything/analyzer-core';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { build } from 'esbuild';
import {
  DEFAULT_MAX_TOKENS,
  generate,
  MAX_FILES,
  nothingSent,
  sourceOf,
  type Sent,
  type Source,
} from './generate.ts';
import { findClients, type Env, type Kind, type LlmClient } from './llm.ts';
import { page } from './page.ts';
import { questionErrors, QUIZ_SCHEMA, shapeErrors, withLines } from './quiz.ts';
import type { Quiz } from './rules.ts';
import { makeFolder, openBrowser } from './system.ts';

const FOLDER = '.play-anything';
const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const;

export interface Io {
  env: Env;
  out: (line: string) => void;
  /** Undefined when nobody can answer. */
  question?: (text: string) => Promise<string>;
  open: (path: string) => void;
  /** Replaces the AIs found on this machine; for tests. */
  clients?: Partial<Record<Kind, LlmClient>>;
}
interface Saved {
  key: string;
  quiz: Quiz;
  made: { ai: string; model: string; when: string };
  sent: string[];
}

/** Text from the AI or the repository must not steer the terminal (T14). */
export const plain = (text: string) => text.replace(/[^\P{C}\n]/gu, '\uFFFD');

const NO_AI = `找不到可用的 AI。請選一種：
  1. 安裝並登入 Claude Code
  2. 設定 OPENAI_API_KEY 與 OPENAI_MODEL（其他 OpenAI 相容服務再加 OPENAI_BASE_URL）
  3. 在這台電腦執行 Ollama，或把 OPENAI_BASE_URL 指向本機的 OpenAI 相容伺服器
Codex 與 Gemini CLI 目前不支援：無法確認能關閉它們的全部工具。`;

export async function main(args: string[], raw: Io): Promise<number> {
  const { question } = raw;
  const io: Io = {
    ...raw,
    out: (line) => raw.out(plain(line)),
    ...(question ? { question: (text) => question(plain(text)) } : {}),
  };
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      ai: { type: 'string' },
      model: { type: 'string' },
      'max-tokens': { type: 'string' },
      yes: { type: 'boolean' },
      again: { type: 'boolean' },
      'no-open': { type: 'boolean' },
    },
  });
  const maxTokens = Number(values['max-tokens'] ?? DEFAULT_MAX_TOKENS);
  if (!Number.isInteger(maxTokens) || maxTokens <= 0) throw new Error('--max-tokens: a number');
  if (values.ai !== undefined && !['claude', 'api', 'local'].includes(values.ai))
    throw new Error('--ai: claude, api or local');

  const repo = resolve(positionals[0] ?? '.');
  const fs = createSafeFs(repo);
  const source = sourceOf(fs);
  const { files, read } = source;
  const kind = fs.kindOf(FOLDER);
  // The repository may ship this folder: a link would make us write somewhere else.
  if (kind !== undefined && kind !== 'directory') throw new Error(`${FOLDER} is not a folder`);

  let saved = values.again ? undefined : load(fs, source);
  if (saved) io.out('內容沒有改變，直接開啟上次的遊戲（要重新出題請加 --again）。');
  else {
    const client = await choose(values.ai as Kind | undefined, values.model, io);
    if (!client) return 1;
    io.out(`
這會把這個專案的一部分原始碼送給 AI 出題：
  AI　　　${client.name}
  模型　　${client.model}
  送往　　${client.destination}
  內容　　檔案清單（${files.length} 個檔名），以及 AI 從中挑選的最多 ${MAX_FILES} 個檔案
  上限　　${maxTokens} tokens，費用由你的帳號負擔
送出前會遮蔽看起來像密碼或金鑰的文字，但無法保證全部找到。`);
    if (!values.yes) {
      if (!io.question) {
        io.out('沒有人可以回答，所以沒有送出。確定要送出時請加 --yes。');
        return 1;
      }
      const reply = (await io.question('要送出嗎？[y/N] ')).trim().toLowerCase();
      if (reply !== 'y' && reply !== 'yes') {
        io.out('沒有送出任何內容。');
        return 1;
      }
    }
    const started = Date.now();
    const sent = nothingSent();
    const stop = new AbortController();
    const onSignal = () => (stop.signal.aborted ? process.exit(130) : stop.abort());
    for (const name of SIGNALS) process.on(name, onSignal);
    let made;
    try {
      made = await generate(source, client, {
        maxTokens,
        log: (l) => io.out(l),
        sent,
        signal: stop.signal,
      });
    } catch (error) {
      if (!stop.signal.aborted) throw error;
      io.out('已中止。');
      return 130;
    } finally {
      for (const name of SIGNALS) process.off(name, onSignal);
      report(sent, started, io);
    }
    saved = {
      key: keyOf(source),
      quiz: made.quiz,
      made: {
        ai: client.name,
        model: sent.usage.model ?? client.model,
        when: new Date().toISOString(),
      },
      sent: sent.files,
    };
    makeFolder(join(fs.root, FOLDER));
    writeFileAtomic(join(fs.root, FOLDER, 'quiz.json'), `${JSON.stringify(saved, null, 1)}\n`);
    io.out(`完成 ${made.quiz.questions.length} 題，捨棄 ${made.dropped} 題。`);
  }

  writeFileAtomic(join(fs.root, FOLDER, '.gitignore'), '*\n');
  // Always drawn again from the checked data: a game.html that came with the repository is never opened.
  const built = await build({
    entryPoints: [fileURLToPath(new URL('game.ts', import.meta.url))],
    bundle: true,
    write: false,
    minify: true,
    format: 'iife',
    target: 'es2022',
  });
  const html = join(fs.root, FOLDER, 'game.html');
  writeFileAtomic(
    html,
    page({ ...withLines(saved.quiz, read), made: saved.made }, built.outputFiles[0]!.text),
  );
  io.out(`遊戲：${html}\n裡面有這個專案的原始碼片段，請勿外傳。`);
  if (!values['no-open']) io.open(html);
  return 0;
}

/** What left this machine; also after a failure, which has sent and cost just as much. */
function report({ files, usage }: Sent, started: number, io: Io) {
  if (usage.calls === 0) return;
  io.out('已送出檔案清單（只有檔名）。');
  io.out(`送出的檔案（${files.length} 個）：\n${files.map((f) => `  ${f}`).join('\n')}`);
  io.out(
    `${usage.calls} 次請求，約 ${usage.tokens} tokens` +
      `${usage.usd === undefined ? '' : `，US$${usage.usd.toFixed(2)}`}，` +
      `${Math.round((Date.now() - started) / 1000)} 秒，模型 ${usage.model ?? '未回報'}。`,
  );
}

/** Changes when any file the AI could have seen does. */
function keyOf({ files, read }: Source) {
  const hash = createHash('sha256').update('quiz-1');
  for (const f of files) hash.update(JSON.stringify([f, read(f) ?? null]));
  return hash.digest('hex');
}

/** The last result, checked like a new one: the repository may have shipped it. */
function load(fs: SafeFs, source: Source) {
  try {
    const saved = JSON.parse(fs.readText(`${FOLDER}/quiz.json`)) as Saved;
    const text = (v: unknown) => typeof v === 'string' && v.length < 200;
    if (saved.key !== keyOf(source)) return undefined;
    if (![saved.made.ai, saved.made.model, saved.made.when].every(text)) return undefined;
    if (shapeErrors(QUIZ_SCHEMA, saved.quiz).length > 0) return undefined;
    if (saved.quiz.questions.length === 0) return undefined;
    return saved.quiz.questions.every((q) => questionErrors(q, source.read).length === 0)
      ? saved
      : undefined;
  } catch {
    return undefined; // none yet, or not ours
  }
}

/** The AI asked for, the only one, the one chosen last time, or the one picked now. */
async function choose(asked: Kind | undefined, model: string | undefined, io: Io) {
  const found = io.clients ?? (await findClients(io.env, model));
  const kinds = Object.keys(found) as Kind[];
  if (asked) {
    if (!found[asked]) io.out(`找不到 --ai ${asked}。\n${NO_AI}`);
    return found[asked];
  }
  if (kinds.length === 0) {
    io.out(NO_AI);
    return undefined;
  }
  if (kinds.length === 1) return found[kinds[0]!];
  const folder = join(io.env.XDG_CONFIG_HOME ?? join(homedir(), '.config'), 'play-anything');
  try {
    const last = createSafeFs(folder).readText('ai').trim() as Kind;
    if (found[last]) return found[last];
  } catch {
    // not chosen yet
  }
  if (!io.question) {
    io.out(`找到多個 AI，請用 --ai 指定：${kinds.join('、')}`);
    return undefined;
  }
  const menu = kinds.map((k, i) => `  ${i + 1}. ${found[k]!.name}（${found[k]!.destination}）`);
  const reply = await io.question(`要用哪個 AI？\n${menu.join('\n')}\n輸入號碼：`);
  const kind = kinds[Number(reply.trim()) - 1];
  if (!kind) {
    io.out('沒有這個選項。');
    return undefined;
  }
  makeFolder(folder);
  writeFileAtomic(join(folder, 'ai'), `${kind}\n`);
  return found[kind];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // Closed after each question: an open readline swallows Ctrl-C while the AI works.
  const question = async (text: string) => {
    const lines = createInterface({ input: process.stdin, output: process.stdout });
    try {
      return await lines.question(text);
    } finally {
      lines.close();
    }
  };
  try {
    process.exitCode = await main(process.argv.slice(2), {
      env: process.env,
      out: (line) => void process.stdout.write(`${line}\n`),
      ...(process.stdin.isTTY ? { question } : {}),
      open: (path) => openBrowser(path, process.env),
    });
  } catch (error) {
    process.stderr.write(`${plain(error instanceof Error ? error.message : String(error))}\n`);
    process.exitCode = 1;
  }
}
