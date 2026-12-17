---
trigger: always_on
---

# CAS Foundry Staging-First Deployment Workflow

For all live CAS Foundry Cloudflare Workers repositories (`casfoundry/snapmate`, `casfoundry/casfoundry-site`, `casfoundry/casfoundry-hub`, and any future live ventures):

1. **Always deploy to `staging` first:**
   - Commit and push changes to the `staging` branch (never directly to `main`) unless the user explicitly asks to push straight to production (`main`).
   - Pushing to `staging` automatically builds a Cloudflare Workers Preview URL (`*.workers.dev` with `X-Robots-Tag: noindex, nofollow`).
2. **Wait for user approval before promoting to production:**
   - After pushing to `staging`, tell the user the changes are live on `staging` for testing and ask before merging `staging` → `main`.
   - Only fast-forward / merge `staging` into `main` and push `main` after the user confirms.
3. **Keep staging branches up to date:**
   - Whenever promoting `staging` → `main` (or if `main` was updated directly), keep `staging` aligned with `main`.
   - Every new live Cloudflare Worker venture must include `"preview_urls": true` in `wrangler.jsonc` and return `X-Robots-Tag: noindex, nofollow` on `.workers.dev` / `staging.*` hostnames.
