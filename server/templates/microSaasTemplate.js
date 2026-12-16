import fs from 'node:fs';
import path from 'node:path';

/**
 * Generates a real, working, deployable zero-ongoing-cost micro-business application.
 * Every venture runs 100% client-side / edge-static ($0 server compute, $0 LLM COGS)
 * and ships with:
 *  - Interactive core utility tailored to its business model
 *  - Pricing & Pro Checkout modal wired to Stripe / Polar / Lemon Squeezy
 *  - Live VentureOS telemetry, error reporting, and feedback widget
 *  - Programmatic SEO pages, sitemap.xml, robots.txt, and vercel.json
 *  - Zero-CAC distribution & launch marketing kit
 */
export function scaffoldMicroSaas({ venture, opportunity, targetDir, controlPlaneUrl }) {
  fs.mkdirSync(targetDir, { recursive: true });
  fs.mkdirSync(path.join(targetDir, 'p'), { recursive: true });
  fs.mkdirSync(path.join(targetDir, 'marketing'), { recursive: true });

  const spec = opportunity?.spec || {};
  const toolKind = spec.toolKind || inferToolKind(venture.slug, venture.category);
  const primaryColor = spec.primaryColor || '#0f766e';
  const proFeatures = spec.proFeatures || [
    'Unlimited batch runs & exports',
    'Saved custom presets & templates',
    'Commercial license + priority updates'
  ];
  const seoKeywords = spec.seoKeywords || [
    `${venture.name} online tool`,
    `offline ${venture.category.toLowerCase()} utility`,
    `free ${venture.slug} generator`
  ];
  const checkoutUrl = venture.checkout_url || process.env.DEFAULT_CHECKOUT_URL || '#pro-checkout';

  const manifest = {
    name: venture.name,
    slug: venture.slug,
    tagline: venture.tagline,
    archetype: venture.archetype,
    category: venture.category,
    toolKind,
    priceUsd: venture.price_usd,
    fixedCostUsdMo: 0,
    marginalCostPerUser: 0,
    checkoutUrl,
    generatedAt: new Date().toISOString(),
    managedBy: 'CAS Foundry Autopilot'
  };

  fs.writeFileSync(path.join(targetDir, 'venture.manifest.json'), JSON.stringify(manifest, null, 2));

  fs.writeFileSync(
    path.join(targetDir, 'health.json'),
    JSON.stringify({ status: 'ok', product: venture.slug, version: '1.0.0', timestamp: new Date().toISOString() }, null, 2)
  );

  fs.writeFileSync(
    path.join(targetDir, 'vercel.json'),
    JSON.stringify(
      {
        cleanUrls: true,
        headers: [
          {
            source: '/(.*)',
            headers: [
              { key: 'Cache-Control', value: 'public, max-age=300, s-maxage=86400' },
              { key: 'X-Powered-By', value: 'VentureOS-ZeroCost-Edge' }
            ]
          }
        ]
      },
      null,
      2
    )
  );

  fs.writeFileSync(
    path.join(targetDir, 'robots.txt'),
    `User-agent: *\nAllow: /\nSitemap: /sitemap.xml\n`
  );

  const seoSlugs = seoKeywords.map((kw) => ({
    keyword: kw,
    file: kw.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.html'
  }));

  const sitemapUrls = [
    `<url><loc>./index.html</loc><priority>1.0</priority></url>`,
    ...seoSlugs.map((s) => `<url><loc>./p/${s.file}</loc><priority>0.8</priority></url>`)
  ].join('\n  ');

  fs.writeFileSync(
    path.join(targetDir, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  ${sitemapUrls}\n</urlset>\n`
  );

  // Telemetry & zero-touch error capture script
  fs.writeFileSync(
    path.join(targetDir, 'telemetry.js'),
    generateTelemetryScript(venture.slug, controlPlaneUrl)
  );

  // Stylesheet
  fs.writeFileSync(
    path.join(targetDir, 'styles.css'),
    generateStyles(primaryColor)
  );

  // Interactive Application Logic
  fs.writeFileSync(
    path.join(targetDir, 'app.js'),
    generateAppJs({ venture, toolKind, checkoutUrl })
  );

  // Main Index HTML
  fs.writeFileSync(
    path.join(targetDir, 'index.html'),
    generateIndexHtml({ venture, toolKind, proFeatures, seoSlugs, checkoutUrl })
  );

  // Generate Programmatic SEO long-tail landing pages ($0 CAC organic funnel)
  for (const s of seoSlugs) {
    fs.writeFileSync(
      path.join(targetDir, 'p', s.file),
      generateSeoPage({ venture, keyword: s.keyword, proFeatures })
    );
  }

  // Generate Zero-CAC Marketing Launch Pack
  const marketingFiles = generateMarketingPack({ venture, opportunity, seoKeywords });
  for (const [filename, content] of Object.entries(marketingFiles)) {
    fs.writeFileSync(path.join(targetDir, 'marketing', filename), content);
  }

  return {
    filesCreated: 9 + seoSlugs.length + Object.keys(marketingFiles).length,
    seoPages: seoSlugs.length,
    marketingAssets: Object.keys(marketingFiles)
  };
}

function inferToolKind(slug = '', category = '') {
  const s = `${slug} ${category}`.toLowerCase();
  if (s.includes('redact') || s.includes('privacy')) return 'pii-redactor';
  if (s.includes('invoice') || s.includes('finance')) return 'invoice-studio';
  if (s.includes('schema') || s.includes('json') || s.includes('dev')) return 'schema-converter';
  if (s.includes('margin') || s.includes('pricing') || s.includes('calc')) return 'margin-simulator';
  if (s.includes('og') || s.includes('card') || s.includes('design')) return 'og-studio';
  if (s.includes('legal') || s.includes('policy') || s.includes('compliance')) return 'legal-generator';
  return 'schema-converter';
}

function generateTelemetryScript(slug, controlPlaneUrl) {
  return `(function () {
  var ENDPOINT = location.pathname.indexOf('/preview/') === 0
    ? (location.origin + ${JSON.stringify(`/api/telemetry/${slug}`)})
    : ${JSON.stringify(`${controlPlaneUrl}/api/telemetry/${slug}`)};
  function send(type, payload) {
    try {
      var body = JSON.stringify({ type: type, url: location.href, payload: payload || {}, ts: Date.now() });
      if (navigator.sendBeacon) {
        navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'application/json' }));
      } else {
        fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: true }).catch(function(){});
      }
    } catch (_) {}
  }
  window.__ventureTrack = send;
  send('pageview', { referrer: document.referrer || 'direct' });
  window.addEventListener('error', function (e) {
    send('error', { message: e.message || 'Unhandled error', stack: (e.error && e.error.stack) || (e.filename + ':' + e.lineno) });
  });
  window.addEventListener('unhandledrejection', function (e) {
    send('error', { message: String(e.reason || 'Unhandled promise rejection'), stack: '' });
  });
})();\n`;
}

function generateStyles(primaryColor) {
  return `:root {
  --brand: ${primaryColor};
  --bg: #f8fafc;
  --surface: #ffffff;
  --border: #e2e8f0;
  --text: #0f172a;
  --muted: #64748b;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: var(--bg);
  color: var(--text);
  line-height: 1.5;
}
.container { max-width: 1080px; margin: 0 auto; padding: 24px 20px 64px; }
header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 14px 20px; background: var(--surface); border-bottom: 1px solid var(--border);
  position: sticky; top: 0; z-index: 10;
}
.brand { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 16px; color: var(--text); text-decoration: none; }
.brand-dot { width: 10px; height: 10px; border-radius: 99px; background: var(--brand); }
.pill { font-size: 12px; padding: 3px 10px; border-radius: 99px; background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; font-weight: 600; }
.hero { text-align: center; padding: 36px 0 28px; }
.hero h1 { font-size: 36px; line-height: 1.15; margin: 12px 0 10px; letter-spacing: -0.02em; }
.hero p { font-size: 16px; color: var(--muted); max-width: 660px; margin: 0 auto; }
.card {
  background: var(--surface); border: 1px solid var(--border); border-radius: 14px;
  padding: 20px; box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
}
.grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 18px; }
.grid-3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; }
textarea, input, select {
  width: 100%; border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px;
  font-family: inherit; font-size: 14px; background: #fff; color: var(--text);
}
textarea { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; min-height: 210px; resize: vertical; }
label { display: block; font-size: 12px; font-weight: 600; color: var(--muted); margin-bottom: 6px; text-transform: uppercase; letter-spacing: 0.04em; }
.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  padding: 10px 16px; border-radius: 8px; border: 1px solid transparent;
  font-size: 14px; font-weight: 600; cursor: pointer; text-decoration: none;
}
.btn-primary { background: var(--brand); color: #fff; }
.btn-primary:hover { filter: brightness(1.08); }
.btn-outline { background: #fff; color: var(--text); border-color: var(--border); }
.btn-outline:hover { background: #f1f5f9; }
.stat { padding: 14px; border-radius: 10px; background: #f8fafc; border: 1px solid var(--border); }
.stat .k { font-size: 12px; color: var(--muted); }
.stat .v { font-size: 22px; font-weight: 700; margin-top: 2px; }
.pricing-banner {
  margin-top: 28px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
  gap: 16px; background: linear-gradient(135deg, #0f172a, #1e293b); color: #fff;
  padding: 24px; border-radius: 14px;
}
.pricing-banner ul { margin: 8px 0 0; padding-left: 18px; color: #cbd5e1; font-size: 14px; }
.footer { margin-top: 40px; padding-top: 20px; border-top: 1px solid var(--border); display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; font-size: 13px; color: var(--muted); }
.feedback-box { margin-top: 24px; display: flex; gap: 10px; }
canvas { max-width: 100%; border-radius: 10px; border: 1px solid var(--border); }
`;
}

function generateIndexHtml({ venture, toolKind, proFeatures, seoSlugs, checkoutUrl }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(venture.name)} — ${escapeHtml(venture.tagline)}</title>
  <meta name="description" content="${escapeHtml(venture.tagline)}" />
  <meta property="og:title" content="${escapeHtml(venture.name)}" />
  <meta property="og:description" content="${escapeHtml(venture.tagline)}" />
  <link rel="stylesheet" href="./styles.css" />
  <script src="./telemetry.js" defer></script>
</head>
<body>
  <header>
    <a href="./index.html" class="brand"><span class="brand-dot"></span> ${escapeHtml(venture.name)}</a>
    <div style="display:flex;align-items:center;gap:10px;">
      <span class="pill">100% Local · Zero Upload</span>
      <a href="#pro" class="btn btn-primary" onclick="window.__ventureTrack && window.__ventureTrack('checkout_click', {source:'header'})">Unlock Pro — $${venture.price_usd}</a>
    </div>
  </header>

  <main class="container">
    <section class="hero">
      <span class="pill">${escapeHtml(venture.category)} · Runs 100% in your browser</span>
      <h1>${escapeHtml(venture.tagline)}</h1>
      <p>${escapeHtml(venture.description || venture.tagline)}</p>
    </section>

    <section class="card" id="app-workspace" data-tool="${escapeHtml(toolKind)}">
      <div id="workspace-root">Loading interactive workspace...</div>
    </section>

    <section class="pricing-banner" id="pro">
      <div>
        <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:#94a3b8;font-weight:700;">One-Time License · No Subscription</div>
        <h2 style="margin:6px 0 4px;font-size:24px;">${escapeHtml(venture.name)} Pro — $${venture.price_usd} once</h2>
        <ul>
          ${proFeatures.map((f) => `<li>${escapeHtml(f)}</li>`).join('\n          ')}
        </ul>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;min-width:210px;">
        <a id="pro-buy-btn" href="${escapeHtml(checkoutUrl)}" target="_blank" rel="noopener" class="btn btn-primary" style="background:#10b981;color:#022c22;font-size:15px;">Buy Lifetime Access ($${venture.price_usd})</a>
        <span style="font-size:12px;color:#94a3b8;text-align:center;">Instant license key · 14-day refund</span>
      </div>
    </section>

    <section class="card" style="margin-top:20px;">
      <label for="feedback-input">Quick feedback or feature request (read by Autopilot)</label>
      <div class="feedback-box">
        <input id="feedback-input" placeholder="Tell us what would make ${escapeHtml(venture.name)} worth paying for..." />
        <button class="btn btn-outline" id="feedback-submit">Send</button>
      </div>
      <div id="feedback-status" style="font-size:12px;color:#059669;margin-top:6px;"></div>
    </section>

    <footer class="footer">
      <div>© ${new Date().getFullYear()} ${escapeHtml(venture.name)} · Zero-server privacy architecture</div>
      <div style="display:flex;gap:12px;flex-wrap:wrap;">
        ${seoSlugs.map((s) => `<a href="./p/${s.file}" style="color:inherit;">${escapeHtml(s.keyword)}</a>`).join('\n        ')}
      </div>
    </footer>
  </main>

  <script src="./app.js"></script>
</body>
</html>
`;
}

function generateAppJs({ venture, toolKind, checkoutUrl }) {
  return `(function () {
  const root = document.getElementById('workspace-root');
  const toolKind = ${JSON.stringify(toolKind)};
  const productSlug = ${JSON.stringify(venture.slug)};

  const fbBtn = document.getElementById('feedback-submit');
  const fbInput = document.getElementById('feedback-input');
  const fbStatus = document.getElementById('feedback-status');
  if (fbBtn && fbInput) {
    fbBtn.addEventListener('click', () => {
      const msg = fbInput.value.trim();
      if (!msg) return;
      if (window.__ventureTrack) window.__ventureTrack('feedback', { message: msg, rating: 5 });
      fbInput.value = '';
      fbStatus.textContent = 'Sent directly to product Autopilot. Thank you!';
    });
  }

  const buyBtn = document.getElementById('pro-buy-btn');
  if (buyBtn) {
    buyBtn.addEventListener('click', (e) => {
      if (window.__ventureTrack) window.__ventureTrack('checkout_click', { price: ${Number(venture.price_usd || 19)} });
      if (${JSON.stringify(checkoutUrl)} === '#pro-checkout') {
        e.preventDefault();
        alert('Connect a Polar.sh, Lemon Squeezy, or Stripe Payment Link in VentureOS to accept live payments for ' + ${JSON.stringify(venture.name)} + '.');
      }
    });
  }

  if (toolKind === 'pii-redactor') {
    root.innerHTML = \`
      <div class="grid-2">
        <div>
          <label>Paste confidential text, logs, or contract excerpt</label>
          <textarea id="pii-in">Client: Jordan Blake
Email: jordan.blake@acme-corp.com
Phone: (415) 555-0192
SSN: 123-45-6789
Card: 4532-1190-8821-4402
API Key: sk-live-98a7bc65de43fg21hi09</textarea>
          <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
            <button class="btn btn-primary" id="pii-run">Scrub PII Locally</button>
            <button class="btn btn-outline" id="pii-copy">Copy Redacted</button>
          </div>
        </div>
        <div>
          <label>Sanitized Output (0 bytes sent over network)</label>
          <textarea id="pii-out" readonly></textarea>
          <div id="pii-stats" style="margin-top:10px;font-size:13px;color:#0f766e;font-weight:600;"></div>
        </div>
      </div>\`;
    const run = () => {
      const input = document.getElementById('pii-in').value;
      const rules = [
        { name: 'Email', re: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}/gi, tag: '[REDACTED_EMAIL]' },
        { name: 'SSN', re: /\\b\\d{3}-\\d{2}-\\d{4}\\b/g, tag: '[REDACTED_SSN]' },
        { name: 'Card', re: /\\b(?:\\d{4}[- ]?){3}\\d{4}\\b/g, tag: '[REDACTED_CARD]' },
        { name: 'Phone', re: /(?:\\+?1[-.\\s]?)?\\(?\\d{3}\\)?[-.\\s]?\\d{3}[-.\\s]?\\d{4}/g, tag: '[REDACTED_PHONE]' },
        { name: 'SecretKey', re: /\\b(?:sk|pk|ghp|xoxb)-[a-zA-Z0-9_-]{12,}\\b/g, tag: '[REDACTED_KEY]' }
      ];
      let out = input;
      let hits = 0;
      const breakdown = [];
      for (const r of rules) {
        const matches = out.match(r.re);
        if (matches && matches.length) {
          hits += matches.length;
          breakdown.push(r.name + ': ' + matches.length);
          out = out.replace(r.re, r.tag);
        }
      }
      document.getElementById('pii-out').value = out;
      document.getElementById('pii-stats').textContent = hits
        ? 'Redacted ' + hits + ' sensitive items locally (' + breakdown.join(', ') + ')'
        : 'No PII patterns detected.';
    };
    document.getElementById('pii-run').onclick = run;
    document.getElementById('pii-copy').onclick = () => navigator.clipboard.writeText(document.getElementById('pii-out').value);
    run();
    return;
  }

  if (toolKind === 'invoice-studio') {
    root.innerHTML = \`
      <div class="grid-2">
        <div>
          <label>Your Business / Freelancer Name</label>
          <input id="inv-from" value="Studio North LLC" />
          <label style="margin-top:10px;">Bill To (Client)</label>
          <input id="inv-to" value="Acme Product Inc." />
          <div class="grid-2" style="margin-top:10px;">
            <div><label>Invoice #</label><input id="inv-num" value="INV-2026-042" /></div>
            <div><label>Tax / VAT %</label><input id="inv-tax" type="number" value="10" /></div>
          </div>
          <label style="margin-top:10px;">Line Items (Description | Qty | Unit Price)</label>
          <textarea id="inv-items" style="min-height:110px;">Product Design Sprint | 1 | 1800
Frontend Implementation | 12 | 125
Deployment & QA | 1 | 350</textarea>
          <div style="display:flex;gap:8px;margin-top:10px;">
            <button class="btn btn-primary" id="inv-print">Print / Save PDF</button>
          </div>
        </div>
        <div class="card" id="inv-preview" style="background:#f8fafc;"></div>
      </div>\`;
    const render = () => {
      const from = document.getElementById('inv-from').value;
      const to = document.getElementById('inv-to').value;
      const num = document.getElementById('inv-num').value;
      const taxPct = Number(document.getElementById('inv-tax').value || 0);
      const lines = document.getElementById('inv-items').value.split('\\n').filter(Boolean).map((l) => {
        const [desc = '', qty = '1', price = '0'] = l.split('|').map((s) => s.trim());
        const total = Number(qty) * Number(price);
        return { desc, qty: Number(qty), price: Number(price), total };
      });
      const sub = lines.reduce((a, b) => a + b.total, 0);
      const tax = sub * (taxPct / 100);
      const grand = sub + tax;
      document.getElementById('inv-preview').innerHTML = \`
        <div style="display:flex;justify-content:space-between;align-items:start;">
          <div><strong style="font-size:18px;">\${from}</strong><div style="color:#64748b;font-size:13px;">Bill to: \${to}</div></div>
          <div style="text-align:right;"><div style="font-weight:700;">\${num}</div><div style="font-size:12px;color:#64748b;">\${new Date().toISOString().slice(0,10)}</div></div>
        </div>
        <table style="width:100%;border-collapse:collapse;margin-top:16px;font-size:13px;">
          <thead><tr style="border-bottom:1px solid #cbd5e1;text-align:left;"><th>Item</th><th>Qty</th><th>Rate</th><th style="text-align:right;">Total</th></tr></thead>
          <tbody>\${lines.map(r => \`<tr style="border-bottom:1px solid #e2e8f0;"><td style="padding:6px 0;">\${r.desc}</td><td>\${r.qty}</td><td>$\${r.price.toFixed(2)}</td><td style="text-align:right;">$\${r.total.toFixed(2)}</td></tr>\`).join('')}</tbody>
        </table>
        <div style="margin-top:14px;text-align:right;font-size:14px;">
          <div>Subtotal: <strong>$\${sub.toFixed(2)}</strong></div>
          <div>Tax (\${taxPct}%): <strong>$\${tax.toFixed(2)}</strong></div>
          <div style="font-size:20px;margin-top:4px;">Total Due: <strong>$\${grand.toFixed(2)}</strong></div>
        </div>\`;
    };
    ['inv-from', 'inv-to', 'inv-num', 'inv-tax', 'inv-items'].forEach((id) => document.getElementById(id).addEventListener('input', render));
    document.getElementById('inv-print').onclick = () => window.print();
    render();
    return;
  }

  if (toolKind === 'margin-simulator') {
    root.innerHTML = \`
      <div class="grid-2">
        <div>
          <label>Paying Customers</label><input id="m-users" type="number" value="150" />
          <label style="margin-top:10px;">Price per Customer ($/mo)</label><input id="m-price" type="number" value="19" />
          <label style="margin-top:10px;">AI / Compute Cost per Customer ($/mo)</label><input id="m-cogs" type="number" step="0.1" value="0.20" />
          <label style="margin-top:10px;">Fixed Infra Cost ($/mo)</label><input id="m-fixed" type="number" value="12" />
        </div>
        <div class="grid-2" id="m-out" style="align-content:start;"></div>
      </div>\`;
    const calc = () => {
      const users = Number(document.getElementById('m-users').value || 0);
      const price = Number(document.getElementById('m-price').value || 0);
      const cogs = Number(document.getElementById('m-cogs').value || 0);
      const fixed = Number(document.getElementById('m-fixed').value || 0);
      const rev = users * price;
      const fees = users * (price * 0.029 + 0.30);
      const totalCost = fixed + users * cogs + fees;
      const net = rev - totalCost;
      const margin = rev > 0 ? (net / rev) * 100 : 0;
      document.getElementById('m-out').innerHTML = \`
        <div class="stat"><div class="k">Monthly Revenue</div><div class="v">$\${rev.toFixed(0)}</div></div>
        <div class="stat"><div class="k">Total Costs + Fees</div><div class="v">$\${totalCost.toFixed(2)}</div></div>
        <div class="stat"><div class="k">Net Profit / mo</div><div class="v" style="color:\${net>=0?'#059669':'#dc2626'}">$\${net.toFixed(2)}</div></div>
        <div class="stat"><div class="k">Gross Margin</div><div class="v">\${margin.toFixed(1)}%</div></div>\`;
    };
    ['m-users', 'm-price', 'm-cogs', 'm-fixed'].forEach((id) => document.getElementById(id).addEventListener('input', calc));
    calc();
    return;
  }

  if (toolKind === 'og-studio') {
    root.innerHTML = \`
      <div class="grid-2">
        <div>
          <label>Headline</label><input id="og-title" value="${escapeHtml(venture.name)} — Ship Faster" />
          <label style="margin-top:10px;">Subtitle</label><input id="og-sub" value="Zero-server tools built for high-margin founders." />
          <label style="margin-top:10px;">Theme</label>
          <select id="og-theme">
            <option value="#0f172a,#1e3a8a">Midnight Indigo</option>
            <option value="#022c22,#065f46">Emerald Slate</option>
            <option value="#3b0764,#831843">Berry Sunset</option>
          </select>
          <button class="btn btn-primary" id="og-dl" style="margin-top:12px;">Download 1200x630 PNG</button>
        </div>
        <div><canvas id="og-canvas" width="1200" height="630"></canvas></div>
      </div>\`;
    const draw = () => {
      const c = document.getElementById('og-canvas');
      const ctx = c.getContext('2d');
      const [c1, c2] = document.getElementById('og-theme').value.split(',');
      const g = ctx.createLinearGradient(0, 0, 1200, 630);
      g.addColorStop(0, c1); g.addColorStop(1, c2);
      ctx.fillStyle = g; ctx.fillRect(0, 0, 1200, 630);
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 68px Inter, sans-serif';
      ctx.fillText(document.getElementById('og-title').value.slice(0, 38), 72, 290);
      ctx.fillStyle = '#cbd5e1'; ctx.font = '32px Inter, sans-serif';
      ctx.fillText(document.getElementById('og-sub').value.slice(0, 62), 72, 365);
    };
    ['og-title', 'og-sub', 'og-theme'].forEach((id) => document.getElementById(id).addEventListener('input', draw));
    document.getElementById('og-dl').onclick = () => {
      const a = document.createElement('a');
      a.download = productSlug + '-og.png';
      a.href = document.getElementById('og-canvas').toDataURL('image/png');
      a.click();
    };
    draw();
    return;
  }

  if (toolKind === 'legal-generator') {
    root.innerHTML = \`
      <div class="grid-2">
        <div>
          <label>App / Product Name</label><input id="lg-name" value="Acme MicroSaaS" />
          <label style="margin-top:10px;">Support Email</label><input id="lg-email" value="support@acme.dev" />
          <label style="margin-top:10px;">Payment Processor</label>
          <select id="lg-pay"><option>Polar.sh (Merchant of Record)</option><option>Lemon Squeezy</option><option>Stripe</option></select>
          <button class="btn btn-primary" id="lg-copy" style="margin-top:12px;">Copy Markdown Policy</button>
        </div>
        <div><label>Generated Privacy Policy & Terms</label><textarea id="lg-out" readonly></textarea></div>
      </div>\`;
    const gen = () => {
      const name = document.getElementById('lg-name').value;
      const email = document.getElementById('lg-email').value;
      const pay = document.getElementById('lg-pay').value;
      document.getElementById('lg-out').value = \`# Privacy Policy for \${name}\\n\\nLast updated: \${new Date().toISOString().slice(0,10)}\\n\\n1. **Local-First Processing**: \${name} processes your inputs directly in your browser wherever possible.\\n2. **Payments**: Billing and tax compliance are handled securely by \${pay}. We never store raw credit card numbers.\\n3. **Contact & Deletion Requests**: Email \${email} at any time to export or delete your account records.\`;
    };
    ['lg-name', 'lg-email', 'lg-pay'].forEach((id) => document.getElementById(id).addEventListener('input', gen));
    document.getElementById('lg-copy').onclick = () => navigator.clipboard.writeText(document.getElementById('lg-out').value);
    gen();
    return;
  }

  // Default: Instant JSON -> TypeScript + Zod Schema Generator
  root.innerHTML = \`
    <div class="grid-2">
      <div>
        <label>Input JSON Payload (processed 100% locally)</label>
        <textarea id="js-in">{
  "id": "ord_9481",
  "customerEmail": "alex@company.com",
  "amountUsd": 29,
  "isPro": true,
  "tags": ["annual", "founder"]
}</textarea>
        <div style="display:flex;gap:8px;margin-top:10px;">
          <button class="btn btn-primary" id="js-run">Generate TypeScript + Zod</button>
          <button class="btn btn-outline" id="js-copy">Copy Output</button>
        </div>
      </div>
      <div>
        <label>Generated TypeScript & Zod Validator</label>
        <textarea id="js-out" readonly></textarea>
      </div>
    </div>\`;
  const inferTs = (v) => Array.isArray(v) ? (v.length ? inferTs(v[0]) + '[]' : 'unknown[]') : v === null ? 'null' : typeof v;
  const inferZod = (v) => Array.isArray(v) ? 'z.array(' + (v.length ? inferZod(v[0]) : 'z.unknown()') + ')' : typeof v === 'string' ? 'z.string()' : typeof v === 'number' ? 'z.number()' : typeof v === 'boolean' ? 'z.boolean()' : 'z.unknown()';
  const convert = () => {
    try {
      const obj = JSON.parse(document.getElementById('js-in').value);
      const tsLines = Object.entries(obj).map(([k, v]) => '  ' + k + ': ' + inferTs(v) + ';').join('\\n');
      const zodLines = Object.entries(obj).map(([k, v]) => '  ' + k + ': ' + inferZod(v) + ',').join('\\n');
      document.getElementById('js-out').value = 'export interface RootPayload {\\n' + tsLines + '\\n}\\n\\nimport { z } from "zod";\\nexport const RootPayloadSchema = z.object({\\n' + zodLines + '\\n});';
    } catch (err) {
      document.getElementById('js-out').value = '// Invalid JSON: ' + err.message;
    }
  };
  document.getElementById('js-run').onclick = convert;
  document.getElementById('js-copy').onclick = () => navigator.clipboard.writeText(document.getElementById('js-out').value);
  convert();
})();\n`;
}

function generateSeoPage({ venture, keyword, proFeatures }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(keyword)} — ${escapeHtml(venture.name)}</title>
  <meta name="description" content="${escapeHtml(keyword)} with ${escapeHtml(venture.name)}. ${escapeHtml(venture.tagline)}" />
  <link rel="stylesheet" href="../styles.css" />
</head>
<body>
  <header>
    <a href="../index.html" class="brand"><span class="brand-dot"></span> ${escapeHtml(venture.name)}</a>
    <a href="../index.html" class="btn btn-primary">Open Free Tool →</a>
  </header>
  <main class="container">
    <div class="card">
      <span class="pill">Zero-Upload Browser Utility</span>
      <h1>${escapeHtml(keyword)}</h1>
      <p>${escapeHtml(venture.tagline)}</p>
      <h3>Why teams switch to ${escapeHtml(venture.name)}</h3>
      <ul>
        <li>Runs 100% locally in your browser — no account required and zero file uploads.</li>
        <li>One-time Pro upgrade ($${venture.price_usd}) instead of recurring monthly bloat.</li>
        ${proFeatures.map((f) => `<li>${escapeHtml(f)}</li>`).join('\n        ')}
      </ul>
      <a href="../index.html" class="btn btn-primary" style="margin-top:12px;">Launch ${escapeHtml(venture.name)} Now</a>
    </div>
  </main>
</body>
</html>
`;
}

function generateMarketingPack({ venture, opportunity, seoKeywords }) {
  return {
    'show-hn.md': `# Show HN: ${venture.name} – ${venture.tagline}\n\nHey HN,\n\nI built ${venture.name} because ${opportunity?.problem || 'existing tools charge recurring subscriptions and upload sensitive user data to remote servers.'}\n\n${venture.name} runs 100% locally in your browser (zero server compute, zero uploads, zero signup required to try). If you want batch features and presets, there is a simple $${venture.price_usd} one-time Pro license.\n\nWould love feedback on edge cases or missing export formats!\n`,
    'x-launch-thread.md': `1/ Tired of paying $29/mo subscriptions for simple utilities that upload your private data to random servers?\n\nWe just launched ${venture.name}: ${venture.tagline}.\n\n2/ Key principle: 100% client-side execution.\n- Zero uploads\n- Zero login friction\n- Instant output\n- One-time $${venture.price_usd} Pro unlock (no subscription fatigue)\n\n3/ Try it free right in your browser and let us know what to add next!\n`,
    'directories.json': JSON.stringify(
      {
        product: venture.name,
        tagline: venture.tagline,
        pricing: `Freemium + $${venture.price_usd} one-time`,
        seoKeywords,
        zeroCostDirectories: [
          'Product Hunt',
          'Hacker News (Show HN)',
          'AlternativeTo',
          'MicroLaunch',
          'SaaSHub',
          'IndieHackers',
          'Reddit r/SideProject',
          'Chrome Web Store (extension wrapper)'
        ]
      },
      null,
      2
    )
  };
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
