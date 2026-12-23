import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.spec.ts', 'test/**/*.spec.ts'],
    globals: false,
    env: {
      NODE_ENV: 'test',
      JWT_ACCESS_SECRET: 'test-only-jwt-secret-key-minimum-32-characters-long',
      PAYBRIDGE_WEBHOOK_SECRET: 'test_paybridge_webhook_secret_key_for_hmac_verification_only',
      COOKIE_SECURE: 'false',
    },
  },
});
