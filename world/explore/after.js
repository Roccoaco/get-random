/* ============ EXPLORE DROP-IN — wiring after explore.js and survey.js have loaded ============ */
(function () {
  const C = window.EXPLORE_CONFIG || {}, info = i => ({index: i, name: SCENARIOS[i] && SCENARIOS[i].name, city: TCITY[i] || null});
  if (C.message && window.parent !== window) {
    C.onPlay = C.onPlay || ((i) => parent.postMessage(Object.assign({type: 'pf-explore', action: 'play'}, info(i)), '*'));
    C.onSurvey = C.onSurvey || ((i) => parent.postMessage(Object.assign({type: 'pf-explore', action: 'survey'}, info(i)), '*'));
  }
  if (C.onSurvey) { const own = xpSurvey; xpSurvey = function (i) { C.onSurvey(i, SCENARIOS[i]) }; xpSurvey.standIn = own }
  window.Explore = {   // a small API for the host page
    start: () => { go('Arcade') },
    stop: () => xpStop(),
    selectCity: i => xpSelectCity(i), selectPlanet: i => xpSelectPlanet(i),
    sunAt: (lat, lon, ms = Date.now()) => xpSunPos(ms, lat, lon),
    places: SCENARIOS, cities: TCITY, standIn: i => { SV.pending = undefined; startLevel.call(null, i) }
  };
  go('Arcade');
})();
