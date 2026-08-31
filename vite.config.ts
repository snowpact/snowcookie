import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import path from 'path';

import react from '@vitejs/plugin-react';
import cssnano from 'cssnano';
import postcss from 'postcss';
import { defineConfig } from 'vite';
import dts from 'vite-plugin-dts';

// Plugin to process and minify CSS file
const processStyles = () => ({
  name: 'process-styles',
  async closeBundle() {
    const distDir = path.resolve(__dirname, 'dist');
    if (!existsSync(distDir)) {
      mkdirSync(distDir, { recursive: true });
    }

    const cssPath = path.resolve(__dirname, 'src/styles/index.css');
    const css = readFileSync(cssPath, 'utf-8');

    const result = await postcss([cssnano()]).process(css, { from: cssPath });

    writeFileSync(path.resolve(distDir, 'styles.css'), result.css);
  },
});

export default defineConfig({
  plugins: [
    react(),
    dts({
      insertTypesEntry: true,
      rollupTypes: true,
    }),
    processStyles(),
  ],
  build: {
    lib: {
      entry: path.resolve(__dirname, 'src/index.ts'),
      name: 'SnowCookie',
      formats: ['es', 'cjs'],
      fileName: format => `index.${format === 'es' ? 'js' : 'cjs'}`,
    },
    rollupOptions: {
      external: ['react', 'react-dom', 'react/jsx-runtime'],
      output: {
        globals: {
          react: 'React',
          'react-dom': 'ReactDOM',
        },
      },
    },
    sourcemap: true,
  },
});
