// The native top layer keeps keyboard focus, a backdrop and screen reader
// modality together. A plan or a restore can opt to leave the clock paused.
export function gameDialog(className, titleId, close) {
  const el = document.createElement('dialog');
  el.className = className;
  el.setAttribute('aria-labelledby', titleId);
  el.addEventListener('keydown', e => e.stopPropagation());
  el.addEventListener('keyup', e => e.stopPropagation());
  el.addEventListener('cancel', e => { e.preventDefault(); close(); });
  el.addEventListener('click', e => {
    if (e.target !== el) return;
    const r = el.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
  });
  document.body.append(el);
  return el;
}

export function pauseForDialog(game) {
  const { sim, speed } = game;
  const rushing = game.veilleeClock?.targetTick != null;
  const origin = document.activeElement;
  game.input?.cancel?.();
  if (speed > 0) game.setSpeed(0);
  return (resume, fallback = null) => {
    const focus = origin?.isConnected ? origin : fallback;
    focus?.focus?.({preventScroll:true});
    if (resume && sim === game.sim && speed > 0 && !sim.exodus?.result && !sim.veillee?.session && !sim.emergency) {
      if (rushing) game.untilVeillee();
      else game.setSpeed(speed);
    }
  };
}
