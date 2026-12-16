# CAS Foundry — Autonomous Zero-Ongoing-Cost Business Studio (`casfoundry.com`)

An autonomous business creation & fleet orchestration platform inspired by **Orchestero Hub**, engineered to build, launch, monitor, market, self-heal, and monetize micro-businesses with **near-$0 ongoing operating cost** and **zero daily human intervention**.

## Why Most "AI Business Bots" Lose Money (And How VentureOS Solves It)

| Failure Mode | Typical AI SaaS Bot | VentureOS Architecture |
|---|---|---|
| **Server / GPU Burn** | Dedicated VPS + managed Postgres per app ($30–$100/mo each) | **100% Client-Side / WASM / Static Edge** ($0/mo on Vercel/Cloudflare Pages) |
| **Per-User LLM COGS** | Pays OpenAI/Anthropic tokens for every user click | **Client-side compute or BYOK (Bring Your Own Key)** ($0 marginal cost/user) |
| **Agent Maintenance Bills** | Metered LLM APIs running 24/7 loops ($50–$300/mo) | **Flat-rate CLI runners (`claude`, `codex`) + deterministic local engine** ($0/run) |
| **Customer Acquisition** | Paid ads (high CAC, negative ROI) | **Programmatic SEO pages + Marketplace search + Viral widget badges** ($0 CAC) |
| **Payment Overhead** | Complex billing SaaS subscriptions | **Polar.sh / Lemon Squeezy / Stripe Payment Links** ($0/mo fixed; % only on real sales) |

## 6 Built-In Zero-Ongoing-Cost Business Archetypes

1. **Client-Side / WASM Micro-Utilities** (`$0/mo` — 95%+ margin): Browser-only PDF/PII redactors, invoice generators, JSON→TypeScript/Zod converters, Open Graph card builders. Privacy ("files never leave your device") is both a selling point and eliminates backend bills.
2. **BYOK / Local-First AI Tools** (`$0/mo`): Users plug in their own OpenAI/Anthropic/Gemini API key or local Ollama; you sell the workflow UI, eval suite, or templates for $19–$49 one-time.
3. **Programmatic SEO Calculators & Directories** (`$0–$1/mo`): Static edge pages targeting hundreds of long-tail keywords, monetized via one-time Pro packs, featured listings, or B2B affiliates.
4. **Browser / IDE / App Marketplace Plugins** (`$0/mo`): Chrome Web Store, VS Code, Obsidian, Figma, Raycast — built-in store discovery gives $0 CAC.
5. **Edge Micro-Kits & Embeddable Widgets** (`$0/mo` Cloudflare Workers 100k req/day free tier): Tiny feedback/changelog/status widgets with a viral "Powered by X" badge loop.
6. **Automated Digital Kits & Compliance Packs** (`$0/mo`): Legal/privacy generators, agent workflow packs, financial calculators delivered automatically via Merchant-of-Record.

## Quick Start

```bash
cd venture-os
npm install
npm run build:web
npm start
```

Open **http://127.0.0.1:4310** to access the **VentureOS Hub** dashboard.

## Going From Local Preview to Real Money (One-Time Setup)

VentureOS runs completely locally at `$0` out of the box. To accept real money and deploy globally with zero human intervention afterward:

1. **Copy `.env.example` to `.env`**
2. **Payments ($0/mo fixed fee)**:
   - Create a free account at **Polar.sh** or **Lemon Squeezy** (Merchant of Record — handles global VAT/sales tax automatically) or **Stripe Payment Links**.
   - Point your processor webhook to `https://<your-hub>/api/webhooks/polar` (or `/stripe` or `/lemonsqueezy`).
   - Paste each venture's checkout URL in the Venture Inspector (or set `DEFAULT_CHECKOUT_URL`).
3. **Zero-Cost Edge Hosting**:
   - Run `vercel login` (or set `VERCEL_TOKEN` in `.env`) and toggle **Auto-Deploy** in Autopilot settings. Every newly spawned business deploys automatically via `vercel --prod --yes`.
4. **Autonomous Coding Agents ($0/run)**:
   - VentureOS auto-detects locally installed `claude` (Claude Code CLI) and `codex` (OpenAI Codex CLI) so bugfixes, features, and new ventures run on your existing flat-rate subscription.
   - Hard monthly spend guardrails (`FLEET_MONTHLY_BUDGET_USD`, `DEFAULT_VENTURE_BUDGET_USD`) ensure metered APIs can never run away.

## Architecture

- `server/index.js` — Express API, live `/preview/:slug/` host, telemetry beacon receiver, payment webhooks
- `server/db.js` — Built-in `node:sqlite` (zero external database cost)
- `server/core/playbooks.js` — 6 zero-cost archetypes + objective Viability Scorer + 8 vetted ready-to-launch ventures
- `server/core/ventureFactory.js` — End-to-end autonomous venture spawner & auto-incubator
- `server/core/buildQueue.js` — `buildq` concurrency-capped job queue (`scaffold`, `deploy`, `bugfix`, `seo_marketing`, `adhoc`)
- `server/core/agentRunner.js` — Pluggable runner (`claude-cli`, `codex-cli`, `local-builder`, `gemini-api`, `anthropic-api`, `openai-api`)
- `server/core/autopilot.js` — Autonomous background daemon (uptime checks, self-healing bugfix loop, pSEO expansion, revenue sync, budget watchdog)
- `server/core/policyEngine.js` — Zero-human-input autonomy rules & hard budget kill-switches
- `web/` — React + Vite + Tailwind CSS Control Plane UI
