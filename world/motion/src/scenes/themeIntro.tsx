// Intro for a workbook theme: the Italian, English and French titles of the same page, then the zone where it lives.
import {makeScene2D, Rect, Txt} from '@motion-canvas/2d';
import {all, createRef, easeOutCubic, sequence, useScene, waitFor} from '@motion-canvas/core';
import {cards} from '../cards';

export default makeScene2D(function* (view) {
  const T = cards.tokens;
  const n = Number(useScene().variables.get('theme', 8)());
  const theme = cards.themes.find(t => t.n === n) ?? cards.themes[0];
  view.fill(T.card.bg);
  const num = createRef<Txt>();
  const rows = [
    {l: 'it' as const, text: theme.it ?? '', y: -120},
    {l: 'en' as const, text: theme.en, y: 20},
    {l: 'fr' as const, text: theme.fr ?? '', y: 160},
  ].filter(r => r.text);
  const refs = rows.map(() => createRef<Rect>());
  view.add(<Txt ref={num} y={-330} text={String(n).padStart(2, '0')} fontFamily={'Georgia, serif'} fontWeight={800} fontSize={160} fill={T.card.ink} opacity={0} />);
  rows.forEach((r, i) =>
    view.add(
      <Rect ref={refs[i]} y={r.y} x={-1600} layout gap={28} alignItems={'center'}>
        <Rect fill={T.lang[r.l].color} radius={10} padding={[6, 14]}><Txt text={r.l.toUpperCase()} fill={'#fff'} fontWeight={800} fontSize={32} /></Rect>
        <Txt text={r.text} fontSize={56} fill={T.card.ink} />
      </Rect>,
    ),
  );
  yield* num().opacity(1, 0.5);
  yield* sequence(0.25, ...refs.map(r => r().x(0, 0.7, easeOutCubic)));
  yield* waitFor(2.5);
  yield* all(...refs.map(r => r().opacity(0, 0.4)), num().opacity(0, 0.4));
});
