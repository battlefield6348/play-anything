// The shape of what the AI returns, and the checks it must pass (ADR-0011). Pure.
import { act, holds, solve, startOf, type Question, type Quiz } from './rules.ts';

export interface Schema {
  type: 'object' | 'array' | 'string' | 'integer';
  properties?: Record<string, Schema>;
  required?: string[];
  additionalProperties?: false;
  items?: Schema;
  enum?: string[];
  description?: string;
}
// Every property is required and none may be added: OpenAI's strict mode needs both.
const object = (properties: Record<string, Schema>): Schema => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const array = (items: Schema, description?: string): Schema => ({
  type: 'array',
  items,
  ...(description === undefined ? {} : { description }),
});
const text = (description?: string): Schema => ({
  type: 'string',
  ...(description === undefined ? {} : { description }),
});
const at = object({ item: text('item id'), state: text('state id of that item') });

const QUESTION = object({
  ask: text('The question, as a person who uses this system would ask it'),
  items: array(
    object({
      id: text(),
      name: text(),
      start: text('state id at the start'),
      states: array(
        object({
          id: text(),
          label: text('A few words'),
          tone: { type: 'string', enum: ['ok', 'bad', 'plain'] },
          text: text('One or two sentences: what the player sees when looking at it'),
        }),
      ),
    }),
    '1 to 4 records, people or things on screen',
  ),
  actions: array(
    object({
      id: text(),
      item: text('id of the item it is offered on'),
      label: text('What the player does'),
      needs: array(at, 'All must hold, or the system refuses. Empty: always allowed'),
      effects: array(at, 'What changes. Empty: nothing changes'),
      done: text('What happened'),
      refused: text('Why the system refused; empty when needs is empty'),
    }),
    '2 to 6, at least one of them a plausible mistake',
  ),
  goal: array(at, 'All must hold for the question to be solved'),
  lesson: text('Two or three plain sentences: the rule the code follows'),
  code: array(
    object({
      file: text('Path exactly as given'),
      line: { type: 'integer', description: 'Line number of the quote' },
      quote: text('Copied from that one line'),
      why: text('What this line does for the rule'),
    }),
    '1 to 4 places that prove the lesson and every refusal',
  ),
});
export const QUESTIONS_SCHEMA = object({ questions: array(QUESTION) });
export const QUIZ_SCHEMA = object({
  title: text('Name of the game, from the domain'),
  domain: text('What this system does for its users, in one or two sentences'),
  questions: array(QUESTION),
  notCovered: array(text(), 'Main features no question is about'),
});

const MAX_TEXT = 800;
const MAX_LIST = 60;

