import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTypeScript from 'eslint-config-next/typescript';
import prettierConfig from 'eslint-config-prettier';

export const nextjsConfig = [
  {
    ignores: ['**/.next/**', '**/node_modules/**', '**/dist/**', '**/coverage/**'],
  },
  ...nextCoreWebVitals,
  ...nextTypeScript,
  prettierConfig,
];

export default nextjsConfig;
