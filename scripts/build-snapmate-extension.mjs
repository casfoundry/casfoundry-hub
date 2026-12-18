import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const snapDir = path.resolve(__dirname, '..', 'ventures', 'snapmate');
const extDir = path.join(snapDir, 'extension-dist');

fs.rmSync(extDir, { recursive: true, force: true });
fs.mkdirSync(extDir, { recursive: true });

// Copy compiled static web app + self-hosted WASM/ONNX/PDF assets into Chrome Extension directory
for (const entry of ['index.html', 'venture.manifest.json', 'assets', 'engine', 'models', 'ort', 'pdf']) {
  const src = path.join(snapDir, entry);
  const dst = path.join(extDir, entry);
  if (fs.existsSync(src)) {
    fs.cpSync(src, dst, { recursive: true });
  }
}

// Strip local preview telemetry script tag from extension index.html for clean MV3 CSP compliance
const indexPath = path.join(extDir, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');
html = html.replace(/\s*<script src="\.\/telemetry\.js" defer><\/script>/, '');
fs.writeFileSync(indexPath, html);

// Write Manifest V3 (Side Panel + 1-click tab capture + Alt+Shift+C hotkey + WASM CSP)
const manifest = {
  manifest_version: 3,
  name: 'SnapMate — Chess Board & PDF Analyser',
  short_name: 'SnapMate',
  version: '1.0.0',
  description:
    'Scan chess positions from books, screenshots, YouTube & tournament livestreams. Local ONNX vision, Stockfish 19 WASM & PGN export.',
  homepage_url: 'https://snapmate.casfoundry.com',
  permissions: ['activeTab', 'sidePanel', 'storage', 'tabs'],
  host_permissions: ['<all_urls>', 'https://casfoundry.com/*', 'https://lichess.org/*', 'https://api.polar.sh/*'],
  action: {
    default_title: 'Scan chess board on this tab (Alt+Shift+C)',
    default_icon: {
      16: 'icons/icon16.png',
      48: 'icons/icon48.png',
      128: 'icons/icon128.png'
    }
  },
  icons: {
    16: 'icons/icon16.png',
    48: 'icons/icon48.png',
    128: 'icons/icon128.png'
  },
  side_panel: {
    default_path: 'index.html'
  },
  background: {
    service_worker: 'background.js',
    type: 'module'
  },
  commands: {
    'scan-chessboard': {
      suggested_key: {
        default: 'Alt+Shift+C',
        mac: 'Alt+Shift+C'
      },
      description: 'Capture visible tab and analyse chess board in SnapMate Side Panel'
    }
  },
  content_security_policy: {
    extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';"
  }
};

fs.writeFileSync(path.join(extDir, 'manifest.json'), JSON.stringify(manifest, null, 2));

// Background service worker: captures visible tab screenshot & opens Side Panel next to YouTube/Reddit/PDF!
const backgroundJs = `async function captureAndOpen(tab) {
  if (!tab || !tab.windowId) return;
  try {
    // Open side panel immediately on user gesture
    await chrome.sidePanel.open({ windowId: tab.windowId });
  } catch (err) {
    console.warn('[SnapMate] sidePanel.open:', err);
  }

  try {
    const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
    if (dataUrl) {
      await chrome.storage.session.set({
        pendingCaptureDataUrl: dataUrl,
        captureTs: Date.now()
      });
    }
  } catch (err) {
    console.warn('[SnapMate] captureVisibleTab:', err);
  }
}

chrome.action.onClicked.addListener((tab) => {
  captureAndOpen(tab);
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command === 'scan-chessboard') {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) captureAndOpen(tab);
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'SNAPMATE_RESCAN_TAB') {
    (async () => {
      let [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true, windowType: 'normal' });
      if (!tab?.windowId) {
        [tab] = await chrome.tabs.query({ active: true, windowType: 'normal' });
      }
      if (!tab?.windowId) {
        sendResponse({ ok: false, error: 'No active tab' });
        return;
      }
      const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
      sendResponse({ ok: true, dataUrl });
    })().catch((err) => sendResponse({ ok: false, error: err?.message || 'Capture failed' }));
    return true;
  }
});
`;

fs.writeFileSync(path.join(extDir, 'background.js'), backgroundJs);

// Generate crisp PNG icons (dark charcoal tile + emerald geometric knight/board glyph, zero deps)
const iconsDir = path.join(extDir, 'icons');
fs.mkdirSync(iconsDir, { recursive: true });
for (const size of [16, 48, 128]) {
  fs.writeFileSync(path.join(iconsDir, `icon${size}.png`), createBrandPng(size));
}

console.log('Built SnapMate Chrome Extension (Manifest V3) at:', extDir);

// Minimal valid RGBA PNG generator using built-in node:zlib
function createBrandPng(size) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  const pad = Math.max(2, Math.round(size * 0.14));
  const inner = size - pad * 2;
  const cell = inner / 4;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < size; x++) {
      let r = 22, g = 21, b = 18, a = 255; // #161512
      const inBox = x >= pad && x < size - pad && y >= pad && y < size - pad;
      if (inBox) {
        const cx = Math.floor((x - pad) / cell);
        const cy = Math.floor((y - pad) / cell);
        if ((cx + cy) % 2 === 0) {
          r = 16; g = 185; b = 129; // #10b981 emerald
        } else {
          r = 38; g = 36; b = 33; // #262421
        }
      }
      const p = rowStart + 1 + x * 4;
      raw[p] = r;
      raw[p + 1] = g;
      raw[p + 2] = b;
      raw[p + 3] = a;
    }
  }

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const idat = zlib.deflateSync(raw);

  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])) >>> 0, 0);
  return Buffer.concat([len, t, data, crc]);
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}
