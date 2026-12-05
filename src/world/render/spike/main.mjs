import { runRiverBench } from '../../bench/river.ts';
import { createWorldRenderer } from '../../../lib/game/world-webgl.ts';
const mode = new URLSearchParams(location.search).get('engine');
const target = document.getElementById('spike');
if (!target) throw Error('no target');
if (mode === 'half') runRiverBench(target, createWorldRenderer, 'half', 0.5);
else if (mode === 'enhanced') runRiverBench(target, canvas => createWorldRenderer(canvas, true), 'enhanced');
else runRiverBench(target, createWorldRenderer, 'base');
