import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['node_modules/**', '.git/**', 'public/vendor/**', 'public/lottie/**', 'public/emoji-effects/**', 'public/uploads/**', 'public/img/**', 'public/fonts/**', 'screenshots/**', 'output/**', 'data/**', '.tmp-*', '**/*.min.js', '**/*.umd.js', 'docs/**', 'android/**'] },
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      globals: { ...globals.node, ...globals.browser },
    },
    rules: {
      ...js.configs.recommended.rules,
      // Dead stores and style-only rules are not runtime bugs; keep syntax/semantic checks strict.
      'no-useless-assignment': 'off',
      'no-useless-escape': 'error',
      'no-dupe-keys': 'error',
      'no-unreachable': 'error',
      'no-redeclare': 'error',
      'no-constant-condition': ['error', { checkLoops: false }],
      'no-prototype-builtins': 'off',
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-console': 'off',
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_' }],
      'preserve-caught-error': 'off',
    },
  },
  {
    files: ['server.js', 'server/**/*.js', 'db.js', 'migrate-pg.js'],
    rules: { 'no-unused-vars': 'off' },
  },
  {
    // Classic browser scripts share globals declared in other <script> files.
    files: ['public/**/*.js'],
    rules: {
      'no-undef': 'off',
      // Legacy classic-script bundle: many names are exported globals or retired
      // helpers kept for compatibility. Deleting them risks behavior changes.
      'no-unused-vars': 'off',
      'no-empty': 'off',
      // Emoji/combining-character regexes are intentional in the picker.
      'no-misleading-character-class': 'off',
    },
  },
  {
    // Test harnesses embed browser code in page.evaluate() strings; ESLint sees
    // those identifiers as undefined. Syntax is still checked, semantic noise off.
    files: ['scripts/**/*.js', 'tools/**/*.js', 'tests/**/*.js'],
    rules: {
      'no-undef': 'off',
      'no-unused-vars': 'off',
      'no-control-regex': 'off',
      'no-regex-spaces': 'off',
      'no-irregular-whitespace': 'off',
    },
  },
  {
    // Intentional control-character sanitization.
    files: ['server/bots.js'],
    rules: { 'no-control-regex': 'off' },
  },
];
