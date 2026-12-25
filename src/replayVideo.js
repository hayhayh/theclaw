/**
 * "Save video": records one playthrough of the win replay from a composed 2D canvas and hands
 * the file to the share sheet or a download. Nothing is allocated until a recording starts.
 */

export const GAME_TITLE = 'PLUSH CATCHER DX';
const TAIL_MS = 1200; // hold on the last frame, so the confetti is in the video
// the encoder runs a few frames behind: a slow phone must still get the ending in
const TAIL_FRAMES = 10;
const FPS = 30;
const INK = '#2a2724';
const FONT = 'ui-rounded, "SF Pro Rounded", "Hiragino Maru Gothic ProN", system-ui, sans-serif';

// H.264 first: iPhone Photos needs it. Level 3.1 covers 720p at 30 fps.
export const VIDEO_TYPES = [
  'video/mp4;codecs=avc1.42E01F',
  'video/mp4;codecs=avc1',
  'video/mp4',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
];

export function videoFormats(isTypeSupported) {
  return VIDEO_TYPES.filter((type) => {
    try {
      return Boolean(isTypeSupported(type));
    } catch {
      return false;
    }
  }).map((mimeType) => ({ mimeType, ext: mimeType.startsWith('video/mp4') ? 'mp4' : 'webm' }));
}

export function videoFileName(prizeName, ext) {
  const slug = String(prizeName ?? '')
    .replace(/^BIG\s+/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `plush-catcher-${slug || 'prize'}.${ext}`;
}

export const videoSize = (viewWidth, viewHeight) =>
  viewWidth > viewHeight ? { width: 1280, height: 720 } : { width: 720, height: 1280 };

export const captionHeight = ({ width, height }) => (width > height ? 64 : 96);

/**
 * The part of the source canvas that fills an area of the given shape. It sits on the top edge
 * of the replay bar; a taller area reaches under the bar (the canvas is drawn there too), and
 * only then are the sides or the sky trimmed.
 */
export function cropSource(srcW, srcH, visibleH, aspect) {
  let w = srcW;
  let h = w / aspect;
  if (h > srcH) {
    h = srcH;
    w = h * aspect;
  }
  return { x: (srcW - w) / 2, y: Math.max(0, Math.min(visibleH, srcH) - h), w, h };
}

export function isVideoSupported(env = globalThis) {
  return (
    typeof env.MediaRecorder === 'function' &&
    typeof env.MediaRecorder.isTypeSupported === 'function' &&
    typeof env.HTMLCanvasElement?.prototype?.captureStream === 'function' &&
    typeof env.File === 'function' &&
    videoFormats((t) => env.MediaRecorder.isTypeSupported(t)).length > 0
  );
}

export function canShareFile(file, nav) {
  try {
    return Boolean(file && typeof nav?.share === 'function' && nav.canShare?.({ files: [file] }));
  } catch {
    return false;
  }
}

/** Share sheet where it takes files, else a download. Call straight from a tap. */
export async function deliverVideo(file, { nav, download }) {
  if (canShareFile(file, nav)) {
    try {
      await nav.share({ files: [file] });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled';
    }
  }
  download(file);
  return 'downloaded';
}

/**
 * idle -> recording -> ready | failed. The caller plays the replay and calls frame() right
 * after each WebGL render, so the drawing buffer is still there to copy.
 */
export function createVideoRecorder({
  env = globalThis,
  compose, // (context, size, info) draws one video frame
  onChange = () => {},
  now = () => performance.now(),
}) {
  let state = 'idle';
  let take = null; // everything that belongs to the running recording
  let file = null;
  let key = null;
  let message = '';
  let progress = 0;

  function emit() {
    onChange({ state, file, message, progress });
  }

  function release() {
    const old = take;
    take = null; // late recorder events see a stale take and do nothing
    if (!old) return;
    try {
      if (old.recorder && old.recorder.state !== 'inactive') old.recorder.stop();
    } catch {
      // already stopped
    }
    old.stream?.getTracks().forEach((track) => track.stop());
  }

  function fail(text) {
    if (state !== 'recording') return;
    release();
    state = 'failed';
    message = text;
    emit();
  }

  function reset() {
    release();
    file = null;
    key = null;
    message = '';
    progress = 0;
    if (state === 'idle') return;
    state = 'idle';
    emit();
  }

  function start(info, size) {
    if (state === 'recording') return false;
    // the same video is still there: offer it again without recording
    if (file && key === info.key) {
      state = 'ready';
      emit();
      return false;
    }
    release();
    file = null;
    key = info.key;
    message = '';
    progress = 0;
    state = 'recording';
    take = { info, size, recorder: null, stream: null, finishedAt: null, tailFrames: 0 };
    emit();
    return true;
  }

  function createRecorder(stream) {
    for (const format of videoFormats((t) => env.MediaRecorder.isTypeSupported(t))) {
      try {
        const recorder = new env.MediaRecorder(stream, {
          mimeType: format.mimeType,
          videoBitsPerSecond: 6_000_000,
        });
        recorder.start();
        return { recorder, format };
      } catch {
        // claimed but not usable here: try the next
      }
    }
    throw new Error('no usable video format');
  }

  function begin(current) {
    const canvas = env.document.createElement('canvas');
    Object.assign(canvas, current.size);
    current.context = canvas.getContext('2d');
    compose(current.context, current.size, current.info);
    current.stream = canvas.captureStream(FPS);
    const { recorder, format } = createRecorder(current.stream);
    current.recorder = recorder;
    const chunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data?.size) chunks.push(e.data);
    };
    recorder.onerror = () => {
      if (take === current) fail('Recording failed.');
    };
    recorder.onstop = () => {
      if (take !== current) return;
      // stopped by the browser rather than by us
      if (current.finishedAt !== Infinity || !chunks.length) return fail('Recording failed.');
      const type = format.mimeType.split(';')[0];
      file = new env.File(chunks, videoFileName(current.info.prizeName, format.ext), { type });
      release();
      state = 'ready';
      progress = 1;
      emit();
    };
  }

  function frame(replayProgress) {
    const current = take;
    if (state !== 'recording' || !current || current.finishedAt === Infinity) return;
    try {
      if (!current.recorder) begin(current);
      else compose(current.context, current.size, current.info);
      if (replayProgress >= 1) current.finishedAt ??= now();
      if (current.finishedAt !== null) current.tailFrames += 1;
      progress = Math.min(0.98, replayProgress * 0.95);
      if (current.tailFrames >= TAIL_FRAMES && now() - current.finishedAt >= TAIL_MS) {
        current.finishedAt = Infinity;
        current.recorder.stop();
      }
      emit();
    } catch {
      fail('Recording failed.');
    }
  }

  return { start, frame, fail, reset, getState: () => state, getFile: () => file };
}

