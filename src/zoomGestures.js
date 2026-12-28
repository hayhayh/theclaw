// Zooming by wheel, two fingers and the + and - keys, the same in both modes. The buttons call `step` themselves.
//   get, set  the zoom of the view on screen
//   step      one notch in (1) or out (-1)
//   locked    true while the picture is not the player's to zoom, as in a replay
//   onTap     a tap or click on the canvas that was not part of a pinch
export function createZoomGestures(canvas, { get, set, step, locked = () => false, onTap = () => {} }) {
  let lastWheelAt = 0;
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    // one notch of a wheel, or one flick of a trackpad, is one step
    if (locked() || !e.deltaY || e.timeStamp - lastWheelAt < 120) return;
    lastWheelAt = e.timeStamp;
    step(e.deltaY < 0 ? 1 : -1);
  }, { passive: false });

  // Only fingers on the canvas count, so one holding a play button is never part of a pinch
  const touches = new Map();
  let pinch = null;
  let pinched = false;
  const spread = () => {
    const [a, b] = [...touches.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    // a first finger means nothing else is down, whatever was missed
    if (e.isPrimary) touches.clear();
    if (touches.size === 0) pinched = false;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2 && !locked()) {
      pinch = { spread: Math.max(20, spread()), level: get() };
      pinched = true;
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const touch = touches.get(e.pointerId);
    if (!touch) return;
    touch.x = e.clientX;
    touch.y = e.clientY;
    if (pinch && touches.size === 2) set(pinch.level * (spread() / pinch.spread));
  });
  for (const type of ['pointerup', 'pointercancel']) {
    canvas.addEventListener(type, (e) => {
      touches.delete(e.pointerId);
      if (touches.size < 2) pinch = null;
    });
  }
  canvas.addEventListener('click', (e) => { if (!pinched) onTap(e); });

  return {
    /** Zooms if the key is + or -, and says whether it was. */
    key(e) {
      const by = { Equal: 1, NumpadAdd: 1, Minus: -1, NumpadSubtract: -1 }[e.code];
      if (!by || locked()) return false;
      step(by);
      return true;
    },
  };
}
