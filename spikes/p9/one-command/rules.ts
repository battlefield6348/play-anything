// One question is a small state machine. Shared by the checks (Node) and the page (browser).
export interface At {
  item: string;
  state: string;
}
export interface Item {
  id: string;
  name: string;
  start: string;
  states: { id: string; label: string; tone: 'ok' | 'bad' | 'plain'; text: string }[];
}
export interface Action {
  id: string;
  /** The item it is offered on. */
  item: string;
  label: string;
  /** When these do not all hold, the system refuses. */
  needs: At[];
  /** Empty for an action that changes nothing. */
  effects: At[];
  done: string;
  refused: string;
}
export interface Question {
  ask: string;
  items: Item[];
  actions: Action[];
  goal: At[];
  lesson: string;
  code: { file: string; line: number; quote: string; why: string }[];
}
export interface Quiz {
  title: string;
  domain: string;
  questions: Question[];
  notCovered: string[];
}
export type State = Record<string, string>;

export const startOf = (q: Question): State =>
  Object.fromEntries(q.items.map((i) => [i.id, i.start]));
export const holds = (state: State, all: At[]) => all.every((a) => state[a.item] === a.state);
export const act = (state: State, action: Action): State =>
  holds(state, action.needs)
    ? { ...state, ...Object.fromEntries(action.effects.map((e) => [e.item, e.state])) }
    : state;

/** The shortest list of actions from `from` to the goal, or undefined when there is none. */
export function solve(q: Question, from: State): Action[] | undefined {
  const key = (s: State) => JSON.stringify(q.items.map((i) => s[i.id]));
  const seen = new Set([key(from)]);
  let level: { state: State; path: Action[] }[] = [{ state: from, path: [] }];
  while (level.length > 0) {
    const next: typeof level = [];
    for (const { state, path } of level) {
      if (holds(state, q.goal)) return path;
      for (const action of q.actions) {
        const after = act(state, action);
        if (seen.has(key(after))) continue;
        seen.add(key(after));
        next.push({ state: after, path: [...path, action] });
      }
    }
    level = next;
  }
  return undefined;
}
