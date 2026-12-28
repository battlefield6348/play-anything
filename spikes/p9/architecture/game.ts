// T-P9-04: the building is the architecture. A rule works only while you stand in the room it lives in.
import {
  CASES,
  caseOf,
  ROOMS,
  SAMPLE,
  tryRepair,
  type CaseId,
  type Ref,
  type RoomId,
} from './cases.ts';
import { DAYS, HEARTS, isOver, newDay, placeOf, step, stopOf, type Game } from './sim.ts';

const code = JSON.parse(document.getElementById('data')!.textContent) as Record<
  string,
  { from: number; lines: string[] }
>;
const app = document.getElementById('app')!;
/** `#speed=4` is for the automatic playtest. */
const FAST = Number(/speed=(\d+)/.exec(location.hash)?.[1] ?? 1);
document.title = '夜班系統';
document.getElementById('foot')!.remove();

type Child = Node | string | false | undefined;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...children: Child[]) {
  const node = document.createElement(tag);
  node.className = cls;
  node.append(...children.filter((c): c is Node | string => !!c));
  return node;
}
function button(label: string, go: () => void, cls = 'go') {
  const node = el('button', cls, label);
  node.addEventListener('click', go);
  return node;
}
const at = (x: number) => `${((x + 0.5) / 6) * 100}%`;

let known = new Set<CaseId>();
let moved: RoomId | undefined;
let retries = 0;
let total = { caught: 0, missed: 0, best: 0 };
let onKey: (key: string) => void = () => {};
addEventListener('keydown', (e) => {
  if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) onKey(e.key.toLowerCase());
});

let muted = false;
let audio: AudioContext | undefined;
function beep(from: number, to: number, seconds = 0.12) {
  if (muted) return;
  audio ??= new AudioContext();
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  const now = audio.currentTime;
  tone.frequency.setValueAtTime(from, now);
  tone.frequency.linearRampToValueAtTime(to, now + seconds);
  volume.gain.setValueAtTime(0.08, now);
  volume.gain.linearRampToValueAtTime(0, now + seconds);
  tone.connect(volume).connect(audio.destination);
  tone.start();
  tone.stop(now + seconds);
}

function source(refs: Ref[]) {
  return el(
    'details',
    '',
    el('summary', '', '看程式碼'),
    ...refs.flatMap((ref) => {
      const { from, lines } = code[`${ref.file}:${ref.line}`]!;
      const pre = el('pre');
      pre.tabIndex = 0;
      for (const [i, line] of lines.entries())
        pre.append(
          el('div', from + i === ref.line ? 'hit' : '', el('i', '', String(from + i)), line || ' '),
        );
      return [el('p', '', ref.why), el('p', 'soft', `${ref.file} 第 ${ref.line} 行`), pre];
    }),
  );
}

function rooms(showFiles: boolean, pick: (place: number) => void) {
  return ROOMS.map((room, i) => {
    const node = button('', () => pick(i + 1), 'room');
    node.dataset.id = room.id;
    node.append(
      el('b', '', `${i + 1} ${room.name}`),
      el('small', '', room.job),
      ...(showFiles ? room.files.map((f) => el('code', '', f)) : []),
    );
    return node;
  });
}
const NS = 'http://www.w3.org/2000/svg';
function guard() {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 64 84');
  svg.setAttribute('class', 'you');
  svg.setAttribute('aria-hidden', 'true');
  const add = (tag: string, props: Record<string, string | number>) => {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(props)) node.setAttribute(k, String(v));
    svg.append(node);
  };
  add('rect', { x: 20, y: 66, width: 9, height: 16, rx: 3, fill: '#1c2747' });
  add('rect', { x: 35, y: 66, width: 9, height: 16, rx: 3, fill: '#1c2747' });
  add('rect', { x: 14, y: 38, width: 36, height: 32, rx: 9, fill: '#3f7be0' });
  add('circle', { cx: 32, cy: 25, r: 14, fill: '#ffd9b3' });
  add('path', { d: 'M15 20 Q32 0 49 20 Z', fill: '#24407e' });
  add('rect', { x: 13, y: 18, width: 38, height: 5, rx: 2, fill: '#1c2747' });
  add('circle', { cx: 27, cy: 28, r: 2, fill: '#222' });
  add('circle', { cx: 37, cy: 28, r: 2, fill: '#222' });
  add('circle', { cx: 42, cy: 48, r: 4, fill: '#ffd66b' });
  return svg;
}
const LANE = 62;
/** The bridge that sign-ins take over the guard's room; `up` is 1 on top of it. */
const BRIDGE = 74;
const up = (x: number) => Math.max(0, Math.min(1, (1.5 - Math.abs(x - 2)) * 2 - 1));
const chip = (id: CaseId) => el('div', 'chip', caseOf(id).rule);
const placeName = (id: CaseId) => {
  const stop = stopOf({ moved }, id);
  return stop && ROOMS[placeOf(stop) - 1]!.name;
};

