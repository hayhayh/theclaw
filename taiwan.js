// Taiwan mode: a swinging claw over a pile of small plush. Its own page, so nothing here touches the Japanese machines.
import { MACHINES, ON_FLOOR, PRIZES, PLAY_COST, PLAY_SECONDS, rarityOf } from './src/taiwan/config.js';
import { createTaiwanPhysics, PHASE, STEP } from './src/taiwan/physics.js';
import { createTaiwanScene } from './src/taiwan/scene.js';
import { createGame, describe, COIN_PLAYS, restockBelow } from './src/taiwan/game.js';
import { createBrain, whenTo, whereTo } from './src/taiwan/brain.js';
import { createReplayRecorder } from './src/replay.js';
import { createReplayVideo } from './src/replayVideo.js';
import { createZoomGestures } from './src/zoomGestures.js';
import { STATES } from './src/config.js';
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
let hint = null;                   // a move being worked out, or shown on a copy of the pile
let manual = false;                // tests drive the clock themselves
let last = 0;

// --- machine ---------------------------------------------------------------

function useMachine(id, { fresh = false } = {}) {
  endHint();
  recorder.stopRecording();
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
  recorder.stopRecording(); // the pile is about to be changed by hand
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
  if (!ready || hint || !game.insertCoin()) return;
  audio.playCoinInsert();
  hideToast();
  refresh();
}

// Moving the stick starts a play, if there is credit
function start() {
  if (!ready || hint || filling || bankedWins.length || game.playing || physics.isBusy() || sheetOpen()) return;
  if (!game.start()) {
    if ($('toast').hidden) { toast('Insert a coin first.'); audio.playNoFunds(); }
    return;
  }
  hideToast();
  staffWait = 0;
  recorder.startRecording();
  if (game.guaranteed()) toast('Full grip: the claw holds on until you win.');
  refresh();
}

