import js from '@eslint/js';

const nodeGlobals = {
  console: 'readonly',
  process: 'readonly',
  URL: 'readonly',
};

export default [
  {
    ignores: ['node_modules/', '**/.venv/', '**/coverage/', 'ui/dist/', 'ui/preview-dist/', 'ui/diagnostic-dist/', '.probe-app/', '.probe-out/', 'playwright-report/', 'test-results/', 'infra/cdk.out/', '.deps/'],
  },
  js.configs.recommended,
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: nodeGlobals,
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      eqeqeq: ['error', 'always'],
    },
  },
  {
    // SPECTER-SPIKE-ONLY dev tools: Node scripts that drive a Playwright page and inline browser-context
    // callbacks (page.evaluate) in the same file, so both runtimes' globals are needed here only.
    files: ['ui/spike/painted/bake.mjs', 'ui/spike/painted/capture.mjs', 'ui/spike/painted/capture-full.mjs'],
    languageOptions: {
      globals: { ...nodeGlobals, Buffer: 'readonly', atob: 'readonly', btoa: 'readonly', window: 'readonly', document: 'readonly', Image: 'readonly', ImageData: 'readonly', performance: 'readonly', setTimeout: 'readonly', requestAnimationFrame: 'readonly' },
    },
  },
];
