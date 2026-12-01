# Hangul Lint — Korean localization QA checker

Find the Korean translation bugs that generic QA tools miss, before your players do.

**Try it in your browser:** https://yeogreenji.github.io/hangul-lint/ (runs locally, your strings never leave the page)

Guide: [Korean particles after placeholders ({name}을/를) and a tested `josa()` function](https://yeogreenji.github.io/hangul-lint/korean-particles-placeholders.html) · [Korean UI speech levels: 해요체 vs 합니다체](https://yeogreenji.github.io/hangul-lint/korean-ui-speech-levels.html) · [Korean numbers, counters and plurals](https://yeogreenji.github.io/hangul-lint/korean-numbers-plurals.html) · [Korean game localization QA checklist](https://yeogreenji.github.io/hangul-lint/korean-game-localization-qa-checklist.html)

## What it catches
| Rule | Example | Fix |
|---|---|---|
| Fixed particle after a variable | `{item}를 삭제할까요?` | `{item}을(를)` or rewrite |
| Particle that doesn't match the final consonant | `책를`, `3가 남았어요` | `책을`, `3이 남았어요` |
| Missing or extra placeholders | `Hello {name}` → `안녕하세요` | keep `{name}` |
| Mixed speech levels | `저장합니다. 다시 해요.` | pick 해요체 or 합니다체 |
| Common misspellings | `되요`, `몇일`, `할께` | `돼요`, `며칠`, `할게` |
| UI overflow | Korean wider than source | shorten |
| Glossary and consistency | `Inventory` → `가방` / `인벤토리` | one term |

Supports `{name}`, `{{name}}`, `%s`, `%1$d`, `${v}`, `<b>` tags, nested JSON, CSV/TSV.

## CLI
```bash
node cli.js en.json ko.json            # compare two locale files
node cli.js strings.csv --level polite  # CSV with key,source,target
node cli.js en.json ko.json --strict    # fail CI on warnings
```

## GitHub Action
[GitHub Marketplace listing](https://github.com/marketplace/actions/hangul-lint)

```yaml
- uses: yeogreenji/hangul-lint@v1.0.0
  with:
    source: locales/en.json
    target: locales/ko.json
    level: polite
```

## Hangul Lint Pro
**[Hangul Lint Pro](https://yeogreenji.github.io/hangul-lint/pro/)** adds XLIFF 1.2/2.0, gettext PO, Android `strings.xml` and iOS `Localizable.strings` pairs, and Korean subtitle QA for SRT/WebVTT (16 characters per line, reading speed, duration, overlaps, punctuation, based on the public Netflix Korean Timed Text Style Guide). Free for up to 200 strings per check. A Pro membership removes the limit and adds CSV and HTML report downloads. It runs in the browser like the free checker.

## Need Korean strings, not just checks?
**[Korean Game UI Strings Pack](https://jihyunan.gumroad.com/l/korean-game-ui-strings)**: 183 ready-to-ship game UI strings (menus, settings, inventory, combat, quests, shop, errors) in polite 해요체 and formal 합니다체, josa-safe placeholders, JSON + CSV. [Free 30-string sample](https://jihyunan.gumroad.com/l/korean-game-ui-strings-free).

## License
MIT for this checker. Rule-based, tuned to avoid false alarms; a native reviewer is still the final check.
