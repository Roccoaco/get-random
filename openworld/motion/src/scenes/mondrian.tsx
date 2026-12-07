// After Mondrian: a grid of black bars whose lines slide, with primary blocks trading places.
import {makeScene2D, Rect} from '@motion-canvas/2d';
import {phase, run, wave} from './kit';
export default makeScene2D(function* (view) {
  const t = phase();
  view.add(<Rect size={[384, 384]} fill={'#f4f1e8'} />);
  const xs = [-110, -10, 70], ys = [-90, 30, 120];
  const blocks: [number, number, number, number, string][] = [[-150, -140, 120, 100, '#c8102e'], [110, 70, 150, 120, '#0a3d91'], [-60, 150, 90, 60, '#f2c230'], [140, -150, 90, 60, '#f2c230']];
  blocks.forEach(([x, y, w, h, c], i) => view.add(<Rect x={() => x + 12 * wave(t(), 1, i / 4)} y={y} size={[w, h]} fill={c} />));
  xs.forEach((x, i) => view.add(<Rect x={() => x + 10 * wave(t(), 1, i / 3)} size={[12, 384]} fill={'#111'} />));
  ys.forEach((y, i) => view.add(<Rect y={() => y + 8 * wave(t(), 1, .5 + i / 3)} size={[384, 12]} fill={'#111'} />));
  yield* run(t);
});
