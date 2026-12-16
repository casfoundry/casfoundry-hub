import { getDb } from '../db.js';

/**
 * Zero / Ultra-Low Ongoing Cost Business Archetypes.
 *
 * The core economics insight behind autonomous micro-business fleets:
 * - Avoid per-user server GPU/LLM token burn (kills margins & creates runaway cost risk).
 * - Avoid dedicated per-product databases/VMs (use static edge, client-side WASM/JS, or one shared SQLite/D1).
 * - Avoid paid ad CAC (use Programmatic SEO, Chrome/VSCode/Figma/Shopify marketplaces, or shareable utilities).
 * - Use Merchant-of-Record / zero-fixed-fee checkout (Polar.sh, Lemon Squeezy, Stripe Payment Links = $0/mo fixed).
 * - Run autonomous maintenance on flat-rate CLI agent subscriptions (Claude Code / Codex) = $0 marginal run cost.
 */
export const ZERO_COST_ARCHETYPES = [
  {
    id: 'client-wasm-utility',
    name: 'Client-Side / WASM Micro-Utility',
    ongoingCostRange: '$0/mo',
    grossMargin: '94% - 97%',
    cacModel: 'Organic Google search + viral privacy angle ("files never leave your browser")',
    whyItWorks:
      '100% of heavy compute runs on the user device in JavaScript/WebAssembly. Hosted as static assets on Cloudflare Pages or Vercel Free/Pro flat tier. Zero server compute, zero storage bills, zero LLM COGS.',
    monetizationPattern: 'Freemium browser tool + $12-$29 one-time Pro License (batch mode, presets, no watermark) via Polar/Lemon Squeezy/Stripe.'
  },
  {
    id: 'byok-local-ai',
    name: 'BYOK (Bring Your Own Key) / Local-First AI App',
    ongoingCostRange: '$0/mo',
    grossMargin: '95%+',
    cacModel: 'Developer communities, GitHub, Reddit, X, Product Hunt',
    whyItWorks:
      'Eliminates the #1 recurring cost of AI SaaS (token bills). Users paste their own OpenAI/Anthropic/Gemini key or connect local Ollama. You sell the specialized workflow UI, prompt pipelines, and export formats.',
    monetizationPattern: '$19-$49 lifetime license or $7/mo Pro workspace sync.'
  },
  {
    id: 'pseo-directory-tool',
    name: 'Programmatic SEO Calculator & Niche Directory',
    ongoingCostRange: '$0 - $1/mo (domain only)',
    grossMargin: '92% - 96%',
    cacModel: 'Long-tail programmatic SEO pages generated automatically by Autopilot',
    whyItWorks:
      'Static HTML pages targeting hundreds of high-intent long-tail keywords ("X vs Y calculator", "state/country compliance template", "niche vendor directory"). Cached at CDN edge for $0.',
    monetizationPattern: '$29-$99 featured listings, downloadable CSV/PDF reports, or high-EPC B2B affiliate links.'
  },
  {
    id: 'marketplace-extension',
    name: 'Browser / IDE / App Marketplace Plugin',
    ongoingCostRange: '$0/mo ($5 one-time Chrome Store fee)',
    grossMargin: '95%+',
    cacModel: 'Built-in Marketplace Search (Chrome Web Store, VS Code, Figma, Obsidian, Raycast)',
    whyItWorks:
      'Distribution is built into the store search bar ($0 marketing budget). Logic runs inside the user browser/IDE with zero backend required.',
    monetizationPattern: 'License key unlock ($9-$29 one-time or $4/mo) validated via Lemon Squeezy / Polar license API.'
  },
  {
    id: 'edge-micro-kit',
    name: 'Edge Micro-Kit & Embeddable Widget',
    ongoingCostRange: '$0/mo (Cloudflare Workers 100k req/day free)',
    grossMargin: '90% - 95%',
    cacModel: 'Powered-by badge viral loop on customer websites',
    whyItWorks:
      'Ultra-tiny stateless or SQLite/D1-backed widgets (feedback collector, changelog popup, testimonial wall, status badge, OG image builder). Every free user embeds a "Powered by X" link driving free organic signups.',
    monetizationPattern: '$9/mo or $39 lifetime to remove branding + custom domain.'
  },
  {
    id: 'digital-kit-pack',
    name: 'Automated Digital Kits, Templates & Compliance Packs',
    ongoingCostRange: '$0/mo',
    grossMargin: '95%+',
    cacModel: 'SEO landing pages + GitHub/social demos',
    whyItWorks:
      'Sell high-value structured assets (n8n/Make automation packs, Claude/Codex agent workflows, startup legal/SOC2 checklists, invoice/financial spreadsheets) delivered automatically by Polar/Lemon Squeezy.',
    monetizationPattern: '$19-$79 one-time purchase with zero ongoing compute or support burden.'
  }
];

