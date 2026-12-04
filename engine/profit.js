#!/usr/bin/env node
// KDP Profit Calculator (amazon.com, USD). Approximate KDP rates; always confirm in KDP's own calculator before publishing.
//   node profit.js --format paperback --pages 120 --price 9.99 [--ink bw|standard|premium] [--trim regular|large] [--bsr 50000]
//   node profit.js --format ebook --price 4.99 --mb 2 [--bsr 30000]
//   node profit.js --format hardcover --pages 200 --price 19.99
// Prints a JSON line after "profit:".
const { salesPerMonth } = require('./estimate');

/** Print cost per copy (USD, amazon.com marketplace). trim: regular (≤6.12x9") or large. */
function printCost({ format = 'paperback', pages = 100, ink = 'bw', trim = 'regular' }) {
  pages = Math.max(24, Math.round(pages));
  if (format === 'hardcover') {
    if (ink === 'premium') return 6.8 + 0.07 * pages;
    return (trim === 'large' ? 6.36 : 5.65) + (ink === 'standard' ? 0.0255 : 0.012) * pages;
  }
  if (ink === 'premium') return pages <= 40 ? (trim === 'large' ? 4.2 : 3.6) : 1.0 + (trim === 'large' ? 0.08 : 0.07) * pages;
  if (ink === 'standard') return pages <= 72 ? (trim === 'large' ? 4.2 : 3.6) : 1.0 + (trim === 'large' ? 0.0325 : 0.0255) * pages;
  if (pages <= 108) return trim === 'large' ? 2.84 : 2.3;
  return 1.0 + (trim === 'large' ? 0.017 : 0.012) * pages;
}

/** Royalty per sale. Paperback/hardcover: 60% of list (50% under $9.99, KDP rule since June 2025) minus print cost.
 *  eBook: 70% for $2.99–$9.99 minus delivery ($0.15/MB), otherwise 35%. */
function royalty({ format = 'paperback', price, pages, ink, trim, mb = 1 }) {
  if (format === 'ebook' || format === 'kindle') {
    const seventy = price >= 2.99 && price <= 9.99;
    return { rate: seventy ? 0.7 : 0.35, cost: seventy ? 0.15 * mb : 0, royalty: seventy ? 0.7 * price - 0.15 * mb : 0.35 * price };
  }
  const rate = price < 9.99 ? 0.5 : 0.6, cost = printCost({ format, pages, ink, trim });
  return { rate, cost: +cost.toFixed(2), royalty: rate * price - cost, minPrice: +(cost / rate).toFixed(2) };
}

function calc(o) {
  const r = royalty(o);
  const out = { format: o.format, price: o.price, pages: o.pages, ink: o.ink || 'bw', trim: o.trim || 'regular', royaltyRate: r.rate,
    printCost: r.cost, royaltyPerSale: +r.royalty.toFixed(2), minListPrice: r.minPrice };
  if (o.bsr) {
    const m = salesPerMonth(o.bsr, { format: o.format === 'ebook' ? 'kindle' : o.format });
    out.bsr = o.bsr; out.salesPerMonth = +m.toFixed(1); out.royaltyPerMonth = +(m * r.royalty).toFixed(2);
  }
  // monthly earnings at a few typical BSRs, so the customer sees the curve
  out.byBsr = [1000, 5000, 10000, 30000, 50000, 100000, 200000, 500000].map(b => {
    const m = salesPerMonth(b, { format: o.format === 'ebook' ? 'kindle' : o.format });
    return { bsr: b, salesPerMonth: +m.toFixed(1), royaltyPerMonth: +(m * r.royalty).toFixed(2) };
  });
  return out;
}

module.exports = { printCost, royalty, calc };

// project mode: scenarios built from the niche's own median price and page count -> <project>/profit.json
function forProject(project) {
  const path = require('path'), { readJ, writeJ } = require('./common');
  const a = readJ(path.join(project, 'analysis.json'));
  if (!a) throw new Error('analysis.json is missing: run analyze.js first');
  const med = (xs) => { const s = xs.filter(x => x).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };
  const pb = a.books.filter(b => b.fmt === 'paperback'), eb = a.books.filter(b => b.fmt === 'ebook');
  const pages = med(pb.map(b => b.pageCount)) || 120, price = med(pb.map(b => b.price)) || 9.99, ePrice = med(eb.map(b => b.price)) || 4.99;
  const round = x => Math.max(0.99, Math.round(x) - 0.01);
  const scenarios = [
    { label: 'Paperback at niche median', format: 'paperback', price: +price.toFixed(2), pages },
    { label: 'Paperback +$2', format: 'paperback', price: round(price + 2), pages },
    { label: 'Paperback large trim', format: 'paperback', price: +price.toFixed(2), pages, trim: 'large' },
    { label: 'Hardcover', format: 'hardcover', price: round(price + 8), pages },
    { label: 'eBook', format: 'ebook', price: +ePrice.toFixed(2), mb: 2 },
  ].map(o => ({ label: o.label, ...calc(o) }));
  writeJ(path.join(project, 'profit.json'), { medianPages: pages, scenarios });
  console.log(`profit: DONE ${scenarios.length} scenarios (median paperback ${pages} pages at $${price}) -> profit.json`);
}
module.exports.forProject = forProject;

if (require.main === module) {
  if (process.argv[2] && !process.argv[2].startsWith('--')) { try { forProject(process.argv[2]); } catch (e) { console.log('profit: ERROR ' + e.message); process.exitCode = 1; } return; }
  const a = process.argv.slice(2), get = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
  const o = { format: get('format', 'paperback'), price: +get('price', 9.99), pages: +get('pages', 120), ink: get('ink', 'bw'), trim: get('trim', 'regular'), mb: +get('mb', 1), bsr: +get('bsr', 0) || null };
  console.log('profit: ' + JSON.stringify(calc(o)));
}
