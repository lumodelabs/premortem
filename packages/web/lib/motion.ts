/**
 * The motion of the front page. Plain DOM, no library: it only moves the line and sets data attributes, CSS does the rest.
 * Without JavaScript, or with reduced motion, the page shows its end state.
 */
export function startMotion(root: HTMLElement): () => void {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stops = [hero(root, calm), spine(root, calm)];
  return () => stops.forEach((stop) => stop());
}

type Point = [x: number, y: number];
const between = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function sample(path: SVGPathElement, step: number): Point[] {
  const length = path.getTotalLength();
  return Array.from({ length: Math.ceil(length / step) + 1 }, (_, i) => { const p = path.getPointAtLength(Math.min(length, i * step)); return [p.x, p.y]; });
}
/** The other coordinate at `v`, along axis `by`. */
function at(points: Point[], by: 0 | 1, v: number) {
  const hit = points.find((p) => p[by] >= v) ?? points[points.length - 1];
  return hit![by === 0 ? 1 : 0]!;
}

/** Page pixels per layout pixel. Not 1 when the page is shown scaled, and rects are scaled then but styles are not. */
const scaleOf = (el: HTMLElement) => el.getBoundingClientRect().width / el.offsetWidth || 1;

/** One transaction, left to right: it dies, you fix it, it survives. */
function hero(root: HTMLElement, calm: boolean) {
  const box = root.querySelector<HTMLElement>('[data-hero]');
  const monitor = box?.querySelector<HTMLElement>('[data-monitor]');
  if (!box || !monitor) return () => {};
  const steps = [...box.querySelectorAll<HTMLElement>('[data-step]')];
  const line = (n: string) => monitor.querySelector<SVGPathElement>(`[data-line="${n}"]`)!;
  const ink = monitor.querySelector<SVGGElement>('[data-ink]')!;
  const dot = monitor.querySelector<SVGCircleElement>('[data-dot]')!;
  let frame = 0, width = 0, centers: number[] = [], snap = 0, from = 0, slowFrom = 0, y = 0, dying: Point[] = [], points: Point[] = [], running = false, started = false;

  /** Where the steps are. Before the stylesheet is in they sit under each other, and there is nothing to draw yet. */
  function measure() {
    const left = monitor!.getBoundingClientRect().left, scale = scaleOf(monitor!);
    const lefts = steps.map((s) => Math.round(((s.getBoundingClientRect().left - left) / scale) * 10) / 10);
    return { lefts, ready: lefts.every((v, i) => i === 0 || v > lefts[i - 1]!), key: `${monitor!.clientWidth} ${monitor!.clientHeight} ${lefts}` };
  }
  function layout(lefts: number[]) {
    width = monitor!.clientWidth;
    const phone = width < 801, k = phone ? 0.62 : 1, tall = phone ? 74 : 118;
    y = Math.round(monitor!.clientHeight * 0.62) + 0.5;
    centers = lefts.map((v) => v + 58 * k);
    // The beat from lib/pulse, turned on its side: down the page becomes left to right.
    const turn = (c: number) => (px: number, py: number) => `${(c + (py - 56) * k).toFixed(1)} ${(y - ((px - 60) / 86) * tall).toFixed(1)}`;
    const beat = (c: number) => { const p = turn(c); return `L${p(60, 16)}C${p(60, 21)} ${p(71.2, 23)} ${p(71.2, 28)}S${p(60, 35)} ${p(60, 40)}L${p(60, 47)}L${p(51.4, 51)}L${p(146, 56)}L${p(34.2, 62)}L${p(60, 67)}L${p(60, 76)}C${p(60, 83)} ${p(78.9, 86)} ${p(78.9, 93)}S${p(60, 103)} ${p(60, 110)}`; };
    const [a, b, c] = centers as [number, number, number], edge = 56 * k, p = turn(c);
    line('1').setAttribute('d', `M0 ${y}${beat(a)}L${b - edge} ${y}`);
    line('2').setAttribute('d', `M${b - edge} ${y}${beat(b)}L${c - edge} ${y}`);
    // The beat goes up, then comes back down to the baseline, and the red line goes on from there.
    const rest = c + 7 * k;
    snap = rest;
    from = c - edge;
    slowFrom = c - 16 * k; // where the broken beat starts
    line('snap').setAttribute('d', `M${c - edge} ${y}L${p(60, 40)}L${p(51, 45)}L${p(112, 53)}L${rest} ${y}`);
    line('flat').setAttribute('d', `M${rest} ${y}H${width}`);
    line('3').setAttribute('d', `M${c - edge} ${y}${beat(c)}L${width} ${y}`);
    points = ['1', '2', '3'].flatMap((n) => sample(line(n), 2));
    dying = sample(line('snap'), 2);
  }
  const status = (i: number, s: string) => { const step = steps[i]!; if (step.dataset.status !== s) step.dataset.status = s; };
  /** The dot rides the line that is drawn: in a failed run the last beat is the broken one. */
  const rides = (x: number) => (box!.dataset.run === 'broken' && x >= from ? at(dying, 0, x) : at(points, 0, x));
  function head(x: number, died: boolean) {
    ink.style.clipPath = x >= width ? 'none' : `inset(-200px ${width - x}px -200px 0)`;
    dot.style.visibility = x > 0 && x < width ? 'visible' : 'hidden';
    dot.style.fill = died ? 'var(--dead)' : 'var(--ink)';
    dot.setAttribute('cx', String(x));
    dot.setAttribute('cy', String(rides(x)));
  }
  function end() {
    const fixed = box!.dataset.run === 'fixed';
    running = false;
    head(width, false);
    status(0, 'ok'); status(1, fixed ? 'ok' : 'cancelled'); status(2, fixed ? 'ok' : 'failed');
    box!.dataset.phase = 'done';
  }
  function play(run: 'broken' | 'fixed') {
    cancelAnimationFrame(frame);
    box!.dataset.run = run;
    if (calm) return end();
    running = true;
    box!.dataset.phase = 'running';
    steps.forEach((_, i) => status(i, 'waiting'));
    const speed = width / between(width * 1.9, 1900, 3000); // px per ms
    // The broken beat is narrow and the line would cross it in a frame or two. It crosses it slowly, so you see it go
    // up and come back down, and never stops: then it is flat and red.
    const crawl = 0.2, intoBeat = slowFrom / speed, overBeat = (snap - slowFrom) / (speed * crawl);
    const reach = (t: number) => (run !== 'broken' || t < intoBeat ? t * speed : t < intoBeat + overBeat ? slowFrom + (t - intoBeat) * speed * crawl : snap + (t - intoBeat - overBeat) * speed);
    let start = 0;
    const tick = (now: number) => {
      start ||= now;
      const x = reach(now - start), dies = run === 'broken' && x >= slowFrom;
      if (x >= centers[0]!) status(0, 'ok');
      if (x >= centers[1]!) status(1, 'ok');
      if (dies) status(2, 'failed'); else if (x >= centers[2]!) status(2, 'ok');
      if (x >= width) return end();
      head(x, dies && x >= snap);
      frame = requestAnimationFrame(tick);
    };
    head(0, false);
    frame = requestAnimationFrame(tick);
  }

  let drawn = '';
  /** Draws the line where the steps are, now and every time they move. The first good layout starts the run. */
  function place() {
    const m = measure();
    if (!m.ready || m.key === drawn) return;
    drawn = m.key;
    layout(m.lefts);
    if (!started) { started = true; play('broken'); }
    else if (running) play(box!.dataset.run as 'broken' | 'fixed');
    else end();
  }
  const again = (e: Event) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-replay]');
    if (!b) return;
    // The button hides while the line runs, so the result takes the focus.
    box.querySelector<HTMLElement>('[data-result]')?.focus({ preventScroll: true });
    play(b.dataset.replay as 'broken' | 'fixed');
  };
  box.addEventListener('click', again);
  const size = new ResizeObserver(place);
  [monitor, ...steps].forEach((el) => size.observe(el));
  place();
  return () => { cancelAnimationFrame(frame); size.disconnect(); box.removeEventListener('click', again); };
}

