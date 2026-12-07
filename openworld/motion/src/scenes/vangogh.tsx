// After Van Gogh: a night sky of short strokes turning around bright stars, a cypress flame, a moon.
import {makeScene2D, Circle, Line, Rect} from '@motion-canvas/2d';
import {phase, run, TAU} from './kit';
export default makeScene2D(function* (view) {
  const t = phase();
  view.add(<Rect size={[384, 384]} fill={'#14285a'} />);
  const stars = [[-90, -80, 46], [60, -120, 30], [120, 10, 38], [-20, 20, 26]];
  for (const [sx, sy, R] of stars) for (let ring = 1; ring <= 3; ring++) for (let k = 0; k < 10 + ring * 4; k++) {
    const a0 = (k / (10 + ring * 4)) * TAU, r = R * ring * .7;
    view.add(<Line points={() => { const a = a0 + TAU * t() * (ring % 2 ? 1 : -1) / ring; return [[sx + r * Math.cos(a), sy + r * Math.sin(a)], [sx + r * Math.cos(a + .16), sy + r * Math.sin(a + .16)]] }}
      stroke={['#f6d55c', '#7fb2e5', '#e8eef7'][ring - 1]} lineWidth={5} lineCap={'round'} />);
  }
  stars.forEach(([x, y, R]) => view.add(<Circle x={x} y={y} size={() => R * .7 * (1 + .1 * Math.sin(TAU * t()))} fill={'#ffe680'} />));
  view.add(<Circle x={150} y={-150} size={52} fill={'#ffcf3a'} />);
  for (let k = 0; k < 14; k++) view.add(<Line points={() => [[-150 + Math.sin(TAU * (t() + k / 14)) * 6, 192], [-140 + 10 * Math.sin(k), 40 + k * 4], [-150 + Math.sin(TAU * (t() + k / 7)) * 10, -40 + k * 6]]} stroke={k % 2 ? '#0f3a1f' : '#1f5a2e'} lineWidth={9} lineCap={'round'} />);
  for (let k = 0; k < 7; k++) view.add(<Rect x={-40 + k * 34} y={170} size={[26, 28 + (k % 3) * 10]} fill={'#2a3550'} />);
  yield* run(t);
});
