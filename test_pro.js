const P = require('./pro.js'); const K = require('./lint.js'); const assert = require('assert');
let n = 0; const fail = (name, e) => { console.error('FAIL ' + name + ': ' + e.message); process.exitCode = 1; };
const t = (name, fn) => { try { const r = fn(); if (r && r.then) r.then(() => n++, e => fail(name, e)); else n++; } catch (e) { fail(name, e); } };
const codes = r => r.issues.map(i => i.code);

// XLIFF 1.2
const x12 = `<?xml version="1.0"?><xliff version="1.2"><file source-language="en" target-language="ko"><body>
<trans-unit id="1" resname="item.delete"><source>Delete <x id="1"/>?</source><target>&lt;b&gt; <x id="1"/>를 삭제할까요?</target></trans-unit>
<trans-unit id="2"><source>Save &amp; exit</source><target state="translated">저장 후 종료</target></trans-unit>
<trans-unit id="3"><source>Cancel</source></trans-unit></body></file></xliff>`;
t('xliff12 rows', () => { const r = P.fromXLIFF(x12); assert.equal(r.length, 3); assert.equal(r[0].key, 'item.delete'); assert.equal(r[1].source, 'Save & exit'); assert.equal(r[2].target, ''); });
t('xliff12 inline tag kept', () => { const r = P.fromXLIFF(x12); assert(r[0].source.includes('{x:1}')); assert(r[0].target.includes('{x:1}')); });
t('xliff12 lint josa after tag', () => { const r = K.lint(P.fromXLIFF(x12)); assert(codes(r).includes('JOSA_VARIABLE')); assert(codes(r).includes('EMPTY')); });
// XLIFF 2.0
const x20 = `<xliff version="2.0" srcLang="en" trgLang="ko"><file id="f"><unit id="u1" name="menu.open"><segment><source>Open</source><target>열기</target></segment></unit>
<unit id="u2"><segment><source>A.</source><target>가.</target></segment><segment><source>B.</source><target>나.</target></segment></unit></file></xliff>`;
t('xliff20 rows', () => { const r = P.fromXLIFF(x20); assert.deepEqual(r.map(x => x.key), ['menu.open', 'u2#1', 'u2#2']); assert.equal(r[0].target, '열기'); });

// PO
const po = `msgid ""
msgstr ""
"Language: ko\\n"

#: src/a.c:1
msgid "Hello %s"
msgstr "안녕하세요 %s"

msgctxt "menu"
msgid "Open"
msgstr "열기"

msgid "One file"
msgid_plural "%d files"
msgstr[0] "파일 %d개"

msgid "Long "
"text"
msgstr "긴 "
"글"

msgid "Quote \\"x\\""
msgstr ""
`;
t('po rows', () => { const r = P.fromPO(po); assert.deepEqual(r.map(x => x.key), ['Hello %s', 'menu|Open', 'One file[0]', 'Long text', 'Quote "x"']); });
t('po multiline + plural', () => { const r = P.fromPO(po); assert.equal(r[3].target, '긴 글'); assert.equal(r[2].target, '파일 %d개'); assert.equal(r[2].source, 'One file'); });
t('po empty msgstr flagged', () => { const r = K.lint(P.fromPO(po)); assert(r.issues.some(i => i.key === 'Quote "x"' && i.code === 'EMPTY')); });
t('po plural placeholder missing', () => { const r = K.lint(P.fromPO(po)); assert(r.issues.some(i => i.key === 'One file[0]' && i.code === 'PH_EXTRA')); });

// Android
const aSrc = `<resources><string name="hello">Hello %1$s</string><string name="app" translatable="false">MyApp</string><string name="q">Don\\'t go</string>
<plurals name="files"><item quantity="one">%d file</item><item quantity="other">%d files</item></plurals></resources>`;
const aKo = `<resources><string name="hello">%1$s님 안녕하세요</string><string name="q">가지 마</string><plurals name="files"><item quantity="other">파일 %d개</item></plurals></resources>`;
t('android pair', () => { const r = P.fromAndroidPair(aSrc, aKo); assert.deepEqual(r.map(x => x.key).sort(), ['files[other]', 'hello', 'q']); assert.equal(r.find(x => x.key === 'q').source, "Don't go"); });
t('android lint clean', () => { const r = K.lint(P.fromAndroidPair(aSrc, aKo)); assert.equal(r.summary.error, 0, JSON.stringify(r.issues)); });
t('android missing ko string', () => { const r = K.lint(P.fromAndroidPair(aSrc, '<resources></resources>')); assert(codes(r).includes('EMPTY')); });

