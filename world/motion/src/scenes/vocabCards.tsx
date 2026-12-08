// Word cards for one zone: the target word types itself in, then the other two corners of the triangle appear.
import {Layout, makeScene2D, Rect, Txt} from '@motion-canvas/2d';
import {all, createRef, easeOutBack, useScene, waitFor} from '@motion-canvas/core';
import {cards, Lang, others} from '../cards';

export default makeScene2D(function* (view) {
  const T = cards.tokens;
  const lang = useScene().variables.get('lang', 'it')() as Lang;
  const zoneId = useScene().variables.get('zone', 'market')() as string;
  const zone = cards.zones.find(z => z.id === zoneId) ?? cards.zones[0];
  const words = cards.words.filter(w => w.zone === zone.id).slice(0, 8);
  const [a, b] = others(lang);
  view.fill(T.card.bg);

  const card = createRef<Rect>(), word = createRef<Txt>(), tri = createRef<Layout>();
  const ta = createRef<Txt>(), tb = createRef<Txt>(), head = createRef<Txt>();
  view.add(
    <>
      <Txt ref={head} y={-400} text={zone.name[lang]} fontFamily={'Georgia, serif'} fontWeight={700} fontSize={64} fill={T.lang[lang].color} opacity={0} />
      <Rect ref={card} width={1100} height={480} radius={T.card.radius} fill={'#ffffff'} shadowColor={'#0003'} shadowBlur={60} shadowOffsetY={16}
        layout direction={'column'} alignItems={'center'} justifyContent={'center'} gap={36} scale={0}>
        <Rect fill={T.lang[lang].color} radius={12} padding={[8, 18]}>
          <Txt text={lang.toUpperCase()} fill={T.lang[lang].ink} fontWeight={800} fontSize={34} />
        </Rect>
        <Txt ref={word} text={''} fontFamily={'Georgia, serif'} fontWeight={700} fontSize={110} fill={T.card.ink} />
        <Layout ref={tri} gap={64} opacity={0}>
          <Txt ref={ta} fontSize={42} fill={T.lang[a].color} />
          <Txt ref={tb} fontSize={42} fill={T.lang[b].color} />
        </Layout>
      </Rect>
    </>,
  );
  yield* all(card().scale(1, T.label.in * 2, easeOutBack), head().opacity(1, 0.5));
  for (const w of words) {
    yield* word().text(w.w[lang], Math.max(0.3, w.w[lang].length * T.card.typeSpeed));
    ta().text(`${a.toUpperCase()}  ${w.w[a]}`);
    tb().text(`${b.toUpperCase()}  ${w.w[b]}`);
    yield* tri().opacity(1, 0.3);
    yield* waitFor(1.4);
    yield* all(word().text('', T.label.out), tri().opacity(0, T.label.out));
  }
  yield* card().scale(0, 0.3);
});
