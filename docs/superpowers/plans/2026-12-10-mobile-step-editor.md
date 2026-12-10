# Mobile Step Editor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the customer-facing invitation editor modal with a mobile-first, step-by-step editor (one text per step, card zooms to it, final review with add-to-cart and share), fully styled by the plugin.

**Architecture:** PHP outputs only the trigger button, an empty modal root and the hidden data input; `editor.js` renders the whole modal. Pure logic lives in two small dependency-free files (`editor-steps.js`: steps, untouched detection, progress/autosave storage; `editor-zoom.js`: zoom math) so it can be unit tested. A zero-dependency test harness runs in headless Chrome from a shell script. All data contracts to the server (cart POST, `#altegena-custom-data`, share AJAX) stay byte-compatible.

**Tech Stack:** PHP 7.4–8.4 (WordPress/WooCommerce plugin), jQuery, plain CSS, headless Google Chrome for tests (no npm/composer).

**Spec:** `docs/superpowers/specs/2026-12-10-mobile-step-editor-design.md` (Turkish). Read it before any task; UI copy below is copied from it.

## Global Constraints

- No build step, no new runtime libraries, no npm/composer. Plain jQuery IIFEs, `'use strict'`. PHP 7.4–8.4 syntax (no `match`, nullsafe, named args, union types, `str_contains`).
- Do not change layer positioning: `left + width/2` % centre, `transform: translateX(-50%)` + optional ` rotate(Ndeg)`, `white-space: pre`, canvas `line-height: var(--altegena-line-height, 1.55)`, canvas at config px size scaled with `transform` (the print engine mirrors this; see `includes/print/class-print-layout.php`).
- Keep `.altegena-canvas` and `.altegena-layer` as the canvas/layer class names; their base rules (position, line-height, background sizing, `white-space: pre`) stay **unscoped** so the share-capture clone (appended to `<body>`, outside the modal) keeps them. Texture and shadow are scoped under `#card-designer`.
- Never use these names in the editor or trigger markup (theme rules with `!important` target them): `altegena-modal`, `altegena-modal-header`, `altegena-add-to-cart-btn` (id and class), `close-card-designer`, `altegena-close-btn`, `open-card-designer`. No `!important` in the new `editor.css`.
- Breakpoint: `< 900px` phone layout, `>= 900px` desktop layout.
- Text inputs: font-size ≥ 16px. Touch targets ≥ 44px; primary buttons 46–48px.
- `prefers-reduced-motion: reduce` disables transitions.
- Data contracts unchanged: `#altegena-custom-data` = JSON `{layerId: {label, text, fontFamily}}` for **all** layers incl. hidden; cart POST = `form.cart` serialize + `&add-to-cart={productId}` to the form action; share AJAX payload unchanged.
- Storage keys: `altegena_autosave_{product_id}` (same JSON as `#altegena-custom-data`), `altegena_progress_{product_id}` = `{"visited":[layerId,…]}`. `product_id` = `altegena_config.product_id`. Legacy autosave key to migrate: `altegena_autosave_{location.pathname}`.
- UI copy (Turkish, sentence case, no all-caps labels). Settings-driven: title `modal_title` → "Davetiyeni düzenle", `label_add_to_cart` → "Sepete ekle", `label_share` → "Paylaş", `label_customize` → "Davetiyeni Özelleştir" (unchanged), new `label_continue` → "Düzenlemeye devam et". Fixed in JS: "Sonraki: {label}" (just "Sonraki" if label empty), "Kontrol et", "Son kontrol", "Kartın tamamı", "Metinler", "Adım {n} / {total}", notice "{n} metin hâlâ örnekteki gibi: {labels}. Bilerek bıraktıysan sorun yok.", help "Düzeltmek istediğin yazıya kartta dokun.", "Ekleniyor…", "Eklendi", errors "Sepete eklenemedi. Bağlantını kontrol edip tekrar dene.", "Paylaşım hazırlanamadı. Tekrar dene.", "Paylaşım aracı yüklenemedi. Sayfayı yenileyip tekrar dene.", "Önce bir seçenek seç.", previous-button aria-label "Önceki", close aria-label "Kapat".
- Colours: `--altegena-accent` (existing), `--altegena-share` (existing), new `--altegena-button` (setting `button_color`, default `#1F1B16`) and `--altegena-button-text` (computed), `--altegena-warn` fallback `#C2410C`, stage `--altegena-ed-stage` fallback `#E9E6E0` (editor.css only; **not** in `css_vars()`), UI font `--altegena-ui-font` fallback `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`.
- Commits: author must be `kayahan@kayahankahriman.com` (repo-local config); after each commit `git show --summary HEAD | grep mode` must show no `100755`. End messages with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Do not push or tag unless the user asks.

## Review Focus

