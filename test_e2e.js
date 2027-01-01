const { chromium } = require('playwright');
const assert = require('assert');
(async () => {
  const b = await chromium.launch(); let n = 0; const ok = m => { n++; console.log('ok', m); };
  const ctx = await b.newContext({ acceptDownloads: true });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  let mode = 'ok';
  await ctx.route('https://api.gumroad.com/v2/licenses/verify', async r => {
    const body = r.request().postData();
    const okResp = { success: true, uses: 0, purchase: { email: 'x@y.z', refunded: false, chargebacked: false, subscription_ended_at: null, subscription_cancelled_at: null, subscription_failed_at: null } };
    const resp = mode === 'ok' && body.includes('license_key=GOOD') ? okResp : { success: false, message: 'That license does not exist for the provided product.' };
    await r.fulfill({ status: resp.success ? 200 : 404, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(resp) });
  });
  await ctx.addInitScript(() => { window.HLPRO_PRODUCT_ID = 'TESTPROD'; });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/fonts|ERR_FAILED|status of 404/.test(m.text()) && errs.push(m.text()));
  await p.goto('http://127.0.0.1:8765/index.html');
  await p.waitForFunction(() => window.__hlpro && window.__hlpro.last);
  let codes = await p.evaluate(() => window.__hlpro.last.issues.map(i => i.code));
  ['JOSA_VARIABLE', 'SPELLING', 'LEVEL_MIXED', 'UNTRANSLATED', 'GLOSSARY'].forEach(c => assert(codes.includes(c), c)); ok('xliff sample findings ' + codes.length);
  assert.equal(await p.textContent('#planBadge'), 'Free'); ok('free badge');
  // pair
  await p.click('[data-mode=pair]'); await p.click('#run');
  codes = await p.evaluate(() => window.__hlpro.last.issues.map(i => i.key + ':' + i.code));
  assert(codes.includes('del:JOSA_VARIABLE'), codes); assert(!codes.some(c => c.startsWith('files[one]'))); ok('android pair');
  // subs
  await p.click('[data-mode=subs]'); assert(await p.isHidden('#stringOpts')); await p.click('#run');
  codes = await p.evaluate(() => window.__hlpro.last.issues.map(i => i.key + ':' + i.code));
  ['#2:SUB_SHORT', '#2:SUB_END_PUNCT', '#3:SUB_CPL', '#3:SUB_CPS', '#4:SUB_DASH_SPACE', '#4:SUB_ELLIPSIS', '#4:SUB_DIALOGUE'].forEach(c => assert(codes.includes(c), c + ' ' + codes)); ok('subs findings');
  // free cap
  await p.click('[data-mode=single]');
  const big = 'key,en,ko\n' + Array.from({ length: 250 }, (_, i) => `k${i},Item ${i},아이템 ${i}`).join('\n');
  await p.fill('#singleIn', big); await p.click('#run');
  assert.equal(await p.evaluate(() => window.__hlpro.last.summary.rows), 200); assert((await p.textContent('#status')).includes('first 200 of 250')); ok('free cap 200');
  // download locked
  await p.click('#dlCsv'); assert((await p.textContent('#dlLock')).includes('Pro')); ok('download locked');
  assert(await p.isVisible('#pvBox')); assert((await p.textContent('#pvNote')).includes('your last check')); assert((await p.getAttribute('#pvFrame', 'srcdoc')).includes('Hangul Lint report')); ok('locked download opens report preview');
  // bad key
  await p.fill('#licKey', 'BAD'); await p.click('#licBtn'); await p.waitForFunction(() => document.getElementById('licStatus').textContent.includes('not found'));
  assert.equal(await p.textContent('#planBadge'), 'Free'); ok('bad key rejected');
  // good key
  await p.fill('#licKey', 'GOOD'); await p.click('#licBtn'); await p.waitForFunction(() => document.getElementById('planBadge').textContent === 'Pro');
  assert.equal(await p.evaluate(() => window.__hlpro.last.summary.rows), 250); ok('pro unlock reruns uncapped');
  assert(await p.isHidden('#pvBox')); assert(await p.isHidden('#pvBtn')); ok('preview hidden on pro');
  const [d1] = await Promise.all([p.waitForEvent('download'), p.click('#dlCsv')]); const csv = require('fs').readFileSync(await d1.path(), 'utf8'); assert.equal(csv.charCodeAt(0), 0xFEFF); ok('csv download with BOM');
  const [d2] = await Promise.all([p.waitForEvent('download'), p.click('#dlHtml')]); assert(require('fs').readFileSync(await d2.path(), 'utf8').includes('Hangul Lint report')); ok('html download');
  // persisted
  await p.reload(); await p.waitForFunction(() => document.getElementById('planBadge').textContent === 'Pro'); ok('license cached after reload');
  // revoked: cache expired → re-verify fails → free
  await p.evaluate(() => { const k = 'hlpro.license.v1'; const v = JSON.parse(localStorage.getItem(k)); v.checkedAt -= 8 * 864e5; localStorage.setItem(k, JSON.stringify(v)); });
  mode = 'revoked'; await p.reload(); await p.waitForFunction(() => document.getElementById('planBadge').textContent === 'Free'); ok('stale cache re-verified, revoked → free');
  // mobile
  const m = await b.newPage({ viewport: { width: 375, height: 800 } }); await m.route(/fonts\./, r => r.abort());
  await m.goto('http://127.0.0.1:8765/index.html'); await m.waitForFunction(() => window.__hlpro && window.__hlpro.last);
  const sw = await m.evaluate(() => document.documentElement.scrollWidth); assert(sw <= 375, 'scrollWidth ' + sw); ok('375px no horizontal scroll');
  await m.screenshot({ path: '/tmp/claude-0/hl/m375.png', fullPage: false });
  await p.setViewportSize({ width: 1280, height: 900 }); await p.click('#run'); await p.screenshot({ path: '/tmp/claude-0/hl/d1280.png' });
  assert.deepEqual(errs, []); ok('no console errors');
  console.log(n + ' e2e checks passed'); await b.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
