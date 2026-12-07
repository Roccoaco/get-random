// After Kandinsky: circles in circles, a diagonal chord, small notes that keep time.
import {makeScene2D, Circle, Line, Rect} from '@motion-canvas/2d';
import {phase, run, wave} from './kit';
export default makeScene2D(function* (view) {
  const t = phase();
  view.add(<Rect size={[384, 384]} fill={'#efe6cf'} />);
  const rings = [['#1d3a8a', 150], ['#e0a21a', 112], ['#c2362b', 80], ['#151515', 46], ['#2e8f6a', 22]] as const;
  rings.forEach(([c, r], i) => view.add(
    <Circle x={() => -60 + wave(t(), 1, i * .12) * 8} y={() => -40 + wave(t(), 1, i * .2) * 6} size={() => r * (1 + .06 * wave(t(), 1, i * .17))} fill={c} opacity={.92} />));
  for (let k = 0; k < 6; k++)
    view.add(<Line points={[[-170, 150 - k * 14], [170, -150 - k * 14]]} stroke={'#151515'} lineWidth={2 + (k % 3)} end={() => .6 + .4 * Math.abs(wave(t(), 1, k / 6))} />);
  for (let k = 0; k < 9; k++)
    view.add(<Circle x={() => 70 + 90 * Math.cos(6.283 * (t() + k / 9))} y={() => 90 + 40 * Math.sin(6.283 * (t() + k / 9))} size={10 + (k % 3) * 6} fill={['#c2362b', '#1d3a8a', '#e0a21a'][k % 3]} />);
  view.add(<Rect x={120} y={-120} size={[60, 18]} rotation={() => 30 + 10 * wave(t())} fill={'#151515'} />);
  yield* run(t);
});
