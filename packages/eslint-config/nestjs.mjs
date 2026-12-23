import tseslint from 'typescript-eslint';
import { baseConfig } from './base.mjs';

export const nestjsConfig = tseslint.config(...baseConfig, {
  rules: {
    // NestJS DI relies on runtime class imports for decorator metadata.
    '@typescript-eslint/consistent-type-imports': 'off',
  },
});

export default nestjsConfig;
