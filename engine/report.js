#!/usr/bin/env node
// Report Writer's tool: builds <project>/report.html (one-page niche dashboard, sortable, export CSV) from the team's files:
// analysis.json, keywords.json, profit.json, verdict.md, ideas.md, trademark.md, review-audit.md (any missing file is skipped).
//   node report.js "<project>"     -> prints "report: DONE <path>"
const path = require('path'), fs = require('fs');
const { readJ, say } = require('./common');
const S = m => say('report', m);

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtN = n => n == null ? '–' : Number(n).toLocaleString('en-US');
const readMd = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };

// small markdown -> HTML (headings, lists, bold, tables, paragraphs)
function md(src) {
  const lines = src.replace(/\r/g, '').split('\n'), out = []; let list = null, table = null;
  const inline = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`(.+?)`/g, '<code>$1</code>').replace(/\*(.+?)\*/g, '<i>$1</i>');
  const close = () => { if (list) { out.push(`</${list}>`); list = null; } if (table) { out.push('</table>'); table = null; } };
  for (const l of lines) {
    let m;
    if (/^\s*\|/.test(l)) {
      if (/^\s*\|[\s:|-]+\|\s*$/.test(l)) continue;
      const cells = l.trim().replace(/^\||\|$/g, '').split('|').map(c => inline(c.trim()));
      if (!table) { close(); out.push('<table class="md">'); table = 1; out.push('<tr>' + cells.map(c => `<th>${c}</th>`).join('') + '</tr>'); }
      else out.push('<tr>' + cells.map(c => `<td>${c}</td>`).join('') + '</tr>');
    } else if ((m = /^(#{1,4})\s+(.*)/.exec(l))) { close(); const h = Math.min(4, m[1].length + 2); out.push(`<h${h}>${inline(m[2])}</h${h}>`); }
    else if ((m = /^\s*[-*]\s+(.*)/.exec(l))) { if (list !== 'ul') { close(); out.push('<ul>'); list = 'ul'; } out.push(`<li>${inline(m[1])}</li>`); }
    else if ((m = /^\s*\d+[.)]\s+(.*)/.exec(l))) { if (list !== 'ol') { close(); out.push('<ol>'); list = 'ol'; } out.push(`<li>${inline(m[1])}</li>`); }
    else if (!l.trim()) close();
    else { close(); out.push(`<p>${inline(l)}</p>`); }
  }
  close(); return out.join('\n');
}

function main() {
  const project = process.argv[2];
  if (!project) throw new Error('usage: node report.js "<project>"');
  const p = readJ(path.join(project, 'project.json'), {}), a = readJ(path.join(project, 'analysis.json'));
  if (!a) throw new Error('analysis.json is missing: run analyze.js first');
  const s = a.summary, kw = readJ(path.join(project, 'keywords.json')), pr = readJ(path.join(project, 'profit.json'));
  const sym = { uk: '£', de: '€', fr: '€', it: '€', es: '€', nl: '€', ca: 'C$', au: 'A$', jp: '¥' }[s.market] || '$';
  const color = s.nicheScore >= 65 ? '#0f9d76' : s.nicheScore >= 45 ? '#d98b0b' : '#d1453b';
  const tile = (label, value, hint = '') => `<div class="tile"><div class="v">${value}</div><div class="l">${esc(label)}</div>${hint ? `<div class="h">${esc(hint)}</div>` : ''}</div>`;
  const section = (title, file) => { const t = readMd(path.join(project, file)); return t ? `<section><h2>${esc(title)}</h2>${md(t)}</section>` : ''; };

  const rows = a.books.map(b => `<tr><td>${b.position}</td><td class="t"><a href="${esc(b.url)}" target="_blank">${esc(b.title)}</a><div class="au">${esc(b.author)}${b.sponsored ? ' · <span class="ad">AD</span>' : ''}${b.indie ? ' · indie' : ''}</div></td>
    <td>${esc(b.fmt)}</td><td data-v="${b.price ?? ''}">${b.price != null ? sym + b.price.toFixed(2) : '–'}</td><td data-v="${b.bsr ?? ''}">${fmtN(b.bsr)}</td>
    <td data-v="${b.salesMonth ?? ''}">${fmtN(b.salesMonth)}</td><td data-v="${b.revenueMonth ?? ''}">${b.revenueMonth != null ? sym + fmtN(b.revenueMonth) : '–'}</td>
    <td data-v="${b.reviews ?? ''}">${fmtN(b.reviews)}</td><td>${b.rating ?? '–'}</td><td data-v="${b.ageMonths ?? ''}">${esc(b.published || '–')}</td><td>${fmtN(b.pageCount)}</td></tr>`).join('\n');

  const kwRows = kw ? kw.keywords.slice(0, 60).map(k => `<tr><td>${esc(k.keyword)}</td><td data-v="${k.demand}"><div class="bar" style="width:${Math.min(100, k.demand)}%"></div>${k.demand}</td><td>${k.words}</td></tr>`).join('') : '';
  const prRows = pr ? (pr.scenarios || [pr]).map(x => `<tr><td>${esc(x.label || x.format)}</td><td>${sym}${x.price}</td><td>${x.pages ?? '–'}</td><td>${x.printCost != null ? sym + x.printCost : '–'}</td><td><b>${sym}${x.royaltyPerSale}</b></td>${(x.byBsr || []).map(r => `<td>${sym}${fmtN(Math.round(r.royaltyPerMonth))}</td>`).join('')}</tr>`).join('') : '';
  const prHead = pr ? ((pr.scenarios || [pr])[0].byBsr || []).map(r => `<th>BSR ${fmtN(r.bsr)}</th>`).join('') : '';

  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>OceanFinder · ${esc(s.keyword)}</title><style>
:root{--ink:#0d2233;--mut:#5b7183;--line:#dde6ee;--sea:#0b6e99;--bg:#f5f9fc}
*{box-sizing:border-box}body{margin:0;font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:var(--ink);background:var(--bg)}
header{background:linear-gradient(135deg,#063b5c,#0b6e99 60%,#1aa3b8);color:#fff;padding:28px 32px}
header h1{margin:0 0 4px;font-size:26px}header .sub{opacity:.85}
.score{display:inline-flex;align-items:center;gap:12px;margin-top:14px;background:#fff;color:var(--ink);border-radius:12px;padding:10px 16px}
.score b{font-size:32px;color:${color}}main{max-width:1200px;margin:0 auto;padding:24px}
.tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:12px;margin-bottom:24px}
.tile{background:#fff;border:1px solid var(--line);border-radius:10px;padding:14px}.tile .v{font-size:22px;font-weight:700}.tile .l{color:var(--mut);font-size:13px}.tile .h{color:var(--mut);font-size:12px}
section{background:#fff;border:1px solid var(--line);border-radius:12px;padding:18px 22px;margin-bottom:20px}h2{margin:0 0 12px;font-size:19px}
table{width:100%;border-collapse:collapse;font-size:13.5px}th,td{padding:7px 8px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
th{background:#eef4f8;cursor:pointer;user-select:none;position:sticky;top:0}td.t{max-width:380px}.au{color:var(--mut);font-size:12px}a{color:var(--sea);text-decoration:none}
.ad{background:#ffe7c2;color:#8a5200;border-radius:4px;padding:0 4px;font-size:11px}.bar{height:6px;background:#1aa3b8;border-radius:3px;margin-bottom:2px}
.tools{display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap}input,button{font:inherit;padding:6px 10px;border:1px solid var(--line);border-radius:8px;background:#fff}button{cursor:pointer;background:var(--sea);color:#fff;border:0}
.scroll{max-height:640px;overflow:auto}table.md{margin:8px 0}footer{color:var(--mut);font-size:12px;text-align:center;padding:24px}
</style></head><body>
<header><h1>🌊 ${esc(s.keyword)}</h1><div class="sub">Amazon ${esc(s.market.toUpperCase())} · ${s.books} books scanned · ${new Date().toLocaleDateString('en-US', { dateStyle: 'medium' })}</div>
<div class="score"><b>${s.nicheScore}</b><div><div><b style="font-size:16px;color:${color}">${esc(s.verdict)}</b></div><div style="font-size:12px;color:var(--mut)">Demand ${s.scores.demand} · Weak competition ${s.scores.weakCompetition} · Opening ${s.scores.opening} · Ad pressure ${s.scores.adPressure}</div></div></div></header>
<main>
<div class="tiles">
${tile('Median BSR (top 20)', fmtN(s.medianBsr))}${tile('Best BSR', fmtN(s.bestBsr))}${tile('Books under 100k BSR', `${s.under100k}/${s.withBsr}`)}
${tile('Median reviews', fmtN(s.medianReviews), 'lower = easier to compete')}${tile('Sellers with <100 reviews', s.lowReviewSellers, 'BSR under 100k')}
${tile('New sellers (<12 months)', s.newSellers)}${tile('Indie share', s.indieShare == null ? '–' : s.indieShare + '%')}${tile('Median price', s.medianPrice != null ? sym + s.medianPrice.toFixed(2) : '–')}
${tile('Est. sales / month (top 20)', fmtN(s.estSalesMonthTop20))}${tile('Est. revenue / month (top 20)', sym + fmtN(s.estRevenueMonthTop20))}${tile('Sponsored results', s.sponsoredShare + '%')}${tile('Avg rating', s.avgRating || '–')}
</div>
${section('Verdict', 'verdict.md')}
<section><h2>Books on the page</h2><div class="tools"><input id="q" placeholder="Filter titles…"><label><input type="checkbox" id="noads"> hide ads</label><button onclick="csv('books')">Export CSV</button></div>
<div class="scroll"><table id="books"><thead><tr><th>#</th><th>Title</th><th>Format</th><th>Price</th><th>BSR</th><th>Sales/mo</th><th>Revenue/mo</th><th>Reviews</th><th>★</th><th>Published</th><th>Pages</th></tr></thead><tbody>${rows}</tbody></table></div></section>
${kw ? `<section><h2>Keywords (Amazon suggestions)</h2><div class="tools"><button onclick="csv('kw')">Export CSV</button></div><div class="scroll"><table id="kw"><thead><tr><th>Keyword</th><th>Demand</th><th>Words</th></tr></thead><tbody>${kwRows}</tbody></table></div></section>` : ''}
${section('Across platforms', 'platforms.md')}${(() => { const pl = readJ(path.join(project, 'platforms.json')); return pl ? `<section><h2>Open the platforms</h2><div class="tools">${pl.platforms.map(x => `<a href="${esc(x.url)}" target="_blank"><button>${esc(x.name)}</button></a>`).join('')}</div></section>` : ''; })()}
${section('Title, subtitle & keyword ideas', 'ideas.md')}
${section('Trademark & copyright check', 'trademark.md')}
${section('Review audit', 'review-audit.md')}
${pr ? `<section><h2>Profit calculator (est. royalty / month)</h2><div class="scroll"><table><thead><tr><th>Scenario</th><th>Price</th><th>Pages</th><th>Print cost</th><th>Royalty/sale</th>${prHead}</tr></thead><tbody>${prRows}</tbody></table></div><p class="au">KDP rates are approximate: confirm in KDP's own calculator. Sales are estimated from BSR.</p></section>` : ''}
</main><footer>OceanFinder · sales and revenue are estimates from BSR, not Amazon data · OceanFinder is not affiliated with Amazon. Amazon and KDP are trademarks of Amazon.com, Inc.</footer>
<script>
document.querySelectorAll('th').forEach(th=>th.onclick=()=>{const t=th.closest('table'),b=t.tBodies[0],i=[...th.parentNode.children].indexOf(th),d=th.dataset.d=th.dataset.d==='a'?'d':'a';
const v=r=>{const c=r.children[i];const x=c.dataset.v;return x!==undefined&&x!==''?+x:c.textContent.trim().toLowerCase()};
[...b.rows].sort((x,y)=>{const a=v(x),c=v(y);const r=typeof a==='number'&&typeof c==='number'?a-c:String(a).localeCompare(String(c));return d==='a'?r:-r}).forEach(r=>b.appendChild(r))});
const f=()=>{const q=document.getElementById('q').value.toLowerCase(),n=document.getElementById('noads').checked;document.querySelectorAll('#books tbody tr').forEach(r=>{r.style.display=(r.textContent.toLowerCase().includes(q)&&!(n&&r.querySelector('.ad')))?'':'none'})};
document.getElementById('q').oninput=f;document.getElementById('noads').onchange=f;
function csv(id){const rows=[...document.querySelectorAll('#'+id+' tr')].filter(r=>r.style.display!=='none').map(r=>[...r.children].map(c=>'"'+c.innerText.replace(/\\s+/g,' ').trim().replace(/"/g,'""')+'"').join(','));
const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\\ufeff'+rows.join('\\n')],{type:'text/csv'}));a.download=id+'.csv';a.click()}
</script></body></html>`;
  const out = path.join(project, 'report.html');
  fs.writeFileSync(out, html);
  S('DONE ' + out);
}

try { main(); } catch (e) { S('ERROR ' + e.message); process.exitCode = 1; }
