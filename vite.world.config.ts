import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { compactShaders } from './scripts/shader-compact.ts';

export default defineConfig({
  base: './',
  plugins: [compactShaders(), svelte(), viteSingleFile({ removeViteModuleLoader: true })],
  build: {
    outDir: 'dist-world',
    emptyOutDir: true,
    target: ['chrome88', 'edge88', 'firefox78', 'safari15'],
    rollupOptions: { input: 'world.html' },
  },
});
