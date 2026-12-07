// After Monet: a pond in dabs of colour, lily pads drifting, ripples spreading and fading.
import {makeScene2D, Circle, Rect} from '@motion-canvas/2d';
import {phase, run, TAU} from './kit';
export default makeScene2D(function* (view) {
  const t = phase();
  view.add(<Rect size={[384, 384]} fill={'#5f8f9a'} />);
  for (let k = 0; k < 140; k++) {
    const x = ((k * 97) % 384) - 192, y = ((k * 53) % 384) - 192, c = ['#7fb0a8', '#9fc3c9', '#4d7a8a', '#b9c9a0', '#d7a9c0'][k % 5];
    view.add(<Rect x={() => x + 4 * Math.sin(TAU * (t() + k / 40))} y={y} size={[22, 7]} radius={4} fill={c} opacity={.7} rotation={k * 7 % 30 - 15} />);
  }
  for (let k = 0; k < 7; k++) {
    const x = -140 + k * 45, y = -100 + ((k * 61) % 200);
    view.add(<Circle x={() => x + 10 * Math.sin(TAU * (t() + k / 7))} y={y} size={46} startAngle={20} endAngle={340} closed fill={'#4f8a3a'} />);
    if (k % 2 === 0) view.add(<Circle x={() => x + 10 * Math.sin(TAU * (t() + k / 7))} y={y - 6} size={16} fill={k % 4 ? '#f2b5c8' : '#f7f2e8'} />);
  }
  for (let k = 0; k < 3; k++) view.add(<Circle x={40} y={60} size={() => 40 + 220 * ((t() + k / 3) % 1)} stroke={'#e8f2f0'} lineWidth={2} opacity={() => 1 - ((t() + k / 3) % 1)} />);
  yield* run(t);
});