1. **A customer pastes a long paragraph or many lines into one field** → the textarea grows to about a third of the visible height and then scrolls inside; the prev/next buttons stay on screen; the zoom still frames the whole layer (Task 5 test `long text caps textarea and keeps nav visible`).
2. **A template whose layers are all hidden (no editable text)** → the editor opens directly on the review screen, shows no "0 / 0" counter, add to cart still works (Task 4 test `no editable layers opens on review`).
3. **localStorage throws (Safari private mode, quota)** → the editor still works and nothing throws; progress simply isn't remembered (Task 1 test `storage errors are swallowed`).
4. **A customer deletes a text completely** → the layer is empty (zero size); zooming does not jump to a corner or divide by zero; the step still frames the layer's position (Task 2 test `zero-size box uses minimum region`).
5. **An old autosave contains layer ids that no longer exist, or a template label is empty** → unknown ids are ignored; the next button reads "Sonraki" (Task 1 tests `unknown autosave ids ignored`, `empty label next text`).

---

## File Structure

| File | Responsibility |
|---|---|
| `assets/js/editor-steps.js` (new) | `window.AltegenaSteps`: pure step/progress/autosave logic, storage passed in. |
| `assets/js/editor-zoom.js` (new) | `window.AltegenaZoom`: pure zoom/fit maths. |
| `assets/js/editor.js` (rewrite) | `Altegena_Editor`: renders modal, state, events, viewport, history, review, cart, share (share capture/dialog code kept). |
| `assets/css/editor.css` (rewrite) | Mobile-first editor + trigger button styles, paper texture. |
| `includes/class-cart-handler.php` | Minimal markup: trigger button, empty root, hidden input. Inline script removed. |
| `includes/class-settings.php` | `button_color`, `label_continue`, new text defaults, `css_vars()` additions. |
| `altegena-invitation-editor.php` | Enqueue 3 scripts; localize labels; drop `is_admin_mode`; version. |
| `tests/editor/*` (new, export-ignored) | Harness, runner, fixtures, specs, `run.sh`. |
| `docs/theme-notes/2026-12-10-dm-omni-editor-handoff.md` (new) | Note for the theme's dev agent. |
| `CLAUDE.md`, `readme.txt` | Docs, changelog, version. |

---

### Task 1: Test harness and step logic

**Files:**
- Create: `tests/editor/runner.js`, `tests/editor/run.sh`, `tests/editor/unit.html`, `tests/editor/unit-specs.js`, `tests/editor/fixtures/config.js`, `tests/editor/fixtures/paper.svg`
- Create: `assets/js/editor-steps.js`
- Modify: `.gitattributes` (add `/tests/ export-ignore`)

**Interfaces:**
- Produces `window.T` (runner): `T.beforeEach(fn)` (runs before every test), `T.test(name, fn, opts?)` where `fn` may return a Promise and `opts.only` ∈ `'mobile'|'desktop'` (skipped unless `innerWidth < 900` / `>= 900`); `T.eq(actual, expected, msg)` (deep-equal via JSON), `T.ok(value, msg)`; `T.run()` runs sequentially, then writes `<pre id="altegena-test-results">` with one line per test (`PASS name` / `FAIL name: message` / `SKIP name`) and a last line `DONE pass=N fail=M`.
- Produces `run.sh`: runs headless Chrome (`$CHROME`, default `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`) with `--headless=new --disable-gpu --user-data-dir=$(mktemp -d) --window-size=W,H --virtual-time-budget=20000 --dump-dom file://…`, prints the `<pre>` content per run, exits 1 if any run lacks `fail=0`. Runs: `unit.html` at 390×844. Later tasks append `ui.html` runs (390×844, 1280×800, and `ui.html?theme=hostile` at 390×844).
- Produces `window.ALTEGENA_FIXTURE` (fixtures/config.js): canvas `{width:1345, height:955, bg_image:"fixtures/paper.svg"}`; layers in this order with ids/labels: `tarih` "Tarih" ("25 Ekim 2024 Pazar"), `saat` "Saat", `salon_adi` "Salon adı" (fontFamily "Darleston"), `salon` "Salon", `mesaj` "Davetiye mesajı" (default_text with literal `\n` sequences, 3 lines), `davetlisiniz` (hidden_on_frontend true), `kiz_ailesi` "Kız ailesi" (rotate "-8"), `erkek_ailesi` "Erkek ailesi". Positions roughly as on the approved mock card; fonts from `assets/css/fonts.css` (e.g. "Vollkorn SC", "Darleston").
- Produces `window.AltegenaSteps`:
  - `buildSteps(layers) -> Array<{id, label, defaultText}>` — `type === 'text'` and not `hidden_on_frontend`, template order; `defaultText` has literal `\n` replaced by newline.
  - `nextLabel(step|null) -> string` — `'Sonraki: ' + label`, `'Sonraki'` for empty label, `'Kontrol et'` when step is null (last text step).
  - `untouched(steps, texts) -> Array<step>` — `texts[step.id] === step.defaultText`.
  - `startIndex(steps, visitedIds) -> number` — `steps.length` (review) when every step id is visited or there are no steps; else index of first unvisited.
  - `loadProgress(storage, productId) -> string[]`, `saveProgress(storage, productId, ids)`, `clearProgress(storage, productId)`.
  - `loadAutosave(storage, productId, legacyKeys) -> object|null` — new key first; else first legacy key hit is copied to the new key and removed.
  - `saveAutosave(storage, productId, data)`.
  - All storage functions catch every exception (bad JSON, throwing storage) and fall back to empty/no-op.

