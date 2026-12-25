import test from 'node:test';
import assert from 'node:assert/strict';
import {
  videoFormats, videoFileName, videoSize, cropSource, isVideoSupported,
  createVideoRecorder, deliverVideo,
} from '../src/replayVideo.js';

test('prefers H.264 mp4, then other mp4, then webm', () => {
  assert.equal(videoFormats(() => true)[0].mimeType, 'video/mp4;codecs=avc1.42E01F');
  assert.deepEqual(videoFormats((t) => t === 'video/mp4' || t.startsWith('video/webm'))[0], { mimeType: 'video/mp4', ext: 'mp4' });
  assert.equal(videoFormats((t) => t.startsWith('video/webm'))[0].ext, 'webm');
  assert.deepEqual(videoFormats(() => false), []);
});

test('file names carry the prize and the right extension', () => {
  assert.equal(videoFileName('BIG Caramel Kuma', 'mp4'), 'plush-catcher-caramel-kuma.mp4');
  assert.equal(videoFileName('Mecha Robo Vol.1', 'webm'), 'plush-catcher-mecha-robo-vol-1.webm');
  assert.equal(videoFileName('', 'mp4'), 'plush-catcher-prize.mp4');
});

test('size follows the screen and the crop stays inside the source', () => {
  assert.deepEqual(videoSize(390, 844), { width: 720, height: 1280 });
  assert.deepEqual(videoSize(1280, 800), { width: 1280, height: 720 });
  for (const [w, h, visible, aspect] of [[780, 1688, 1324, 0.61], [750, 1334, 960, 0.61], [1688, 780, 590, 1.95]]) {
    const c = cropSource(w, h, visible, aspect);
    assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= w + 1e-6 && c.y + c.h <= h + 1e-6);
    assert.ok(Math.abs(c.w / c.h - aspect) < 1e-6);
  }
});

test('unsupported browsers are detected', () => {
  assert.equal(isVideoSupported({}), false);
  assert.equal(isVideoSupported(fakeEnv().env), true);
  assert.equal(isVideoSupported(fakeEnv({ supported: () => false }).env), false);
});

function fakeEnv({ supported = (t) => t.startsWith('video/webm'), broken = false } = {}) {
  const log = { recorders: [], tracks: [] };
  class MediaRecorder {
    static isTypeSupported = supported;
    constructor(stream, options) {
      this.mimeType = options.mimeType;
      this.state = 'inactive';
      log.recorders.push(this);
    }
    start() {
      if (broken) throw new Error('nope');
      this.state = 'recording';
    }
    stop() {
      this.state = 'inactive';
    }
    finish() {
      this.ondataavailable({ data: { size: 3 } });
      this.onstop();
    }
  }
  const env = {
    MediaRecorder,
    HTMLCanvasElement: { prototype: { captureStream() {} } },
    File: class {
      constructor(parts, name, options) {
        Object.assign(this, { parts, name, type: options.type });
      }
    },
    document: {
      createElement: () => ({
        getContext: () => ({}),
        captureStream() {
          const track = { stopped: false, stop() { this.stopped = true; } };
          log.tracks.push(track);
          return { getTracks: () => [track] };
        },
      }),
    },
  };
  return { env, log };
}

function setup(options) {
  const { env, log } = fakeEnv(options);
  const clock = { t: 0 };
  const states = [];
  const recorder = createVideoRecorder({
    env,
    compose: () => {},
    now: () => clock.t,
    onChange: (s) => states.push(s.state),
  });
  const info = { prizeName: 'BIG Caramel Kuma', key: 0.65 };
  const size = { width: 720, height: 1280 };
  return { recorder, log, clock, states, start: () => recorder.start(info, size) };
}

test('records, holds a tail, then offers the file and stops its tracks', () => {
  const { recorder, log, clock, start } = setup();
  assert.equal(start(), true);
  assert.equal(start(), false);
  recorder.frame(0);
  recorder.frame(1);
  assert.equal(log.recorders[0].state, 'recording');
  clock.t = 2000;
  recorder.frame(1);
  assert.equal(log.recorders[0].state, 'recording'); // too few frames on the ending yet
  for (let i = 0; i < 10; i++) recorder.frame(1);
  assert.equal(log.recorders[0].state, 'inactive');
  log.recorders[0].finish();
  assert.equal(recorder.getState(), 'ready');
  assert.equal(recorder.getFile().name, 'plush-catcher-caramel-kuma.webm');
  assert.equal(recorder.getFile().type, 'video/webm');
  assert.ok(log.tracks[0].stopped);
  // asking again reuses it
  assert.equal(start(), false);
  assert.equal(recorder.getState(), 'ready');
  recorder.reset();
  assert.equal(recorder.getFile(), null);
  assert.equal(recorder.getState(), 'idle');
});

test('cancel stops everything and ignores late recorder events', () => {
  const { recorder, log, start } = setup();
  start();
  recorder.frame(0.5);
  recorder.reset();
  assert.equal(log.recorders[0].state, 'inactive');
  assert.ok(log.tracks[0].stopped);
  log.recorders[0].finish();
  assert.equal(recorder.getState(), 'idle');
  assert.equal(recorder.getFile(), null);
});

test('interruptions and recorder errors fail cleanly', () => {
  for (const interrupt of [
    (r) => r.fail('hidden'),
    (r, log) => log.recorders[0].onerror(),
    (r, log) => log.recorders[0].onstop(),
  ]) {
    const { recorder, log, start } = setup();
    start();
    recorder.frame(0.3);
    interrupt(recorder, log);
    assert.equal(recorder.getState(), 'failed');
    assert.ok(log.tracks[0].stopped);
    assert.equal(recorder.getFile(), null);
  }
});

test('a recorder that will not start fails, after trying each format', () => {
  const { recorder, log, start } = setup({ broken: true });
  start();
  recorder.frame(0);
  assert.equal(recorder.getState(), 'failed');
  assert.equal(log.recorders.length, 3);
  assert.ok(log.tracks[0].stopped);
});

test('does nothing while idle', () => {
  const { recorder, log, states } = setup();
  recorder.frame(0.5);
  recorder.fail('x');
  recorder.reset();
  assert.deepEqual([log.recorders.length, log.tracks.length, states.length], [0, 0, 0]);
});

test('shares when possible, treats a closed sheet as fine, else downloads', async () => {
  const file = { name: 'a.mp4' };
  const downloads = [];
  const download = (f) => downloads.push(f);
  const nav = (share, can = true) => ({ share, canShare: () => can });
  const reject = (name) => () => Promise.reject(Object.assign(new Error(name), { name }));
  assert.equal(await deliverVideo(file, { nav: nav(async () => {}), download }), 'shared');
  assert.equal(await deliverVideo(file, { nav: nav(reject('AbortError')), download }), 'cancelled');
  assert.equal(downloads.length, 0);
  assert.equal(await deliverVideo(file, { nav: nav(reject('NotAllowedError')), download }), 'downloaded');
  assert.equal(await deliverVideo(file, { nav: nav(async () => {}, false), download }), 'downloaded');
  assert.equal(await deliverVideo(file, { nav: {}, download }), 'downloaded');
  assert.equal(downloads.length, 3);
});
