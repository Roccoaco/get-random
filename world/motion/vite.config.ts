import {defineConfig} from 'vite';
import motionCanvas from '@motion-canvas/vite-plugin';
import ffmpeg from '@motion-canvas/ffmpeg';

export default defineConfig({
  plugins: [motionCanvas(), ffmpeg()],
  // the scenes read ../data/motion_cards.json, written by tools/worldsmith.py build
  server: {fs: {allow: ['..']}},
});
