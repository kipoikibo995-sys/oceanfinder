#!/usr/bin/env node
// One-time setup: installs the engine's packages (playwright-core, no browser download) and checks for Chrome/Edge.
// Prints "READY" when everything is in place, or "ERROR ...".
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const ENGINE = path.join(__dirname, '..', 'engine');
try {
  if (!fs.existsSync(path.join(ENGINE, 'node_modules', 'playwright-core'))) {
    console.log('setup: installing engine packages (one time)…');
    execSync('npm install --omit=dev --no-audit --no-fund', { cwd: ENGINE, stdio: 'inherit' });
  }
  const { chromium } = require(path.join(ENGINE, 'node_modules', 'playwright-core'));
  const candidates = [process.env.OCEANFINDER_CHROME, '/opt/pw-browsers/chromium'].filter(Boolean);
  let ok = candidates.some(p => fs.existsSync(p));
  if (!ok) {
    const win = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'];
    const mac = ['/Applications/Google Chrome.app', '/Applications/Microsoft Edge.app'];
    const lin = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'];
    ok = [...win, ...mac, ...lin].some(p => fs.existsSync(p));
  }
  if (!ok) { console.log('ERROR Google Chrome (or Microsoft Edge) is needed: install it, or set OCEANFINDER_CHROME to its path.'); process.exitCode = 1; }
  else console.log('READY');
} catch (e) { console.log('ERROR ' + e.message); process.exitCode = 1; }