function drop() {
  if (hint || !game.playing || !physics.drop({ full: game.guaranteed() })) return;
  physics.setStick(0, 0);
  game.dropped(physics.getPrizes());
  audio.playButtonClick();
  scene.setPressed(true);
  setView('front'); // as in Japan mode: the grab is watched from the front, close up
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

// Staff only come when the machine is nearly empty. The rest of the time every plush stays where the player left it
function callStaff() {
  if (physics.getPrizes().filter((p) => !p.won).length < restockBelow(game.machine())) restock();
}

function restock() {
  fill(() => { audio.playStaffReset(); toast('Staff refilled the machine.'); });
}

function showWin() {
  const spec = bankedWins[bankedWins.length - 1];
  const extra = bankedWins.length - 1;
  bankedWins = [];
  const filmed = recorder.isRecording() && Boolean(recorder.freezeWinReplay(spec, { machineId: game.machine().id }));
  recorder.stopRecording();
  byId('btn-win-replay').hidden = !filmed;
  video.setWinAvailable(filmed);
  $('win-pic').src = scene.thumbnail(spec);
  $('win-name').textContent = spec.name;
  $('win-note').textContent = `${spec.zh} - ${spec.rarity}${extra ? `, and ${extra} more` : ''}`;
  openSheet('win');
  refresh();
  scene.celebrate({ Common: 1, Rare: 2 }[spec.rarity] ?? 3);
  audio.playWinJingle();
}

// --- replay ----------------------------------------------------------------
// The recorder, the slow-motion player and the video file are those of the Japanese machines

const recorder = createReplayRecorder({ leadIn: 3.2 }); // long enough to see the swing being built
let player = null;
let partied = false;

const posed = ({ position: p, quaternion: q }) => ({ p: [p.x, p.y, p.z], q: [q.x, q.y, q.z, q.w] });
const unposed = ({ p, q }) => ({ position: { x: p[0], y: p[1], z: p[2] }, quaternion: { x: q[0], y: q[1], z: q[2], w: q[3] } });

function film(dt) {
  if (!recorder.isRecording()) return;
  const claw = physics.getClaw();
  recorder.captureFrame(dt, {
    state: physics.isBusy() ? STATES.DROPPING : STATES.MOVING_X, gantry: claw.cart, head: posed(claw.head), prongs: claw.arms.map(posed), prongYaws: [],
    prizes: physics.getPrizes().map((p) => ({ spec: { id: p.id, spec: p.spec }, ...posed(p.body) })),
  });
}

// A recorded frame, dressed up as a machine the scene can draw
function filmed(frame) {
  const prizes = frame.prizes.map((p) => ({ id: p.spec.id, spec: p.spec.spec, body: unposed(p) }));
  const claw = { cart: frame.gantry, head: unposed(frame.head), arms: frame.prongs.map(unposed), railY: game.machine().railY, cable: 0, tension: 7 };
  return { getPrizes: () => prizes, getClaw: () => claw };
}

const video = createReplayVideo({
  source: $('canvas'),
  getReplay: () => player && { prizeName: player.wonPrize.name, accent: getComputedStyle(document.body).getPropertyValue('--steel').trim(), speed: player.getSpeed() },
  restart: () => { player.restart(); partied = false; },
  watch: startReplay,
});

function startReplay() {
  player = recorder.createPlayer({ speed: 0.65 });
  if (!player) return;
  video.reset();
  partied = false;
  closeSheet('win');
  document.body.dataset.replay = 'on';
  const wide = window.matchMedia('(orientation: landscape) and (max-height: 560px)').matches;
  replayBar.style.minHeight = wide ? '' : `${$('deck').getBoundingClientRect().height}px`;
  replayBar.hidden = false;
  layout();
  scene.setCloseUp(true);
  showSpeed();
}

// Back to the win card, where the next machine is one tap away
function endReplay() {
  if (!player) return;
  video.reset();
  player = null;
  delete document.body.dataset.replay;
  replayBar.hidden = true;
  layout();
  scene.setCloseUp(false);
  openSheet('win');
}

const byId = (id) => document.getElementById(id);
const replayBar = byId('replay-bar');
function showSpeed() { byId('btn-replay-speed').textContent = player.getSpeed() < 0.9 ? 'Slow' : 'Full speed'; }
byId('btn-win-replay').addEventListener('click', startReplay);
byId('btn-replay-exit').addEventListener('click', endReplay);
byId('btn-replay-restart').addEventListener('click', () => { player.restart(); partied = false; });
byId('btn-replay-speed').addEventListener('click', () => { player.setSpeed(player.getSpeed() < 0.9 ? 1 : 0.65); showSpeed(); });
byId('btn-replay-view').addEventListener('click', () => { setView(view === 'front' ? 'side' : 'front'); });

// --- hint --------------------------------------------------------------------
// Tries moves on hidden copies of the pile, plays the best one on a copy the player can watch, then shows their own pile again.
// The real machine stands still meanwhile, so nothing is paid, won or moved.

const PRESS = {
  full: 'Press Drop.',
  thin: 'Press Drop. It slips out before the claw throws it away.',
  tip: 'Press Drop. One finger tips the plush over.',
  push: 'Press Drop. The claw pushes it over the wall.',
};
const SWUNG = { circle: 'Circle the stick to make the claw swing:', rock: 'Push the stick left and right to make the claw swing:' };
const SLICE = 40; // ms of thinking per frame

function say(text, { progress = null, done = false } = {}) {
  if ($('lesson-text').textContent !== text) $('lesson-text').textContent = text;
  $('lesson').classList.toggle('is-thinking', progress !== null);
  $('lesson-bar').hidden = progress === null;
  if (progress !== null) $('lesson-fill').style.width = `${Math.round(progress * 100)}%`;
  $('lesson-again').hidden = !done;
  $('lesson-stop').textContent = done ? 'Your turn' : 'Stop';
}

function startHint() {
  if (!ready || hint || filling || bankedWins.length || physics.isBusy() || sheetOpen()) return;
  releaseStick();
  hideToast();
  hint = { stage: 'wait' };
  $('lesson').hidden = false;
  document.body.dataset.lesson = 'on';
  say('Trying moves on a copy of your pile...', { progress: 0 });
  refresh();
}

function endHint(text) {
  if (!hint) return;
  hint = null;
  $('lesson').hidden = true;
  delete document.body.dataset.lesson;
  $('drop').classList.remove('pressed');
  $('ball').style.transform = '';
  audio.stopMotor();
  scene.setStick(0, 0);
  scene.mark(null);
  scene.setPressed(false);
  scene.setCloseUp(false);
  if (text) toast(text);
  refresh();
}

function* thinkHint(poses) {
  const brain = createBrain({ machine: game.machine() });
  const found = yield* brain.lesson(poses, (p) => { hint.progress = p; });
  return found && { brain, ...found };
}

let lastHint = null; // kept until the pile changes, so it can be watched again without thinking it all out anew
const pileKey = () => JSON.stringify([game.machine().id, physics.getPrizes().filter((p) => !p.won).map(({ body: { position: p } }) => [p.x, p.y, p.z].map((v) => Math.round(v * 200)))]);

function showHint(found) {
  const { brain, move, n, won } = found;
  hint.found = found;
  const { r, seed } = brain.take(n), real = physics.getPrizes().filter((p) => !p.won);
  const copy = createTaiwanPhysics({ machine: game.machine(), rng: seed, onEvent: (what, ...rest) => {
    onEvent(what, ...rest);
    if (what === 'close') scene.mark(null);
    if (what === 'top' && move.beat !== undefined) say(copy.getClaw().entry > game.machine().catch ? 'Because it was swinging, it throws toward the hole.' : 'This time it throws away from the hole.');
  }, onWin: () => { hint.won = true; audio.playChuteThud(); } });
  copy.stock(hint.poses);
  copy.getPrizes().forEach((p, i) => { p.id = real[i].id; }); // so every plush keeps its looks
  const far = ({ body: { position: p } }) => Math.hypot(p.x - move.t.x, p.y - move.t.y, p.z - move.t.z);
  scene.mark(copy.getPrizes().reduce((a, b) => (far(b) < far(a) ? b : a)).id);
  setView('front'); // the words and the stick are told from there
  const tell = (what, x, z) => {
    if (what === 'stick') { scene.setStick(x, z); $('ball').style.transform = `translate(${x * 70}%, ${z * 70}%)`; }
    else if (what === 'aim') say(`1. ${whereTo(move, game.machine().seats ? 0.025 : 0.015)}`);
    else if (what === 'swing') hint.swinging = 0;
    else {
      const { head, cart } = copy.getClaw();
      hint.swinging = null; $('drop').classList.add('pressed'); scene.setPressed(true); scene.setCloseUp(true);
      say(move.beat === undefined ? `2. ${PRESS[move.kind]}` : `3. ${whenTo(head.velocity.x - cart.vx, head.velocity.z - cart.vz)}`);
    }
  };
  Object.assign(hint, { stage: 'show', copy, move, turn: brain.turn, sure: won, steps: brain.play(copy, move, r, { tell }), owed: 0, over: false, won: false, swinging: null });
}

// The same move on the same pile once more. Nothing of the last showing may be left on the controls or in the scene
function replayHint() {
  if (!hint?.over) return;
  $('drop').classList.remove('pressed');
  scene.setPressed(false);
  scene.setCloseUp(false);
  scene.setStick(0, 0);
  showHint(hint.found);
}

function advanceHint(dt) {
  if (hint.stage === 'think') {
    const until = performance.now() + SLICE;
    let next;
    do next = hint.steps.next(); while (!next.done && performance.now() < until);
    if (!next.done) return say('Trying moves on a copy of your pile...', { progress: hint.progress ?? 0 });
    if (!next.value) return endHint('Nothing within reach just now. Ask staff to refill it, in the menu.');
    lastHint = { key: pileKey(), poses: hint.poses, found: next.value };
    return showHint(next.value);
  }
  hint.owed = Math.min(hint.owed + dt, 0.1);
  while (hint.owed >= STEP && !hint.over) { hint.owed -= STEP; hint.over = hint.steps.next().done; }
  if (hint.swinging !== null) {
    hint.swinging += dt;
    say(`2. ${SWUNG[hint.move.kind]} ${Math.floor(hint.swinging / hint.turn) + 1}`);
  }
  if (!hint.over) return;
  say(hint.won ? 'In it goes. Now you try.' : 'No win this time, but it gets closer.', { done: true });
}

// --- interface -------------------------------------------------------------

const sheetOpen = () => ['help', 'menu', 'machines', 'prizes', 'win'].some((id) => !$(id).hidden);

function openSheet(id) {
  releaseStick();
  $(id).hidden = false;
  $(id).querySelector('.big').focus({ preventScroll: true });
}

function closeSheet(id) { $(id).hidden = true; }

function toast(text) { $('toast').textContent = text; $('toast').hidden = false; toastTimer = 3.2; }
function hideToast() { $('toast').hidden = true; toastTimer = 0; }

function refresh() {
  const busy = physics.isBusy() || filling || bankedWins.length > 0 || hint !== null;
  $('hint').disabled = busy;
  const left = game.left();
  $('meter-text').textContent = left ? `${money(left)} to full grip` : 'Full grip now';
  $('credit').textContent = game.save.credit;
  $('coin').classList.toggle('wanted', !game.save.credit && !game.playing && !busy);
  $('meter-fill').style.width = `${100 * (1 - left / game.machine().ceiling)}%`;
  $('drop').disabled = !game.playing || physics.isBusy() || hint !== null; // it only ever drops the claw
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
  if (hint || filling || bankedWins.length) return;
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
  if (hint || filling || bankedWins.length) return;
  if (game.playing || physics.isBusy()) return toast('Finish this play first.');
  $('spent').textContent = `${money(game.save.spent)} `;
  $('wins').textContent = game.save.wins;
  $('shelf-count').textContent = `${shelfItems().filter((i) => i.won).length}/${shelfItems().length}`;
  openSheet('menu');
}

const shelfItems = () => Object.values(PRIZES).filter((p) => ON_FLOOR.includes(p) || game.save.shelf[p.key])
  .map((spec) => ({ id: spec.key, spec, count: game.save.shelf[spec.key], won: game.save.shelf[spec.key] > 0, rarity: spec.rarity }));

// Tap a prize to turn it round up close, tap again for the whole shelf
function showShelf(chosen = null) {
  const items = shelfItems(), one = items.find((i) => i.id === chosen && i.won);
  scene.mountShelf(items, $('stage'), one?.id ?? null);
  $('stage-note').textContent = one ? `${one.spec.name} ${one.spec.zh}` : 'Pick a prize to look closer';
  $('stage-all').hidden = !one;
  $('shelf').replaceChildren(...items.map(({ spec }) => {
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
    if (n) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.testid = `tw-prize-${spec.key}`;
      button.setAttribute('aria-pressed', String(spec.key === one?.id));
      button.addEventListener('click', () => showShelf(spec.key === one?.id ? null : spec.key));
      button.append(tile);
      fig.append(button, name);
    } else fig.append(tile, name);
    return fig;
  }));
}