function menu() {
  known = new Set();
  moved = undefined;
  retries = 0;
  total = { caught: 0, missed: 0, best: 0 };
  onKey = () => {};
  const go = button('開始值班', () => night(0));
  app.replaceChildren(
    el('h1', '', '夜班系統'),
    el('p', '', '這棟樓就是一個醫院管理系統。申請從大門進來，一間一間往裡走。'),
    el('p', '', '今晚自動檢查故障了：你站在哪一間，那一間的規則才會生效。'),
    el('p', '', '不用先知道任何規則。第一次遇到的規則不扣分，你只要看著它發生。'),
    el(
      'p',
      'soft',
      el('kbd', '', '←'),
      ' ',
      el('kbd', '', '→'),
      ' 移動，或按 ',
      el('kbd', '', '1'),
      '–',
      el('kbd', '', '5'),
      '、直接點房間。',
      el('kbd', '', 'P'),
      ' 暫停。約 5 分鐘。',
    ),
    go,
  );
  go.focus();
}

function night(day: number) {
  const plan = DAYS[day]!;
  const game: Game = newDay(day, { known, moved }, Math.max(0.6, 1 - retries * 0.15));
  Object.assign(window, { game });
  const reveal = new Set<CaseId>();
  const book = plan.book || retries > 0;
  let paused = false;
  let frame = 0;

  const go = (place: number) => {
    if (!paused) game.to = Math.min(5, Math.max(1, place));
  };
  const hearts = el('span', 'hearts');
  const combo = el('span', 'combo');
  const you = guard();
  const list = rooms(day > 0, go);
  const hasBridge = [...plan.alone, ...plan.rush.map(([id]) => id)].some((id) => caseOf(id).skips);
  const scene = el(
    'div',
    `scene${hasBridge ? ' tall' : ''}`,
    el('div', 'out', '外面'),
    ...list,
    hasBridge && el('div', 'bridge', '天橋：登入免通行證'),
    you,
  );
  const columns = ROOMS.map(() => el('div'));
  const say = el('p');
  say.id = 'say';
  say.setAttribute('role', 'status');
  const below = el('div', 'below');
  const pause = button('暫停', () => stop('休息一下', []), 'quiet');
  const sound = button(
    '聲音：開',
    () => {
      muted = !muted;
      sound.textContent = muted ? '聲音：關' : '聲音：開';
    },
    'quiet',
  );
  app.replaceChildren(
    el('div', 'bar', el('h2', '', plan.title), combo, hearts, sound, pause),
    scene,
    el('div', 'book', el('div', 'soft', book ? '你發現的規則' : '今晚要靠記憶'), ...columns),
    say,
    below,
  );
  const tell = (text: string, tone = '') => {
    say.textContent = text;
    say.className = tone;
  };
  const drawBook = () => {
    for (const [i, column] of columns.entries())
      column.replaceChildren(
        ...[...known]
          .filter((id) => {
            const stop = stopOf(game, id);
            return stop && placeOf(stop) === i + 1 && (book || reveal.has(id));
          })
          .map(chip),
      );
  };
  const status = () => {
    hearts.textContent = '♥'.repeat(game.hearts) + '♡'.repeat(HEARTS - game.hearts);
    hearts.setAttribute('aria-label', `還可以漏掉 ${game.hearts} 次`);
    combo.textContent = game.combo > 1 ? `連擋 ${game.combo}` : '';
  };
  const onResume = (then: () => void) => {
    paused = false;
    below.replaceChildren();
    last = performance.now();
    then();
    (document.activeElement as HTMLElement | null)?.blur();
  };
  /** Holds the game until the player goes on. */
  function stop(title: string, children: Child[], then = () => {}, label = '繼續') {
    if (paused) return;
    paused = true;
    const next = button(label, () => onResume(then));
    below.replaceChildren(el('div', 'panel', el('h2', '', title), ...children, next));
    next.focus();
  }

  const cards = new Map<number, HTMLElement>();
  function draw() {
    you.style.left = at(game.you);
    for (const [i, room] of list.entries())
      room.classList.toggle('here', Math.abs(game.you - (i + 1)) <= 0.4);
    for (const r of game.requests) {
      let card = cards.get(r.id);
      if (!card) {
        const c = caseOf(r.kase);
        card = el('div', 'card', el('b', '', `${c.what} ${r.who}`), c.note);
        cards.set(r.id, card);
        scene.append(card);
      }
      const top = 94 + r.lane * LANE + (hasBridge ? BRIDGE : 0);
      const rise = caseOf(r.kase).skips ? up(r.x) : 0;
      card.style.top = `${top + (22 - top) * rise}px`;
      card.style.left = at(r.x);
      card.classList.toggle('leaked', r.state === 'leaked');
    }
    for (const [id, card] of cards)
      if (!game.requests.some((r) => r.id === id)) {
        cards.delete(id);
        if (!card.classList.contains('caught')) card.classList.add('passed');
        setTimeout(() => card.remove(), 550);
      }
  }

  let last = performance.now();
  function tick(now: number) {
    if (!you.isConnected) return;
    frame = requestAnimationFrame(tick);
    if (paused) return;
    let left = Math.min(0.1, (now - last) / 1000) * FAST;
    last = now;
    while (left > 0 && !paused) {
      const dt = Math.min(left, 1 / 60);
      left -= dt;
      for (const { type, request } of step(game, dt)) {
        const c = caseOf(request.kase);
        const where = placeName(request.kase);
        if (type === 'caught' || (type === 'first' && c.stop)) {
          cards.get(request.id)?.classList.add('caught');
          beep(520 + Math.min(game.combo, 10) * 40, 880);
          tell(`在${where}擋下：${c.rule}。`, 'yes');
        }
        if (type === 'first') {
          drawBook();
          const reply = `對方看到的回答：「${c.reply}」`;
          stop(
            c.stop ? `新規則：${c.rule}（${where}）` : `一路通過：${c.rule}`,
            [el('p', '', c.lesson), el('p', 'soft', reply), source(c.code)],
            undefined,
            '知道了',
          );
        }
        if (type === 'missed') {
          total.missed++;
          reveal.add(request.kase);
          drawBook();
          beep(220, 90, 0.3);
          scene.classList.remove('shake');
          void scene.offsetWidth;
          scene.classList.add('shake');
          tell(`漏掉了：${c.note}。${c.rule}，要在${where}擋。`, 'no');
        }
        status();
      }
    }
    draw();
    const over = isOver(game);
    if (!over || paused) return;
    cancelAnimationFrame(frame);
    if (over === 'lost') {
      retries++;
      return stop(
        '漏掉太多，今晚重來',
        [el('p', '', '再來一次會慢一點，你發現的規則都還在。')],
        () => night(day),
        '再試一次',
      );
    }
    total.caught += game.caught;
    total.best = Math.max(total.best, game.best);
    retries = 0;
    beep(520, 1040, 0.4);
    const next = [() => night(1), repair, end][day]!;
    const text =
      day === 0
        ? '同樣是擋下來，在檢查站擋，對方知道原因；到倉庫才擋，對方只看到「請找管理員」。明晚起，房間會標出它在程式裡的位置。'
        : day === 1
          ? '下班前，有人送來一張客訴。'
          : '尖峰時段守住了。';
    stop(
      `守住了！漏掉 ${HEARTS - game.hearts} 個，最多連擋 ${game.best} 個`,
      [el('p', '', text)],
      next,
    );
  }
  onKey = (key) => {
    if (key === 'p' || key === 'escape') return stop('休息一下', []);
    if (key === 'arrowleft' || key === 'a') go(game.to - 1);
    if (key === 'arrowright' || key === 'd') go(game.to + 1);
    if (/^[1-5]$/.test(key)) go(Number(key));
  };
  drawBook();
  status();
  tell(
    day === 0
      ? '第一張申請來了，看看它會走到哪裡。'
      : day === 1
        ? '今晚會有新的申請。發現的規則會列在房間下面。'
        : book
          ? '這次慢一點，規則也列出來了。'
          : '發現過的規則不再列出來。姓氏檢查在你裝的那一間。',
  );
  draw();
  frame = requestAnimationFrame(tick);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) onKey('p');
});

