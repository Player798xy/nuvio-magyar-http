// ESLint flat config: recommended rules for the Node.js server code and the browser configurator.
const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
  {
    ignores: ['node_modules/**', 'public/**/*.min.js']
  },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'commonjs',
      globals: { ...globals.node }
    },
    rules: {
      // `catch (e) {}` without using `e` is a deliberate pattern for best-effort calls
      // Parameters kept for a stable call signature are prefixed with "_"
      'no-unused-vars': ['error', { args: 'after-used', argsIgnorePattern: '^_', caughtErrors: 'none', ignoreRestSiblings: true }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      'prefer-const': 'error',
      'no-var': 'error',
      eqeqeq: ['error', 'smart']
    }
  },
  {
    // Server code logs through src/utils/logger.js (LOG_LEVEL), never console.* directly
    files: ['server.js', 'src/**/*.js'],
    ignores: ['src/utils/logger.js'],
    rules: { 'no-console': 'error' }
  },
  {
    files: ['public/**/*.js'],
    languageOptions: {
      sourceType: 'script',
      globals: { ...globals.browser }
    },
    rules: {
      // Top-level functions are called from the page's on* attributes, which ESLint cannot see
      'no-unused-vars': ['error', { vars: 'local', args: 'after-used', caughtErrors: 'none' }]
    }
  }
];