let shelfFrom = null; // the card it was opened from comes back after
function openShelf(from) { shelfFrom = from; closeSheet(from); showShelf(); openSheet('prizes'); }
function closeShelf() {
  if ($('prizes').hidden) return;
  scene.unmountShelf();
  closeSheet('prizes');
  if (shelfFrom === 'win') openSheet('win');
}
$('shelf-open').addEventListener('click', () => openShelf('menu'));
$('win-shelf').addEventListener('click', () => openShelf('win'));
$('prizes-close').addEventListener('click', closeShelf);
$('stage-all').addEventListener('click', () => showShelf());

function setView(next) {
  if (hint && next !== 'front') return; // a hint is told from the front; the small window shows the side
  view = next;
  scene.setView(next);
  $('inset-name').textContent = byId('btn-replay-view').textContent = next === 'side' ? 'Front' : 'Side';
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
const stepZoom = (by) => { scene.stepZoom(by); showZoom(); };
const setZoom = (level) => { scene.setZoom(level); showZoom(); };
$('zoom-in').addEventListener('click', () => stepZoom(1));
$('zoom-out').addEventListener('click', () => stepZoom(-1));
$('zoom').addEventListener('click', () => setZoom(1));
const zoomGestures = createZoomGestures($('canvas'), { get: () => scene.getZoom(), set: setZoom, step: stepZoom, locked: () => Boolean(player) });

// --- joystick --------------------------------------------------------------

const keys = new Set();

function sendStick() {
  // The claw goes the way it is pushed on the screen; from the side, right on the screen is the back of the machine
  const { x, z } = view === 'side' ? { x: stick.z, z: -stick.x } : stick;
  if (!physics || hint) return;
  const live = game.playing && !physics.isBusy();
  physics.setStick(live ? x : 0, live ? z : 0);
  scene.setStick(x, z);
  if (live && Math.hypot(x, z) > 0.05) audio.startMotor('X');
  else if (!physics.isBusy()) audio.stopMotor();
}

function setStick(x, z) {
  if (hint) return;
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
  if (sheetOpen()) { if (e.code === 'Escape') { if (!$('prizes').hidden) closeShelf(); else for (const id of ['help', 'menu', 'machines', 'win']) closeSheet(id); } return; }
  if (player) { if (e.code === 'Escape') endReplay(); return; }
  if (ARROWS[e.code]) { e.preventDefault(); if (!e.repeat) { keys.add(e.code); keyStick(); } }
  else if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) drop(); }
  else if (zoomGestures.key(e)) return;
  else if (e.code === 'Escape') { if (hint) endHint(); else setZoom(1); }
  else if (e.code === 'KeyH' && !e.repeat) startHint();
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