// iOS .strings
const iSrc = `/* greeting */\n"hello" = "Hello %@";\n"bye" = "Bye \\"friend\\"";\n`;
const iKo = `"hello" = "%@를 환영해요";\n// c\n"bye" = "잘 가요";\n`;
t('strings pair', () => { const r = P.fromStringsPair(iSrc, iKo); assert.equal(r.length, 2); assert.equal(r.find(x => x.key === 'bye').source, 'Bye "friend"'); });
t('strings josa after %@', () => { const r = K.lint(P.fromStringsPair(iSrc, iKo)); assert(codes(r).includes('JOSA_VARIABLE')); });

// detect
t('detect', () => {
  assert.equal(P.detectFormat('a.xlf', ''), 'xliff'); assert.equal(P.detectFormat('ko.po', ''), 'po'); assert.equal(P.detectFormat('x.srt', ''), 'srt');
  assert.equal(P.detectFormat('', 'WEBVTT\n\n00:00.000 --> 00:01.000\nhi'), 'vtt'); assert.equal(P.detectFormat('strings.xml', ''), 'android');
  assert.equal(P.detectFormat('Localizable.strings', ''), 'strings'); assert.equal(P.detectFormat('ko.json', ''), 'json'); assert.equal(P.detectFormat('a.csv', 'k,en,ko'), 'csv');
});

// subtitle character counting (Netflix Korean TTSG: Latin, spaces, punctuation = 0.5)
t('koSubChars', () => { assert.equal(P.koSubChars('안녕하세요'), 5); assert.equal(P.koSubChars('안녕, OK'), 2 + 0.5 * 4); assert.equal(P.koSubChars('<i>가</i>'), 1); });

const srt = `1
00:00:01,000 --> 00:00:03,000
안녕하세요

2
00:00:02,500 --> 00:00:03,200
겹치는 자막입니다.

3
00:00:04,000 --> 00:00:04,500
짧아

4
00:00:05,000 --> 00:00:13,000
너무 오래 보이는 자막

5
00:00:14,000 --> 00:00:15,000
이 문장은 일 초 동안 너무 많은 글자를 담고 있어요

6
00:00:16,000 --> 00:00:18,000
첫째 줄
둘째 줄
셋째 줄

7
00:00:19,000 --> 00:00:21,000
-가자
다른 사람...
`;
const cues = P.parseSubs(srt);
t('parse srt', () => { assert.equal(cues.length, 7); assert.equal(cues[0].start, 1000); assert.equal(cues[0].end, 3000); assert.deepEqual(cues[5].lines, ['첫째 줄', '둘째 줄', '셋째 줄']); });
const sr = P.lintSubs(cues, { preset: 'netflix-adult' });
const has = (id, code) => sr.issues.some(i => i.key === '#' + id && i.code === code);
t('sub clean cue', () => assert(!sr.issues.some(i => i.key === '#1')));
t('sub overlap', () => assert(has(2, 'SUB_OVERLAP')));
t('sub end period', () => assert(has(2, 'SUB_END_PUNCT')));
t('sub short', () => assert(has(3, 'SUB_SHORT')));
t('sub long', () => assert(has(4, 'SUB_LONG')));
t('sub cpl', () => assert(has(5, 'SUB_CPL')));        // 21 Hangul + 6 spaces*0.5 = 24 > 16
t('sub cps', () => assert(has(5, 'SUB_CPS')));        // 24 chars in 1 s > 12
t('sub lines', () => assert(has(6, 'SUB_LINES')));
t('sub dialogue dash', () => { assert(has(7, 'SUB_DIALOGUE')); assert(has(7, 'SUB_DASH_SPACE')); assert(has(7, 'SUB_ELLIPSIS')); });
t('sub kids preset stricter', () => {
  const c = P.parseSubs('1\n00:00:00,000 --> 00:00:01,000\n가나다라마바사아자차\n'); // 10 chars / 1 s
  assert(!P.lintSubs(c, { preset: 'netflix-adult' }).issues.some(i => i.code === 'SUB_CPS'));
  assert(P.lintSubs(c, { preset: 'netflix-kids' }).issues.some(i => i.code === 'SUB_CPS'));
});
t('vtt parse', () => { const c = P.parseSubs('WEBVTT\n\n00:01.000 --> 00:02.500\n안녕\n'); assert.equal(c.length, 1); assert.equal(c[0].start, 1000); assert.equal(c[0].end, 2500); });
t('subs to rows for Korean rules', () => { const r = K.lint(P.subsToRows(P.parseSubs('1\n00:00:00,000 --> 00:00:02,000\n이제 되요\n'))); assert(codes(r).includes('SPELLING')); });