/** The player puts the check in a room and watches two requests go through the building. */
function repair() {
  let you = 1;
  let to = 1;
  let running = false;
  const figure = guard();
  const say = el('p', '', '走到你想裝的房間，再按「裝在這裡」。裝好後會有兩張申請走過來。');
  say.id = 'say';
  say.setAttribute('role', 'status');
  const go = (place: number) => {
    if (running) return;
    to = Math.min(5, Math.max(1, place));
    install.focus();
  };
  const list = rooms(true, go);
  const tool = el('div', 'tool', '姓氏檢查');
  const scene = el('div', 'scene', el('div', 'out', '外面'), ...list, figure, tool);
  const below = el('div', 'below');
  const install = button('裝在這裡', () => {
    if (!running) void run(to);
  });
  const place = () => {
    figure.style.left = tool.style.left = at(you);
    for (const [i, room] of list.entries())
      room.classList.toggle('here', Math.abs(you - (i + 1)) <= 0.4);
  };
  let last = performance.now();
  const walk = (now: number) => {
    if (!figure.isConnected) return;
    const most = ((now - last) / 1000) * 5 * FAST;
    last = now;
    you += Math.sign(to - you) * Math.min(Math.abs(to - you), most);
    place();
    requestAnimationFrame(walk);
  };

  async function run(target: number) {
    running = true;
    install.disabled = true;
    const room = ROOMS[target - 1]!;
    const { trials, why } = tryRepair(room.id);
    say.textContent = `「姓氏檢查」裝在${room.name}了，看看會怎樣。`;
    list[target - 1]!.classList.add('hint');
    const cards: HTMLElement[] = [];
    for (const [i, trial] of trials.entries()) {
      const card = el('div', 'card trial', el('b', '', `${trial.what} ${trial.who}`), trial.note);
      card.style.top = `${94 + i * 104}px`;
      cards.push(card);
      scene.append(card);
      const end = trial.stop ? placeOf(trial.stop) : 5;
      await new Promise<void>((done) => {
        const start = performance.now();
        const move = (now: number) => {
          const x = Math.min(end, (((now - start) / 1000) * FAST) / 0.75);
          card.style.left = at(x);
          if (x < end && card.isConnected) requestAnimationFrame(move);
          else done();
        };
        requestAnimationFrame(move);
      });
      card.classList.add(trial.good ? 'fine' : 'wrong');
      card.append(el('span', '', `「${trial.reply}」`));
      beep(trial.good ? 520 : 220, trial.good ? 880 : 90, 0.2);
    }
    const works = trials.every((t) => t.good);
    const lines = trials.map((t) =>
      el(
        'li',
        '',
        `${t.good ? '✓' : '✗'} ${t.who}：${t.stop ? `在${ROOMS[placeOf(t.stop) - 1]!.name}被擋下` : '順利通過'}，看到「${t.reply}」`,
      ),
    );
    const again = button(
      '拆掉，換一間',
      () => {
        for (const card of cards) card.remove();
        list[target - 1]!.classList.remove('hint');
        below.replaceChildren();
        running = false;
        install.disabled = false;
        say.textContent = '還有哪一間可以裝？';
        install.focus();
      },
      works ? 'quiet' : 'go',
    );
    const next = button('就裝這裡，去值第三晚', () => {
      moved = room.id;
      night(2);
    });
    below.replaceChildren(
      el(
        'div',
        'panel',
        el('h2', '', works ? '客訴解決了！' : '還不行'),
        el('ul', 'plain', ...lines),
        el('p', '', why),
        works && el('p', '', '名字重複還是要到倉庫才會被擋下，因為你只裝了姓氏的檢查。'),
        works && el('p', 'soft', '這是遊戲裡的假設，真正的專案還沒有這樣改。'),
        works && room.id === 'check' && source([SAMPLE]),
        el('div', 'row', works && next, again),
      ),
    );
    (works ? next : again).focus();
  }

  onKey = (key) => {
    if (key === 'arrowleft' || key === 'a') go(to - 1);
    if (key === 'arrowright' || key === 'd') go(to + 1);
    if (/^[1-5]$/.test(key)) go(Number(key));
  };
  app.replaceChildren(
    el('h2', '', '客訴：「我新增 Luis García，畫面只叫我請找管理員。到底哪裡錯了？」'),
    el('p', '', '把「姓氏檢查」裝到對的房間：Luis 要看得到原因，Ana 修改自己的電話不能受影響。'),
    scene,
    say,
    install,
    below,
  );
  place();
  requestAnimationFrame(walk);
  install.focus();
}

