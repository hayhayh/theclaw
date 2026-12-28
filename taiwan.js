// Taiwan mode: a swinging claw over a pile of small plush. Its own page, so nothing here touches the Japanese machines.
import { MACHINES, ON_FLOOR, PRIZES, PLAY_COST, PLAY_SECONDS, rarityOf } from './src/taiwan/config.js';
import { createTaiwanPhysics, PHASE } from './src/taiwan/physics.js';
import { createTaiwanScene } from './src/taiwan/scene.js';
import { createGame, describe, COIN_PLAYS, restockBelow } from './src/taiwan/game.js';
import { createAudioEngine } from './src/audio.js';

const $ = (id) => document.getElementById(`tw-${id}`);
const money = (n) => `NT$${n.toLocaleString('en-US')}`;
const HELP_KEY = 'taiwan-help-seen';

let storage = null;
try { storage = window.localStorage; } catch { /* storage blocked: play without saving */ }

const game = createGame({ storage });
const audio = createAudioEngine();
const scene = createTaiwanScene($('canvas'));

// Phones only allow sound after a touch, and which event counts differs. Capture, so the first coin is heard too
for (const type of ['pointerdown', 'pointerup', 'mousedown', 'touchstart', 'touchend', 'keydown', 'click']) {
  window.addEventListener(type, () => audio.unlock(), { capture: true, passive: true });
}

let physics = null;
let ready = false;
let filling = false;               // the cover is up while a new pile is poured in
let view = 'front';
let stick = { x: 0, z: 0 };        // what the player holds, right and down on the screen
let bankedWins = [];
let winTimer = 0;
let toastTimer = 0;
let staffWait = 0;                 // after a play, staff wait for the plush to lie still before they touch the pile
let manual = false;                // tests drive the clock themselves
let last = 0;

// --- machine ---------------------------------------------------------------

function useMachine(id, { fresh = false } = {}) {
  if (physics) keepPile();
  game.setMachine(id);
  const machine = game.machine();
  physics = createTaiwanPhysics({ machine, onWin, onEvent });
  scene.setMachine(machine);
  const pile = fresh ? null : game.save.piles[machine.id];
  bankedWins = [];
  winTimer = 0;
  staffWait = 0;
  if (pile) physics.stock(pile); else fill();
  scene.setCloseUp(false);
  document.body.dataset.machine = machine.id;
  $('zh').textContent = machine.zh;
  $('name').textContent = machine.name;
  const i = MACHINES.indexOf(machine);
  $('rarity').textContent = `${i + 1}/${MACHINES.length} ${rarityOf(machine)}`;
  $('prev').disabled = i === 0;
  $('next').disabled = i === MACHINES.length - 1;
  refresh();
}

// Pouring takes a moment of hard work: put the cover up first, so the page does not just freeze
function fill(done, work = (ph) => ph.stock()) {
  const target = physics;
  filling = true;
  $('load-fill').style.width = '100%';
  $('loading').hidden = false;
  setTimeout(() => {
    if (target !== physics) return;
    work(target);
    filling = false;
    last = 0;
    $('loading').hidden = true;
    keepPile();
    refresh();
    done?.();
  }, 60);
}

function keepPile() {
  if (physics.isBusy() || filling) return;
  game.save.piles[game.save.machine] = physics.exportPrizes();
  game.store();
}

const nextMachine = () => MACHINES[(MACHINES.indexOf(game.machine()) + 1) % MACHINES.length].id;

// --- a play ----------------------------------------------------------------

function insertCoin() {
  if (!ready || !game.insertCoin()) return;
  audio.playCoinInsert();
  hideToast();
  refresh();
}

// Moving the stick starts a play, if there is credit
function start() {
  if (!ready || filling || bankedWins.length || game.playing || physics.isBusy() || sheetOpen()) return;
  if (!game.start()) {
    if ($('toast').hidden) { toast('Insert a coin first.'); audio.playNoFunds(); }
    return;
  }
  hideToast();
  staffWait = 0;
  if (game.guaranteed()) toast('Full grip: the claw holds on until you win.');
  refresh();
}

