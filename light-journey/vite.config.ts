import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const threeRoot = dirname(dirname(createRequire(import.meta.url).resolve('three')));
const threeLicense = readFileSync(join(threeRoot, 'LICENSE'), 'utf8');

export default defineConfig({
  base: './',
  plugins: [
    {
      name: 'light-journey-three-license',
      transformIndexHtml: html => html.replace('</head>', `<!--\n${threeLicense}-->\n</head>`),
    },
    viteSingleFile(),
  ],
  build: { outDir: 'dist/web' },
});