- [ ] **Step 1: Write runner, run.sh, unit.html (loads runner, fixture, `../../assets/js/editor-steps.js`, unit-specs) and failing unit specs**

```js
T.test('buildSteps skips hidden and keeps order', () => {
  const s = AltegenaSteps.buildSteps(ALTEGENA_FIXTURE.layers);
  T.eq(s.map(x => x.id), ['tarih','saat','salon_adi','salon','mesaj','kiz_ailesi','erkek_ailesi']);
  T.ok(s[4].defaultText.split('\n').length === 3, 'mesaj has real newlines');
});
T.test('empty label next text', () => {
  T.eq(AltegenaSteps.nextLabel({id:'x', label:'', defaultText:''}), 'Sonraki');
  T.eq(AltegenaSteps.nextLabel({id:'x', label:'Salon', defaultText:''}), 'Sonraki: Salon');
  T.eq(AltegenaSteps.nextLabel(null), 'Kontrol et');
});
T.test('untouched compares with default text', () => { /* texts with two unchanged ids → those two steps */ });
T.test('startIndex', () => { /* [] → 0; first two visited → 2; all → 7; no steps → 0 === steps.length */ });
T.test('progress round trip and clear', () => { /* memory storage stub */ });
T.test('legacy autosave migrates', () => {
  // storage has 'altegena_autosave_/urun/x' → loadAutosave(st, 42, ['/urun/x']) returns it,
  // 'altegena_autosave_42' now set, legacy key removed
});
T.test('unknown autosave ids ignored', () => { /* buildSteps + autosave with extra id 'eski' → untouched() unaffected, no throw */ });
T.test('storage errors are swallowed', () => {
  const bad = { getItem(){ throw new Error('x'); }, setItem(){ throw new Error('x'); }, removeItem(){ throw new Error('x'); } };
  T.eq(AltegenaSteps.loadProgress(bad, 1), []);
  AltegenaSteps.saveProgress(bad, 1, ['a']); AltegenaSteps.clearProgress(bad, 1);
  T.eq(AltegenaSteps.loadAutosave(bad, 1, ['/p']), null);
});
```

- [ ] **Step 2: Run `bash tests/editor/run.sh`** — Expected: FAIL lines (`AltegenaSteps is not defined`), exit 1.
- [ ] **Step 3: Implement `assets/js/editor-steps.js`** (IIFE assigning `window.AltegenaSteps`; no jQuery).
- [ ] **Step 4: Run `bash tests/editor/run.sh`** — Expected: all `PASS`, `DONE pass=8 fail=0`, exit 0.
- [ ] **Step 5: Commit** — `git add tests .gitattributes assets/js/editor-steps.js && git commit -m "Editor: step logic and headless test harness"`

---

### Task 2: Zoom maths

**Files:**
- Create: `assets/js/editor-zoom.js`
- Modify: `tests/editor/unit.html` (load it), `tests/editor/unit-specs.js`

**Interfaces:**
- Produces `window.AltegenaZoom`:
  - `fitAll(stage:{w,h}, canvas:{w,h}, pad:number) -> {scale, tx, ty}` — whole canvas centred in stage minus `pad` px on each side.
  - `fitBox(stage, canvas, box:{x,y,w,h}) -> {scale, tx, ty}` — box in canvas px. Region = box expanded by `0.08 × canvas.w` on every side; widened (centred on the box) to at least `0.4 × canvas.w`; then grown on one axis to the stage's aspect ratio; then shifted to lie inside the canvas. If the region would exceed the canvas on both axes, return `fitAll(stage, canvas, 0)`. `scale = stage.w / region.w`, `tx = -region.x × scale`, `ty = -region.y × scale`. A `w` or `h` of 0 is treated as 0 (the minimum region handles it).

- [ ] **Step 1: Failing specs**

```js
const stage = {w: 292, h: 150}, canvas = {w: 1345, h: 955};
T.test('small centred box uses minimum region', () => {
  const v = AltegenaZoom.fitBox(stage, canvas, {x: 600, y: 300, w: 100, h: 40});
  T.ok(Math.abs(v.scale - 292 / (0.4 * 1345)) < 1e-6, 'scale');
});
T.test('region keeps stage aspect', () => { /* (stage.w / v.scale) / (stage.h / v.scale) ≈ 292/150 */ });
T.test('box at left edge clamps to canvas', () => { /* box x:0 → v.tx === 0 */ });
T.test('box at bottom-right clamps', () => { /* -v.tx + stage.w/v.scale <= canvas.w + 1e-6, same for y */ });
T.test('huge box falls back to fitAll', () => { /* box = whole canvas → deep equals fitAll(stage, canvas, 0) */ });
T.test('zero-size box uses minimum region', () => { /* {x:700,y:500,w:0,h:0} → finite scale, == min-region scale */ });
T.test('fitAll centres', () => { /* stage 1000×600, pad 20 → scale = min(960/1345, 560/955); tx centres */ });
```

