import { describe, expect, test } from 'vitest';
import { CASES, caseOf, ROOMS, tryRepair, type CaseId, type RoomId } from './cases.ts';
import { DAYS, expert, isOver, newDay, step, stopOf, type Game } from './sim.ts';

const ALL = new Set(Object.keys(CASES) as CaseId[]);
function play(
  day: number,
  move: (g: Game) => number,
  known = new Set(ALL),
  moved: RoomId | undefined = day === 2 ? 'check' : undefined,
) {
  const game = newDay(day, { known, moved });
  let seconds = 0;
  for (; !isOver(game); seconds += 1 / 60) {
    if (seconds > 300) throw new Error('The day does not end');
    const to = move(game);
    if (to) game.to = to;
    step(game, 1 / 60);
  }
  return { game, seconds, result: isOver(game) };
}
const follow = (pick: (xs: number[]) => number) => (g: Game) =>
  g.requests.length === 0
    ? g.to
    : Math.min(5, Math.max(1, Math.round(pick(g.requests.map((r) => r.x)))));

describe('T-P9-04 the days', () => {
  test.each([0, 1, 2])('day %i: knowing where each rule lives wins without a miss', (day) => {
    const { game, result, seconds } = play(day, expert);
    expect(result).toBe('won');
    expect(game.hearts).toBe(3);
    expect(seconds).toBeLessThan(100);
  });
  test.each([1, 2])('day %i: standing still or running after requests loses', (day) => {
    for (const room of [1, 2, 3, 4, 5]) expect(play(day, () => room).result).toBe('lost');
    expect(
      play(
        day,
        follow((xs) => Math.max(...xs)),
      ).result,
    ).toBe('lost');
    expect(
      play(
        day,
        follow((xs) => Math.min(...xs)),
      ).result,
    ).toBe('lost');
  });
  test('someone who knows nothing meets the rules one by one and can then win', () => {
    const { game, result } = play(0, expert, new Set());
    expect(result).toBe('won');
    expect([...game.known]).toEqual(DAYS[0]!.alone);
  });
  test('cards never cover each other', () => {
    for (const day of [0, 1, 2])
      play(day, (g) => {
        for (const a of g.requests)
          for (const b of g.requests)
            if (a.id < b.id && a.lane === b.lane) expect(a.x - b.x).toBeGreaterThan(0.95);
        return expert(g);
      });
  });
  test('a rule met for the first time costs nothing, and the second time it does', () => {
    const known = new Set<CaseId>();
    const game = newDay(0, { known, moved: undefined });
    game.to = 1;
    while (!known.has('surname')) step(game, 1 / 60);
    expect(game.hearts).toBe(3);
    expect(play(0, () => 1, known).game.hearts).toBe(0);
  });
  test('a rule is met alone the first time, so the card never interrupts others', () => {
    const met = new Set<CaseId>();
    for (const { alone, rush } of DAYS) {
      for (const id of alone) met.add(id);
      for (const [id] of rush) expect(met).toContain(id);
    }
    expect(met).toEqual(ALL);
  });
  test('moving the surname check changes only that rule', () => {
    expect(stopOf({ moved: 'check' }, 'surname')).toBe('check');
    expect(stopOf({ moved: 'check' }, 'first')).toBe('store');
  });
  test('the check works in two rooms, and the third night can be won with either', () => {
    const works = ROOMS.filter((r) => tryRepair(r.id).trials.every((t) => t.good)).map((r) => r.id);
    expect(works).toEqual(['check', 'office']);
    for (const room of works) {
      const { game, result } = play(2, expert, new Set(ALL), room);
      expect([room, result, game.hearts]).toEqual([room, 'won', 3]);
    }
  });
  test('two sign-ins never meet on the bridge', () => {
    for (const moved of ['check', 'office'] as const)
      play(
        2,
        (g) => {
          const xs = g.requests.filter((r) => caseOf(r.kase).skips).map((r) => r.x);
          for (const [i, a] of xs.entries())
            for (const b of xs.slice(i + 1))
              if (Math.min(a, b) < 3) expect(Math.abs(a - b)).toBeGreaterThan(0.95);
          return expert(g);
        },
        new Set(ALL),
        moved,
      );
  });
  test('every room stops something', () => {
    const stops = new Set([...ALL].map((id) => caseOf(id).stop));
    for (const room of ROOMS) expect(stops).toContain(room.id);
  });
});