function drawCaption(context, { width, height }, { prizeName, accent }) {
  const bar = captionHeight({ width, height });
  const top = height - bar;
  context.fillStyle = accent;
  context.fillRect(0, top, width, bar);
  context.fillStyle = INK;
  context.textBaseline = 'middle';
  const pad = 24;
  context.font = `600 24px ${FONT}`;
  context.textAlign = 'right';
  context.fillText(GAME_TITLE, width - pad, top + bar / 2);
  const room = width - pad * 3 - context.measureText(GAME_TITLE).width;
  context.font = `700 34px ${FONT}`;
  context.textAlign = 'left';
  context.fillText(prizeName, pad, top + bar / 2, room);
}

/**
 * The buttons and the progress / ready panel. `getReplay()` gives { prizeName, accent, speed }
 * for the replay on screen (or null), `restart()` rewinds it, `watch()` opens it from the win dialog.
 */
export function createReplayVideo({ source, getReplay, restart, watch, env = globalThis }) {
  const doc = env.document;
  const bar = doc.getElementById('replay-bar');
  const barButton = doc.getElementById('btn-replay-save');
  const winButton = doc.getElementById('btn-win-save');
  const supported = isVideoSupported(env);
  const show = (el, on) => {
    el.hidden = !on;
    el.classList.toggle('hidden', !on);
    el.setAttribute('aria-hidden', String(!on));
  };
  show(barButton, supported);
  show(winButton, false);
  if (!supported) {
    return { frame() {}, reset() {}, setWinAvailable() {}, isRecording: () => false };
  }

  let view = null;
  let url = null;

  function download(file) {
    url ??= env.URL.createObjectURL(file);
    const link = doc.createElement('a');
    link.href = url;
    link.download = file.name;
    doc.body.appendChild(link);
    link.click();
    link.remove();
  }

  function compose(context, size, info) {
    const height = size.height - captionHeight(size);
    const box = source.getBoundingClientRect();
    const scale = source.height / box.height;
    const barTop = bar.getBoundingClientRect().top;
    const visible = barTop > box.top ? (barTop - box.top) * scale : source.height;
    const crop = cropSource(source.width, source.height, visible, size.width / height);
    // Parts of the WebGL canvas are not fully opaque (the plush). On screen the dark page shows
    // through; without the same fill here, frames pile up and the plush turns white.
    context.fillStyle = INK;
    context.fillRect(0, 0, size.width, height);
    context.drawImage(source, crop.x, crop.y, crop.w, crop.h, 0, 0, size.width, height);
    drawCaption(context, size, info);
  }

  function buildView() {
    const el = (tag, className, parent) => {
      const node = doc.createElement(tag);
      node.className = className;
      parent.appendChild(node);
      return node;
    };
    const status = el('div', 'replay-window video-only', bar);
    status.dataset.testid = 'video-status';
    const label = el('span', 'replay-label', status);
    label.setAttribute('role', 'status');
    const track = el('div', 'replay-progress-track', status);
    const fill = el('div', 'replay-progress-fill', track);
    const keys = el('div', 'key-block video-only video-actions', bar);
    const button = (id, className, text, onClick) => {
      const node = el('button', `key ${className}`, keys);
      node.type = 'button';
      node.id = node.dataset.testid = id;
      node.textContent = text;
      node.addEventListener('click', onClick);
      return node;
    };
    return {
      label,
      track,
      fill,
      share: button('btn-video-share', 'key-primary', 'Share / Save', () => {
        const file = recorder.getFile();
        if (!file) return;
        deliverVideo(file, { nav: env.navigator, download }).then((result) => {
          if (result === 'downloaded' && recorder.getFile() === file) view.label.textContent = 'Video downloaded';
        }, () => {
          view.label.textContent = 'Could not save the video';
        });
      }),
      retry: button('btn-video-retry', '', 'Try again', () => {
        recorder.reset();
        record();
      }),
      cancel: button('btn-video-cancel', '', 'Cancel', () => recorder.reset()),
      // leaves a finished video in memory until the replay closes
      back: button('btn-video-back', '', 'Back', () => bar.classList.remove('is-video')),
      shown: null,
    };
  }

  function revoke() {
    if (url) env.URL.revokeObjectURL(url);
    url = null;
  }

  function render({ state, message, progress }) {
    if (state === 'idle') {
      revoke();
      bar.classList.remove('is-video');
      return;
    }
    view ??= buildView();
    view.fill.style.width = `${Math.round(progress * 100)}%`;
    if (state === 'recording' && view.shown === state && bar.classList.contains('is-video')) return;
    if (state === 'recording') revoke();
    view.shown = state;
    bar.classList.add('is-video');
    view.label.textContent = { recording: 'Saving video', ready: 'Video ready' }[state] ?? message;
    show(view.track, state === 'recording');
    show(view.cancel, state === 'recording');
    show(view.share, state === 'ready');
    show(view.retry, state === 'failed');
    show(view.back, state !== 'recording');
  }

  const recorder = createVideoRecorder({ env, compose, onChange: render });

  function record() {
    const replay = getReplay();
    if (!replay) return;
    const size = videoSize(env.innerWidth, env.innerHeight);
    if (recorder.start({ ...replay, key: replay.speed }, size)) restart();
  }

  barButton.addEventListener('click', record);
  winButton.addEventListener('click', (e) => {
    e.stopPropagation();
    watch();
    record();
  });
  doc.addEventListener('visibilitychange', () => {
    if (doc.hidden) recorder.fail('Stopped: the app went to the background.');
  });
  source.addEventListener('webglcontextlost', () => recorder.fail('Stopped: the graphics were reset.'));
  env.addEventListener('pagehide', () => recorder.reset());

  return {
    frame: (progress) => recorder.frame(progress),
    reset: () => recorder.reset(),
    setWinAvailable: (on) => show(winButton, Boolean(on)),
    isRecording: () => recorder.getState() === 'recording',
  };
}
