# explore: the Painted Front globe

This is the whole Explore section:
- the Earth with today's real sun;
- 198 flags and 33 city pins;
- twelve painted planets on Kepler orbits;
- the ORBIT, RULER, SUN and SURVEY tools.

Copy this folder into your project. Nothing needs installing or building.

**See it:** serve your project, for example with `python3 -m http.server`, and open `explore/index.html`.

## Add it to your page: iframe (simplest; nothing clashes with your code)

```html
<iframe src="explore/index.html?message=1" style="width:100%;height:85vh;border:0"></iframe>
<script>
addEventListener('message', e => {
  if (e.data && e.data.type === 'pf-explore') console.log(e.data);   // {action: 'play'|'survey', index, name, city}
});
</script>
```

Leave out `?message=1` and ▶ / SURVEY open a built-in **stand-in site**: generic blocks lit by that city's real sun, so the survey tools have something to measure. It is not the real city.

## Or inline (only if your page doesn't use the same global names)

See `examples/inline.html`: a stylesheet, a `<div>`, `window.EXPLORE_CONFIG = {mount, title, onPlay, onSurvey}`, then the scripts in order. Explore uses page-wide globals (`$`, `state`, `scene`, `camera`, `renderer`, `L`, `S`, `go`, `pause`…). It also uses the ids `menu`, `scrArcade`, `gl`, `hud`, `end`, `msg`.

After loading, `window.Explore` offers `start()`, `stop()`, `selectCity(i)`, `selectPlanet(i)`, `sunAt(lat, lon)`, `places` and `cities`.

## Your own places

Edit `data/places.js`:
- `places[i]` is `{name, card: [colours], brief}`. **The first twelve are the planets.**
- `tcity["<i>"]` is `{n, ap, iata, lat, lon, tz}`. It gives place `i` a pin and lights its country.

`explore.js` and `survey.js` are the game's files, unchanged. There is no spacecraft: the orbiting bodies are the twelve canvases, on a toy scale.
