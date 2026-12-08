import { defineConfig } from 'tsup';

export default defineConfig([
  {
    entry: { index: 'src/index.ts', element: 'src/element.ts', react: 'src/react.ts' },
    format: ['esm', 'cjs'],
    dts: true,
    sourcemap: true,
    clean: true,
    target: 'es2020',
    external: ['react', 'tesseract.js', 'mrz'],
  },
  {
    // <script src=".../mrz-scanner.global.js"> → window.MrzScannerWeb
    entry: { 'mrz-scanner': 'src/global.ts' },
    format: ['iife'],
    globalName: 'MrzScannerWeb',
    minify: true,
    sourcemap: true,
    target: 'es2020',
    platform: 'browser',
    noExternal: [/.*/],
  },
]);