$('hint').addEventListener('click', startHint);
$('lesson-stop').addEventListener('click', () => endHint(hint?.over ? 'Every plush is back where it was.' : undefined));
$('lesson-again').addEventListener('click', replayHint);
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
  if (player) { // the replay bar stands where the controls were, or across the bottom of a phone on its side
    scene.setInsets({ top: 0, bottom: replayBar.getBoundingClientRect().height });
    scene.resize();
    return;
  }
  const wide = window.matchMedia('(orientation: landscape) and (max-height: 560px)').matches;
  scene.setInsets({ top: 0, bottom: wide ? 0 : $('deck').getBoundingClientRect().height });
  scene.resize();
  showInset.on = null;
}
window.addEventListener('resize', layout);
document.addEventListener('visibilitychange', () => { last = 0; if (document.hidden && physics) { releaseStick(); keepPile(); } });

function advance(dt) {
  if (sheetOpen() || filling || player) return;
  if (hint?.stage === 'wait' && staffWait <= 0) {
    if (lastHint?.key === pileKey()) { hint.poses = lastHint.poses; showHint(lastHint.found); }
    else Object.assign(hint, { stage: 'think', poses: physics.exportPrizes() }, { steps: thinkHint(physics.exportPrizes()) });
  }
  if (hint && hint.stage !== 'wait') { hideToast(); return advanceHint(dt); }
  const wasBusy = physics.isBusy();
  if (game.countDown(dt)) drop();
  physics.step(dt);
  film(dt);
  if (physics.isBusy()) game.watch(physics.getPrizes());
  else if (wasBusy) endPlay();
  else if (staffWait > 0) {
    staffWait = bankedWins.length ? 0 : staffWait - dt;
    if (staffWait > 0 ? physics.atRest() : !bankedWins.length) { staffWait = 0; keepPile(); callStaff(); }
  }
  if (toastTimer > 0 && (toastTimer -= dt) <= 0) hideToast();
  if (winTimer > 0 && !physics.isBusy() && !game.playing && (winTimer -= dt) <= 0) showWin();
}

