/* ============ EXPLORE DROP-IN — the page elements Explore draws into ============
   Settings come from window.EXPLORE_CONFIG, set before these scripts load (all optional):
     mount     a CSS selector or element to put the globe in (default: document.body)
     title     the heading over the globe ('' for none); intro: the line under it
     onPlay    function (i, place) called when ▶ is pressed on a city or planet. Without it, the kit opens its own
               STAND-IN SITE (generic blocks under the real sun of that city) so the survey tools have something to measure.
     onSurvey  function (i, place) called for SURVEY. Without it, SURVEY opens the stand-in site with the survey panel.
     message   true: inside an iframe, ▶ and SURVEY post {type: 'pf-explore', action: 'play'|'survey', index, name, city}
               to the parent page instead (also switched on by ?message=1 on the URL) */
(function () {
  const C = window.EXPLORE_CONFIG = Object.assign({title: 'EXPLORE', intro: 'Drag the Earth to turn it. Click a country, a city pin or a planet. ORBIT, RULER, SUN and SURVEY are at the top right.'}, window.EXPLORE_CONFIG || {});
  if (/[?&]message=1/.test(location.search)) C.message = true;
  const host = typeof C.mount === 'string' ? document.querySelector(C.mount) : C.mount || document.body;
  const menu = document.createElement('div'); menu.id = 'menu'; menu.className = 'pf-explore';
  menu.innerHTML = `<section class="scr" id="scrArcade"><div class="top">${C.title ? `<h1>${C.title}</h1>` : ''}${C.intro ? `<p>${C.intro}</p>` : ''}</div></section>`;
  host.append(menu);
  const layer = document.createElement('div'); layer.className = 'pf-explore pf-explore-layer';
  layer.innerHTML = `<canvas id="gl" hidden></canvas>
<div id="hud" hidden><b id="hudName"></b><small id="hudSun"></small><br><small>Click to look · WASD walk · Space jump · Shift run · P or Esc pauses (SURVEY TOOLS are in the pause sheet)</small></div><div id="dot"></div>
<div id="end" hidden><div><div id="eT"></div><div id="eB"></div></div></div><div id="msg"></div>`;
  document.body.append(layer);
})();