function drop() {
  if (!game.playing || !physics.drop({ full: game.guaranteed() })) return;
  physics.setStick(0, 0);
  game.dropped(physics.getPrizes());
  audio.playButtonClick();
  scene.setPressed(true);
  scene.setCloseUp(true);
  refresh();
}

function onEvent(type, phase) {
  if (type === 'touch') audio.playClawContact();
  else if (type === 'close') audio.playClawClack();
  else if (type === 'top') audio.playClawContact();
  else if (type === 'letgo') audio.playGripLoosen();
  else if (type === 'phase') {
    if (phase === PHASE.DROP || phase === PHASE.RISE) audio.startMotor('Z');
    else if (phase === PHASE.HOME) { audio.startMotor('X'); scene.setCloseUp(false); }
    else audio.stopMotor();
    if (phase === PHASE.CLOSE) scene.setPressed(false);
  }
}

function onWin(prize) {
  game.win(prize);
  bankedWins.push(prize.spec);
  audio.playChuteThud();
  winTimer = 0.9; // let it be seen falling through first
  refresh();
}

function endPlay() {
  const result = game.finish(physics.getPrizes());
  const text = describe(result);
  if (text && !bankedWins.length) toast(text);
  if (result.lifted && result.cm <= -3) audio.playNearMiss();
  staffWait = 3;
  keepPile();
  refresh();
}

function callStaff() {
  if (physics.getPrizes().filter((p) => !p.won).length < restockBelow(game.machine())) restock();
  else if (physics.frontLow()) fill(() => toast('Staff moved some plush to the front.'), (ph) => ph.tidy());
}

function restock() {
  fill(() => { audio.playStaffReset(); toast('Staff refilled the machine.'); });
}

function showWin() {
  const spec = bankedWins[bankedWins.length - 1];
  const extra = bankedWins.length - 1;
  bankedWins = [];
  $('win-pic').src = scene.thumbnail(spec);
  $('win-name').textContent = spec.name;
  $('win-note').textContent = `${spec.zh} - ${spec.rarity}${extra ? `, and ${extra} more` : ''}`;
  openSheet('win');
  refresh();
  scene.celebrate({ Common: 1, Rare: 2 }[spec.rarity] ?? 3);
  audio.playWinJingle();
}

// --- interface -------------------------------------------------------------

const sheetOpen = () => ['help', 'menu', 'machines', 'win'].some((id) => !$(id).hidden);

function openSheet(id) {
  releaseStick();
  $(id).hidden = false;
  $(id).querySelector('.big').focus({ preventScroll: true });
}

function closeSheet(id) { $(id).hidden = true; }

function toast(text) { $('toast').textContent = text; $('toast').hidden = false; toastTimer = 3.2; }
function hideToast() { $('toast').hidden = true; toastTimer = 0; }

function refresh() {
  const busy = physics.isBusy() || filling || bankedWins.length > 0;
  const left = game.left();
  $('meter-text').textContent = left ? `${money(left)} to full grip` : 'Full grip now';
  $('credit').textContent = game.save.credit;
  $('coin').classList.toggle('wanted', !game.save.credit && !game.playing && !busy);
  $('meter-fill').style.width = `${100 * (1 - left / game.machine().ceiling)}%`;
  $('drop').disabled = !game.playing || physics.isBusy(); // it only ever drops the claw
  for (const [id, off] of [['prev', MACHINES[0]], ['next', MACHINES[MACHINES.length - 1]]]) $(id).disabled = busy || game.playing || game.machine() === off;
  scene.setSpent(game.spentHere(), game.machine().ceiling);
}

