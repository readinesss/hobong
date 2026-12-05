import { mount } from 'svelte';
import Standalone from './Standalone.svelte';
import { runRiverBench } from './bench/river.ts';

const target = document.getElementById('world');
if (!target) throw new Error('월드 화면이 없어요.');
if (window.self !== window.top) {
  target.textContent = '호봉월드는 다른 페이지 안에서는 열리지 않아요.';
} else if (new URLSearchParams(location.search).get('bench') === 'river') {
  runRiverBench(target);
} else {
  mount(Standalone, { target });
}
