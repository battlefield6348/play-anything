// The rules of play without a screen, so tests can play whole days in milliseconds.
import { caseOf, ROOMS, type CaseId, type RoomId } from './cases.ts';

export interface Day {
  title: string;
  /** Seconds from one room to the next. */
  pace: number;
  /** Known rules are listed under their room. */
  book: boolean;
  /** One at a time: each starts when the road is empty. */
  alone: CaseId[];
  /** Then many together. The number is the seconds between this one's decision and the one before. */
  rush: [CaseId, number][];
}
export const DAYS: Day[] = [
  {
    title: '第一晚：跟著走',
    pace: 1.8,
    book: true,
    alone: ['ok', 'surname', 'email', 'noPass', 'phone'],
    rush: [
      ['email', 0],
      ['surname', 4],
      ['noPass', 4],
      ['ok', 3],
      ['phone', 3],
      ['surname', 3],
    ],
  },
  {
    title: '第二晚：忙起來了',
    pace: 1.8,
    book: true,
    alone: ['nurse', 'first', 'closed', 'offDoctor'],
    rush: [
      ['noPass', 0],
      ['surname', 2.6],
      ['nurse', 2.6],
      ['email', 2.4],
      ['closed', 1],
      ['first', 1.6],
      ['noPass', 2.4],
      ['phone', 2.4],
      ['nurse', 2.4],
      ['ok', 1],
      ['surname', 1.6],
      ['offDoctor', 2.4],
      ['nurse', 2.2],
      ['first', 2.4],
    ],
  },
  {
    title: '第三晚：尖峰時段',
    pace: 1.8,
    book: false,
    alone: ['offLogin', 'offUser', 'badPass'],
    rush: [
      ['surname', 0],
      ['first', 2.2],
      ['noPass', 2.2],
      ['offLogin', 2.2],
      ['nurse', 2.2],
      ['closed', 1],
      ['surname', 1.2],
      ['offUser', 2],
      ['first', 2.2],
      ['badPass', 1.8],
      ['nurse', 2.2],
      ['ok', 1],
      ['email', 1],
      ['offUser', 1.8],
      ['offLogin', 1.8],
      ['noPass', 1.8],
      ['first', 2],
      ['surname', 1.8],
    ],
  },
];
export const HEARTS = 3;
const WALK = 4.5; // rooms per second
const REACH = 0.4;

export interface Request {
  id: number;
  kase: CaseId;
  who: string;
  lane: number;
  /** 0 is the road outside, 1 the first room, 5 the last. */
  x: number;
  state: 'moving' | 'caught' | 'leaked';
}
export interface Game {
  day: number;
  /** Rules already met; meeting one for the first time costs nothing. */
  known: Set<CaseId>;
  /** The player has moved the surname check forward. */
  moved: boolean;
  you: number;
  to: number;
  requests: Request[];
  /** How many have set out. */
  sent: number;
  rush: { kase: CaseId; at: number }[];
  /** Seconds since the rush began. */
  clock: number;
  hearts: number;
  combo: number;
  best: number;
  caught: number;
  /** 1 is full speed; a day that is played again is slower. */
  speed: number;
}
export type Happened = { type: 'first' | 'caught' | 'missed' | 'passed'; request: Request };

export const placeOf = (room: RoomId) => ROOMS.findIndex((r) => r.id === room) + 1;
export const stopOf = (game: Pick<Game, 'moved'>, id: CaseId): RoomId | undefined =>
  id === 'surname' && game.moved ? 'check' : caseOf(id).stop;

const endOf = (id: CaseId) => placeOf(caseOf(id).end ?? 'store');

/** When each request of the rush sets out, in seconds, so that the decisions are `gap` apart. */
export function rushOf(day: number, moved: boolean) {
  const { rush, pace } = DAYS[day]!;
  let due = 0;
  const all = rush.map(([kase, gap]) => {
    const stop = stopOf({ moved }, kase);
    return { kase, at: (due += gap) - (stop ? placeOf(stop) : endOf(kase)) * pace };
  });
  const first = Math.min(...all.map((r) => r.at));
  return all.map((r) => ({ ...r, at: r.at - first })).sort((a, b) => a.at - b.at);
}

export const newDay = (day: number, from?: Pick<Game, 'known' | 'moved'>, speed = 1): Game => ({
  day,
  known: from?.known ?? new Set(),
  moved: from?.moved ?? false,
  you: 3,
  to: 3,
  requests: [],
  sent: 0,
  rush: rushOf(day, from?.moved ?? false),
  clock: 0,
  hearts: HEARTS,
  combo: 0,
  best: 0,
  caught: 0,
  speed,
});
export const isOver = (g: Game): 'won' | 'lost' | undefined =>
  g.hearts <= 0
    ? 'lost'
    : g.sent === DAYS[g.day]!.alone.length + g.rush.length && g.requests.length === 0
      ? 'won'
      : undefined;

/** Moves everything by `dt` seconds. Small steps only: a request must not jump over a room. */
export function step(g: Game, dt: number): Happened[] {
  const { alone, pace } = DAYS[g.day]!;
  const happened: Happened[] = [];
  const way = g.to - g.you;
  g.you += Math.sign(way) * Math.min(Math.abs(way), WALK * dt);

  const send = (kase: CaseId) => {
    const names = caseOf(kase).who;
    // The lane where the last one is farthest ahead, so that cards do not cover each other.
    const ahead = [0, 1, 2, 3].map((lane) =>
      Math.min(9, ...g.requests.filter((r) => r.lane === lane).map((r) => r.x)),
    );
    const lane = ahead.indexOf(Math.max(...ahead));
    const who = names[(g.sent + g.day) % names.length]!;
    g.requests.push({ id: g.sent++, kase, who, lane, x: 0, state: 'moving' });
  };
  const inRush = g.sent - alone.length;
  if (inRush > 0 || (inRush === 0 && g.requests.length === 0)) {
    for (const r of g.rush.slice(inRush)) if (r.at <= g.clock) send(r.kase);
    g.clock += dt * g.speed;
  } else if (g.requests.length === 0) send(alone[g.sent]!);

  for (const r of g.requests) {
    const before = r.x;
    r.x += (dt * g.speed) / pace;
    const stop = stopOf(g, r.kase);
    const at = stop && placeOf(stop);
    if (at && r.state === 'moving' && before < at && r.x >= at) {
      const isNew = !g.known.has(r.kase);
      if (isNew || Math.abs(g.you - at) <= REACH) {
        g.known.add(r.kase);
        r.state = 'caught';
        g.caught++;
        g.best = Math.max(g.best, ++g.combo);
        happened.push({ type: isNew ? 'first' : 'caught', request: r });
      } else {
        r.state = 'leaked';
        g.combo = 0;
        g.hearts--;
        happened.push({ type: 'missed', request: r });
      }
    } else if (r.state === 'moving' && !stop && r.x >= endOf(r.kase)) {
      if (before < endOf(r.kase)) {
        happened.push({ type: g.known.has(r.kase) ? 'passed' : 'first', request: r });
        g.known.add(r.kase);
      }
    }
  }
  g.requests = g.requests.filter((r) => r.state !== 'caught' && r.x < endOf(r.kase) + 0.4);
  return happened;
}

/** Where someone who knows every rule would stand. */
export function expert(g: Game): number {
  const due = g.requests
    .filter((r) => r.state === 'moving' && stopOf(g, r.kase))
    .map((r) => ({ at: placeOf(stopOf(g, r.kase)!), x: r.x }))
    .sort((a, b) => a.at - a.x - (b.at - b.x));
  return due[0]?.at ?? g.to;
}