/**
 * Compute objective 0-100 Low-Ongoing-Cost Viability Score.
 */
export function scoreOpportunity(opp) {
  let score = 50;

  // Fixed monthly overhead (max +20)
  const fixed = Number(opp.fixed_cost_usd_mo ?? 0);
  if (fixed === 0) score += 20;
  else if (fixed <= 2) score += 16;
  else if (fixed <= 10) score += 8;
  else score -= 15;

  // Marginal cost per user (max +20)
  const marginal = Number(opp.marginal_cost_usd ?? 0);
  if (marginal === 0) score += 20;
  else if (marginal <= 0.01) score += 14;
  else if (marginal <= 0.1) score += 5;
  else score -= 20;

  // Zero-CAC organic channel bonus (max +10)
  const cac = String(opp.cac_channel || '').toLowerCase();
  if (cac.includes('seo') || cac.includes('marketplace') || cac.includes('viral') || cac.includes('badge') || cac.includes('organic')) {
    score += 10;
  } else if (cac.includes('ads') || cac.includes('paid')) {
    score -= 12;
  }

  // Fast autonomous agent build bonus
  const hours = Number(opp.build_hours_agent ?? 1);
  if (hours <= 0.5) score += 6;
  else if (hours <= 1.5) score += 3;
  else if (hours > 4) score -= 6;

  // Pricing power vs effort
  const price = Number(opp.price_usd ?? 19);
  if (price >= 15 && price <= 79) score += 4;

  return Math.max(10, Math.min(99, Math.round(score)));
}

