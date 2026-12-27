import { CosmicAudio } from './audio.js';
import { BlackHoleRenderer } from './renderer.js';
import { createInitialState, LabUI } from './ui.js';

function bootstrap() {
  const glCanvas = document.getElementById('gl-canvas');
  const ovCanvas = document.getElementById('ov-canvas');
  const state = createInitialState();
  const audio = new CosmicAudio();
  const renderer = new BlackHoleRenderer(glCanvas, ovCanvas, state, audio);
  new LabUI(state, renderer, audio);
  renderer.start();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
