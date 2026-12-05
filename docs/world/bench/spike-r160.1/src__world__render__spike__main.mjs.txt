import { runRiverBench } from '../../bench/river.ts';
import { createWorldRenderer } from '../../../lib/game/world-webgl.ts';
import { threeRenderer } from './three.mjs';
const mode = new URLSearchParams(location.search).get('engine');
const target = document.getElementById('spike');
if (!target) throw Error('no target');
if (mode === 'three') runRiverBench(target, threeRenderer, 'three-r160.1-webgl1');
else runRiverBench(target, createWorldRenderer, 'custom-webgl');
