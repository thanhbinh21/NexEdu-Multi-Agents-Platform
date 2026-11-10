import tsParser from '@typescript-eslint/parser';

const backendFiles = [
  'services/*-service/src/**/*.ts',
];

export default [
  {
    ignores: ['services/*-service/src/generated/**', 'services/*-service/dist/**'],
  },
  {
    files: backendFiles,
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
      },
    },
    rules: {
      'no-async-promise-executor': 'error',
      'no-debugger': 'error',
      'no-eval': 'error',
      'no-new-func': 'error',
      'no-unreachable': 'error',
      'no-unsafe-finally': 'error',
    },
  },
];
