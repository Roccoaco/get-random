// The IT → EN → FR switch, with the same colours and timing as the browser (data/motion_tokens.json).
import {makeScene2D, Rect, Txt} from '@motion-canvas/2d';
import {all, createRef, easeInOutCubic, waitFor} from '@motion-canvas/core';
import {cards, LABEL, TRIAD} from '../cards';

export default makeScene2D(function* (view) {
  const T = cards.tokens;
  view.fill(T.card.bg);
  const title = createRef<Txt>();
  view.add(<Txt ref={title} text={'IT · EN · FR'} fontFamily={'Georgia, serif'} fontWeight={700} fontSize={110} fill={T.card.ink} />);
  yield* waitFor(0.6);
  for (const l of TRIAD) {
    const panel = createRef<Rect>();
    view.add(
      <Rect ref={panel} width={1920} height={1080} x={-1920} fill={T.lang[l].color} layout direction={'column'} alignItems={'center'} justifyContent={'center'} gap={10}>
        <Txt text={l.toUpperCase()} fontFamily={'Georgia, serif'} fontWeight={800} fontSize={220} fill={T.lang[l].ink} />
        <Txt text={LABEL[l]} fontSize={64} fill={T.lang[l].ink} />
      </Rect>,
    );
    yield* panel().x(0, T.wipe.dur, easeInOutCubic);
    yield* waitFor(0.5);
    yield* all(panel().x(1920, T.wipe.dur, easeInOutCubic), title().text(LABEL[l], T.wipe.dur));
    panel().remove();
  }
  yield* waitFor(0.4);
});
