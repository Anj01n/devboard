import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      include: ['src/**/*.test.ts'],
      environment: 'node',
      // config.ts refuses to load without an API URL; tests never reach it
      // because fetch is mocked, but the module still has to import cleanly.
      env: { VITE_API_URL: 'http://api.test' },
      // Vitest replaces stylesheets with empty strings; theme.test.ts reads this one.
      css: { include: [/src\/index\.css/] },
    },
  }),
);