- [ ] **Step 2: Run `bash tests/editor/run.sh`** — Expected: new tests FAIL.
- [ ] **Step 3: Implement `assets/js/editor-zoom.js`.**
- [ ] **Step 4: Run** — Expected: `fail=0`.
- [ ] **Step 5: Commit** — `"Editor: zoom maths"`

---

### Task 3: PHP — settings, minimal markup, enqueue

**Files:**
- Modify: `includes/class-settings.php` (`defaults()`, `text_defaults()`, `sanitize()` key lists, `render_page()`, `css_vars()`)
- Modify: `includes/class-cart-handler.php:46-128` (`render_editor_container()`)
- Modify: `altegena-invitation-editor.php:105-136` (enqueue + localize)

**Interfaces:**
- Produces PHP markup (inside the variation form, hook unchanged):
  ```html
  <div class="altegena-open-editor-wrap"><button type="button" id="altegena-open-editor" class="altegena-open-editor" disabled>{label_customize}</button></div>
  <div id="card-designer" class="altegena-ed" hidden></div>
  <input type="hidden" name="altegena_custom_data" id="altegena-custom-data" value="">
  ```
  No inline `<script>`.
- Produces `altegena_config` keys: existing `raw_config, ajax_url, share_nonce, share_action, product_id, share_message, html2canvas_url` plus `labels: {title, customize, continue, add_to_cart, share}` (from `Altegena_Settings::text()`), and `cart_url` (`wc_get_cart_url()`). `is_admin_mode` removed.
- Produces scripts: `altegena-editor-steps` (`editor-steps.js`, no deps), `altegena-editor-zoom` (`editor-zoom.js`, no deps), `altegena-editor-js` deps `jquery, wc-add-to-cart, altegena-editor-steps, altegena-editor-zoom`; all `in_footer` + `defer`, versioned by `filemtime`.
- Settings: `button_color` default `#1F1B16` (colour field "Ana buton rengi", sanitized like `accent_color`); `label_continue` text field "Devam et buton metni" default "Düzenlemeye devam et". Text defaults: `label_add_to_cart` "Sepete ekle", `label_share` "Paylaş", `modal_title` "Davetiyeni düzenle". `css_vars()` adds `--altegena-button` and `--altegena-button-text` inside the `altegena_colors` filter array; text colour = `#F3E3BE` if the button colour's relative luminance < 0.5 else `#1F1B16` (new private static `contrast_text($hex): string`).

- [ ] **Step 1: Implement the three PHP changes.**
- [ ] **Step 2: Run `php -l` on the three files** — Expected: `No syntax errors detected` ×3.
- [ ] **Step 3: Grep for leftovers:** `grep -rn "is_admin_mode\|open-card-designer\|altegena-add-to-cart-btn\|close-card-designer\|altegena-modal" includes altegena-invitation-editor.php` — Expected: no output.
- [ ] **Step 4: Commit** — `"Editor: minimal modal markup, new settings and scripts"`

(Settings page and product page are verified in the browser in Task 9.)

---

### Task 4: Editor shell — open/close, canvas, trigger, viewport, history

**Files:**
- Rewrite: `assets/js/editor.js` (keep `sameOriginUrl`, `waitForFonts`, `loadHtml2canvas`, `captureCard`, `shareHandler`, `showShareDialog` bodies for Task 7; delete admin mode, `contenteditable`, sidebar code)
- Rewrite: `assets/css/editor.css` (base, top bar, stage, trigger button, mobile/desktop grid)
- Create: `tests/editor/ui.html`, `tests/editor/ui-specs.js`, `tests/editor/fixtures/hostile-theme.css`
- Modify: `tests/editor/run.sh` (add the three ui runs)

**Interfaces:**
- Consumes: `AltegenaSteps.*`, `AltegenaZoom.fitAll`, `altegena_config` (Task 3).
- Produces `window.Altegena_Editor` (tests use these; keep names):
  - `init()`, `open()`, `close()`, `isOpen() -> bool`
  - `state = {steps, index, visited: string[], sheetOpen: bool}`; `index === steps.length` means review.
  - `goTo(index)`, `next()`, `prev()` (stubs that only change `index` and re-render in this task; behaviour in Task 5)
  - `texts() -> {layerId: string}` for all layers
  - `view = {scale, tx, ty}` (current canvas transform)
  - `navigate(url)` (wraps `location.href = url`; tests override)
  - `reset(config)` — tear down and re-init with another config (tests only; e.g. all-hidden fixture)