function showTime() {
  const s = game.playing ? Math.ceil(game.timeLeft) : PLAY_SECONDS;
  if ($('time').textContent !== String(s)) $('time').textContent = s;
  $('time').classList.toggle('low', game.playing && s <= 5);
}

// The row of machines, as on the Japanese side: easiest first
function openMachines() {
  if (filling || bankedWins.length) return;
  if (game.playing || physics.isBusy()) return toast('Finish this play first.');
  $('list').replaceChildren(...MACHINES.map((machine) => {
    const here = machine === game.machine(), keys = Object.keys(machine.stock);
    const won = keys.reduce((n, key) => n + game.save.shelf[key], 0), left = machine.ceiling - game.save.sinceWin[machine.id];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pick';
    button.dataset.testid = `tw-pick-${machine.id}`;
    button.setAttribute('aria-current', String(here));
    const pic = document.createElement('span'), img = document.createElement('img');
    pic.className = 'pic';
    pic.dataset.machine = machine.id; // its own colour behind the plush
    img.src = scene.thumbnail(PRIZES[keys[0]]);
    img.alt = '';
    pic.append(img);
    const text = document.createElement('span'), name = document.createElement('b'), info = document.createElement('small'), grip = document.createElement('small');
    name.textContent = `${machine.zh} ${machine.name}`;
    info.textContent = `${rarityOf(machine)} - ${won ? `${won} won` : 'none won yet'}`;
    grip.textContent = left > 0 ? `${money(left)} to full grip` : 'Full grip now';
    text.append(name, info, grip);
    button.append(pic, text);
    button.addEventListener('click', () => { closeSheet('machines'); if (!here) useMachine(machine.id); });
    return button;
  }));
  openSheet('machines');
  $('list').querySelector('[aria-current="true"]').scrollIntoView({ block: 'nearest' });
}

function openMenu() {
  if (filling || bankedWins.length) return;
  if (game.playing || physics.isBusy()) return toast('Finish this play first.');
  $('spent').textContent = `${money(game.save.spent)} `;
  $('wins').textContent = game.save.wins;
  $('shelf').replaceChildren(...Object.values(PRIZES).filter((p) => ON_FLOOR.includes(p) || game.save.shelf[p.key]).map((spec) => {
    const n = game.save.shelf[spec.key];
    const fig = document.createElement('figure');
    const img = document.createElement('img');
    const name = document.createElement('figcaption');
    img.src = scene.thumbnail(spec);
    img.alt = n ? spec.name : 'Not won yet';
    name.textContent = n ? `${spec.name}${n > 1 ? ` x${n}` : ''}` : '?';
    fig.classList.toggle('none', !n);
    const tile = document.createElement('span');
    tile.append(img);
    fig.append(tile, name);
    return fig;
  }));
  openSheet('menu');
}

function setView(next) {
  view = next;
  scene.setView(next);
  $('front').setAttribute('aria-pressed', String(next === 'front'));
  $('side').setAttribute('aria-pressed', String(next === 'side'));
  showZoom();
  sendStick();
}

function showZoom() {
  const z = scene.getZoom();
  $('zoom').textContent = `${Number(z.toFixed(1))}x`;
  $('zoom').setAttribute('aria-label', `Zoom ${Number(z.toFixed(1))} times. Back to full view`);
  $('zoom').classList.toggle('on', z > 1);
  $('zoom-out').disabled = z <= 1;
  $('zoom-in').disabled = z >= scene.maxZoom - 0.001;
}
$('zoom-in').addEventListener('click', () => { scene.stepZoom(1); showZoom(); });
$('zoom-out').addEventListener('click', () => { scene.stepZoom(-1); showZoom(); });
$('zoom').addEventListener('click', () => { scene.setZoom(1); showZoom(); });
$('canvas').addEventListener('wheel', (e) => { e.preventDefault(); scene.setZoom(scene.getZoom() * Math.exp(-e.deltaY * 0.002)); showZoom(); }, { passive: false });

