(function () {
  // Set these after the Gumroad membership product is created (Gumroad product page > product_id).
  const CONFIG = { productId: window.HLPRO_PRODUCT_ID || '', buyUrl: window.HLPRO_BUY_URL || 'https://studioyeodan.gumroad.com/l/hangul-lint-pro' };
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let store; try { store = window.localStorage; store.getItem('x'); } catch (e) { store = { getItem: () => null, setItem() { }, removeItem() { } }; }
  let pro = false, mode = 'single', last = null, filter = 'all', lastName = '';

  const SAMPLE_XLF = `<?xml version="1.0" encoding="UTF-8"?>
<xliff version="1.2"><file source-language="en" target-language="ko" datatype="plaintext" original="game"><body>
<trans-unit id="item.delete"><source>Delete {item}?</source><target>{item}를 삭제할까요?</target></trans-unit>
<trans-unit id="quest.left"><source>%d quests left</source><target>%d개의 퀘스트가 남았어요</target></trans-unit>
<trans-unit id="welcome"><source>Welcome back, {name}!</source><target>다시 오신 걸 환영합니다. 오늘도 힘내요!</target></trans-unit>
<trans-unit id="save.ok"><source>Saved</source><target>저장 되요</target></trans-unit>
<trans-unit id="inv.open"><source>Open Inventory</source><target>가방 열기</target></trans-unit>
<trans-unit id="settings"><source>Settings</source><target>Settings</target></trans-unit>
</body></file></xliff>`;
  const SAMPLE_SRC = `<resources>\n  <string name="hello">Hello, %1$s!</string>\n  <string name="del">Delete %1$s?</string>\n  <plurals name="files"><item quantity="one">%d file</item><item quantity="other">%d files</item></plurals>\n</resources>`;
  const SAMPLE_TGT = `<resources>\n  <string name="hello">%1$s님, 안녕하세요!</string>\n  <string name="del">%1$s를 삭제할까요?</string>\n  <plurals name="files"><item quantity="other">파일 %d개</item></plurals>\n</resources>`;
  const SAMPLE_SRT = `1\n00:00:01,000 --> 00:00:03,000\n어디 가는 거야?\n\n2\n00:00:03,100 --> 00:00:03,600\n잠깐만.\n\n3\n00:00:04,000 --> 00:00:05,000\n이 문장은 일 초 동안 너무 많은 글자를 담고 있어요\n\n4\n00:00:06,000 --> 00:00:08,000\n-같이 가자\n그래...\n`;
  $('singleIn').value = SAMPLE_XLF; $('pairSrc').value = SAMPLE_SRC; $('pairTgt').value = SAMPLE_TGT; $('subsIn').value = SAMPLE_SRT;
  // Gumroad counts a click only when source, medium and campaign are all present.
  const buyLink = medium => CONFIG.buyUrl + (CONFIG.buyUrl.includes('?') ? '&' : '?') + 'utm_source=github_io&utm_medium=' + medium + '&utm_campaign=hangul_lint';
  $('buyBtn').href = buyLink('pricing'); $('pvBuy').href = buyLink('report_preview');

  // ---- plan ----
  function setPlan(status) {
    pro = !!(status && status.ok);
    $('planBadge').textContent = pro ? 'Pro' : 'Free'; $('planBadge').classList.toggle('pro', pro);
    $('planText').textContent = pro ? 'Pro: unlimited strings and subtitles, CSV and HTML report downloads.' + (status.endsAt ? ' Access until ' + new Date(status.endsAt).toLocaleDateString() + '.' : '')
      : `Free plan: up to ${HLPRO.FREE_LIMIT} strings or subtitles per check, results on screen.`;
    $('buyBtn').hidden = pro; $('licBtn').textContent = pro ? 'Sign out' : 'Activate'; $('licKey').hidden = pro;
    $('dlLock').textContent = pro ? '' : 'Downloads are a Pro feature.';
    $('pvBtn').hidden = pro; if (pro) closePreview();
  }
  const REASONS = { invalid: 'This key was not found. Check it against your Gumroad receipt.', refunded: 'This purchase was refunded.', chargeback: 'This purchase was disputed.', cancelled: 'The membership was cancelled and the paid period has ended.', ended: 'The membership has ended.', failed: 'The last payment failed. Update your card in Gumroad.', network: 'Could not reach Gumroad. Check your connection and try again.', setup: 'Pro sign-up opens soon.' };
  $('licBtn').onclick = async () => {
    if (pro) { HLPRO.cacheClear(store); setPlan(null); $('licStatus').textContent = 'Signed out on this device.'; return; }
    const key = $('licKey').value.trim();
    if (!key) { $('licStatus').textContent = 'Paste the license key from your Gumroad receipt.'; return; }
    if (!CONFIG.productId) { $('licStatus').textContent = REASONS.setup; return; }
    $('licStatus').textContent = 'Checking…';
    const st = await HLPRO.verifyLicense(key, CONFIG.productId);
    if (st.ok) { HLPRO.cacheSet(store, key, st); setPlan(st); $('licStatus').textContent = 'Pro is active on this device.'; if (last) run(); }
    else $('licStatus').textContent = REASONS[st.reason] || 'This key could not be activated.';
  };
  (async () => {
    const c = HLPRO.cacheGet(store);
    if (c && c.status.ok) { setPlan(c.status); return; }
    const old = (() => { try { return JSON.parse(store.getItem(HLPRO.CACHE_KEY) || 'null'); } catch (e) { return null; } })();
    if (old && old.key && CONFIG.productId) { const st = await HLPRO.verifyLicense(old.key, CONFIG.productId); if (st.ok) { HLPRO.cacheSet(store, old.key, st); setPlan(st); return; } HLPRO.cacheClear(store); }
    setPlan(null);
  })();

  // ---- input ----
  document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => {
    mode = b.dataset.mode; document.querySelectorAll('.tabs button').forEach(x => x.setAttribute('aria-selected', x === b));
    ['single', 'pair', 'subs'].forEach(m => { $('mode-' + m).hidden = m !== mode; });
    $('stringOpts').hidden = mode === 'subs';
  }));
  const readFile = (f, ta) => { if (!f) return; lastName = f.name; const r = new FileReader(); r.onload = () => { $(ta).value = r.result; }; r.readAsText(f); };
  [['singleFile', 'singleIn'], ['pairSrcFile', 'pairSrc'], ['pairTgtFile', 'pairTgt'], ['subsFile', 'subsIn']].forEach(([i, ta]) => $(i).addEventListener('change', e => readFile(e.target.files[0], ta)));
  [['singleDrop', 'singleIn'], ['subsDrop', 'subsIn']].forEach(([d, ta]) => {
    const el = $(d);
    el.addEventListener('dragover', e => { e.preventDefault(); el.classList.add('over'); });
    el.addEventListener('dragleave', () => el.classList.remove('over'));
    el.addEventListener('drop', e => { e.preventDefault(); el.classList.remove('over'); readFile(e.dataTransfer.files[0], ta); });
  });
  $('glossFile').addEventListener('change', e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { $('gloss').value = KLQA.fromCSV('source,target\n' + r.result.replace(/^﻿/, '').replace(/^source,target\r?\n/i, '')).map(x => x.source + ' = ' + x.target).join('\n'); }; r.readAsText(f); });

  function parseInput() {
    if (mode === 'subs') return { kind: 'subs', cues: HLPRO.parseSubs($('subsIn').value) };
    if (mode === 'pair') {
      const s = $('pairSrc').value, t = $('pairTgt').value, f = HLPRO.detectFormat('', s);
      if (f === 'json') return { kind: 'strings', rows: KLQA.fromJsonPair(s, t), fmt: 'JSON' };
      if (f === 'android') return { kind: 'strings', rows: HLPRO.fromAndroidPair(s, t), fmt: 'Android XML' };
      return { kind: 'strings', rows: HLPRO.fromStringsPair(s, t), fmt: 'iOS .strings' };
    }
    const v = $('singleIn').value, f = HLPRO.detectFormat(lastName, v);
    if (f === 'xliff') return { kind: 'strings', rows: HLPRO.fromXLIFF(v), fmt: 'XLIFF' };
    if (f === 'po') return { kind: 'strings', rows: HLPRO.fromPO(v), fmt: 'PO' };
    return { kind: 'strings', rows: KLQA.fromCSV(v), fmt: 'CSV' };
  }
  const isExample = () => mode === 'subs' ? $('subsIn').value === SAMPLE_SRT : mode === 'pair' ? $('pairSrc').value === SAMPLE_SRC && $('pairTgt').value === SAMPLE_TGT : $('singleIn').value === SAMPLE_XLF;
  function run() {
    let p;
    try { p = parseInput(); } catch (e) { $('status').textContent = 'Could not read the input: ' + e.message; return; }
    const total = p.kind === 'subs' ? p.cues.length : p.rows.length;
    if (!total) { $('status').textContent = 'No strings or subtitles found. Check the file format.'; return; }
    const capped = !pro && total > HLPRO.FREE_LIMIT;
    if (p.kind === 'subs') {
      const cues = capped ? p.cues.slice(0, HLPRO.FREE_LIMIT) : p.cues;
      const a = HLPRO.lintSubs(cues, { preset: $('preset').value, minGapMs: +$('gap').value || 0 });
      const b = KLQA.lint(HLPRO.subsToRows(cues), { maxRatio: 99 });
      b.issues = b.issues.filter(i => !['LENGTH', 'INCONSISTENT', 'LEVEL_DIFF', 'UNTRANSLATED'].includes(i.code)).map(i => Object.assign(i, { source: '' }));
      const issues = a.issues.concat(b.issues);
      last = { issues, summary: { rows: cues.length, error: issues.filter(i => i.severity === 'error').length, warning: issues.filter(i => i.severity === 'warning').length, info: issues.filter(i => i.severity === 'info').length } };
      $('status').textContent = `Checked ${cues.length} subtitles.` + (capped ? ` Free plan checked the first ${HLPRO.FREE_LIMIT} of ${total}. ${total - HLPRO.FREE_LIMIT} not checked yet; Pro checks the whole file at once.` : '');
    } else {
      const rows = capped ? p.rows.slice(0, HLPRO.FREE_LIMIT) : p.rows;
      const glossary = $('gloss').value.split('\n').map(l => l.split('=')).filter(x => x.length === 2).map(x => ({ source: x[0].trim(), target: x[1].trim() }));
      last = KLQA.lint(rows, { maxRatio: +$('ratio').value, expectLevel: $('level').value, glossary });
      const lv = { formal: '합니다체', polite: '해요체', plain: '반말' }[last.summary.mainLevel] || 'not detected';
      $('status').textContent = `${p.fmt}: checked ${rows.length} strings. Main speech level: ${lv}.` + (capped ? ` Free plan checked the first ${HLPRO.FREE_LIMIT} of ${total}. ${total - HLPRO.FREE_LIMIT} not checked yet; Pro checks the whole file at once.` : '');
    }
    last.example = isExample(); last.file = last.example ? 'Example file' : lastName;
    filter = 'all'; render(); if (!$('pvBox').hidden) openPreview();
  }
  function render() {
    const s = last.summary, order = { error: 0, warning: 1, info: 2 };
    $('summary').innerHTML = ['all', 'error', 'warning', 'info'].map(k => `<button class="chip ${k}" aria-pressed="${filter === k}" data-f="${k}">${k === 'all' ? 'All' : k[0].toUpperCase() + k.slice(1) + 's'} ${k === 'all' ? last.issues.length : s[k]}</button>`).join('');
    $('summary').querySelectorAll('button').forEach(b => b.onclick = () => { filter = b.dataset.f; render(); });
    const list = last.issues.filter(i => filter === 'all' || i.severity === filter).sort((a, b) => order[a.severity] - order[b.severity]);
    $('out').innerHTML = list.length ? list.map(i => `<tr><td><span class="sev ${i.severity}">${i.severity}</span></td><td class="key">${esc(i.key)}</td><td class="code">${i.code}</td><td class="txt">${esc(i.message)}</td><td class="txt">${i.fix ? `<span class="fix">${esc(i.fix)}</span>` : ''}</td><td class="txt">${esc(i.target)}</td></tr>`).join('') : `<tr><td colspan="6" class="empty">No findings here.</td></tr>`;
  }
  // Free plan: show the same report Pro downloads, built from the current check and cut to the first findings.
  const PREVIEW_ROWS = 5;
  function openPreview() {
    const n = last.issues.length, k = Math.min(n, PREVIEW_ROWS), from = last.example ? 'the example file' : 'your last check';
    $('pvNote').textContent = (n > k ? `Preview from ${from}: the first ${k} of ${n} findings. ` : `Preview from ${from}. `) + 'Pro downloads the full report as a file you can send to a translator or client.';
    $('pvFrame').srcdoc = HLPRO.toHTMLReport({ issues: last.issues.slice(0, k), summary: last.summary }, { file: last.file, date: new Date().toISOString().slice(0, 10) }) + '<style>table{min-width:860px}</style>';
    $('pvBox').hidden = false; $('pvBtn').setAttribute('aria-expanded', 'true'); $('pvBtn').textContent = 'Hide preview';
  }
  function closePreview() { $('pvBox').hidden = true; $('pvBtn').setAttribute('aria-expanded', 'false'); $('pvBtn').textContent = 'Preview the report'; }
  $('pvBtn').onclick = () => { if (!last) { $('dlLock').textContent = 'Run a check first.'; return; } $('pvBox').hidden ? openPreview() : closePreview(); };
  function download(name, text, type) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }
  $('dlCsv').onclick = () => { if (!last) { $('dlLock').textContent = 'Run a check first.'; return; } if (!pro) { $('dlLock').textContent = 'Downloads are a Pro feature. Preview below.'; openPreview(); return; } download('hangul-lint-report.csv', HLPRO.withBOM(KLQA.toCSV(last.issues)), 'text/csv;charset=utf-8'); };
  $('dlHtml').onclick = () => { if (!last) { $('dlLock').textContent = 'Run a check first.'; return; } if (!pro) { $('dlLock').textContent = 'Downloads are a Pro feature. Preview below.'; openPreview(); return; } download('hangul-lint-report.html', HLPRO.toHTMLReport(last, { file: lastName, date: new Date().toISOString().slice(0, 10) }), 'text/html;charset=utf-8'); };
  $('run').onclick = run;
  window.__hlpro = { run, get last() { return last; }, get pro() { return pro; } };
  run();
})();
