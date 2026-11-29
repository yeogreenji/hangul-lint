// Hangul Lint Pro — extra parsers, Korean subtitle QA and Gumroad membership license check.
// Pure functions except verifyLicense (network) and the cache helpers (localStorage). Works in browser and Node.
(function (root) {
  // ---------- XML helpers ----------
  const decodeXml = s => String(s)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&amp;/g, '&');
  // inline tags inside XLIFF segments (<x/>, <g>, <ph>) are kept as {tag} markers so placeholder checks still work
  const inlineXliff = s => String(s).replace(/<(x|ph|bx|ex|it)\b[^>]*\bid="([^"]+)"[^>]*\/?>(?:[\s\S]*?<\/\1>)?/g, '{$1:$2}').replace(/<\/?(g|mrk|pc)\b[^>]*>/g, '');
  const attr = (tag, name) => { const m = new RegExp('\\b' + name + '="([^"]*)"').exec(tag); return m ? decodeXml(m[1]) : ''; };

  // XLIFF 1.2 (<trans-unit><source><target>) and XLIFF 2.x (<unit><segment><source><target>)
  function fromXLIFF(text) {
    const rows = [];
    const re12 = /<trans-unit\b([^>]*)>([\s\S]*?)<\/trans-unit>/g; let m;
    while ((m = re12.exec(text))) {
      const id = attr(m[1], 'resname') || attr(m[1], 'id');
      const s = /<source\b[^>]*>([\s\S]*?)<\/source>/.exec(m[2]), t = /<target\b[^>]*>([\s\S]*?)<\/target>/.exec(m[2]);
      rows.push({ key: id, source: s ? decodeXml(inlineXliff(s[1])) : '', target: t ? decodeXml(inlineXliff(t[1])) : '' });
    }
    if (rows.length) return rows;
    const re2 = /<unit\b([^>]*)>([\s\S]*?)<\/unit>/g;
    while ((m = re2.exec(text))) {
      const id = attr(m[1], 'name') || attr(m[1], 'id');
      const segs = [...m[2].matchAll(/<segment\b[^>]*>([\s\S]*?)<\/segment>/g)];
      segs.forEach((sg, i) => {
        const s = /<source\b[^>]*>([\s\S]*?)<\/source>/.exec(sg[1]), t = /<target\b[^>]*>([\s\S]*?)<\/target>/.exec(sg[1]);
        rows.push({ key: segs.length > 1 ? id + '#' + (i + 1) : id, source: s ? decodeXml(inlineXliff(s[1])) : '', target: t ? decodeXml(inlineXliff(t[1])) : '' });
      });
    }
    return rows;
  }

  // Gettext PO: msgctxt/msgid/msgstr (+ msgid_plural/msgstr[n]). Header entry (empty msgid) is skipped.
  function fromPO(text) {
    const rows = []; let cur = null, field = null;
    const unq = s => JSON.parse('"' + s.replace(/^"|"$/g, '').replace(/\\(?!["\\nrt])/g, '\\\\') + '"');
    const flush = () => {
      if (!cur || cur.msgid === undefined) return;
      if (cur.msgid === '' && !cur.ctx) { cur = null; return; }
      const base = (cur.ctx ? cur.ctx + '|' : '') + cur.msgid;
      if (cur.plural !== undefined) {
        Object.keys(cur.strs).sort().forEach(n => rows.push({ key: base + '[' + n + ']', source: n === '0' ? cur.msgid : cur.plural, target: cur.strs[n] }));
      } else rows.push({ key: base, source: cur.msgid, target: cur.strs.s || '' });
      cur = null;
    };
    for (const raw of text.replace(/\r/g, '').split('\n')) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) { if (!line && cur && cur.msgid !== undefined) flush(); continue; }
      let m;
      if ((m = /^msgctxt\s+(".*")$/.exec(line))) { flush(); cur = { strs: {}, ctx: unq(m[1]) }; field = 'ctx'; }
      else if ((m = /^msgid\s+(".*")$/.exec(line))) { if (cur && cur.msgid !== undefined) flush(); cur = cur || { strs: {} }; cur.msgid = unq(m[1]); field = 'msgid'; }
      else if ((m = /^msgid_plural\s+(".*")$/.exec(line))) { cur.plural = unq(m[1]); field = 'plural'; }
      else if ((m = /^msgstr\s+(".*")$/.exec(line))) { cur.strs.s = unq(m[1]); field = 's'; }
      else if ((m = /^msgstr\[(\d+)\]\s+(".*")$/.exec(line))) { cur.strs[m[1]] = unq(m[2]); field = m[1]; }
      else if (/^".*"$/.test(line) && cur) {
        const v = unq(line);
        if (field === 'ctx') cur.ctx += v; else if (field === 'msgid') cur.msgid += v; else if (field === 'plural') cur.plural += v; else cur.strs[field] = (cur.strs[field] || '') + v;
      }
    }
    flush();
    return rows;
  }

  // Android strings.xml pair (values/strings.xml + values-ko/strings.xml)
  function androidMap(text) {
    const out = {}; let m;
    const unesc = s => decodeXml(s.replace(/^"([\s\S]*)"$/, '$1')).replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/\\n/g, '\n').replace(/\\@/g, '@').replace(/\\\?/g, '?');
    const reS = /<string\b([^>]*)>([\s\S]*?)<\/string>/g;
    while ((m = reS.exec(text))) { if (attr(m[1], 'translatable') === 'false') continue; out[attr(m[1], 'name')] = unesc(m[2]); }
    const reP = /<plurals\b([^>]*)>([\s\S]*?)<\/plurals>/g;
    while ((m = reP.exec(text))) {
      const n = attr(m[1], 'name'); let q; const reI = /<item\b([^>]*)>([\s\S]*?)<\/item>/g;
      while ((q = reI.exec(m[2]))) out[n + '[' + attr(q[1], 'quantity') + ']'] = unesc(q[2]);
    }
    return out;
  }
  // iOS Localizable.strings pair ("key" = "value";)
  function stringsMap(text) {
    const out = {}; const re = /"((?:[^"\\]|\\.)*)"\s*=\s*"((?:[^"\\]|\\.)*)"\s*;/g; let m;
    const un = s => s.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    const clean = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    while ((m = re.exec(clean))) out[un(m[1])] = un(m[2]);
    return out;
  }
  function pairMaps(src, tgt) {
    const keys = [...new Set([...Object.keys(src), ...Object.keys(tgt)])];
    // plural quantities differ by language (Korean uses only "other"); compare ko "other" with source "other"
    return keys.filter(k => !(k.endsWith(']') && !(k in tgt) && /\[(one|two|few|many|zero)\]$/.test(k)))
      .map(k => ({ key: k, source: src[k] ?? '', target: tgt[k] ?? '' }));
  }
  const fromAndroidPair = (s, t) => pairMaps(androidMap(s), androidMap(t));
  const fromStringsPair = (s, t) => pairMaps(stringsMap(s), stringsMap(t));

  // Detect format from file name and content
  function detectFormat(name, text) {
    const n = String(name || '').toLowerCase(), t = String(text || '').slice(0, 2000);
    if (/\.(xlf|xliff)$/.test(n) || /<xliff\b/.test(t)) return 'xliff';
    if (/\.(po|pot)$/.test(n) || /^\s*msgid\s+"/m.test(t)) return 'po';
    if (/\.(srt)$/.test(n) || /^\d+\s*\r?\n\d\d:\d\d:\d\d[,.]\d{3}\s*-->/m.test(t)) return 'srt';
    if (/\.vtt$/.test(n) || /^WEBVTT/.test(t)) return 'vtt';
    if (/\.strings$/.test(n)) return 'strings';
    if (/\.xml$/.test(n) || /<resources\b/.test(t)) return 'android';
    if (/\.json$/.test(n) || /^\s*[{[]/.test(t)) return 'json';
    return 'csv';
  }

  // ---------- Subtitles (SRT / WebVTT) ----------
  const toMs = (h, m, s, ms) => ((+h * 60 + +m) * 60 + +s) * 1000 + +String(ms).padEnd(3, '0');
  function parseSubs(text) {
    const cues = []; const blocks = String(text).replace(/^\uFEFF/, '').replace(/\r/g, '').split(/\n{2,}/);
    const TS = /(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})\s*-->\s*(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})/;
    let n = 0;
    for (const b of blocks) {
      const lines = b.split('\n'); const ti = lines.findIndex(l => TS.test(l));
      if (ti < 0) continue;
      const m = TS.exec(lines[ti]); n++;
      const id = ti > 0 && /^\s*\d+\s*$/.test(lines[ti - 1]) ? lines[ti - 1].trim() : String(n);
      cues.push({ id, start: toMs(m[1] || 0, m[2], m[3], m[4]), end: toMs(m[5] || 0, m[6], m[7], m[8]), lines: lines.slice(ti + 1).filter(l => l.trim() !== '') });
    }
    return cues;
  }
  // Netflix Korean Timed Text Style Guide counting: Hangul/CJK = 1, Latin letters, digits, spaces and punctuation = 0.5
  function koSubChars(s) {
    let c = 0;
    for (const ch of String(s).replace(/<[^>]+>|\{\\[^}]*\}/g, '')) c += /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3\u3040-\u30ff\u4e00-\u9fff]/.test(ch) ? 1 : 0.5;
    return c;
  }
  const SUB_DEFAULTS = { maxChars: 16, maxLines: 2, cps: 12, minMs: 833, maxMs: 7000, minGapMs: 0 };
  const SUB_PRESETS = { 'netflix-adult': { cps: 12 }, 'netflix-kids': { cps: 9 }, 'netflix-sdh-adult': { cps: 14 }, 'netflix-sdh-kids': { cps: 11 } };
  function lintSubs(cues, opts) {
    const o = Object.assign({}, SUB_DEFAULTS, SUB_PRESETS[(opts || {}).preset] || {}, opts || {});
    const issues = []; const add = (c, sev, code, msg, fix) => issues.push({ key: '#' + c.id, severity: sev, code, message: msg, fix: fix || '', source: fmt(c.start) + ' → ' + fmt(c.end), target: c.lines.join(' / ') });
    cues.forEach((c, i) => {
      const dur = c.end - c.start, text = c.lines.join(' ');
      if (dur <= 0) add(c, 'error', 'SUB_TIME', 'End time is not after start time.');
      if (i > 0 && c.start < cues[i - 1].end) add(c, 'error', 'SUB_OVERLAP', `Overlaps the previous subtitle by ${cues[i - 1].end - c.start} ms.`);
      else if (i > 0 && o.minGapMs > 0 && c.start - cues[i - 1].end < o.minGapMs && c.start - cues[i - 1].end > 0) add(c, 'info', 'SUB_GAP', `Gap to previous subtitle is ${c.start - cues[i - 1].end} ms (minimum ${o.minGapMs} ms).`);
      if (!text.trim()) { add(c, 'error', 'SUB_EMPTY', 'Subtitle has no text.'); return; }
      if (c.lines.length > o.maxLines) add(c, 'error', 'SUB_LINES', `${c.lines.length} lines. Maximum is ${o.maxLines}.`);
      c.lines.forEach((l, li) => { const n = koSubChars(l); if (n > o.maxChars) add(c, 'warning', 'SUB_CPL', `Line ${li + 1} has ${n} characters. Limit is ${o.maxChars}.`); });
      if (dur > 0 && dur < o.minMs) add(c, 'warning', 'SUB_SHORT', `Shown for ${dur} ms. Minimum is ${o.minMs} ms.`);
      if (dur > o.maxMs) add(c, 'warning', 'SUB_LONG', `Shown for ${(dur / 1000).toFixed(2)} s. Maximum is ${o.maxMs / 1000} s.`);
      const chars = c.lines.reduce((a, l) => a + koSubChars(l), 0);
      if (dur > 0) { const cps = chars / (dur / 1000); if (cps > o.cps) add(c, 'warning', 'SUB_CPS', `Reading speed ${cps.toFixed(1)} characters per second. Limit is ${o.cps}.`); }
      c.lines.forEach((l, li) => {
        if (/[.,]$/.test(l.trim()) && !/\.\.\.$|…$/.test(l.trim())) add(c, 'warning', 'SUB_END_PUNCT', `Line ${li + 1} ends with a period or comma.`, 'Remove the final period or comma');
        if (/\.\.\./.test(l)) add(c, 'info', 'SUB_ELLIPSIS', 'Three periods used as an ellipsis.', 'Use the single character …');
        if (/<i>|<\/i>|\{\\i1\}/.test(l)) add(c, 'info', 'SUB_ITALIC', 'Italics are not used in Korean subtitles.');
      });
      if (c.lines.length === 2 && /^-/.test(c.lines[0]) !== /^-/.test(c.lines[1])) add(c, 'info', 'SUB_DIALOGUE', 'Only one line starts with a dialogue dash.');
      c.lines.filter(l => /^-\S/.test(l)).forEach(() => add(c, 'info', 'SUB_DASH_SPACE', 'Dialogue dash should be followed by a space.', '- '));
    });
    return { issues, summary: { rows: cues.length, error: issues.filter(i => i.severity === 'error').length, warning: issues.filter(i => i.severity === 'warning').length, info: issues.filter(i => i.severity === 'info').length } };
  }
  // Korean text of each cue as rows, so the general Korean rules (particles, spelling, mixed levels) can run too
  const subsToRows = cues => cues.map(c => ({ key: '#' + c.id, source: '', target: c.lines.join('\n') }));
  function fmt(ms) { const p = (n, w) => String(n).padStart(w, '0'); return `${p(Math.floor(ms / 3600000), 2)}:${p(Math.floor(ms / 60000) % 60, 2)}:${p(Math.floor(ms / 1000) % 60, 2)},${p(ms % 1000, 3)}`; }

  // ---------- Report ----------
  const escH = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function toHTMLReport(result, meta) {
    meta = meta || {};
    const rows = result.issues.map(i => `<tr><td class="${i.severity}">${i.severity}</td><td>${escH(i.key)}</td><td>${i.code}</td><td>${escH(i.message)}</td><td>${escH(i.fix)}</td><td>${escH(i.source)}</td><td>${escH(i.target)}</td></tr>`).join('');
    return `<!doctype html><meta charset="utf-8"><title>Hangul Lint report</title><style>body{font:14px system-ui,sans-serif;margin:24px;color:#1b2130}table{border-collapse:collapse;width:100%}td,th{border:1px solid #dde1e8;padding:6px;text-align:left;vertical-align:top}.error{color:#c62f3b}.warning{color:#b06a00}.info{color:#3b6ea8}</style><h1>Hangul Lint report</h1><p>${escH(meta.file || '')} · ${escH(meta.date || '')} · ${result.summary.rows} items · ${result.summary.error} errors · ${result.summary.warning} warnings · ${result.summary.info} info</p><table><tr><th>Severity</th><th>Key</th><th>Rule</th><th>Message</th><th>Suggestion</th><th>Source</th><th>Target</th></tr>${rows}</table>`;
  }
  // Excel opens UTF-8 CSV correctly only with a BOM
  const withBOM = csv => '\uFEFF' + csv;

  // ---------- License (Gumroad membership) ----------
  const CACHE_KEY = 'hlpro.license.v1';
  const CACHE_DAYS = 7;
  // Decide access from a Gumroad /v2/licenses/verify response. Pure, so it can be tested without network.
  function licenseStatus(resp, now) {
    now = now || Date.now();
    if (!resp || !resp.success || !resp.purchase) return { ok: false, reason: 'invalid' };
    const p = resp.purchase;
    if (p.refunded) return { ok: false, reason: 'refunded' };
    if (p.chargebacked || p.disputed) return { ok: false, reason: 'chargeback' };
    for (const f of ['subscription_ended_at', 'subscription_cancelled_at', 'subscription_failed_at']) {
      // Gumroad sets these to the date access ends. Access stays until that moment.
      if (p[f] && Date.parse(p[f]) <= now) return { ok: false, reason: f.replace('subscription_', '').replace('_at', '') };
    }
    const until = ['subscription_ended_at', 'subscription_cancelled_at', 'subscription_failed_at'].map(f => p[f] && Date.parse(p[f])).filter(Boolean);
    return { ok: true, reason: 'active', email: p.email || '', endsAt: until.length ? Math.min(...until) : null, tier: (p.variants || '').toString() };
  }
  async function verifyLicense(key, productId, fetchFn) {
    fetchFn = fetchFn || root.fetch.bind(root);
    const body = new URLSearchParams({ product_id: productId, license_key: String(key).trim(), increment_uses_count: 'false' });
    let resp;
    try {
      const r = await fetchFn('https://api.gumroad.com/v2/licenses/verify', { method: 'POST', body });
      resp = await r.json();
    } catch (e) { return { ok: false, reason: 'network' }; }
    return licenseStatus(resp);
  }
  function cacheGet(store, now) {
    try { const v = JSON.parse(store.getItem(CACHE_KEY) || 'null'); if (!v) return null; now = now || Date.now();
      if (now - v.checkedAt > CACHE_DAYS * 864e5) return null; if (v.status.endsAt && v.status.endsAt <= now) return null; return v; } catch (e) { return null; }
  }
  function cacheSet(store, key, status, now) { try { store.setItem(CACHE_KEY, JSON.stringify({ key, status, checkedAt: now || Date.now() })); } catch (e) { } }
  function cacheClear(store) { try { store.removeItem(CACHE_KEY); } catch (e) { } }

  // Free plan limit
  const FREE_LIMIT = 200;

  const api = { fromXLIFF, fromPO, fromAndroidPair, fromStringsPair, androidMap, stringsMap, detectFormat, parseSubs, koSubChars, lintSubs, subsToRows, toHTMLReport, withBOM, licenseStatus, verifyLicense, cacheGet, cacheSet, cacheClear, FREE_LIMIT, SUB_PRESETS, CACHE_KEY };
  if (typeof module !== 'undefined') module.exports = api; else root.HLPRO = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
