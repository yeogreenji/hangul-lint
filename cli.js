#!/usr/bin/env node
// Hangul Lint CLI — check Korean localization files. Exit code 1 when errors (or warnings with --strict) are found.
const fs = require('fs'); const path = require('path');
const K = require('./lint.js');
const args = process.argv.slice(2);
const opt = { format: 'text', strict: false, level: 'auto', ratio: 2, glossary: null, out: null };
const files = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--json') opt.format = 'json'; else if (a === '--csv') opt.format = 'csv';
  else if (a === '--strict') opt.strict = true;
  else if (a === '--level') opt.level = args[++i];
  else if (a === '--max-ratio') opt.ratio = +args[++i];
  else if (a === '--glossary') opt.glossary = args[++i];
  else if (a === '--out') opt.out = args[++i];
  else if (a === '-h' || a === '--help') { help(); process.exit(0); }
  else files.push(a);
}
function help() {
  console.log(`Usage:
  hangul-lint <source.json> <ko.json> [options]   compare two JSON locale files
  hangul-lint <strings.csv> [options]              CSV/TSV with key,source,target columns
Options:
  --level polite|formal|plain   expected speech level (default: detect)
  --max-ratio N                 width ratio for overflow warning (default 2)
  --glossary file.csv           lines of "source,target" terms
  --json | --csv                machine-readable output
  --out file                    write report to file
  --strict                      exit 1 on warnings too (for CI)`);
}
if (!files.length) { help(); process.exit(2); }
let rows;
try {
  if (files.length >= 2) rows = K.fromJsonPair(fs.readFileSync(files[0], 'utf8'), fs.readFileSync(files[1], 'utf8'));
  else if (/\.json$/i.test(files[0])) { console.error('Give two JSON files: source and Korean.'); process.exit(2); }
  else rows = K.fromCSV(fs.readFileSync(files[0], 'utf8'));
} catch (e) { console.error('Could not read input: ' + e.message); process.exit(2); }
const glossary = opt.glossary ? fs.readFileSync(opt.glossary, 'utf8').split(/\r?\n/).map(l => l.split(/[,=]/)).filter(p => p.length >= 2).map(p => ({ source: p[0].trim(), target: p[1].trim() })) : [];
const r = K.lint(rows, { maxRatio: opt.ratio, expectLevel: opt.level, glossary });
let text;
if (opt.format === 'json') text = JSON.stringify(r, null, 2);
else if (opt.format === 'csv') text = K.toCSV(r.issues);
else {
  const order = { error: 0, warning: 1, info: 2 };
  text = r.issues.slice().sort((a, b) => order[a.severity] - order[b.severity]).map(i => `${i.severity.toUpperCase().padEnd(7)} ${i.key}  [${i.code}] ${i.message}${i.fix ? '  → ' + i.fix : ''}`).join('\n');
  text += `\n\n${r.summary.rows} strings · ${r.summary.error} errors · ${r.summary.warning} warnings · ${r.summary.info} info`;
}
if (opt.out) fs.writeFileSync(opt.out, text); else console.log(text);
process.exit(r.summary.error || (opt.strict && r.summary.warning) ? 1 : 0);
