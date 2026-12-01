// K-LQA Lint engine — Korean localization QA rules. Pure functions, no I/O.
(function (root) {
  const HANGUL_START = 0xac00, HANGUL_END = 0xd7a3;
  const isHangul = ch => { const c = ch && ch.charCodeAt(0); return c >= HANGUL_START && c <= HANGUL_END; };
  // final consonant index (0 = none), 8 = ㄹ
  const jong = ch => (ch.charCodeAt(0) - HANGUL_START) % 28;
  // digit readings: does Korean reading of last digit end with batchim? (일,삼,육,칠,팔,십 yes; 이,사,오,구 no; 0 영 yes)
  const DIGIT_BATCHIM = { '0': true, '1': true, '2': false, '3': true, '4': false, '5': false, '6': true, '7': true, '8': true, '9': false };
  const DIGIT_RIEUL = { '1': true, '7': true, '8': true };

  const PH_RE = /%\{\w+\}|\{\{\s*[\w.]+\s*\}\}|\{[\w.]*(?::[^}]*)?\}|%(?:\d+\$)?[-+ 0#]*\d*(?:\.\d+)?[sdifuxXc@]|\$\{[\w.]+\}|<\/?[a-zA-Z][\w-]*[^>]*>|\[[a-zA-Z_][\w]*\]/g;

  function placeholders(s) { return (String(s).match(PH_RE) || []).map(p => p.replace(/\s+/g, '')); }

  function multisetDiff(a, b) {
    const m = new Map(); a.forEach(x => m.set(x, (m.get(x) || 0) + 1)); b.forEach(x => m.set(x, (m.get(x) || 0) - 1));
    const missing = [], extra = [];
    m.forEach((v, k) => { for (let i = 0; i < v; i++) missing.push(k); for (let i = 0; i < -v; i++) extra.push(k); });
    return { missing, extra };
  }

  // Particle pairs: [withBatchim, withoutBatchim]
  const PAIRS = [['을', '를'], ['이', '가'], ['은', '는'], ['과', '와'], ['이랑', '랑'], ['아', '야'], ['으로', '로']];
  const PARTICLE_AFTER_PH = /(\{\{\s*[\w.]+\s*\}\}|\{[\w.]*(?::[^}]*)?\}|%(?:\d+\$)?[-+ 0#]*\d*(?:\.\d+)?[sdifuxXc@]|\$\{[\w.]+\})(으로|을|를|이|가|은|는|과|와|로)(?![가-힣(])/g;

  // words ending in 을 after vowel syllable that are legit nouns
  const EUL_WHITELIST = new Set(['가을', '마을', '고을', '노을', '나을', '지을', '이을', '부을', '그을', '저을', '휘저을', '덧붙을']);

  function checkParticlesLiteral(t) {
    const out = [];
    // tokens of Hangul/digits
    const re = /([가-힣0-9]+)/g; let m;
    while ((m = re.exec(t))) {
      const w = m[1];
      if (w.length < 2) continue;
      const last = w.slice(-1), prev = w.slice(-2, -1);
      const prevHasB = isHangul(prev) ? jong(prev) !== 0 : (/\d/.test(prev) ? DIGIT_BATCHIM[prev] : null);
      if (prevHasB === null) continue;
      const isDigitPrev = /\d/.test(prev);
      // 를 after batchim: almost always wrong
      if (last === '를' && prevHasB) out.push({ word: w, fix: w.slice(0, -1) + '을', rule: '을/를' });
      // 와 after batchim
      else if (last === '와' && prevHasB && w.length <= 6 && !/(에게와|하와)$/.test(w)) out.push({ word: w, fix: w.slice(0, -1) + '과', rule: '과/와' });
      // 을 after vowel (exclude whitelist and verb forms)
      else if (last === '을' && !prevHasB && !EUL_WHITELIST.has(w) && !EUL_WHITELIST.has(w.slice(-2))) out.push({ word: w, fix: w.slice(0, -1) + '를', rule: '을/를' });
      // digits + 이/가 , 은/는
      else if (isDigitPrev && (last === '가' || last === '는') && prevHasB) out.push({ word: w, fix: w.slice(0, -1) + (last === '가' ? '이' : '은'), rule: last === '가' ? '이/가' : '은/는' });
      else if (isDigitPrev && (last === '이' || last === '은') && !prevHasB) out.push({ word: w, fix: w.slice(0, -1) + (last === '이' ? '가' : '는'), rule: last === '이' ? '이/가' : '은/는' });
      // 으로 after vowel or ㄹ
      if (w.length >= 3 && w.endsWith('으로')) {
        const p = w.slice(-3, -2);
        if (isHangul(p) && (jong(p) === 0 || jong(p) === 8)) out.push({ word: w, fix: w.slice(0, -2) + '로', rule: '으로/로' });
        else if (/\d/.test(p) && (!DIGIT_BATCHIM[p] || DIGIT_RIEUL[p])) out.push({ word: w, fix: w.slice(0, -2) + '로', rule: '으로/로' });
      }
    }
    return out;
  }

  const SPELLING = [
    [/되요/g, '돼요'], [/됬/g, '됐'], [/안되요/g, '안 돼요'], [/몇일/g, '며칠'], [/웬지/g, '왠지'], [/금새/g, '금세'],
    [/할께/g, '할게'], [/할껄/g, '할걸'], [/줄께/g, '줄게'], [/오랫만/g, '오랜만'], [/희안/g, '희한'], [/어의없/g, '어이없'],
    [/역활/g, '역할'], [/일일히/g, '일일이'], [/깨끗히/g, '깨끗이'], [/설레임/g, '설렘'], [/왠만/g, '웬만'], [/로써 사용/g, '로서 사용'],
    [/어떻해/g, '어떡해'], [/바램/g, '바람'], [/명예회손/g, '명예훼손'], [/낳아지/g, '나아지'], [/않되/g, '안 되'], [/돼다/g, '되다'],
    [/되서/g, '돼서'], [/들어나/g, '드러나'], [/짜집기/g, '짜깁기'], [/구지/g, '굳이'], [/궁굼/g, '궁금'], [/설겆이/g, '설거지']
  ];

  // speech level detection on sentence endings
  function speechLevel(t) {
    const s = t.replace(PH_RE, 'X').trim();
    if (!/[가-힣]/.test(s)) return null;
    const ends = s.split(/[.!?。\n]+/).map(x => x.trim()).filter(Boolean);
    const levels = new Set();
    for (const e of ends) {
      if (/(습니다|읍니다|ㅂ니다|십시오|입니다|합니다|됩니다|습니까|니까)$/.test(e) || /[가-힣]니다$/.test(e)) levels.add('formal');
      // requests (-세요, -주세요) and soft questions (-나요) sit naturally beside 합니다체 in Korean UI, so they do not set a level
      else if (/(세요|나요)$/.test(e)) continue;
      else if (/([가-힣]요|죠)$/.test(e)) levels.add('polite');
      // plain: clear verbal endings only. Noun-style status lines (완료됨, 일시정지, 없음) are a neutral UI style and are not counted.
      else if ((/[가-힣]다$/.test(e) && !/니다$/.test(e)) || /(하라|해라|하자|냐|니\?|어\?|았어|었어|했어|할게|할래|거야|잖아)$/.test(e)) levels.add('plain');
    }
    if (!levels.size) return null;
    return levels.size === 1 ? [...levels][0] : 'mixed';
  }

  function displayWidth(s) { let w = 0; for (const ch of String(s)) w += /[ᄀ-ᇿ　-鿿가-힣＀-￯]/.test(ch) ? 2 : 1; return w; }

  function lint(rows, opts) {
    opts = Object.assign({ maxRatio: 2, glossary: [], expectLevel: 'auto' }, opts || {});
    const issues = [];
    const add = (row, sev, code, msg, fix) => issues.push({ key: row.key, severity: sev, code, message: msg, fix: fix || '', source: row.source, target: row.target });
    // determine majority level
    const lvCount = { formal: 0, polite: 0, plain: 0 };
    rows.forEach(r => { const l = speechLevel(r.target || ''); if (l && lvCount[l] !== undefined) lvCount[l]++; });
    let major = opts.expectLevel;
    if (major === 'auto') { major = Object.keys(lvCount).sort((a, b) => lvCount[b] - lvCount[a])[0]; if (!lvCount[major]) major = null; }
    const termMap = new Map();

    for (const r of rows) {
      const s = String(r.source ?? ''), t = String(r.target ?? '');
      if (!t.trim()) { if (s.trim()) add(r, 'error', 'EMPTY', 'Translation is empty.'); continue; }
      // untranslated
      if (/[A-Za-z]{3,}/.test(s.replace(PH_RE, '')) && !/[가-힣]/.test(t) && t.replace(PH_RE, '').trim() === s.replace(PH_RE, '').trim()) add(r, 'warning', 'UNTRANSLATED', 'Target is identical to source and contains no Korean.');
      // placeholders
      const d = multisetDiff(placeholders(s), placeholders(t));
      if (d.missing.length) add(r, 'error', 'PH_MISSING', 'Placeholder missing in target: ' + d.missing.join(', '));
      if (d.extra.length) add(r, 'error', 'PH_EXTRA', 'Placeholder not in source: ' + d.extra.join(', '));
      // hardcoded particle after variable
      let m; PARTICLE_AFTER_PH.lastIndex = 0;
      while ((m = PARTICLE_AFTER_PH.exec(t))) {
        const p = m[2]; const pair = PAIRS.find(x => x.includes(p));
        const fix = pair ? m[1] + pair[0] + '(' + pair[1] + ')' : '';
        add(r, 'warning', 'JOSA_VARIABLE', `Fixed particle "${p}" after variable ${m[1]}. It breaks when the value ends differently.`, fix ? 'Use ' + fix + ' or a josa-aware formatter' : '');
      }
      // literal particle errors
      for (const e of checkParticlesLiteral(t.replace(PH_RE, ' '))) add(r, 'warning', 'JOSA', `Particle "${e.rule}" looks wrong in "${e.word}".`, e.fix);
      // spelling
      for (const [re, fix] of SPELLING) { re.lastIndex = 0; const mm = t.match(re); if (mm) add(r, 'warning', 'SPELLING', `Common misspelling "${mm[0]}".`, fix); }
      // speech level
      const lv = speechLevel(t);
      if (lv === 'mixed') add(r, 'warning', 'LEVEL_MIXED', 'Speech levels are mixed inside one string.');
      else if (lv && major && lv !== major) add(r, 'info', 'LEVEL_DIFF', `Speech level "${lv}" differs from the file's main level "${major}".`);
      // length
      const sw = displayWidth(s), tw = displayWidth(t);
      if (sw >= 4 && tw > sw * opts.maxRatio) add(r, 'info', 'LENGTH', `Target is ${(tw / sw).toFixed(1)}x the source width. It may overflow the UI.`);
      // whitespace and punctuation
      if (/^\s/.test(s) !== /^\s/.test(t) || /\s$/.test(s) !== /\s$/.test(t)) add(r, 'warning', 'WHITESPACE_EDGE', 'Leading or trailing space differs from source.');
      if (/ {2,}/.test(t) && !/ {2,}/.test(s)) add(r, 'info', 'DOUBLE_SPACE', 'Double space in target.');
      const endS = s.trim().slice(-1), endT = t.trim().slice(-1);
      const P = '?!:…';
      if (P.includes(endS) && endS !== endT && !(endS === '…' && endT === '.')) add(r, 'info', 'PUNCT_END', `Source ends with "${endS}" but target ends with "${endT}".`);
      if ((s.match(/\n/g) || []).length !== (t.match(/\n/g) || []).length) add(r, 'warning', 'NEWLINES', 'Line break count differs from source.');
      // glossary
      for (const g of opts.glossary) {
        if (!g.source || !g.target) continue;
        const inS = new RegExp('\\b' + g.source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(s);
        if (inS && !t.includes(g.target)) add(r, 'warning', 'GLOSSARY', `"${g.source}" should be translated as "${g.target}".`);
      }
      // consistency: same source, different target
      const k = s.trim();
      if (k) { if (!termMap.has(k)) termMap.set(k, new Set()); termMap.get(k).add(t.trim()); }
    }
    for (const r of rows) { const set = termMap.get(String(r.source ?? '').trim()); if (set && set.size > 1) add(r, 'info', 'INCONSISTENT', `Same source has ${set.size} different translations.`); }
    return { issues, summary: { rows: rows.length, error: issues.filter(i => i.severity === 'error').length, warning: issues.filter(i => i.severity === 'warning').length, info: issues.filter(i => i.severity === 'info').length, mainLevel: major } };
  }

  // ---- parsers ----
  function flatten(obj, prefix, out) {
    out = out || {};
    for (const [k, v] of Object.entries(obj || {})) {
      const key = prefix ? prefix + '.' + k : k;
      if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out); else out[key] = Array.isArray(v) ? v.join('\n') : String(v);
    }
    return out;
  }
  function fromJsonPair(srcText, tgtText) {
    const s = flatten(JSON.parse(srcText)), t = flatten(JSON.parse(tgtText));
    const keys = [...new Set([...Object.keys(s), ...Object.keys(t)])];
    return keys.map(k => ({ key: k, source: s[k] ?? '', target: t[k] ?? '' }));
  }
  function parseCSV(text) {
    const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === ',' || c === '\t') { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
      else f += c;
    }
    if (f || row.length) { row.push(f); rows.push(row); }
    return rows.filter(r => r.some(x => x !== ''));
  }
  function fromCSV(text) {
    const rows = parseCSV(text.replace(/^﻿/, ''));
    if (!rows.length) return [];
    const h = rows[0].map(x => x.trim().toLowerCase());
    let ki = h.findIndex(x => ['key', 'id', 'string_id', 'name'].includes(x));
    let si = h.findIndex(x => ['source', 'en', 'en-us', 'english', 'src'].includes(x));
    let ti = h.findIndex(x => ['target', 'ko', 'ko-kr', 'korean', 'tgt', 'translation'].includes(x));
    let body = rows.slice(1);
    if (si < 0 || ti < 0) { ki = rows[0].length >= 3 ? 0 : -1; si = ki === 0 ? 1 : 0; ti = si + 1; body = rows; }
    return body.map((r, i) => ({ key: ki >= 0 ? r[ki] : String(i + 1), source: r[si] ?? '', target: r[ti] ?? '' }));
  }
  function toCSV(issues) {
    const esc = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    return ['key,severity,code,message,suggestion,source,target'].concat(issues.map(i => [i.key, i.severity, i.code, i.message, i.fix, i.source, i.target].map(esc).join(','))).join('\n');
  }

  const api = { lint, placeholders, speechLevel, fromJsonPair, fromCSV, toCSV, checkParticlesLiteral, displayWidth };
  if (typeof module !== 'undefined') module.exports = api; else root.KLQA = api;
})(this);
