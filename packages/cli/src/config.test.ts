import { expect, test } from 'vitest';
import { ConfigError, merge, parseRepoConfig, parseUserConfig } from './config.js';

test('flags beat the user config, which beats the repository config, key by key', () => {
  const settings = merge(
    { include: ['src/'] },
    { exclude: ['a/'], maxFiles: 10, timeLimit: 5 },
    { include: ['lib/'], exclude: ['b/'], tsconfig: 'x/tsconfig.json' },
  );
  expect(settings).toEqual({
    include: ['src/'],
    exclude: ['a/'],
    tsconfig: 'x/tsconfig.json',
    maxFiles: 10,
    timeLimit: 5,
  });
  expect(merge()).toEqual({ include: [], exclude: [] });
});

test('a repository config can set patterns and tsconfig, nothing else', () => {
  const { settings, diagnostics } = parseRepoConfig(
    JSON.stringify({
      include: ['src/'],
      limits: { maxFiles: 1e9, timeLimit: 1e9 },
      maxFiles: 1e9,
      ai: true,
      tsconfig: '../outside/tsconfig.json',
      exclude: 'not-a-list',
    }),
  );
  expect(settings).toEqual({ include: ['src/'] });
  expect(diagnostics.map((d) => [d.code, d.severity, d.message.split(' ')[0]])).toEqual([
    ['config-ignored', 'warning', '"ai"'],
    ['config-ignored', 'warning', '"exclude"'],
    ['config-ignored', 'warning', '"limits"'],
    ['config-ignored', 'warning', '"maxFiles"'],
    ['config-ignored', 'warning', '"tsconfig"'],
  ]);
});

test('a broken repository config is ignored with a warning, never an error', () => {
  for (const text of ['{', '[]', 'null', '"x"']) {
    const { settings, diagnostics } = parseRepoConfig(text);
    expect(settings).toEqual({});
    expect(diagnostics).toHaveLength(1);
  }
});

test('the user config may set limits; mistakes in it are errors', () => {
  expect(
    parseUserConfig(
      '{"limits":{"maxFiles":5,"maxFileSize":100,"timeLimit":60},"exclude":["x/"]}',
      'c',
    ),
  ).toEqual({ maxFiles: 5, maxFileSize: 100, timeLimit: 60, exclude: ['x/'] });
  for (const text of [
    '{',
    '{"limits":{"maxFiles":-1}}',
    '{"limits":{"cpu":1}}',
    '{"limits":[]}',
    '{"ai":true}',
    '{"include":[""]}',
    '{"tsconfig":"/etc/tsconfig.json"}',
  ])
    expect(() => parseUserConfig(text, 'c'), text).toThrow(ConfigError);
});
