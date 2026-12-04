#!/usr/bin/env node
// Market Scout's tool: reads Amazon search result pages (and each book's page) into <project>/books.json + books.csv.
//   node scan.js "<project>"                 uses project.json: keyword, market, pages, format, details
//   node scan.js "<project>" --pages 3       override the number of result pages
// Prints "scan: ..." progress lines and ends with "scan: DONE <n> books" or "scan: ERROR ...".
const path = require('path');
const { market, readJ, writeJ, say, jitter, num, toCsv, launch, blocked } = require('./common');
const S = m => say('scan', m);

function searchUrl(m, kw, page, format) {
  const u = new URL(`https://${m.domain}/s`);
  u.searchParams.set('k', kw);
  u.searchParams.set('i', format === 'kindle' ? m.kindle : m.books);
  if (page > 1) u.searchParams.set('page', page);
  return u.href;
}

// one search page -> [{asin,title,author,url,price,rating,reviews,format,sponsored,position}]
const readResults = page => page.$$eval('div[data-component-type="s-search-result"][data-asin]', (cards) => cards.map(c => {
  const txt = sel => (c.querySelector(sel)?.textContent || '').trim();
  const title = txt('h2 span') || txt('h2');
  const link = c.querySelector('h2 a, a.a-link-normal.s-no-outline, a[href*="/dp/"]');
  const byline = [...c.querySelectorAll('.a-row.a-size-base.a-color-secondary, .a-row .a-size-base')].map(e => e.textContent.trim()).find(t => /^by\s/i.test(t)) || '';
  const rate = c.querySelector('i[class*="a-icon-star"] span, span[aria-label*="out of 5"]');
  const revEl = c.querySelector('a[href*="customerReviews"] span, span.s-underline-text, [aria-label$="ratings"]');
  const fmtEl = [...c.querySelectorAll('a.a-text-bold, span.a-text-bold, a.a-size-base.a-link-normal')].map(e => e.textContent.trim())
    .find(t => /paperback|hardcover|kindle|spiral|board book|audiobook|audible|taschenbuch|broché|relié|tapa blanda|copertina/i.test(t)) || '';
  return {
    asin: c.getAttribute('data-asin'), title, author: byline.replace(/^by\s+/i, '').split('|')[0].trim(),
    url: link ? link.href.split('?')[0] : '',
    priceText: txt('.a-price:not(.a-text-price) .a-offscreen'),
    ratingText: rate ? (rate.getAttribute('aria-label') || rate.textContent) : '',
    reviewsText: revEl ? (revEl.getAttribute('aria-label') || revEl.textContent) : '',
    format: fmtEl, sponsored: !!c.querySelector('.puis-sponsored-label-text, [aria-label="Sponsored"], .s-sponsored-label-text'),
  };
}));