function end() {
  onKey = () => {};
  const again = button('再玩一次', menu);
  const free = (Object.keys(CASES) as CaseId[]).filter((id) => !caseOf(id).stop);
  app.replaceChildren(
    el('h1', '', '下班了！'),
    el('p', '', `擋下 ${total.caught} 個，漏掉 ${total.missed} 個，最多連擋 ${total.best} 個。`),
    el('p', '', '你剛才守的這棟樓，就是這個專案的架構：'),
    el(
      'div',
      'map',
      ...ROOMS.map((room, i) => {
        // The real project, not the one the player repaired.
        const here = (Object.keys(CASES) as CaseId[]).filter((id) => caseOf(id).stop === room.id);
        return el(
          'section',
          '',
          el('h2', '', `${i + 1} ${room.name}：${room.job}`),
          el('p', '', el('code', '', room.files.join('、'))),
          room.id === 'guard' && el('p', 'soft', '登入不經過這裡，因為那時還沒有通行證。'),
          el('ul', '', ...here.map((id) => el('li', '', caseOf(id).rule))),
          source(here.flatMap((id) => caseOf(id).code)),
        );
      }),
      el(
        'section',
        '',
        el('h2', '', '沒有人擋的事'),
        el('ul', '', ...free.map((id) => el('li', '', caseOf(id).rule))),
      ),
    ),
    el(
      'p',
      'soft',
      '這張地圖有簡化：警衛室和檢查站為了查資料，也會先去倉庫看一眼；檢查站會收集全部錯誤，再一次回覆。你裝的姓氏檢查是遊戲裡的假設。沒有介紹：查詢與分頁、停用、使用者管理、通行證怎麼產生。',
    ),
    again,
  );
  scrollTo(0, 0);
  again.focus({ preventScroll: true });
}

menu();
