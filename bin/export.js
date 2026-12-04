#!/usr/bin/env node
// Copies the finished report and tables from the hidden project folder to <studio>/<Niche>/ for the customer.
const fs = require('fs'), path = require('path');
const { readJ, studio } = require('../engine/common');
const project = process.argv[2], p = readJ(path.join(project, 'project.json'), {});
const dest = path.join(studio(), (p.title || p.keyword || 'Niche').replace(/[<>:"/\\|?*]/g, '').trim());
fs.mkdirSync(dest, { recursive: true });
const files = { 'report.html': 'Niche report.html', 'analysis.csv': 'Books.csv', 'keywords.csv': 'Keywords.csv', 'ideas.md': 'Title ideas.md', 'trademark.md': 'Trademark check.md', 'review-audit.md': 'Review audit.md', 'platforms.md': 'Across platforms.md' };
for (const [a, b] of Object.entries(files)) if (fs.existsSync(path.join(project, a))) fs.copyFileSync(path.join(project, a), path.join(dest, b));
console.log('export: DONE ' + dest);