// Two fingers on the machine
const fingers = new Map();
let pinch = null;
const spread = () => { const [a, b] = [...fingers.values()]; return Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)); };
$('canvas').addEventListener('pointerdown', (e) => {
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  $('canvas').setPointerCapture(e.pointerId);
  pinch = fingers.size === 2 ? { from: spread(), zoom: scene.getZoom() } : null;
});
$('canvas').addEventListener('pointermove', (e) => {
  if (!fingers.has(e.pointerId)) return;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch) { scene.setZoom((pinch.zoom * spread()) / pinch.from); showZoom(); }
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  $('canvas').addEventListener(type, (e) => { fingers.delete(e.pointerId); pinch = null; });
}

// --- joystick --------------------------------------------------------------

const keys = new Set();

function sendStick() {
  // The claw goes the way it is pushed on the screen; from the side, right on the screen is the back of the machine
  const { x, z } = view === 'side' ? { x: stick.z, z: -stick.x } : stick;
  if (!physics) return;
  const live = game.playing && !physics.isBusy();
  physics.setStick(live ? x : 0, live ? z : 0);
  scene.setStick(x, z);
  if (live && Math.hypot(x, z) > 0.05) audio.startMotor('X');
  else if (!physics.isBusy()) audio.stopMotor();
}

function setStick(x, z) {
  const n = Math.hypot(x, z);
  const f = n > 1 ? 1 / n : 1;
  stick = n < 0.14 ? { x: 0, z: 0 } : { x: x * f, z: z * f };
  $('ball').style.transform = `translate(${stick.x * 70}%, ${stick.z * 70}%)`;
  if (stick.x || stick.z) start();
  sendStick();
}

function releaseStick() { keys.clear(); stickPointer = null; setStick(0, 0); }

let stickPointer = null;
function dragStick(e) {
  const r = $('stick').getBoundingClientRect();
  const reach = r.width * 0.3; // full tilt well inside the rim, so a small rocking is enough
  setStick((e.clientX - r.left - r.width / 2) / reach, (e.clientY - r.top - r.height / 2) / reach);
}

$('stick').addEventListener('pointerdown', (e) => {
  if (stickPointer !== null) return;
  e.preventDefault();
  stickPointer = e.pointerId;
  $('stick').setPointerCapture(e.pointerId);
  dragStick(e);
});
$('stick').addEventListener('pointermove', (e) => { if (e.pointerId === stickPointer) dragStick(e); });
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  $('stick').addEventListener(type, (e) => { if (e.pointerId === stickPointer) releaseStick(); });
}

const ARROWS = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
function keyStick() {
  let x = 0, z = 0;
  for (const k of keys) { x += ARROWS[k][0]; z += ARROWS[k][1]; }
  setStick(x, z);
}

window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (sheetOpen()) { if (e.code === 'Escape') for (const id of ['help', 'menu', 'machines', 'win']) closeSheet(id); return; }
  if (ARROWS[e.code]) { e.preventDefault(); if (!e.repeat) { keys.add(e.code); keyStick(); } }
  else if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) drop(); }
  else if (e.code === 'KeyC' && !e.repeat) insertCoin();
  else if (e.code === 'KeyV' && !e.repeat) setView(view === 'front' ? 'side' : 'front');
});
window.addEventListener('keyup', (e) => { if (keys.delete(e.code)) keyStick(); });
window.addEventListener('blur', releaseStick);

$('coin').addEventListener('click', insertCoin);
$('coin').setAttribute('aria-label', `Insert ${money(PLAY_COST * COIN_PLAYS)} for ${COIN_PLAYS} plays`);
$('coin-text').textContent = money(PLAY_COST * COIN_PLAYS);

// The drop answers to the touch itself, not to its release: timing is the game
$('drop').addEventListener('pointerdown', (e) => { e.preventDefault(); drop(); });
$('drop').addEventListener('click', (e) => { if (e.detail === 0) drop(); }); // keyboard and screen readers