/** Checks `value` against the part of JSON Schema used above, plus size limits. */
export function shapeErrors(schema: Schema, value: unknown, path = 'answer'): string[] {
  if (schema.type === 'string') {
    if (typeof value !== 'string') return [`${path}: must be a string`];
    if (value.length > MAX_TEXT) return [`${path}: longer than ${MAX_TEXT} characters`];
    return schema.enum && !schema.enum.includes(value)
      ? [`${path}: must be one of ${schema.enum.join(', ')}`]
      : [];
  }
  if (schema.type === 'integer')
    return Number.isInteger(value) ? [] : [`${path}: must be an integer`];
  if (schema.type === 'array') {
    if (!Array.isArray(value)) return [`${path}: must be a list`];
    if (value.length > MAX_LIST) return [`${path}: more than ${MAX_LIST} entries`];
    return value.flatMap((v, i) => shapeErrors(schema.items!, v, `${path}[${i}]`));
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return [`${path}: must be an object`];
  const properties = schema.properties!;
  return [
    ...Object.keys(value)
      .filter((k) => !Object.hasOwn(properties, k))
      .map((k) => `${path}: unknown field ${JSON.stringify(k.slice(0, 40))}`),
    ...Object.entries(properties).flatMap(([k, s]) =>
      Object.hasOwn(value, k)
        ? shapeErrors(s, (value as Record<string, unknown>)[k], `${path}.${k}`)
        : [`${path}.${k}: missing`],
    ),
  ];
}

const MIN_QUOTE = 6;

/**
 * What is wrong with a question whose shape is right. `read` returns the text of a file the AI was
 * given. A quote that is on another line, and on that one only, gets its line corrected in place.
 */
export function questionErrors(q: Question, read: (file: string) => string | undefined): string[] {
  const errors: string[] = [];
  const blank = (name: string, value: string) => {
    if (value.trim() === '') errors.push(`${name} is empty`);
  };
  const count = (name: string, n: number, min: number, max: number) => {
    if (n < min || n > max) errors.push(`${name}: ${n}, must be ${min} to ${max}`);
  };
  const unique = (name: string, ids: string[]) => {
    if (new Set(ids).size !== ids.length) errors.push(`${name}: ids must be unique`);
  };
  blank('ask', q.ask);
  blank('lesson', q.lesson);
  count('items', q.items.length, 1, 4);
  count('actions', q.actions.length, 2, 6);
  count('goal', q.goal.length, 1, 4);
  count('code', q.code.length, 1, 4);
  unique(
    'items',
    q.items.map((i) => i.id),
  );
  unique(
    'actions',
    q.actions.map((a) => a.id),
  );

  const states = new Map(q.items.map((i) => [i.id, new Set(i.states.map((s) => s.id))]));
  const refs = (name: string, list: { item: string; state: string }[]) => {
    for (const r of list)
      if (!states.get(r.item)?.has(r.state))
        errors.push(`${name}: no state "${r.state}" on an item "${r.item}"`);
  };
  for (const item of q.items) {
    blank(`item ${item.id}: name`, item.name);
    count(`item ${item.id}: states`, item.states.length, 1, 5);
    unique(
      `item ${item.id}: states`,
      item.states.map((s) => s.id),
    );
    for (const s of item.states) {
      blank(`item ${item.id}, state ${s.id}: label`, s.label);
      blank(`item ${item.id}, state ${s.id}: text`, s.text);
    }
    refs(`item ${item.id}: start`, [{ item: item.id, state: item.start }]);
  }
  for (const a of q.actions) {
    if (!states.has(a.item)) errors.push(`action ${a.id}: no item "${a.item}"`);
    blank(`action ${a.id}: label`, a.label);
    blank(`action ${a.id}: done`, a.done);
    if (a.needs.length > 0) blank(`action ${a.id}: refused`, a.refused);
    refs(`action ${a.id}: needs`, a.needs);
    refs(`action ${a.id}: effects`, a.effects);
  }
  refs('goal', q.goal);
  if (errors.length === 0) {
    const start = startOf(q);
    if (holds(start, q.goal)) errors.push('goal: already reached at the start');
    else if (!solve(q, start)) errors.push('goal: no sequence of actions reaches it');
    else if (q.actions.every((a) => holds(act(start, a), q.goal)))
      errors.push('actions: every action solves it at once; at least one must be a mistake');
  }

  for (const ref of q.code) {
    const lines = read(ref.file)?.split('\n');
    if (!lines) errors.push(`code: ${JSON.stringify(ref.file)} is not one of the files given`);
    else if (ref.quote.trim().length < MIN_QUOTE)
      errors.push(`code: the quote ${JSON.stringify(ref.quote)} is too short to prove anything`);
    else if (!lines[ref.line - 1]?.includes(ref.quote)) {
      const hits = lines.flatMap((l, i) => (l.includes(ref.quote) ? [i + 1] : []));
      if (hits.length === 1) ref.line = hits[0]!;
      else
        errors.push(
          `code: line ${ref.line} of ${ref.file} does not contain ${JSON.stringify(ref.quote)}`,
        );
    }
  }
  return errors;
}

const AROUND = 4;
export type Shown = Omit<Quiz, 'questions'> & {
  questions: (Omit<Question, 'code'> & {
    code: (Question['code'][number] & { from: number; lines: string[] })[];
  })[];
};
/** Adds the real lines around each quote (T15: only those, never a whole file). */
export const withLines = (quiz: Quiz, read: (file: string) => string | undefined): Shown => ({
  ...quiz,
  questions: quiz.questions.map((q) => ({
    ...q,
    code: q.code.map((ref) => {
      const from = Math.max(1, ref.line - AROUND);
      return {
        ...ref,
        from,
        lines: read(ref.file)!
          .split('\n')
          .slice(from - 1, ref.line + AROUND),
      };
    }),
  })),
});
