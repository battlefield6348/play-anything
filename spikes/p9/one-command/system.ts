// The few things done outside SafeFs and the AI adapters. No path here comes from the repository's content.
import { spawn, spawnSync } from 'node:child_process';
import { accessSync, constants, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const makeFolder = (path: string) => void mkdirSync(path, { recursive: true });

/** A new folder for an AI tool to run in, so it finds no project files or settings (T17). */
export function emptyFolder() {
  const path = mkdtempSync(join(tmpdir(), 'play-anything-'));
  return { path, remove: () => rmSync(path, { recursive: true, force: true }) };
}

export const onPath = (name: string, path = '') =>
  path.split(delimiter).some((dir) => {
    try {
      accessSync(join(dir, name), constants.X_OK);
      return dir !== '';
    } catch {
      return false;
    }
  });

/** Opens our own page with a fixed program, never through a shell. */
export function openBrowser(path: string, env: Record<string, string | undefined>) {
  const wsl = env.WSL_DISTRO_NAME !== undefined;
  const [program, target] =
    process.platform === 'darwin'
      ? ['open', path]
      : process.platform === 'win32'
        ? [join(env.SYSTEMROOT ?? 'C:\\Windows', 'explorer.exe'), path] // not one in the current folder
        : wsl
          ? [
              'explorer.exe',
              spawnSync('wslpath', ['-w', path], { encoding: 'utf8' }).stdout?.trim() || path,
            ]
          : ['xdg-open', pathToFileURL(path).href];
  const child = spawn(program, [target], { stdio: 'ignore', detached: true });
  child.on('error', () => {}); // the path is printed as well
  child.unref();
}
