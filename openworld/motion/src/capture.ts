// Renders the Motion Canvas project frame by frame with its own Player and Stage, and cuts the frames
// into one sprite sheet per scene for the Three.js world to use as animated textures. Driven by render.mjs.
import {Player, Stage, Vector2} from '@motion-canvas/core';
import project from './project?project';

const SIZE = 192, FPS = 12, COLS = 6, FULL = 384;

(window as any).renderSheets = async () => {
  const player = new Player(project as any, {fps: FPS, size: new Vector2(FULL, FULL), resolutionScale: SIZE / FULL, range: [0, Infinity], audioOffset: 0});
  const stage = new Stage();
  stage.configure({size: new Vector2(FULL, FULL), resolutionScale: SIZE / FULL, background: null} as any);
  let resolveFrame: () => void = () => {};
  player.onRender.subscribe(async () => { await stage.render(player.playback.currentScene, player.playback.previousScene); resolveFrame() });
  await new Promise<void>(r => { const off = player.onDurationChanged.subscribe(d => { if (d > 0) { off(); r() } }) });
  const scenes = (project as any).scenes.map((s: any) => s.name);
  const per = FPS * 3, out: Record<string, string> = {};
  for (let si = 0; si < scenes.length; si++) {
    const c = document.createElement('canvas'); c.width = COLS * SIZE; c.height = Math.ceil(per / COLS) * SIZE; const ctx = c.getContext('2d')!;
    for (let f = 0; f < per; f++) {
      const done = new Promise<void>(r => (resolveFrame = r));
      player.requestSeek(si * per + f); await done;
      ctx.drawImage(stage.finalBuffer, (f % COLS) * SIZE, Math.floor(f / COLS) * SIZE, SIZE, SIZE);
    }
    const name = scenes[si];
    out[name] = c.toDataURL(name === 'brush' ? 'image/png' : 'image/jpeg', .86);
  }
  return out;
};
(window as any).sceneNames = true;
