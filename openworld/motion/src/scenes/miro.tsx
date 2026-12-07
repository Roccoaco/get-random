// After Miró: a constellation on a pale field: stars, an eye, a crescent, threads that join them.
import {makeScene2D, Circle, Line, Rect} from '@motion-canvas/2d';
import {phase, run, TAU, wave} from './kit';
export default makeScene2D(function* (view) {
  const t = phase();
  view.add(<Rect size={[384, 384]} fill={'#ece4cf'} />);
  const pts = [[-130, -90], [-40, -130], [60, -60], [130, -120], [100, 40], [-10, 90], [-120, 60]];
  view.add(<Line points={() => pts.map(([x, y], i) => [x + 6 * wave(t(), 1, i / 7), y + 6 * wave(t(), 1, i / 5)])} stroke={'#111'} lineWidth={2} closed />);
  pts.forEach(([x, y], i) => {
    const fill = ['#c8202a', '#1b3c8c', '#f2c230', '#111', '#2f8f4a'][i % 5];
    for (let a = 0; a < 4; a++) view.add(<Rect x={() => x + 6 * wave(t(), 1, i / 7)} y={() => y + 6 * wave(t(), 1, i / 5)} size={[26, 3]} rotation={() => a * 45 + 90 * t()} fill={'#111'} />);
    view.add(<Circle x={() => x + 6 * wave(t(), 1, i / 7)} y={() => y + 6 * wave(t(), 1, i / 5)} size={14} fill={fill} />);
  });
  view.add(<Circle x={-60} y={10} size={() => [70, 40 + 30 * Math.abs(Math.cos(TAU * t()))]} fill={'#fff'} stroke={'#111'} lineWidth={4} />);
  view.add(<Circle x={-60} y={10} size={22} fill={'#111'} />);
  view.add(<Circle x={110} y={130} size={70} startAngle={200} endAngle={360} closed fill={'#c8202a'} rotation={() => 20 * wave(t())} />);
  yield* run(t);
});
