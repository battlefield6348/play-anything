// The game: canvas world, DOM panels. No engine: rectangles are enough to judge whether it is fun.
import { findPath, solidTiles, tileOf, type Npc, type Quest, type World } from './world.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const { world, sources } = JSON.parse($('data').textContent) as {
  world: World;
  sources: Record<string, string>;
};
const solid = solidTiles(world);
const npcs = new Map(world.npcs.map((n) => [n.id, n]));
const TILE = 32;
const HEARTS = 3;

const canvas = $<HTMLCanvasElement>('game');
const ctx = canvas.getContext('2d')!;
const player = { x: world.w / 2, y: 2, facing: 1, walk: 0 };
const keys = new Set<string>();
let camera = { x: player.x, y: player.y };
let near: Npc | undefined;
let open: Npc | undefined;
let quest: { def: Quest; at: number; hearts: number; hinted: boolean } | undefined;
let hint: number[] = [];
let toastTimer = 0;

// --- progress (localStorage may be unavailable on file://) ---
const STORE = `play-anything-p9:${world.name}`;
let stars: Record<string, number> = {};
try {
  stars = JSON.parse(localStorage.getItem(STORE) ?? '{}') as Record<string, number>;
} catch {
  // Start without saved progress.
}
function saveStars(id: string, n: number) {
  stars[id] = Math.max(stars[id] ?? 0, n);
  try {
    localStorage.setItem(STORE, JSON.stringify(stars));
  } catch {
    // Progress lasts for this visit only.
  }
}

// --- panels ---
function toast(text: string, ms = 2200) {
  $('toast').textContent = text;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => ($('toast').hidden = true), ms);
}
const line = (file: string, n: number) => (sources[file] ?? '').split('\n')[n - 1]?.trim() ?? '';
const nextStep = () => quest?.def.steps[quest.at + 1];
/** Where to go now. The room is always shown; the character only in short quests or after a hint. */
function goal() {
  const next = nextStep();
  if (!quest || !next) return undefined;
  const npc = npcs.get(next.npc)!;
  const room = world.rooms.find((r) => r.file === npc.file)!;
  const here = inside(room, player.x, player.y);
  const exact = quest.def.steps.length <= 3 || hint.length > 0;
  const door = { x: room.x + Math.floor(room.w / 2), y: room.y + room.h - 0.5 };
  return { npc, room, here, exact, target: here ? npc : door };
}

function showHud() {
  $('hud').hidden = !quest;
  const next = nextStep();
  if (!quest || !next) return;
  const from = npcs.get(next.from!)!;
  $('title').textContent = quest.def.title;
  $('hearts').textContent = '♥'.repeat(quest.hearts) + '♡'.repeat(HEARTS - quest.hearts);
  $('progress').textContent = `第 ${quest.at + 1} / ${quest.def.steps.length - 1} 站`;
  $('goal').textContent = `${from.label} 執行到第 ${next.line} 行，要把你交給誰？`;
  $('clue').textContent = line(next.file!, next.line!);
}

function showPanel(npc: Npc | undefined) {
  open = npc;
  $('panel').hidden = !npc;
  $('map').hidden = !!npc;
  if (!npc) return;
  const next = nextStep();
  $('who').textContent = npc.label;
  $('meta').textContent = `${npc.kind} · ${npc.file}:${npc.startLine}–${npc.endLine}`;
  $('says').textContent = `有 ${npc.callers} 個函式會呼叫我，我會呼叫 ${npc.calls.length} 個函式。`;
  const hot = new Set(
    next?.from === npc.id ? [next.line!] : quest ? [] : npc.calls.map((c) => c.line),
  );
  const all = (sources[npc.file] ?? '').split('\n');
  const rows = all.slice(npc.startLine - 1, npc.endLine).map((text, i) => {
    const row = document.createElement('div');
    const no = document.createElement('span');
    no.textContent = String(npc.startLine + i);
    row.append(no, text);
    if (hot.has(npc.startLine + i)) row.className = 'hot';
    return row;
  });
  $('code').replaceChildren(...rows);
  $('code').scrollTop = 0;
  $('code').querySelector('.hot')?.scrollIntoView({ block: 'center' });
  const imports = world.rooms.find((r) => r.file === npc.file)!.imports;
  $('imports').textContent = imports.length ? `這個檔案 import 了：${imports.join('、')}` : '';
  $('deliver').hidden = !next || npc.id === quest?.def.steps[quest.at]!.npc;
}

