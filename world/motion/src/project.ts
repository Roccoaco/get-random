import {makeProject} from '@motion-canvas/core';

import languageWipe from './scenes/languageWipe?scene';
import themeIntro from './scenes/themeIntro?scene';
import vocabCards from './scenes/vocabCards?scene';

// Change the variables in the editor (or render several times) to make one clip per zone / theme / language.
export default makeProject({
  scenes: [languageWipe, themeIntro, vocabCards],
  variables: {lang: 'it', zone: 'market', theme: 8},
});
