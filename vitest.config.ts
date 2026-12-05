import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'

// Tests run inside workerd (the Workers runtime) with a local D1 per test
// file, built from the real migrations. Outbound requests (Turnstile, Have
// I Been Pwned) are faked in the tests; emails are only logged (DEV mode).
export default defineConfig(async () => {
  const migrations = await readD1Migrations('worker/db/migrations')
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: './wrangler.jsonc' },
        miniflare: {
          bindings: {
            TEST_MIGRATIONS: migrations,
            // Fixed values, so tests never depend on a .dev.vars file (CI has none).
            BETTER_AUTH_URL: 'https://auth-lab.test',
            BETTER_AUTH_SECRET: 'test-secret-that-is-long-enough-for-better-auth',
            RESEND_API_KEY: 'test',
            TURNSTILE_SECRET_KEY: 'test',
            GITHUB_CLIENT_SECRET: 'test',
            GOOGLE_CLIENT_SECRET: 'test',
          },
        },
      }),
    ],
    test: {
      include: ['worker/**/*.test.ts', 'shared/**/*.test.ts'],
      setupFiles: ['./worker/test/setup.ts'],
    },
  }
})