$('front').addEventListener('click', () => setView('front'));
$('side').addEventListener('click', () => setView('side'));
$('prev').addEventListener('click', () => useMachine(MACHINES[MACHINES.indexOf(game.machine()) - 1].id));
$('next').addEventListener('click', () => useMachine(MACHINES[MACHINES.indexOf(game.machine()) + 1].id));
$('menu-btn').addEventListener('click', openMenu);
$('pick').addEventListener('click', openMachines);
$('machines-close').addEventListener('click', () => closeSheet('machines'));
$('menu-close').addEventListener('click', () => closeSheet('menu'));
$('howto').addEventListener('click', () => { closeSheet('menu'); openSheet('help'); });
$('restock').addEventListener('click', () => { closeSheet('menu'); restock(); });
$('mute').addEventListener('click', () => {
  audio.setMuted(!audio.isMuted());
  $('mute').textContent = `Sound: ${audio.isMuted() ? 'Off' : 'On'}`;
  $('mute').setAttribute('aria-pressed', String(audio.isMuted()));
});
$('help-ok').addEventListener('click', () => { closeSheet('help'); try { storage?.setItem(HELP_KEY, '1'); } catch { /* not saved */ } });
$('win-next').addEventListener('click', () => { closeSheet('win'); useMachine(nextMachine()); });
$('win-stay').addEventListener('click', () => { closeSheet('win'); if (physics.getPrizes().filter((p) => !p.won).length < restockBelow(game.machine())) restock(); });

// --- frame -----------------------------------------------------------------

function layout() {
  const wide = window.matchMedia('(orientation: landscape) and (max-height: 560px)').matches;
  scene.setInsets({ top: 0, bottom: wide ? 0 : $('deck').getBoundingClientRect().height });
  scene.resize();
}
window.addEventListener('resize', layout);
document.addEventListener('visibilitychange', () => { last = 0; if (document.hidden && physics) { releaseStick(); keepPile(); } });

function advance(dt) {
  if (sheetOpen() || filling) return;
  const wasBusy = physics.isBusy();
  if (game.countDown(dt)) drop();
  physics.step(dt);
  if (physics.isBusy()) game.watch(physics.getPrizes());
  else if (wasBusy) endPlay();
  else if (staffWait > 0) {
    staffWait = bankedWins.length ? 0 : staffWait - dt;
    if (staffWait > 0 ? physics.atRest() : !bankedWins.length) { staffWait = 0; keepPile(); callStaff(); }
  }
  if (toastTimer > 0 && (toastTimer -= dt) <= 0) hideToast();
  if (winTimer > 0 && !physics.isBusy() && !game.playing && (winTimer -= dt) <= 0) showWin();
}

function draw(dt) {
  scene.sync(physics, 1);
  scene.update(dt);
  scene.render();
  showTime();
}

function frame(now) {
  requestAnimationFrame(frame);
  if (manual || document.hidden) return;
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
  last = now;
  advance(dt);
  draw(dt);
}

window.__TAIWAN__ = {
  game, scene, drop, insertCoin, setStick, useMachine,
  get physics() { return physics; },
  get ready() { return ready && !filling; },
  get soundOn() { return audio.isRunning(); },
  hold(on) { manual = on; last = 0; },
  advance(seconds) { for (let t = 0; t < seconds - 1e-9; t += 1 / 60) { advance(1 / 60); scene.sync(physics, 1); scene.update(1 / 60); } draw(0); },
};

await scene.prebuild((p) => { $('load-fill').style.width = `${Math.round(p * 100)}%`; });
useMachine(game.save.machine);
layout();
setView('front');
ready = true;
$('loading').hidden = !filling;
let seen = false;
try { seen = storage?.getItem(HELP_KEY) === '1'; } catch { /* show it */ }
if (!seen) openSheet('help');
requestAnimationFrame(frame);