function showMenu() {
  showPanel(undefined);
  keys.clear();
  $('repo').textContent = `Play Anything：${world.name}`;
  const buttons = world.quests.map((q) => {
    const b = document.createElement('button');
    const name = document.createElement('b');
    name.textContent = q.title;
    const best = stars[q.steps[0]!.npc] ?? 0;
    b.append(name, `${q.steps.length - 1} 站`, ` ${'★'.repeat(best)}${'☆'.repeat(3 - best)}`);
    b.onclick = () => start(q);
    return b;
  });
  $('quests').replaceChildren(...buttons);
  $('menu').hidden = false;
  (buttons[0] ?? $('free')).focus({ preventScroll: true });
  $('menu').scrollTop = 0;
}
const closeMenu = () => {
  $('menu').hidden = true;
  (document.activeElement as HTMLElement | null)?.blur();
};

// --- rules ---
function start(def: Quest) {
  const first = npcs.get(def.steps[0]!.npc)!;
  quest = { def, at: 0, hearts: HEARTS, hinted: false };
  hint = [];
  Object.assign(player, { x: first.x + 1, y: first.y });
  camera = { x: player.x, y: player.y };
  closeMenu();
  showHud();
  showPanel(first);
}

function deliver() {
  const next = nextStep();
  const to = open ?? near;
  if (!quest || !next || !to) return;
  if (to.id === quest.def.steps[quest.at]!.npc) {
    toast('你已經在這裡了，去找下一位。');
    return;
  }
  if (to.id !== next.npc) {
    // One line can call several functions: that answer is right too, only not the one we want now.
    const { calls } = npcs.get(next.from!)!;
    if (calls.some((c) => c.to === to.id && c.lines.includes(next.line!))) {
      toast(`這一行也會呼叫 ${to.label}，但現在要找的是另一位（不扣心）`);
      return;
    }
    quest.hearts--;
    if (quest.hearts > 0) {
      toast(`✗ ${npcs.get(next.from!)!.label} 這一行呼叫的不是 ${to.label}`);
      showHud();
      return;
    }
    toast('500 Internal Server Error\n請求遺失了，再試一次', 3000);
    quest = undefined;
    showHud();
    showMenu();
    return;
  }
  quest.at++;
  hint = [];
  if (nextStep()) {
    toast(`✓ ${to.label} 收下了請求`);
    showHud();
    showPanel(to);
    return;
  }
  const earned = Math.max(1, quest.hearts - (quest.hinted ? 1 : 0));
  saveStars(quest.def.steps[0]!.npc, earned);
  toast(`200 OK　${quest.def.title}\n${'★'.repeat(earned)}${'☆'.repeat(3 - earned)}`, 4000);
  quest = undefined;
  showHud();
  showMenu();
}

function showHint() {
  const next = nextStep();
  if (!quest || !next) return;
  quest.hinted = true;
  const to = npcs.get(next.npc)!;
  hint = findPath(world, solid, tileOf(world, player.x, player.y), tileOf(world, to.x, to.y));
  showPanel(undefined);
  toast(`跟著光點走：${to.file.split('/').at(-1)}`);
}

// --- input ---
const MOVE: Record<string, [number, number]> = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (!$('menu').hidden) {
    if (e.code === 'Escape') closeMenu();
    return;
  }
  // Arrow keys scroll the code while it has focus.
  if (document.activeElement === $('code') && e.code.startsWith('Arrow')) return;
  if (e.code in MOVE || e.code.startsWith('Shift')) keys.add(e.code);
  if (e.code.startsWith('Arrow')) e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'KeyE') showPanel(open ? undefined : near);
  if (e.code === 'KeyF') deliver();
  if (e.code === 'KeyH') showHint();
  if (e.code === 'KeyQ') showMenu();
  if (e.code === 'Escape') showPanel(undefined);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
$('deliver').onclick = deliver;
$('close').onclick = () => showPanel(undefined);
$('free').onclick = closeMenu;

const blocked = (x: number, y: number) =>
  x < 0.5 ||
  y < 0.5 ||
  x > world.w - 0.5 ||
  y > world.h - 0.5 ||
  [-0.3, 0.3].some((dx) => [-0.15, 0.2].some((dy) => solid[tileOf(world, x + dx, y + dy)]));

