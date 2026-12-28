// One question at a time. A hint is offered only when the player is stuck.
import type { PageData } from './page.ts';
import { act, holds, solve, startOf, type Action, type State } from './rules.ts';

const data = JSON.parse(document.getElementById('data')!.textContent) as PageData;
const app = document.getElementById('app')!;
const STUCK_AFTER = 30_000;
const STUCK_TRIES = 2;

type Child = Node | string | false | undefined;
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: { class?: string; id?: string; go?: () => void; data?: string },
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (props.class) node.className = props.class;
  if (props.id) node.id = props.id;
  if (props.go) node.addEventListener('click', props.go);
  if (props.data) node.dataset.id = props.data;
  node.append(...children.filter((c): c is Node | string => c !== undefined && c !== false));
  return node;
}
function show(...children: Child[]) {
  app.replaceChildren(...children.filter((c): c is Node | string => !!c));
}
const button = (label: string, id: string, go: () => void, cls = 'main') =>
  el('button', { class: cls, go, data: id }, label);

document.getElementById('foot')!.textContent =
  `題目由 AI 生成（${data.made.ai}，${data.made.model}），可能有誤，請對照每題附的原始碼。` +
  '本頁含有這個專案的原始碼片段，請勿外傳。';
document.title = data.title;

let timer = 0;

function menu() {
  const start = button('開始', 'start', () => ask(0));
  show(
    el('h1', {}, data.title),
    el('p', {}, data.domain),
    el(
      'p',
      { class: 'soft' },
      `共 ${data.questions.length} 題。每題是這個系統裡會發生的一件事，找出原因並解決它。`,
    ),
    start,
  );
  start.focus();
}

function ask(index: number) {
  const q = data.questions[index]!;
  let state: State = startOf(q);
  let open: string | undefined;
  let tries = 0;
  let hinted = false;
  let said: { text: string; tone: '' | 'no' | 'yes' } = {
    text: '點一個項目，看看它現在的狀況。',
    tone: '',
  };

  const next = () => solve(q, state)?.[0];
  const isStuck = () => tries >= STUCK_TRIES || !next();
  const wait = () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      tries = STUCK_TRIES;
      render();
    }, STUCK_AFTER);
  };
  const hint = () => {
    hinted = true;
    const step = next();
    if (step)
      said = { text: open === step.item ? '試試發亮的動作。' : '先看發亮的項目。', tone: '' };
    render();
  };
  const take = (action: Action) => {
    const before = solve(q, state)?.length ?? Infinity;
    const allowed = holds(state, action.needs);
    state = act(state, action);
    const after = solve(q, state)?.length ?? Infinity;
    said = { text: allowed ? action.done : action.refused, tone: allowed ? '' : 'no' };
    if (after < before) {
      tries = 0;
      hinted = false;
    } else tries++;
    if (holds(state, q.goal)) {
      clearTimeout(timer);
      return solved(index, said.text, state);
    }
    wait();
    render();
  };

  function render() {
    const focused = (document.activeElement as HTMLElement | null)?.dataset.id;
    const step = next();
    const item = q.items.find((i) => i.id === open);
    const stateOf = (i: (typeof q.items)[number]) => i.states.find((s) => s.id === state[i.id])!;
    const hot = (is: boolean) => (hinted && is ? ' hot' : '');
    show(
      dots(index),
      el('h2', {}, q.ask),
      el(
        'div',
        { id: 'items' },
        ...q.items.map((i) => {
          const s = stateOf(i);
          const card = el(
            'button',
            {
              class: `item ${s.tone}${hot(step?.item === i.id && open !== i.id)}`,
              data: `item:${i.id}`,
              go: () => {
                open = i.id;
                if (hinted && step?.item === i.id) said = { text: '試試發亮的動作。', tone: '' };
                render();
              },
            },
            el('b', {}, i.name),
            el('span', {}, s.label),
          );
          card.setAttribute('aria-expanded', String(open === i.id));
          return card;
        }),
      ),
      item &&
        el(
          'div',
          { id: 'detail' },
          el('p', {}, stateOf(item).text),
          el(
            'div',
            { id: 'actions' },
            ...q.actions
              .filter((a) => a.item === item.id)
              .map((a) =>
                button(a.label, `action:${a.id}`, () => take(a), hot(step?.id === a.id).trim()),
              ),
          ),
          !q.actions.some((a) => a.item === item.id) &&
            el('p', { class: 'soft' }, '這裡沒有可以做的事。'),
        ),
      say(said.text, said.tone),
      step
        ? isStuck() && !hinted && button('給我提示', 'hint', hint, 'soft')
        : button('這樣走不下去了，重來一次', 'again', () => ask(index)),
    );
    if (focused) find(focused)?.focus();
  }
  render();
  wait();
  find(`item:${q.items[0]!.id}`)?.focus();
}

const find = (id: string) =>
  [...app.querySelectorAll<HTMLElement>('[data-id]')].find((n) => n.dataset.id === id);

function say(text: string, tone: string) {
  const node = el('p', { id: 'say', class: tone }, text);
  node.setAttribute('role', 'status');
  return node;
}

function dots(index: number) {
  const node = el(
    'div',
    { class: 'dots' },
    ...data.questions.map((_, i) =>
      el('i', { class: i < index ? 'past' : i === index ? 'now' : '' }),
    ),
    el('span', { class: 'soft' }, `第 ${index + 1} 題，共 ${data.questions.length} 題`),
  );
  return node;
}

function source(q: PageData['questions'][number]) {
  return el(
    'details',
    {},
    el('summary', {}, '看原始碼'),
    ...q.code.flatMap((ref) => {
      const pre = el(
        'pre',
        {},
        ...ref.lines.map((line, i) =>
          el(
            'div',
            { class: ref.from + i === ref.line ? 'hit' : '' },
            el('i', {}, String(ref.from + i)),
            line || ' ',
          ),
        ),
      );
      pre.tabIndex = 0; // it scrolls, so the keyboard must reach it
      return [
        el('p', {}, ref.why),
        el('p', { class: 'soft' }, `${ref.file} 第 ${ref.line} 行`),
        pre,
      ];
    }),
  );
}

function solved(index: number, result: string, state: State) {
  const q = data.questions[index]!;
  const last = index === data.questions.length - 1;
  const go = button(last ? '看總結' : '下一題', 'next', () => (last ? end() : ask(index + 1)));
  show(
    dots(index),
    el('h2', {}, q.ask),
    say(`解決了！${result}`, 'yes'),
    el(
      'ul',
      {},
      ...q.goal.map((g) => {
        const item = q.items.find((i) => i.id === g.item)!;
        return el(
          'li',
          {},
          `${item.name}：${item.states.find((s) => s.id === state[g.item])!.label}`,
        );
      }),
    ),
    el('p', {}, q.lesson),
    source(q),
    go,
  );
  go.focus();
}

function end() {
  const again = button('再玩一次', 'restart', menu);
  show(
    el('h1', {}, '全部解完了'),
    el('p', {}, '你弄懂的規則：'),
    ...data.questions.map((q) =>
      el('details', {}, el('summary', {}, q.ask), el('p', {}, q.lesson), source(q)),
    ),
    data.notCovered.length > 0 && el('p', {}, '這次沒有出題的功能：'),
    data.notCovered.length > 0 && el('ul', {}, ...data.notCovered.map((t) => el('li', {}, t))),
    again,
  );
  again.focus();
}

menu();
