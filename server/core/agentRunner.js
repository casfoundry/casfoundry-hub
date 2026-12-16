import { spawn } from 'node:child_process';
import { getConfig, getDb } from '../db.js';

/**
 * Selects the lowest-cost available runner according to configuration.
 * Prefers flat-rate CLI agents or local-builder ($0 marginal cost) before metered APIs.
 */
export function selectRunner(requestedRunner = 'auto') {
  const db = getDb();
  const cfg = getConfig(db);
  const pref = requestedRunner && requestedRunner !== 'auto' ? requestedRunner : cfg.preferred_agent_runner || 'auto';

  const available = db
    .prepare("SELECT * FROM agent_accounts WHERE detected = 1 AND status = 'available' AND runs_today < daily_limit")
    .all();

  if (pref !== 'auto') {
    const exact = available.find((a) => a.runner_type === pref || a.name === pref);
    if (exact) return exact;
  }

  const priority = ['local-builder', 'claude-cli', 'codex-cli', 'gemini-api', 'anthropic-api', 'openai-api'];
  // If user explicitly prefers autonomous AI coding via installed CLIs, choose them when requested
  if (pref === 'ai-auto') {
    for (const r of ['claude-cli', 'codex-cli', 'gemini-api', 'anthropic-api', 'openai-api', 'local-builder']) {
      const match = available.find((a) => a.runner_type === r);
      if (match) return match;
    }
  }

  for (const r of priority) {
    const match = available.find((a) => a.runner_type === r);
    if (match) return match;
  }

  return { name: 'local-zero-cost-builder', runner_type: 'local-builder', billing_model: 'free ($0/run)' };
}

/**
 * Runs a real CLI agent (claude or codex) inside `cwd` with timeout & captured logs.
 */
export function runCliAgent({ runnerType, prompt, cwd, timeoutMs = 120000 }) {
  return new Promise((resolve) => {
    const isWin = process.platform === 'win32';
    let bin = runnerType === 'claude-cli' ? process.env.CLAUDE_CLI_BIN || 'claude' : process.env.CODEX_CLI_BIN || 'codex';
    let args = [];

    if (runnerType === 'claude-cli') {
      args = ['-p', prompt, '--output-format', 'text'];
    } else if (runnerType === 'codex-cli') {
      args = ['exec', prompt];
    }

    const start = Date.now();
    const child = spawn(bin, args, {
      cwd,
      shell: isWin,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, CI: 'true' }
    });

    let stdout = '';
    let stderr = '';
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({
        ok: false,
        exitCode: 1,
        costCents: 0,
        durationMs: Date.now() - start,
        logs: `[${runnerType}] Failed to start process: ${err.message}\n`
      });
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      const durationMs = Date.now() - start;
      const logs = `[${runnerType}] cwd=${cwd} exit=${code} (${durationMs}ms)${timedOut ? ' [TIMED OUT]' : ''}\n${stdout}\n${stderr}`.trim();
      resolve({
        ok: code === 0 && !timedOut,
        exitCode: code ?? 1,
        costCents: 0, // Flat-rate CLI subscription => $0 marginal run cost
        durationMs,
        logs
      });
    });
  });
}

/**
 * Runs a budgeted metered API completion (Gemini / OpenAI / Anthropic) if explicitly configured.
 */
export async function runMeteredApi({ runnerType, prompt }) {
  const start = Date.now();
  try {
    if (runnerType === 'openai-api' && process.env.OPENAI_API_KEY) {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          max_tokens: 1200,
          messages: [
            { role: 'system', content: 'You are an autonomous zero-cost micro-SaaS engineer. Be concise and production-ready.' },
            { role: 'user', content: prompt }
          ]
        })
      });
      const data = await res.json();
      const text = data.choices?.[0]?.message?.content || JSON.stringify(data);
      const tokens = data.usage?.total_tokens || 600;
      const costCents = Math.max(1, Math.round((tokens / 1000000) * 60 * 100));
      return { ok: res.ok, exitCode: res.ok ? 0 : 1, costCents, durationMs: Date.now() - start, logs: text };
    }

    if (runnerType === 'anthropic-api' && process.env.ANTHROPIC_API_KEY) {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': process.env.ANTHROPIC_API_KEY,
          'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({
          model: 'claude-3-5-haiku-latest',
          max_tokens: 1200,
          messages: [{ role: 'user', content: prompt }]
        })
      });
      const data = await res.json();
      const text = data.content?.[0]?.text || JSON.stringify(data);
      const costCents = 1;
      return { ok: res.ok, exitCode: res.ok ? 0 : 1, costCents, durationMs: Date.now() - start, logs: text };
    }

    if (runnerType === 'gemini-api' && process.env.GEMINI_API_KEY) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }]
        })
      });
      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text || JSON.stringify(data);
      return { ok: res.ok, exitCode: res.ok ? 0 : 1, costCents: 0, durationMs: Date.now() - start, logs: text };
    }

    return {
      ok: false,
      exitCode: 1,
      costCents: 0,
      durationMs: Date.now() - start,
      logs: `[${runnerType}] API key missing; fell back to zero-cost builder.`
    };
  } catch (err) {
    return {
      ok: false,
      exitCode: 1,
      costCents: 0,
      durationMs: Date.now() - start,
      logs: `[${runnerType}] Network/API error: ${err.message}`
    };
  }
}

export function incrementRunnerUsage(runnerType) {
  const db = getDb();
  db.prepare("UPDATE agent_accounts SET runs_today = runs_today + 1, updated_at = datetime('now') WHERE runner_type = ?").run(runnerType);
}