function update(dt: number) {
  let dx = 0;
  let dy = 0;
  for (const [key, [mx, my]] of Object.entries(MOVE))
    if (keys.has(key)) {
      dx += mx;
      dy += my;
    }
  dx = Math.sign(dx);
  dy = Math.sign(dy);
  const running = keys.has('ShiftLeft') || keys.has('ShiftRight');
  const step = ((running ? 14 : 9) * dt) / (dx && dy ? Math.SQRT2 : 1);
  if (!blocked(player.x + dx * step, player.y)) player.x += dx * step;
  if (!blocked(player.x, player.y + dy * step)) player.y += dy * step;
  if (dx) player.facing = dx;
  player.walk = dx || dy ? player.walk + dt * (running ? 16 : 10) : 0;

  near = undefined;
  let best = 1.7;
  for (const n of world.npcs) {
    const d = Math.hypot(n.x - player.x, n.y - player.y);
    if (d < best) {
      best = d;
      near = n;
    }
  }
  if (open && Math.hypot(open.x - player.x, open.y - player.y) > 2.5) showPanel(undefined);
  const g = goal();
  if (g) {
    const name = g.room.file.split('/').at(-1)!;
    const steps = Math.round(Math.hypot(g.target.x - player.x, g.target.y - player.y));
    const guide = !g.here
      ? `➜ 跟著藍色箭頭到 ${name}（約 ${steps} 步）`
      : g.exact
        ? `➜ 走到 ▼ 下面的 ${g.npc.label}，按 F 交付`
        : '➜ 就在這個房間！找出這一行呼叫的人，按 F 交付';
    if ($('guide').textContent !== guide) $('guide').textContent = guide;
  }
  camera.x += (player.x - camera.x) * Math.min(1, dt * 8);
  camera.y += (player.y - camera.y) * Math.min(1, dt * 8);

  const room = world.rooms.find((r) => inside(r, player.x, player.y));
  const area = world.districts.find((d) => inside(d, player.x, player.y));
  $('where').hidden = !!open || (!room && !area);
  $('where').textContent = room?.file ?? area?.dir ?? '';
}
const inside = (b: { x: number; y: number; w: number; h: number }, x: number, y: number) =>
  x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h;