- DOM (class names are the contract for later tasks and tests): root `#card-designer.altegena-ed` with `role="dialog" aria-modal="true" aria-labelledby="altegena-ed-title"`; `.altegena-ed__top` → `.altegena-ed__close` (aria-label "Kapat"), `#altegena-ed-title.altegena-ed__title` (desktop: `labels.title`), `.altegena-ed__pill` (phone: current label + "{n} / {total}" + ▾; review: "Son kontrol ▾"); `.altegena-ed__progress > i` (width = visited/total); `.altegena-ed__stage > .altegena-canvas > .altegena-layer[data-layer-id]`; `.altegena-ed__panel` (step/review content, Task 5/7); `.altegena-ed__live` (`aria-live="polite"`, visually hidden).
- Trigger: `#altegena-open-editor` enabled immediately when the form has no `.variations`; otherwise enabled on `found_variation`, disabled on `reset_data`. Text = `labels.continue` when `loadProgress()` is non-empty, else `labels.customize`; refreshed on close.
- Open: shows root (`hidden` removed), locks scroll (`html`, `body` overflow hidden, restore on close), prefetches html2canvas, pushes `history.pushState({altegenaEditor: 1}, '')`, moves focus to the close button, keeps Tab/Shift+Tab focus inside the root (wrap from last to first focusable and back), sets `index = startIndex(...)`. Close via ×/Escape: if `history.state && history.state.altegenaEditor` then `history.back()` (popstate performs the close); returns focus to the trigger. `popstate`: if sheet open → close sheet (and re-push state); else close editor.
- Viewport (phone): while open, set root `top` = `visualViewport.offsetTop` and `height` = `visualViewport.height` px on `visualViewport` `resize`/`scroll`; admin-bar offset kept via CSS (`body.admin-bar` 32px / 46px under 783px) when no `visualViewport`.
- Layers: same positioning code as today (copy the left/width/rotate conversion verbatim), `.altegena-layer` without `contenteditable`, text from autosave/default; hidden layers get `.is-fixed`.
- Canvas fit: phone stage height ≈ 34% of root height; desktop stage = left column. On every render and `ResizeObserver` of the stage, apply `view` as `transform: translate(tx,ty) scale(scale)` with `transform-origin: 0 0` (no margin hacks). This task uses `fitAll(stage, canvas, 16)` (desktop 32).
- CSS: phone grid = top bar, progress, stage, panel (scrolls), on ≥900px two columns (stage | 380px panel). Trigger button: full width, min-height 48px, `--altegena-button`/`--altegena-button-text`, `[disabled]` opacity .45 + `cursor: not-allowed`. Reset generic theme styles inside `#card-designer` (`button`, `textarea`, `h2`, `a`: margin, letter-spacing, text-transform, border-radius, box-shadow, font).
- `fixtures/hostile-theme.css`: (a) the dm-omni rules quoted in the spec's "Tema devri" with their real selectors and `!important` (they must match nothing in the new markup), and (b) generic element rules **without** `!important` that a theme might ship: `button{text-transform:uppercase;letter-spacing:.26em;border-radius:0} h2{display:none} textarea{font-size:12px}` (the editor's scoped reset must win by specificity).

- [ ] **Step 1: Failing UI specs** (ui.html loads jQuery from `../../../../../wp-includes/js/jquery/jquery.min.js`, `../../assets/css/fonts.css`, `../../assets/css/editor.css`, optional hostile CSS when `?theme=hostile`, a `<form class="cart variations_form">` with `.variations`, `input[name=product_id][value=42]`, `input[name=variation_id]`, the Task 3 markup, stubs `window.altegena_config` (from the fixture, `product_id: 42`, labels, `cart_url: '#cart'`) and `window.wc_add_to_cart_params`, then the three editor scripts, runner and specs; a `<style>*{transition:none!important}</style>` test helper; `T.beforeEach` clears localStorage and calls `Altegena_Editor.reset(ALTEGENA_FIXTURE)`.)

```js
T.test('trigger waits for variation', () => {
  T.ok($('#altegena-open-editor').prop('disabled'));
  $('.variations_form').trigger('found_variation', [{}]);
  T.ok(!$('#altegena-open-editor').prop('disabled'));
});
T.test('open shows dialog, locks scroll, focuses close', () => { /* isOpen, root not hidden, document.activeElement is .altegena-ed__close, getComputedStyle(body).overflow === 'hidden' */ });
T.test('layers keep print positioning', () => { /* style.left of #tarih === (left + width/2)+'%', transform contains translateX(-50%); kiz_ailesi transform contains rotate(-8deg); no [contenteditable] */ });
T.test('canvas fits stage', () => { /* canvas getBoundingClientRect inside stage rect */ });
T.test('escape and back close editor', async () => { /* Escape → closed; reopen; history.back() + await popstate → closed; focus on trigger */ });
T.test('tab focus stays in dialog', () => { /* focus last focusable, dispatch Tab keydown → activeElement is first focusable inside root */ });
T.test('trigger says continue after progress', () => { /* saveProgress(localStorage, 42, ['tarih']); close → text === labels.continue */ });
T.test('no editable layers opens on review', () => { /* re-init with all layers hidden → state.index === 0 === steps.length, pill text 'Son kontrol' */ });
T.test('phone pill shows step and count', () => { /* text contains 'Tarih' and '1 / 7' */ }, {only: 'mobile'});
T.test('desktop shows title and two columns', () => { /* title visible with labels.title; panel right of stage */ }, {only: 'desktop'});
T.test('theme rules do not leak', () => { /* if ?theme=hostile: title visible on desktop/pill visible, close button height >= 44, trigger text-transform 'none' */ });
```

