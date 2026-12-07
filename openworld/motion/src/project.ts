// The editor project (npx vite): open it to preview and tweak the scenes interactively.
import {makeProject} from '@motion-canvas/core';
import kandinsky from './scenes/kandinsky?scene';
import mondrian from './scenes/mondrian?scene';
import vangogh from './scenes/vangogh?scene';
import monet from './scenes/monet?scene';
import miro from './scenes/miro?scene';
import matisse from './scenes/matisse?scene';
import brush from './scenes/brush?scene';
export default makeProject({scenes: [kandinsky, mondrian, vangogh, monet, miro, matisse, brush]});
