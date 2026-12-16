import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { getDb } from '../db.js';

const execFileAsync = promisify(execFile);

async function probeBinary(bin) {
  const cmd = process.platform === 'win32' ? 'where' : 'which';
  try {
    const { stdout } = await execFileAsync(cmd, [bin], { timeout: 3000 });
    const firstLine = stdout.trim().split(/\r?\n/)[0] || '';
    return { detected: Boolean(firstLine), path: firstLine };
  } catch {
    return { detected: false, path: '' };
  }
}

export async function detectEnvironment() {
  const [claude, codex, vercel, wrangler, gh, git] = await Promise.all([
    probeBinary(process.env.CLAUDE_CLI_BIN || 'claude'),
    probeBinary(process.env.CODEX_CLI_BIN || 'codex'),
    probeBinary('vercel'),
    probeBinary('wrangler'),
    probeBinary('gh'),
    probeBinary('git')
  ]);

  const envFlags = {
    anthropicApi: Boolean(process.env.ANTHROPIC_API_KEY),
    openaiApi: Boolean(process.env.OPENAI_API_KEY),
    geminiApi: Boolean(process.env.GEMINI_API_KEY),
    vercelToken: Boolean(process.env.VERCEL_TOKEN),
    cloudflareToken: Boolean(process.env.CLOUDFLARE_API_TOKEN),
    stripeKey: Boolean(process.env.STRIPE_SECRET_KEY),
    polarToken: Boolean(process.env.POLAR_ACCESS_TOKEN),
    lemonSqueezyKey: Boolean(process.env.LEMONSQUEEZY_API_KEY),
    defaultCheckoutUrl: Boolean(process.env.DEFAULT_CHECKOUT_URL)
  };

  const accounts = [
    {
      name: 'claude-cli-local',
      provider: 'Anthropic Claude Code CLI',
      runner_type: 'claude-cli',
      billing_model: 'flat-rate ($0/run)',
      monthly_fixed_cents: 0,
      daily_limit: 200,
      status: claude.detected ? 'available' : 'not_installed',
      detected: claude.detected ? 1 : 0,
      details: { binaryPath: claude.path, note: 'Zero marginal token cost using existing Claude subscription.' }
    },
    {
      name: 'codex-cli-local',
      provider: 'OpenAI Codex CLI',
      runner_type: 'codex-cli',
      billing_model: 'flat-rate ($0/run)',
      monthly_fixed_cents: 0,
      daily_limit: 200,
      status: codex.detected ? 'available' : 'not_installed',
      detected: codex.detected ? 1 : 0,
      details: { binaryPath: codex.path, note: 'Zero marginal token cost using existing Codex subscription.' }
    },
    {
      name: 'local-zero-cost-builder',
      provider: 'VentureOS Deterministic Engine',
      runner_type: 'local-builder',
      billing_model: 'free ($0/run)',
      monthly_fixed_cents: 0,
      daily_limit: 1000,
      status: 'available',
      detected: 1,
      details: { note: 'Built-in zero-cost scaffolder, pSEO generator, and self-healing patcher.' }
    },
    {
      name: 'anthropic-api-metered',
      provider: 'Anthropic Messages API',
      runner_type: 'anthropic-api',
      billing_model: 'metered (budget-capped)',
      monthly_fixed_cents: 0,
      daily_limit: 100,
      status: envFlags.anthropicApi ? 'available' : 'missing_key',
      detected: envFlags.anthropicApi ? 1 : 0,
      details: { envVar: 'ANTHROPIC_API_KEY' }
    },
    {
      name: 'openai-api-metered',
      provider: 'OpenAI Responses API',
      runner_type: 'openai-api',
      billing_model: 'metered (budget-capped)',
      monthly_fixed_cents: 0,
      daily_limit: 100,
      status: envFlags.openaiApi ? 'available' : 'missing_key',
      detected: envFlags.openaiApi ? 1 : 0,
      details: { envVar: 'OPENAI_API_KEY' }
    },
    {
      name: 'gemini-api-metered',
      provider: 'Google Gemini API',
      runner_type: 'gemini-api',
      billing_model: 'metered / free tier',
      monthly_fixed_cents: 0,
      daily_limit: 250,
      status: envFlags.geminiApi ? 'available' : 'missing_key',
      detected: envFlags.geminiApi ? 1 : 0,
      details: { envVar: 'GEMINI_API_KEY' }
    }
  ];

  const db = getDb();
  const upsert = db.prepare(`
    INSERT INTO agent_accounts (name, provider, runner_type, billing_model, monthly_fixed_cents, daily_limit, status, detected, details_json, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(name) DO UPDATE SET
      provider = excluded.provider,
      billing_model = excluded.billing_model,
      status = excluded.status,
      detected = excluded.detected,
      details_json = excluded.details_json,
      updated_at = datetime('now')
  `);

  for (const a of accounts) {
    upsert.run(
      a.name,
      a.provider,
      a.runner_type,
      a.billing_model,
      a.monthly_fixed_cents,
      a.daily_limit,
      a.status,
      a.detected,
      JSON.stringify(a.details)
    );
  }

  return {
    binaries: { claude, codex, vercel, wrangler, gh, git },
    envFlags,
    accounts
  };
}
