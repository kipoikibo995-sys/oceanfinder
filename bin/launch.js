#!/usr/bin/env node
// OceanFinder launcher core (run by START after Node + Claude Code exist):
// 1) add the plugin to Claude Code  2) engine packages + Chrome check  3) studio folder with pre-approved permissions
// 4) open Claude Code in a new terminal window, in the studio folder, with /oceanfinder ready.
const fs = require('fs'), path = require('path'), os = require('os');
const { spawn, spawnSync } = require('child_process');
const APP = path.resolve(__dirname, '..');
const say = m => console.log('  ' + m);
const win = process.platform === 'win32';
const quote = a => win && /[\s&()^|<>]/.test(a) ? `"${a}"` : a;
const claude = args => {
  const r = spawnSync(quote('claude'), args.map(quote), { encoding: 'utf8', shell: win, windowsHide: true });
  if (r.status) say(`(claude ${args.slice(0, 2).join(' ')}: ${String(r.stderr || r.stdout || '').trim().split('\n').pop()})`);
  return r;
};

// 1) plugin (only when this version is not installed yet)
const VER = require(path.join(APP, '.claude-plugin', 'plugin.json')).version;
if (!fs.existsSync(path.join(os.homedir(), '.claude', 'plugins', 'cache', 'oceanfinder', 'oceanfinder', VER))) {
  say('Connecting OceanFinder to Claude…');
  claude(['plugin', 'marketplace', 'add', APP]); claude(['plugin', 'marketplace', 'update', 'oceanfinder']);
  claude(['plugin', 'install', 'oceanfinder@oceanfinder']); claude(['plugin', 'update', 'oceanfinder@oceanfinder']);
}

// 2) engine
say('Installing the research tools (one time)…');
const s = spawnSync(process.execPath, [path.join(APP, 'bin', 'setup.js')], { encoding: 'utf8' });
const out = (s.stdout || '') + (s.stderr || '');
if (!/READY/.test(out)) { say('✗ ' + (out.trim().split('\n').pop() || 'setup failed')); process.exit(1); }

// 3) studio folder: reports go here; the team's own commands are pre-approved so the customer isn't asked every time
const STUDIO = spawnSync(process.execPath, [path.join(APP, 'bin', 'studio.js')], { encoding: 'utf8' }).stdout.trim();
const settings = path.join(STUDIO, '.claude', 'settings.json');
fs.mkdirSync(path.dirname(settings), { recursive: true });
fs.writeFileSync(settings, JSON.stringify({
  permissions: { allow: ['Bash(node:*)', 'WebSearch', 'WebFetch', 'Read', 'Write(./.projects/**)', 'Edit(./.projects/**)'] },
}, null, 2));
fs.writeFileSync(path.join(STUDIO, 'CLAUDE.md'), `# OceanFinder studio\nThis folder holds KDP niche reports made by the OceanFinder team. To research a niche use /oceanfinder:oceanfinder <keyword>.\nAnswer in the customer's language.\n`);

// 4) open Claude Code in a new terminal window, in the studio
const first = '/oceanfinder:oceanfinder';
say('Opening Claude Code…');
if (win) {
  const ps1 = path.join(STUDIO, '.claude', 'open-claude.ps1');
  fs.writeFileSync(ps1, `$Host.UI.RawUI.WindowTitle = 'OceanFinder'\r\nSet-Location -LiteralPath '${STUDIO.replace(/'/g, "''")}'\r\nclaude '${first}'\r\n`);
  spawn('cmd', ['/c', 'start', '"OceanFinder"', 'powershell', '-NoExit', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', `"${ps1}"`],
    { detached: true, stdio: 'ignore', windowsVerbatimArguments: true }).unref();
} else if (process.platform === 'darwin') {
  const cmd = `cd ${JSON.stringify(STUDIO)} && export PATH=${JSON.stringify(process.env.PATH)} && claude ${JSON.stringify(first)}`;
  spawnSync('osascript', ['-e', `tell application "Terminal" to do script ${JSON.stringify(cmd)}`, '-e', 'tell application "Terminal" to activate']);
} else {
  say(`Run:  cd "${STUDIO}" && claude "${first}"`);
}
say('✓ Done. In the Claude window: sign in the first time, then type the niche you want to research.');