export const SEED_OPPORTUNITIES = [
  {
    slug: 'redactdrop',
    name: 'RedactDrop',
    archetype: 'client-wasm-utility',
    category: 'Privacy & Docs',
    tagline: 'Zero-upload browser PDF & screenshot PII redactor for lawyers, HR, and founders',
    problem: 'Teams need to black out SSNs, emails, bank numbers, and client names in PDFs/screenshots before sharing, but cannot upload confidential files to cloud servers.',
    solution: '100% client-side HTML5 Canvas + regex/pattern detector that permanently flattens & redacts text/regions locally in the browser with zero server uploads.',
    monetization: 'Free single-page redaction; $19 one-time Pro License for batch redaction, custom regex presets, and audit stamps',
    price_usd: 19,
    fixed_cost_usd_mo: 0,
    marginal_cost_usd: 0,
    cac_channel: 'Programmatic SEO ("redact PDF without uploading", "blur screenshot PII offline") + Reddit r/privacy',
    build_hours_agent: 0.4,
    spec: {
      toolKind: 'pii-redactor',
      primaryColor: '#0f766e',
      seoKeywords: ['redact text locally', 'offline PII scrubber', 'privacy redaction tool', 'GDPR document sanitizer'],
      proFeatures: ['Batch multi-document scrubbing', 'Custom regex & entity rules', 'Compliance redaction certificate export']
    }
  },
  {
    slug: 'invoicemint',
    name: 'InvoiceMint',
    archetype: 'client-wasm-utility',
    category: 'Freelance & Finance',
    tagline: 'Instant offline-first freelancer invoice, VAT & late-fee calculator with clean PDF export',
    problem: 'Freelancers and contractors hate subscription accounting software just to send 3-10 polished multi-currency invoices per month.',
    solution: 'Client-side invoice studio stored in browser localStorage/IndexedDB with live VAT/GST math, currency formatting, QR payment blocks, and print-perfect PDF generation.',
    monetization: 'Free basic invoices; $24 one-time Pro Unlock for saved client presets, custom branding, recurring templates, and CSV tax export',
    price_usd: 24,
    fixed_cost_usd_mo: 0,
    marginal_cost_usd: 0,
    cac_channel: 'Programmatic SEO (100+ country/profession invoice template pages: "UK contractor VAT invoice generator")',
    build_hours_agent: 0.4,
    spec: {
      toolKind: 'invoice-studio',
      primaryColor: '#1d4ed8',
      seoKeywords: ['free invoice generator no signup', 'contractor VAT invoice builder', 'offline PDF invoice creator'],
      proFeatures: ['Unlimited client & line-item templates', 'Zero watermark & custom logo', 'Annual tax CSV export']
    }
  },
  {
    slug: 'jsoncraft-pro',
    name: 'SchemaForge',
    archetype: 'client-wasm-utility',
    category: 'Developer Utilities',
    tagline: 'Instant JSON/CSV/SQL to TypeScript, Zod, Pydantic & OpenAPI converter in your browser',
    problem: 'Developers paste sensitive production payloads into ad-riddled converter websites daily to generate types, validators, and mock fixtures.',
    solution: 'Zero-network, dark/light instant schema inference engine generating TypeScript interfaces, Zod schemas, JSON Schema, and SQL DDL locally.',
    monetization: 'Free core converter; $15 one-time Pro Pack for OpenAPI 3.1 diffing, batch folder CLI, and custom naming templates',
    price_usd: 15,
    fixed_cost_usd_mo: 0,
    marginal_cost_usd: 0,
    cac_channel: 'Programmatic SEO ("JSON to Zod online", "JSON to Pydantic converter") + Hacker News / dev bookmarks',
    build_hours_agent: 0.35,
    spec: {
      toolKind: 'schema-converter',
      primaryColor: '#4338ca',
      seoKeywords: ['JSON to TypeScript generator', 'JSON to Zod schema', 'offline JSON converter'],
      proFeatures: ['Zod + TypeScript + SQL DDL bundle', 'Mock data generator from schema', 'Diff two API payloads locally']
    }
  },
  {
    slug: 'cronpulse-kit',
    name: 'FeedbackKit Lite',
    archetype: 'edge-micro-kit',
    category: 'SaaS Micro-Widget',
    tagline: 'Drop-in 4KB feedback & bug-report widget with screenshot capture for indie apps',
    problem: 'Indie makers pay $49/mo for bloated feedback boards when they just need a 1-line script tag that forwards bug reports to Slack, Discord, or email.',
    solution: 'Embeddable vanilla JS widget (<4KB) + static dashboard and webhook forwarder running on edge free tier with viral "Powered by FeedbackKit" footer.',
    monetization: 'Free with badge; $29 one-time lifetime license per site to remove badge + Slack/GitHub issue routing',
    price_usd: 29,
    fixed_cost_usd_mo: 0,
    marginal_cost_usd: 0,
    cac_channel: 'Viral "Powered by" widget badge loop + IndieHackers / GitHub',
    build_hours_agent: 0.5,
    spec: {
      toolKind: 'widget-builder',
      primaryColor: '#047857',
      seoKeywords: ['lightweight feedback widget', 'free website bug report button', 'indie SaaS feedback embed'],
      proFeatures: ['Remove Powered-by badge', 'GitHub Issues & Discord webhook sync', 'Custom CSS themes']
    }
  },
  {
    slug: 'promptvault-byok',
    name: 'EvalBench BYOK',
    archetype: 'byok-local-ai',
    category: 'AI Engineering',
    tagline: 'Bring-Your-Own-Key prompt A/B tester and cost/latency benchmarker in the browser',
    problem: 'Engineers building with LLMs want side-by-side prompt regression testing without paying $79/mo SaaS seat fees or sending keys to third-party servers.',
    solution: 'Local-first browser workspace where keys stay in browser memory, runs side-by-side eval tables against OpenAI/Anthropic/Gemini/Ollama directly from client.',
    monetization: '$29 one-time license for unlimited test suites, JSON/CSV eval reports, and assertion rules',
    price_usd: 29,
    fixed_cost_usd_mo: 0,
    marginal_cost_usd: 0,
    cac_channel: 'Organic dev SEO + X/GitHub + "No subscription LLM eval tool"',
    build_hours_agent: 0.6,
    spec: {
      toolKind: 'prompt-bench',
      primaryColor: '#7c3aed',
      seoKeywords: ['BYOK prompt testing tool', 'local LLM eval bench', 'compare GPT Claude Gemini prompts'],
      proFeatures: ['Automated rubric scoring', 'CSV dataset batch runner', 'Token & dollar cost estimator']
    }
  },
  {
    slug: 'unitmargin-calc',
    name: 'SaaSMargin Lab',
    archetype: 'pseo-directory-tool',
    category: 'Founders & Pricing',
    tagline: 'Interactive SaaS, AI token COGS, Stripe fee, and runway pricing simulator',
    problem: 'Founders underprice AI and SaaS products because they miscalculate payment fees, churn, LLM API margins, and CAC payback periods.',
    solution: 'Interactive visual pricing & unit-economics simulator with shareable scenario URLs, tier comparison matrices, and investor-ready exportable summaries.',
    monetization: 'Free calculator; $19 Pro Founder Pack (editable Notion/Excel financial model + SaaS pricing playbook + white-label PDF export)',
    price_usd: 19,
    fixed_cost_usd_mo: 0,
    marginal_cost_usd: 0,
    cac_channel: 'Programmatic SEO ("Stripe fee calculator", "AI SaaS gross margin calculator", "SaaS pricing tier simulator")',
    build_hours_agent: 0.35,
    spec: {
      toolKind: 'margin-simulator',
      primaryColor: '#0369a1',
      seoKeywords: ['AI SaaS margin calculator', 'Stripe fee pricing calculator', 'SaaS unit economics simulator'],
      proFeatures: ['3-year MRR & churn projection export', 'Investor deck PDF summary', 'Pricing tier psychology pack']
    }
  },
  {
    slug: 'ogstudio-fast',
    name: 'OGCard Studio',
    archetype: 'client-wasm-utility',
    category: 'Marketing & Design',
    tagline: 'Zero-login Open Graph & social preview card generator with live X/LinkedIn/Discord preview',
    problem: 'Developers and bloggers waste 20 minutes in Figma every time they launch a post or micro-SaaS just to make a clean 1200x630 Open Graph social card.',
    solution: 'Instant browser Canvas designer with 12 high-converting templates, real-time X/LinkedIn/iMessage card previews, and 1-click PNG/HTML meta-tag export.',
    monetization: 'Free 3 templates; $14 one-time Pro Bundle for 40+ templates, custom brand kits, and bulk CSV card generation',
    price_usd: 14,
    fixed_cost_usd_mo: 0,
    marginal_cost_usd: 0,
    cac_channel: 'Programmatic SEO ("Open Graph image generator", "Twitter card preview tool") + viral watermark on free exports',
    build_hours_agent: 0.4,
    spec: {
      toolKind: 'og-studio',
      primaryColor: '#be123c',
      seoKeywords: ['open graph image generator', 'social share card maker', 'og:image PNG builder'],
      proFeatures: ['40+ conversion-tested templates', 'Bulk CSV blog post card generator', 'Custom fonts & brand kit storage']
    }
  },
  {
    slug: 'policykit-micro',
    name: 'LaunchLegal Kit',
    archetype: 'digital-kit-pack',
    category: 'Compliance & Indie Ops',
    tagline: 'Instant Privacy Policy, Terms, Refund & GDPR Cookie generator tailored for indie SaaS & extensions',
    problem: 'Every new micro-SaaS, Chrome extension, or mobile app needs accurate Privacy Policy, Terms of Service, and DPA pages to pass Stripe and Chrome Web Store review.',
    solution: 'Interactive wizard that generates clean Markdown/HTML legal pages tailored to Stripe/Polar, Vercel/Cloudflare, and zero-tracking analytics in 30 seconds.',
    monetization: 'Free basic privacy policy; $19 one-time Founder Pack (ToS + Refund Policy + Chrome Web Store disclosure + GDPR DPA + lifetime updates)',
    price_usd: 19,
    fixed_cost_usd_mo: 0,
    marginal_cost_usd: 0,
    cac_channel: 'Programmatic SEO ("Chrome extension privacy policy generator", "SaaS terms of service generator")',
    build_hours_agent: 0.35,
    spec: {
      toolKind: 'legal-generator',
      primaryColor: '#334155',
      seoKeywords: ['SaaS privacy policy generator', 'Chrome extension privacy policy', 'indie hacker legal kit'],
      proFeatures: ['Full 5-document launch pack', 'HTML + Markdown + Next.js component output', 'Unlimited project license']
    }
  }
];

export function seedOpportunities(db = getDb()) {
  const insert = db.prepare(`
    INSERT OR IGNORE INTO opportunities (
      slug, name, archetype, category, tagline, problem, solution,
      monetization, price_usd, fixed_cost_usd_mo, marginal_cost_usd,
      cac_channel, build_hours_agent, viability_score, status, spec_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ready', ?)
  `);

  for (const opp of SEED_OPPORTUNITIES) {
    const score = scoreOpportunity(opp);
    insert.run(
      opp.slug,
      opp.name,
      opp.archetype,
      opp.category,
      opp.tagline,
      opp.problem,
      opp.solution,
      opp.monetization,
      opp.price_usd,
      opp.fixed_cost_usd_mo,
      opp.marginal_cost_usd,
      opp.cac_channel,
      opp.build_hours_agent,
      score,
      JSON.stringify(opp.spec || {})
    );
  }
}

export function getAllOpportunities(db = getDb()) {
  return db
    .prepare('SELECT * FROM opportunities ORDER BY viability_score DESC, id ASC')
    .all()
    .map((o) => ({
      ...o,
      spec: safeJsonParse(o.spec_json, {})
    }));
}

function safeJsonParse(str, fallback) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}