// reports
t('html report escapes', () => { const h = P.toHTMLReport({ issues: [{ severity: 'error', key: '<k>', code: 'X', message: 'm', fix: '', source: 's', target: 't' }], summary: { rows: 1, error: 1, warning: 0, info: 0 } }); assert(h.includes('&lt;k&gt;')); assert(!h.includes('<k>')); });
t('bom', () => assert.equal(P.withBOM('a').charCodeAt(0), 0xFEFF));

// license decisions (Gumroad verify response shapes)
const now = Date.parse('2026-12-01T00:00:00Z');
const ok = { success: true, uses: 0, purchase: { email: 'a@b.c', refunded: false, chargebacked: false, subscription_ended_at: null, subscription_cancelled_at: null, subscription_failed_at: null } };
t('license active', () => assert.equal(P.licenseStatus(ok, now).ok, true));
t('license invalid', () => { assert.equal(P.licenseStatus({ success: false, message: 'That license does not exist for the provided product.' }, now).ok, false); assert.equal(P.licenseStatus(null, now).reason, 'invalid'); });
t('license refunded', () => assert.equal(P.licenseStatus({ success: true, purchase: Object.assign({}, ok.purchase, { refunded: true }) }, now).reason, 'refunded'));
t('license chargeback', () => assert.equal(P.licenseStatus({ success: true, purchase: Object.assign({}, ok.purchase, { chargebacked: true }) }, now).reason, 'chargeback'));
t('license cancelled but paid period left', () => { const s = P.licenseStatus({ success: true, purchase: Object.assign({}, ok.purchase, { subscription_cancelled_at: '2026-12-10T00:00:00Z' }) }, now); assert.equal(s.ok, true); assert.equal(s.endsAt, Date.parse('2026-12-10T00:00:00Z')); });
t('license cancelled and ended', () => assert.equal(P.licenseStatus({ success: true, purchase: Object.assign({}, ok.purchase, { subscription_cancelled_at: '2026-11-20T00:00:00Z' }) }, now).reason, 'cancelled'));
t('license failed payment', () => assert.equal(P.licenseStatus({ success: true, purchase: Object.assign({}, ok.purchase, { subscription_failed_at: '2026-11-30T00:00:00Z' }) }, now).reason, 'failed'));

// verifyLicense with a fake fetch
t('verify sends product_id and no use increment', () => {
  let sent; const fake = async (url, init) => { sent = { url, body: init.body.toString() }; return { json: async () => ok }; };
  return P.verifyLicense(' KEY-1 ', 'PROD==', fake).then(s => { assert.equal(s.ok, true); assert.equal(sent.url, 'https://api.gumroad.com/v2/licenses/verify'); assert(sent.body.includes('product_id=PROD%3D%3D')); assert(sent.body.includes('license_key=KEY-1')); assert(sent.body.includes('increment_uses_count=false')); });
});
t('verify network error', () => P.verifyLicense('k', 'p', async () => { throw new Error('x'); }).then(s => assert.equal(s.reason, 'network')));

// cache
const mem = () => { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: k => { delete m[k]; } }; };
t('cache fresh / stale / ended', () => {
  const s = mem(); P.cacheSet(s, 'K', { ok: true, endsAt: null }, now);
  assert(P.cacheGet(s, now + 864e5)); assert.equal(P.cacheGet(s, now + 8 * 864e5), null);
  P.cacheSet(s, 'K', { ok: true, endsAt: now + 1000 }, now); assert.equal(P.cacheGet(s, now + 2000), null);
  P.cacheClear(s); assert.equal(P.cacheGet(s, now), null);
});

setTimeout(() => console.log(n + ' pro tests passed' + (process.exitCode ? ' (with failures)' : '')), 50);