// The other view stays in the corner while a claw is being aimed, so there is no need to switch to judge depth
function showInset() {
  const on = !sheetOpen() && !filling && !player && (hint?.copy ? !hint.copy.isBusy() && !hint.over : game.playing && !physics.isBusy());
  if (on === !$('inset').hidden && on === showInset.on) return;
  showInset.on = on;
  $('inset').hidden = !on;
  const r = on && $('inset').getBoundingClientRect();
  scene.setInset(on ? { left: r.left + 3, top: r.top + 3, width: r.width - 6, height: r.height - 6 } : null);
}

function draw(dt) {
  showInset();
  const frame = player?.step(dt);
  scene.sync(frame ? filmed(frame) : hint?.copy ?? physics, 1);
  scene.update(dt);
  scene.render();
  if (frame) {
    const at = player.getProgress();
    video.frame(at); // in the same task as the render
    byId('replay-progress-fill').style.width = `${Math.round(at * 100)}%`;
    if (at >= 0.92 && !partied) { partied = true; scene.celebrate(1); audio.playWinJingle(); }
  }
  showTime();
}

function frame(now) {
  requestAnimationFrame(frame);
  if (manual || document.hidden) return;
  const dt = last ? Math.min(video.isRecording() ? 1 : 0.05, (now - last) / 1000) : 1 / 60;
  last = now;
  advance(dt);
  draw(dt);
}

window.__TAIWAN__ = {
  game, scene, drop, insertCoin, setStick, useMachine, startHint, endHint,
  get hint() { return hint; }, get player() { return player; },
  get physics() { return physics; },
  get ready() { return ready && !filling; },
  get soundOn() { return audio.isRunning(); },
  hold(on) { manual = on; last = 0; },
  advance(seconds) { for (let t = 0; t < seconds - 1e-9; t += 1 / 60) { advance(1 / 60); scene.sync(hint?.copy ?? physics, 1); scene.update(1 / 60); } draw(player ? seconds : 0); },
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
