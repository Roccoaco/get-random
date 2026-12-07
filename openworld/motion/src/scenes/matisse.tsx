// After Matisse's cut-outs: leaf shapes in flat colour, swaying, on a coral ground.
import {makeScene2D, Rect, Line} from '@motion-canvas/2d';
import {phase, run, wave} from './kit';
export default makeScene2D(function* (view) {
  const t = phase();
  view.add(<Rect size={[384, 384]} fill={'#f0e9da'} />);
  view.add(<Rect x={-40} y={20} size={[260, 300]} fill={'#e2674a'} />);
  const leaf = (s: number) => { const p: [number, number][] = []; for (let k = 0; k <= 12; k++) { const a = (k / 12) * Math.PI; p.push([Math.cos(a) * 20 * s * (1 + .25 * (k % 2)), -Math.sin(a) * 60 * s]) } for (let k = 12; k >= 0; k--) { const a = (k / 12) * Math.PI; p.push([Math.cos(a) * 14 * s, -Math.sin(a) * 50 * s]) } return p };
  const cut = [[-120, 120, 1.4, '#1f4fa8'], [10, 140, 1.8, '#2f7d3a'], [120, 110, 1.2, '#f2c230'], [-60, -60, 1.1, '#111'], [110, -90, 1.3, '#1f4fa8']] as const;
  cut.forEach(([x, y, s, c], i) => view.add(<Line x={x} y={y} points={leaf(s)} closed fill={c} rotation={() => 12 * wave(t(), 1, i / 5)} />));
  yield* run(t);
});