// --- drawing (world units are tiles; one sprite pixel is 2 px) ---
const hash = (s: string) => {
  let h = 7;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
};
const rect = (color: string, x: number, y: number, w: number, h: number) => {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
};
function text(
  s: string,
  x: number,
  y: number,
  size: number,
  color: string,
  align: CanvasTextAlign,
) {
  ctx.font = `600 ${size}px system-ui,sans-serif`;
  ctx.textAlign = align;
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#141a26';
  ctx.strokeText(s, x, y);
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

function person(x: number, y: number, seed: number, facing: number, walk: number, hero: boolean) {
  const px = x * TILE - 12;
  const py = y * TILE - 30;
  const step = walk ? Math.round(Math.sin(walk) * 3) : 0;
  const shirt = hero ? '#f0b429' : `hsl(${seed % 360} 55% 50%)`;
  const hair = hero ? '#7a2e1d' : `hsl(${(seed >> 5) % 50} 45% ${18 + ((seed >> 9) % 40)}%)`;
  const skin = ['#f2cfa8', '#d9a273', '#a86f45', '#7b4c2e'][(seed >> 3) % 4]!;
  ctx.fillStyle = '#0004';
  ctx.beginPath();
  ctx.ellipse(px + 12, py + 34, 11, 4, 0, 0, 7);
  ctx.fill();
  rect('#2b3350', px + 6, py + 26 + Math.min(0, step), 5, 8);
  rect('#2b3350', px + 13, py + 26 - Math.max(0, step), 5, 8);
  rect(shirt, px + 3, py + 15, 18, 13);
  rect(skin, px + 1, py + 17, 3, 8);
  rect(skin, px + 20, py + 17, 3, 8);
  rect(skin, px + 4, py + 3, 16, 13);
  rect(hair, px + 3, py, 18, 6);
  rect(hair, px + (facing > 0 ? 3 : 18), py + 4, 3, 7);
  rect('#1b2030', px + (facing > 0 ? 11 : 6), py + 8, 2, 4);
  rect('#1b2030', px + (facing > 0 ? 16 : 11), py + 8, 2, 4);
  // The envelope the player carries is the request.
  if (hero && quest) {
    rect('#fff8e0', px + 5, py + 18, 14, 9);
    rect('#d9534f', px + 10, py + 20, 4, 4);
  }
}

function thing(n: Npc) {
  const px = n.x * TILE;
  const py = n.y * TILE;
  if (n.kind === 'variable') {
    rect('#8a5a2f', px - 11, py - 16, 22, 20);
    rect('#c98d4e', px - 11, py - 16, 22, 5);
    rect('#f0d58a', px - 3, py - 10, 6, 6);
  } else {
    rect('#5d6b8a', px - 12, py - 24, 24, 28);
    rect('#a9c1ee', px - 9, py - 21, 18, 18);
    rect('#5d6b8a', px - 6, py - 16, 12, 2);
    rect('#5d6b8a', px - 6, py - 11, 9, 2);
  }
}

function drawRoom(r: World['rooms'][number]) {
  const x = r.x * TILE;
  const y = r.y * TILE;
  const w = r.w * TILE;
  const h = r.h * TILE;
  const hue = hash(r.file) % 360;
  rect(`hsl(${hue} 22% 62%)`, x, y, w, h);
  for (let i = 0; i < r.h * 2; i++) rect('#0000000e', x, y + i * 16, w, 2);
  const wall = `hsl(${hue} 30% 30%)`;
  const face = `hsl(${hue} 32% 42%)`;
  rect(face, x, y, w, TILE);
  rect(wall, x, y - 6, w, 10);
  rect(wall, x, y, TILE - 8, h);
  rect(wall, x + w - TILE + 8, y, TILE - 8, h);
  const door = (Math.floor(r.w / 2) - 1) * TILE;
  rect(wall, x, y + h - TILE, door, TILE);
  rect(wall, x + door + TILE * 2, y + h - TILE, w - door - TILE * 2, TILE);
  rect('#e0b354', x + door, y + h - TILE, TILE * 2, 8);
  text(r.file.split('/').at(-1)!, x + w / 2, y + 20, 14, '#fff3cf', 'center');
}

function draw(time: number) {
  const ratio = devicePixelRatio || 1;
  const w = innerWidth;
  const h = innerHeight;
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  const zoom = 1.25;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  rect('#1d2b26', 0, 0, w, h);
  const cx = camera.x * TILE - w / 2 / zoom;
  const cy = camera.y * TILE - h / 2 / zoom;
  ctx.setTransform(ratio * zoom, 0, 0, ratio * zoom, -cx * zoom * ratio, -cy * zoom * ratio);
  const view = {
    x: cx / TILE - 2,
    y: cy / TILE - 2,
    w: w / zoom / TILE + 4,
    h: h / zoom / TILE + 4,
  };
  const seen = (b: { x: number; y: number; w: number; h: number }) =>
    b.x < view.x + view.w && b.x + b.w > view.x && b.y < view.y + view.h && b.y + b.h > view.y;

  rect('#4f8a4c', 0, 0, world.w * TILE, world.h * TILE);
  for (let y = Math.max(0, Math.floor(view.y)); y < Math.min(world.h, view.y + view.h); y++)
    for (let x = Math.max(0, Math.floor(view.x)); x < Math.min(world.w, view.x + view.w); x++) {
      const k = (Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663)) >>> 0;
      if (k % 5 === 0) rect('#5d9a57', x * TILE + (k % 23), y * TILE + (k % 19), 3, 7);
      if (k % 67 === 0) rect('#f6e27a', x * TILE + 12, y * TILE + 12, 5, 5);
    }
  for (const d of world.districts.filter(seen)) {
    rect('#b59b6d', d.x * TILE, d.y * TILE, d.w * TILE, d.h * TILE);
    rect('#c9b083', d.x * TILE + 6, d.y * TILE + 6, d.w * TILE - 12, d.h * TILE - 12);
    text(d.dir, (d.x + 1) * TILE, (d.y + 2) * TILE, 24, '#ffe7a8', 'left');
  }
  for (const r of world.rooms.filter(seen)) drawRoom(r);

  // The way the request has travelled so far.
  if (quest) {
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 4;
    ctx.setLineDash([10, 8]);
    ctx.lineDashOffset = -time / 40;
    for (const s of quest.def.steps.slice(1, quest.at + 1)) {
      const a = npcs.get(s.from!)!;
      const b = npcs.get(s.npc)!;
      ctx.beginPath();
      ctx.moveTo(a.x * TILE, a.y * TILE);
      ctx.lineTo(b.x * TILE, b.y * TILE);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  hint.forEach((t, i) => {
    const pulse = 4 + 3 * Math.sin(time / 150 - i / 2);
    ctx.fillStyle = '#8ff5ff';
    ctx.beginPath();
    ctx.arc(((t % world.w) + 0.5) * TILE, (Math.floor(t / world.w) + 0.5) * TILE, pulse, 0, 7);
    ctx.fill();
  });

  const cast = world.npcs.filter((n) => seen({ x: n.x - 2, y: n.y - 2, w: 4, h: 4 }));
  cast.sort((a, b) => a.y - b.y);
  let heroDrawn = false;
  const hero = () => {
    if (!heroDrawn) person(player.x, player.y, 0, player.facing, player.walk, true);
    heroDrawn = true;
  };
  for (const n of cast) {
    if (n.y > player.y) hero();
    if (n.kind === 'function' || n.kind === 'method') {
      if (n.callers > 2) {
        ctx.fillStyle = '#ffe98a66';
        ctx.beginPath();
        ctx.ellipse(n.x * TILE, n.y * TILE + 4, 15 + Math.min(12, n.callers), 9, 0, 0, 7);
        ctx.fill();
      }
      person(n.x, n.y, hash(n.id), player.x < n.x ? -1 : 1, 0, false);
    } else thing(n);
  }
  hero();
  for (const n of cast) {
    const label = n.label.length > 19 ? `${n.label.slice(0, 18)}…` : n.label;
    text(label, n.x * TILE, n.y * TILE + 20, 11, n === near ? '#ffd23f' : '#fff', 'center');
  }
  if (near && !open)
    text(
      quest ? 'F 交付　E 查看' : 'E 查看',
      near.x * TILE,
      near.y * TILE - 38,
      15,
      '#ffd23f',
      'center',
    );
  drawGuide(time);
  drawMap();
}

function drawGuide(time: number) {
  const g = goal();
  if (!g) return;
  const bounce = Math.sin(time / 180) * 6;
  if (!g.here) {
    ctx.strokeStyle = '#8ff5ff';
    ctx.lineWidth = 5;
    ctx.strokeRect(g.room.x * TILE, g.room.y * TILE - 6, g.room.w * TILE, g.room.h * TILE + 6);
    const angle = Math.atan2(g.target.y - player.y, g.target.x - player.x);
    ctx.save();
    ctx.translate(player.x * TILE, player.y * TILE - 12);
    ctx.rotate(angle);
    ctx.translate(58 + bounce, 0);
    ctx.beginPath();
    ctx.moveTo(26, 0);
    ctx.lineTo(0, -17);
    ctx.lineTo(7, 0);
    ctx.lineTo(0, 17);
    ctx.closePath();
    ctx.fillStyle = '#8ff5ff';
    ctx.strokeStyle = '#141a26';
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  } else if (g.exact)
    text('▼', g.npc.x * TILE, g.npc.y * TILE - 56 + bounce, 30, '#8ff5ff', 'center');
}

const map = $<HTMLCanvasElement>('map').getContext('2d')!;
function drawMap() {
  const { width, height } = map.canvas;
  const s = Math.min(width / world.w, height / world.h);
  map.clearRect(0, 0, width, height);
  const fill = (color: string, b: { x: number; y: number; w: number; h: number }) => {
    map.fillStyle = color;
    map.fillRect(b.x * s, b.y * s, b.w * s, b.h * s);
  };
  for (const d of world.districts) fill('#b59b6d', d);
  for (const r of world.rooms) fill(`hsl(${hash(r.file) % 360} 30% 35%)`, r);
  const target = goal()?.room;
  if (target) fill('#8ff5ff', target);
  fill('#ffd23f', { x: player.x - 2, y: player.y - 2, w: 4, h: 4 });
}

// Read by playtest.ts to know where to walk; the playtest itself only presses keys.
Object.assign(window, { game: { world, player, quest: () => quest } });

let last = performance.now();
function frame(now: number) {
  if ($('menu').hidden) update(Math.min(0.05, (now - last) / 1000));
  last = now;
  draw(now);
  requestAnimationFrame(frame);
}
showMenu();
requestAnimationFrame(frame);
