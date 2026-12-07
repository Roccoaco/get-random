import {defineConfig} from 'vite';
import mcPlugin from '@motion-canvas/vite-plugin';
const motionCanvas = (mcPlugin as any).default ?? mcPlugin;
export default defineConfig({plugins: [motionCanvas({project: './src/project.ts'})]});