/** The line down the page. It follows your scroll and stays where it has been. */
function spine(root: HTMLElement, calm: boolean) {
  const lane = root.querySelector<HTMLElement>('[data-spine]');
  const dot = lane?.querySelector<HTMLElement>('[data-head]');
  if (!lane || !dot || calm) return () => {};
  const parts = [...lane.querySelectorAll<HTMLElement>('.pulse')].map((el) => {
    const path = el.querySelector<SVGPathElement>('path');
    return { el, beat: el.dataset.beat, lead: Number(el.dataset.lead ?? 0), points: path ? sample(path, 1.5) : [], section: el.closest<HTMLElement>('[data-section]') };
  });
  root.dataset.motion = '';
  let frame = 0, now = 0, goal = 0;

  function draw() {
    const top = lane!.getBoundingClientRect().top, scale = scaleOf(lane!);
    let here: { x: number; dead: boolean } | undefined;
    for (const p of parts) {
      const y = now - (p.el.getBoundingClientRect().top - top) / scale, tall = p.el.offsetHeight;
      const done = y >= tall;
      p.el.style.clipPath = done ? 'none' : `inset(0 -60px ${tall - Math.max(0, y)}px -60px)`;
      const height = p.points.length ? parseFloat(getComputedStyle(p.el).getPropertyValue('--beat')) || 124 : 0;
      if (p.section && y > p.lead + height * 0.45) p.section.dataset.on = '';
      if (y < 0 || (done && p !== parts[parts.length - 1])) continue;
      const local = ((y - p.lead) / height) * 124;
      const dead = p.beat === 'broken' && local > 62; // the beat has come back down; from here the line is red and flat
      const inside = height > 0 && local > 0 && local < 124 && !dead;
      here = { x: ((inside ? at(p.points, 1, local) : 60) / 200) * p.el.offsetWidth, dead };
    }
    if (here) dot!.style.transform = `translate(${here.x + 0.5}px, ${now}px)`;
    dot!.style.visibility = now > 0 ? 'visible' : 'hidden';
    dot!.style.background = here?.dead ? 'var(--dead)' : 'var(--ink)';
  }
  function tick() {
    now += (goal - now) * 0.16;
    if (goal - now < 0.5) now = goal;
    draw();
    frame = now < goal ? requestAnimationFrame(tick) : 0;
  }
  function look() {
    const page = root.getBoundingClientRect(), r = lane!.getBoundingClientRect(), view = window.innerHeight, scale = scaleOf(lane!);
    const most = page.height - view;
    // The head stays a little below the middle of the screen and reaches the end when you do.
    const last = most < 40 ? 1 : between((-page.top / most - 0.75) / 0.25, 0, 1);
    goal = Math.max(goal, between(view * (0.62 + 0.38 * last) - r.top, 0, r.height) / scale);
    if (now < goal && !frame) frame = requestAnimationFrame(tick);
  }
  const size = new ResizeObserver(() => { goal = Math.min(goal, lane.offsetHeight); now = Math.min(now, goal); look(); draw(); });
  size.observe(lane);
  draw();
  look();
  document.addEventListener('scroll', look, { capture: true, passive: true });
  return () => { cancelAnimationFrame(frame); size.disconnect(); document.removeEventListener('scroll', look, { capture: true }); };
}
