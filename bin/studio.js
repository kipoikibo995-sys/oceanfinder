#!/usr/bin/env node
// The studio = the folder where niche reports are saved (default Documents/OceanFinder).
//   node studio.js              print it
//   node studio.js <folder>     use <folder> from now on
const fs = require('fs'), path = require('path');
const { CONFIG, readJ, writeJ, studio } = require('../engine/common');
const arg = process.argv[2];
if (arg) { const c = readJ(CONFIG, {}); c.studio = path.resolve(arg); writeJ(CONFIG, c); }
const s = studio(); fs.mkdirSync(path.join(s, '.projects'), { recursive: true }); console.log(s);
