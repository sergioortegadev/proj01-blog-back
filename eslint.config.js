// eslint.config.js — ESLint flat config (CV-13c, opcional)
const eslint = require('eslint');
const tsParser = require('@typescript-eslint/parser');

module.exports = [
  {
    files: ['src/**/*.ts', 'test/**/*.ts'],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        sourceType: 'module',
        ecmaVersion: 2022,
      },
    },
    rules: {
      'no-unused-vars': 'off',
    },
  },
];
