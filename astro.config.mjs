// @ts-check
import { defineConfig, envField } from "astro/config";

import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import cloudflare from "@astrojs/cloudflare";

// https://astro.build/config
export default defineConfig({
  output: "server",
  integrations: [react(), sitemap()],
  vite: {
    plugins: [tailwindcss()],
  },
  adapter: cloudflare(),
  env: {
    schema: {
      SUPABASE_URL: envField.string({ context: "server", access: "secret", optional: true }),
      SUPABASE_KEY: envField.string({ context: "server", access: "secret", optional: true }),
      SUPABASE_SERVICE_ROLE_KEY: envField.string({ context: "server", access: "secret", optional: true }),
      OPENROUTER_API_KEY: envField.string({ context: "server", access: "secret", optional: true }),
      OPENROUTER_MODEL: envField.string({ context: "server", access: "secret", optional: true }),
      RESEND_API_KEY: envField.string({ context: "server", access: "secret", optional: true }),
      RESEND_FROM_EMAIL: envField.string({ context: "server", access: "secret", optional: true }),
      // Runtime (not inlined at build) so each deployment sets its own origin via `wrangler secret put`.
      PUBLIC_APP_ORIGIN: envField.string({ context: "server", access: "secret", optional: true }),
      // Self-service sign-up is off unless explicitly enabled (pre-launch: accounts are provisioned by an admin).
      SIGNUP_ENABLED: envField.boolean({ context: "server", access: "public", default: false }),
      // Read by the Worker entry (sentry.server.config.ts); Sentry stays off when unset.
      SENTRY_DSN: envField.string({ context: "server", access: "secret", optional: true }),
    },
  },
});
