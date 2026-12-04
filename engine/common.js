// Shared helpers: marketplaces, folders, browser launch, JSON files, CSV.
const fs = require('fs'), path = require('path'), os = require('os');

const HOME = process.env.OCEANFINDER_HOME || path.join(os.homedir(), '.oceanfinder');
const CONFIG = path.join(HOME, 'config.json');
const DEFAULT_STUDIO = path.join(os.homedir(), 'Documents', 'OceanFinder');

// domain, currency, Books department node, sales-curve multiplier (US = 1)
const MARKETS = {
  us: { domain: 'www.amazon.com', cur: 'USD', sym: '$', books: 'stripbooks', kindle: 'digital-text', mult: 1 },
  uk: { domain: 'www.amazon.co.uk', cur: 'GBP', sym: '£', books: 'stripbooks', kindle: 'digital-text', mult: 0.28 },
  de: { domain: 'www.amazon.de', cur: 'EUR', sym: '€', books: 'stripbooks', kindle: 'digital-text', mult: 0.25 },
  fr: { domain: 'www.amazon.fr', cur: 'EUR', sym: '€', books: 'stripbooks', kindle: 'digital-text', mult: 0.12 },
  it: { domain: 'www.amazon.it', cur: 'EUR', sym: '€', books: 'stripbooks', kindle: 'digital-text', mult: 0.1 },
  es: { domain: 'www.amazon.es', cur: 'EUR', sym: '€', books: 'stripbooks', kindle: 'digital-text', mult: 0.1 },
  ca: { domain: 'www.amazon.ca', cur: 'CAD', sym: 'C$', books: 'stripbooks', kindle: 'digital-text', mult: 0.12 },
  au: { domain: 'www.amazon.com.au', cur: 'AUD', sym: 'A$', books: 'stripbooks', kindle: 'digital-text', mult: 0.06 },
  jp: { domain: 'www.amazon.co.jp', cur: 'JPY', sym: '¥', books: 'stripbooks', kindle: 'digital-text', mult: 0.15 },
  nl: { domain: 'www.amazon.nl', cur: 'EUR', sym: '€', books: 'stripbooks', kindle: 'digital-text', mult: 0.04 },
};
const market = id => MARKETS[(id || 'us').toLowerCase()] || (() => { throw new Error('unknown marketplace ' + id + ' (use ' + Object.keys(MARKETS).join(', ') + ')'); })();

const readJ = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJ = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, 2)); };
const say = (tag, msg) => console.log(`${tag}: ${msg}`);
const slug = s => String(s).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'niche';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const jitter = (a, b) => sleep(a + Math.random() * (b - a));

function studio() { return process.env.OCEANFINDER_STUDIO || readJ(CONFIG, {}).studio || DEFAULT_STUDIO; }

// "1,234" / "1.234" / "$12.99" / "12,99 €" -> number
function num(s) {
  if (s == null) return null;
  let t = String(s).replace(/[^\d.,]/g, '');
  if (!t) return null;
  if (/,\d{2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.'); else t = t.replace(/,/g, '');
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const n = parseFloat(t); return Number.isFinite(n) ? n : null;
}

function toCsv(rows, cols) {
  const esc = v => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return '﻿' + [cols.join(','), ...rows.map(r => cols.map(c => esc(r[c])).join(','))].join('\n');
}

// The customer's own Chrome/Edge with OceanFinder's own profile (so Amazon sees a normal browser, cookies stay between runs).
async function launch({ headless = process.env.OCEANFINDER_HEADLESS !== '0' } = {}) {
  const { chromium } = require('playwright-core');
  const dir = path.join(HOME, 'browser-profile'); fs.mkdirSync(dir, { recursive: true });
  const tries = [];
  if (process.env.OCEANFINDER_CHROME) tries.push({ executablePath: process.env.OCEANFINDER_CHROME });
  tries.push({ channel: 'chrome' }, { channel: 'msedge' });
  for (const p of ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/chromium-browser']) if (fs.existsSync(p)) tries.push({ executablePath: p });
  let last;
  for (const o of tries) {
    try {
      return await chromium.launchPersistentContext(dir, { headless, viewport: { width: 1366, height: 900 }, locale: 'en-US', args: ['--disable-blink-features=AutomationControlled'], ...o });
    } catch (e) { last = e; }
  }
  throw new Error('No Chrome/Edge found. Install Google Chrome or set OCEANFINDER_CHROME. ' + (last && last.message.split('\n')[0]));
}

// Amazon showed a robot check page?
async function blocked(page) {
  const t = (await page.title().catch(() => '')) + ' ' + (await page.content().catch(() => '')).slice(0, 20000);
  return /captcha|Robot Check|Enter the characters you see|api-services-support@amazon/i.test(t);
}

module.exports = { HOME, CONFIG, MARKETS, market, readJ, writeJ, say, slug, sleep, jitter, studio, num, toCsv, launch, blocked };