- [ ] **Step 2: Run `bash tests/editor/run.sh`** — Expected: ui tests FAIL.
- [ ] **Step 3: Implement editor.js shell + editor.css base.**
- [ ] **Step 4: Run** — Expected: all three ui runs `fail=0`, unit run `fail=0`.
- [ ] **Step 5: Commit** — `"Editor: modal shell, trigger, viewport and history"`

---

### Task 5: Step screen — field, live text, navigation, zoom, card tap

**Files:**
- Modify: `assets/js/editor.js`, `assets/css/editor.css`, `tests/editor/ui-specs.js`

**Interfaces:**
- Consumes: Task 4 DOM/state, `AltegenaZoom.fitBox`, `AltegenaSteps.nextLabel/saveProgress/saveAutosave`.
- Produces in `.altegena-ed__panel` for a text step: `.altegena-ed__step` → `.altegena-ed__counter` (desktop "Adım {n} / {total}"), `label.altegena-ed__label[for=altegena-ed-input]`, `textarea#altegena-ed-input.altegena-ed__input` (`rows="1"`, `enterkeyhint="enter"`), `.altegena-ed__nav` → `button.altegena-ed__prev` (aria-label "Önceki", hidden on step 0) + `button.altegena-ed__next` (text `nextLabel(steps[index+1] || null)`).
- Behaviour:
  - `input` on the textarea: set layer text (`.text()`), autosize, write `#altegena-custom-data` + `saveAutosave`, re-zoom (no transition while typing).
  - Autosize: CSS `field-sizing: content`; JS fallback when `CSS.supports('field-sizing','content')` is false: `height = auto` then `scrollHeight`. `max-height: 33vh` (use `33dvh` where supported), then `overflow-y: auto`.
  - `goTo(i)`: marks the step being left as visited (`saveProgress`), sets index, renders panel, outlines the current layer (`.is-current`), zooms (phone: `fitBox` on the layer's box; desktop: `fitAll`), announces "Adım {n} / {total}, {label}" in `.altegena-ed__live`. If the textarea had focus before, focus the new one (keeps the keyboard open); never auto-focus on open.
  - Layer box in canvas px: `getBoundingClientRect()` of the layer minus the canvas rect, divided by `view.scale`.
  - Click/tap on a non-fixed `.altegena-layer` → `goTo(its step index)`; fixed layers ignore clicks.
  - `prefers-reduced-motion`: no transform transition; otherwise ~250 ms ease-out on step change only.

- [ ] **Step 1: Failing specs**

```js
T.test('typing updates layer, hidden input and autosave', () => { /* set value + trigger input → layer text, JSON.parse(#altegena-custom-data).salon_adi.text, localStorage altegena_autosave_42 */ });
T.test('hidden input keeps all layers and shape', () => { /* keys include 'davetlisiniz'; each value has label, text, fontFamily */ });
T.test('next marks visited and moves', () => { /* next() → index 1, visited ['tarih'], progress bar width > 0, next button 'Sonraki: Salon adı' */ });
T.test('last text step says Kontrol et', () => { /* goTo(6) → next text 'Kontrol et' */ });
T.test('tapping a layer jumps to its step', () => { /* click kiz_ailesi → index 5; click davetlisiniz → unchanged */ });
T.test('phone zooms to the layer', () => { /* goTo(2) → view.scale > fitAll scale; layer rect inside stage rect */ }, {only: 'mobile'});
T.test('desktop does not zoom', () => { /* goTo(2) → view equals fitAll(stage, canvas, 32) */ }, {only: 'desktop'});
T.test('textarea grows with text', () => { /* 1 line height h1; 3 lines → height > h1 * 2; scrollHeight <= clientHeight + 1 */ });
T.test('long text caps textarea and keeps nav visible', () => { /* 40 lines → textarea height <= 0.34 * innerHeight; .altegena-ed__next rect.bottom <= innerHeight */ });
T.test('input font is at least 16px', () => { /* parseFloat(getComputedStyle(input).fontSize) >= 16 */ });
T.test('live region announces step', () => { /* after goTo(2) .altegena-ed__live text === 'Adım 3 / 7, Salon adı' */ });
```

- [ ] **Step 2: Run** — Expected: new tests FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — Expected: all runs `fail=0`.
- [ ] **Step 5: Commit** — `"Editor: step screen with zoom, autosize and card tap"`

---

### Task 6: Steps list (phone sheet, desktop side list)

**Files:**
- Modify: `assets/js/editor.js`, `assets/css/editor.css`, `tests/editor/ui-specs.js`

**Interfaces:**
- Produces `.altegena-ed__list` (one renderer, two placements): heading "Metinler", then `button.altegena-ed__item[data-step=i]` per text step containing `.altegena-ed__mark` (`is-done` / `is-current` / empty), `strong.altegena-ed__item-label`, `span.altegena-ed__item-value` (CSS 2-line clamp; value = current text with newlines shown as spaces), and a separated final item `data-step={steps.length}` "Son kontrol" / "Kartın tamamı".
- Phone: list lives in `.altegena-ed__sheet` (bottom sheet over a `.altegena-ed__scrim`), opened by `.altegena-ed__pill`, closed by scrim tap, Escape, `popstate`, or choosing an item. `openSheet()` / `closeSheet()`; opening pushes a history entry `{altegenaEditor: 1, sheet: 1}`.
- Desktop: list rendered permanently under the step in the right column, scrolls on its own (`overflow-y: auto`, panel is a flex column).
- Item click → `closeSheet()` (phone) + `goTo(i)`.

- [ ] **Step 1: Failing specs**

```js
T.test('list shows label above value with marks', () => { /* after next() twice: items[0] mark is-done, items[2] is-current; label and value are separate block elements (value rect.top > label rect.bottom - 1) */ });
T.test('list item jumps to step', () => { /* click item 5 → index 5 */ });
T.test('review item jumps to review', () => { /* click last item → index 7 */ });
T.test('sheet opens from pill and closes on back', async () => { /* click pill → sheetOpen; history.back() → sheet closed, editor still open */ }, {only: 'mobile'});
T.test('escape closes sheet before editor', () => { /* open sheet, Escape → sheet closed, isOpen() true */ }, {only: 'mobile'});
T.test('desktop list always visible', () => { /* .altegena-ed__list visible without clicking */ }, {only: 'desktop'});
```

- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — Expected: `fail=0` everywhere.
- [ ] **Step 5: Commit** — `"Editor: steps list sheet and desktop list"`

---

### Task 7: Review, add to cart, share

**Files:**
- Modify: `assets/js/editor.js`, `assets/css/editor.css`, `tests/editor/ui-specs.js`

**Interfaces:**
- Produces review panel (`index === steps.length`): canvas uses `fitAll`; untouched layers get `.is-untouched` (dashed `--altegena-warn` outline); `.altegena-ed__notice` (hidden when none) with the notice copy where each label is a `button.altegena-ed__notice-link[data-step]`; `.altegena-ed__help` copy; `.altegena-ed__actions` → `button.altegena-ed__share` (inline WhatsApp SVG reused from `templates/single-invitation.php` + `labels.share`) and `button.altegena-ed__cart` (`labels.add_to_cart`); `.altegena-ed__error` (role="alert", empty/hidden by default). Phone: actions pinned to the panel bottom; desktop: at the top of the right column above the list.
- Add to cart: same request as today (`form.cart` serialize + `&add-to-cart=` product id from `input[name=product_id]` or `button[name=add-to-cart]`, POST to `form.attr('action') || location.href`). Missing variation → error "Önce bir seçenek seç." Loading: button disabled, text "Ekleniyor…". Success: text "Eklendi", `clearProgress`, keep autosave, `navigate(altegena_config.cart_url)` after 600 ms. Error: restore button, show cart error copy.
- Share: `button.altegena-ed__share` → existing `shareHandler` adapted to the new button and to show errors in `.altegena-ed__error` instead of `alert()`; `showShareDialog` restyled with `altegena-ed__share-*` classes (structure and actions unchanged); dialog closes on Escape/back before the editor.
- Extract `buildCaptureClone() -> HTMLElement` from `captureCard()` (same clone rules as today, plus: remove `.is-current`/`.is-untouched` classes, reset `transform`) so it can be tested without html2canvas.

- [ ] **Step 1: Failing specs**

```js
T.test('review marks untouched texts', () => { /* change all but kiz/erkek → goTo(7): 2 .is-untouched, notice mentions 'Kız ailesi' and 'Erkek ailesi', 'Bilerek bıraktıysan sorun yok.' */ });
T.test('notice link jumps to step', () => { /* click link for erkek_ailesi → index 6 */ });
T.test('no notice when everything changed', () => { /* notice hidden */ });
T.test('actions only on review', () => { /* goTo(2): no visible .altegena-ed__cart; goTo(7): visible */ });
T.test('add to cart posts form data and clears progress', async () => {
  /* stub $.ajax capturing opts and calling success; set variation_id=7; click cart →
     opts.data contains 'altegena_custom_data=' and 'add-to-cart=42'; progress key removed;
     autosave key kept; navigate called with '#cart' */
});
T.test('add to cart error is inline', () => { /* stub error → .altegena-ed__error text 'Sepete eklenemedi. Bağlantını kontrol edip tekrar dene.', button enabled */ });
T.test('missing variation shows inline error', () => { /* variation_id '' → 'Önce bir seçenek seç.' and no ajax */ });
T.test('share button calls share flow', () => { /* stub Altegena_Editor.shareHandler → called once */ });
T.test('capture clone keeps print styles and no texture', () => {
  /* c = buildCaptureClone(); document.body.appendChild(c);
     getComputedStyle(c).lineHeight equals the live canvas' computed line-height;
     getComputedStyle(c, '::before').content === 'none'; no .is-current inside; c.remove() */
});
T.test('primary buttons are tall enough', () => { /* cart/share/next rect.height >= 44 */ });
```

- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — Expected: `fail=0` everywhere.
- [ ] **Step 5: Commit** — `"Editor: review screen, add to cart and share"`

---

### Task 8: Visual finish — paper texture, polish, screenshot review

**Files:**
- Modify: `assets/css/editor.css`
- Create: `tests/editor/shots.sh` (headless screenshots of `ui.html?shot=<state>` at 360×740, 390×844, 430×932, 1280×800, 1920×1080 into `$TMPDIR`; `shot=step3|sheet|review` makes ui.html skip tests and open the editor in that state)

**Interfaces:**
- Paper texture: copy the two pseudo-element layers and shadow from the spec's source (`themes/dm-omni/assets/css/main.css`, rules `.altegena-modal .altegena-canvas`, `::before`, `::after`) into `#card-designer .altegena-canvas`, `::before`, `::after` unchanged in values (SVG data URIs, opacities, `mix-blend-mode: multiply`, `pointer-events: none`). Layers must stay above the texture's hit area (pointer-events none already) and visually unchanged.
- Polish rules from the spec: motion only on user actions, `prefers-reduced-motion` respected, visible `:focus-visible` rings in `--altegena-accent`, sheet slide-up ≤ 250 ms.

- [ ] **Step 1: Add texture and polish; add `shots.sh`.**
- [ ] **Step 2: Run `bash tests/editor/run.sh`** — Expected: `fail=0` everywhere (texture must not break the capture-clone test).
- [ ] **Step 3: Run `bash tests/editor/shots.sh` and inspect every image** against the approved mockups (step with keyboard space, list with label above value, review with notice and bottom actions, desktop two columns). Fix and repeat until they match.
- [ ] **Step 4: Commit** — `"Editor: paper texture and visual polish"`

---

### Task 9: Docs, theme hand-off, version, end-to-end check on the local site

**Files:**
- Create: `docs/theme-notes/2026-12-10-dm-omni-editor-handoff.md` (Turkish, for the theme's dev agent: exact rules to delete from `assets/css/main.css` — `.altegena-modal .altegena-canvas` + `::before`/`::after`, every `.altegena-modal #altegena-add-to-cart-btn` / `.altegena-add-to-cart-btn` rule, `.altegena-modal .altegena-modal-header h2`, `.altegena-modal #close-card-designer` / `.altegena-close-btn`, every `#open-card-designer` rule and `dm-cta-sweep`/`dm-cta-sweep-once`/`dm-cta-flash`/`dm-cta-shockwave` keyframes if unused elsewhere — and the `main.js` block near line 828 that flashes `#open-card-designer`; state that `.single_variation_wrap` / `.woocommerce-variation-add-to-cart` rules stay; state the new trigger id `#altegena-open-editor` must **not** be styled by the theme; timing independent of the plugin release)
- Modify: `CLAUDE.md` (editor sections: new files, `Altegena_Editor` description, data flow line, removed admin mode, settings, test harness under Development Notes, remove the "dm-omni decorates the modal" note), `readme.txt` (1.5.0 changelog, `Stable tag`), plugin header `Version: 1.5.0`, `ALTEGENA_VERSION` `'1.5.0'`.

- [ ] **Step 1: Write the docs and bump the version.**
- [ ] **Step 2: Run `php -l altegena-invitation-editor.php` and `bash tests/editor/run.sh`** — Expected: no syntax errors; `fail=0`.
- [ ] **Step 3: Ask the user to start the local stack** (`docker compose up -d` in the Davetiye Makinesi folder) and, on the local site in Chrome at 390×844 and 1280×800 with a real template: open the editor, walk all steps, check zoom on real fonts and rotated layers, review notice, add to cart; confirm the cart item and, after a local COD checkout (enable COD with `enabled=yes` and `enable_for_virtual=yes`, restore afterwards), that `_altegena_design_data` texts and the print PDFs match what was typed. Also: Share produces an image with background and the public share page opens unchanged except the "Paylaş" label; Settings → Altegena Davetiye shows "Ana buton rengi" and "Devam et buton metni"; an autosave written by 1.4.9 on a variable product loads.
- [ ] **Step 4: Commit** — `"Release 1.5.0: mobile-first step-by-step editor"`. Do not push or tag; report to the user and remind them to update live and purge LiteSpeed after release.