// a book's own page -> BSR, categories, publication date, pages, publisher, dimensions
const readDetails = page => page.evaluate(() => {
  const box = document.querySelector('#detailBulletsWrapper_feature_div, #detailBullets_feature_div, #productDetails_feature_div, #prodDetails') || document.body;
  const t = box.innerText.replace(/‎|‏/g, '');
  const pick = re => (re.exec(t) || [])[1]?.trim() || '';
  const ranks = [...t.matchAll(/#\s?([\d.,]+)\s+in\s+([^\n(#]+)/g)].map(m => ({ rank: m[1], cat: m[2].trim() }));
  return {
    ranks,
    published: pick(/Publication date\s*[:\n]\s*([^\n]+)/i) || pick(/Publisher\s*[:\n]\s*[^\n(]*\(([^)]+)\)/i),
    publisher: pick(/Publisher\s*[:\n]\s*([^\n(;]+)/i),
    pages: pick(/(\d[\d,]*)\s+pages/i),
    language: pick(/Language\s*[:\n]\s*([^\n]+)/i),
    dimensions: pick(/Dimensions\s*[:\n]\s*([^\n]+)/i),
    sampleAvailable: !!document.querySelector('#litb-read-frame, #ebooksSitbLogo, #sitbLogo, [id*="read-sample"], #booksImageBlock_feature_div [data-action*="sitb"]'),
  };
});

async function main() {
  const [project, ...rest] = process.argv.slice(2);
  if (!project) throw new Error('usage: node scan.js "<project>" [--pages N] [--no-details]');
  const p = readJ(path.join(project, 'project.json'));
  if (!p || !p.keyword) throw new Error('project.json with a "keyword" is missing in ' + project);
  const m = market(p.market);
  const pi = rest.indexOf('--pages');
  const pages = Math.max(1, Math.min(10, pi >= 0 ? +rest[pi + 1] || 1 : (p.pages || 1)));
  const details = !rest.includes('--no-details') && p.details !== false;
  const maxDetails = p.maxDetails || 48;

  S(`searching "${p.keyword}" on ${m.domain} (${pages} page${pages > 1 ? 's' : ''}, ${p.format || 'books'})`);
  const ctx = await launch();
  const page = ctx.pages()[0] || await ctx.newPage();
  const books = [], seen = new Set();
  try {
    for (let n = 1; n <= pages; n++) {
      await page.goto(searchUrl(m, p.keyword, n, p.format), { waitUntil: 'domcontentloaded', timeout: 60000 });
      if (await blocked(page)) throw new Error('Amazon showed a robot check. Run again with OCEANFINDER_HEADLESS=0, solve it once in the window, then retry.');
      await page.waitForSelector('div[data-component-type="s-search-result"]', { timeout: 20000 }).catch(() => {});
      const rows = await readResults(page);
      for (const r of rows) {
        if (!r.asin || seen.has(r.asin)) continue; seen.add(r.asin);
        books.push({ position: books.length + 1, page: n, asin: r.asin, title: r.title, author: r.author, url: r.url || `https://${m.domain}/dp/${r.asin}`,
          format: r.format || (p.format === 'kindle' ? 'Kindle' : ''), price: num(r.priceText), rating: num((r.ratingText.match(/[\d.,]+/) || [])[0]),
          reviews: num(r.reviewsText) || 0, sponsored: r.sponsored });
      }
      S(`page ${n}: ${rows.length} results (${books.length} books so far)`);
      if (!rows.length) break;
      await jitter(1500, 3500);
    }

    if (details) {
      const todo = books.filter(b => !b.sponsored).slice(0, maxDetails);
      let k = 0;
      for (const b of todo) {
        k++;
        try {
          await page.goto(`https://${m.domain}/dp/${b.asin}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
          if (await blocked(page)) { S('robot check on a book page: stopping details here (search data is kept)'); break; }
          const d = await readDetails(page);
          const main = d.ranks[0];
          Object.assign(b, {
            bsr: main ? num(main.rank) : null, bsrCategory: main ? main.cat : '',
            subRanks: d.ranks.slice(1).map(r => `#${r.rank} ${r.cat}`).join(' | '),
            published: d.published, publisher: d.publisher, pageCount: num(d.pages), language: d.language, dimensions: d.dimensions,
            indie: /independently published|createspace|kindle direct/i.test(d.publisher) || !d.publisher,
          });
        } catch (e) { b.error = e.message.split('\n')[0]; }
        if (k % 5 === 0 || k === todo.length) S(`book pages ${k}/${todo.length}`);
        await jitter(1200, 3000);
      }
    }
  } finally { await ctx.close().catch(() => {}); }

  writeJ(path.join(project, 'books.json'), { keyword: p.keyword, market: p.market || 'us', scannedAt: new Date().toISOString(), books });
  const cols = ['position', 'asin', 'title', 'author', 'format', 'price', 'rating', 'reviews', 'bsr', 'bsrCategory', 'published', 'pageCount', 'publisher', 'indie', 'sponsored', 'url'];
  require('fs').writeFileSync(path.join(project, 'books.csv'), toCsv(books, cols));
  S(`DONE ${books.length} books -> books.json`);
}

main().catch(e => { S('ERROR ' + e.message); process.exitCode = 1; });
