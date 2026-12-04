#!/usr/bin/env node
// Opens a file (the niche report) in the default browser.
const { spawn } = require('child_process'), f = process.argv[2];
const cmd = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', f]] : process.platform === 'darwin' ? ['open', [f]] : ['xdg-open', [f]];
try { spawn(cmd[0], cmd[1], { detached: true, stdio: 'ignore' }).unref(); console.log('open: ' + f); } catch (e) { console.log('open: could not open ' + f + ' (' + e.message + ')'); }
