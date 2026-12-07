// The label flourish: a brushstroke that draws under a word as its label appears, then breathes.
import {makeScene2D, Line, Rect} from '@motion-canvas/2d';
import {phase, run} from './kit';
export default makeScene2D(function* (view) {
  const t = phase();
  view.add(<Rect size={[384, 384]} fill={'#00000000'} />);
  view.add(<Line points={[[-170, 30], [-80, 10], [20, 25], [110, 5], [170, 18]]} smoothness={.6} stroke={'#f2c230'} lineWidth={() => 18 + 4 * Math.sin(6.283 * t())} lineCap={'round'} end={() => Math.min(1, t() * 3)} />);
  view.add(<Line points={[[-150, 55], [-40, 45], [60, 58], [150, 44]]} smoothness={.6} stroke={'#c2362b'} lineWidth={6} lineCap={'round'} start={() => Math.max(0, t() * 3 - 2)} end={() => Math.min(1, Math.max(0, t() * 3 - .6))} />);
  yield* run(t);
});
