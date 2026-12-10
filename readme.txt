=== Altegena Invitation Editor ===
Contributors: kayahan
Requires at least: 6.0
Tested up to: 6.7
Requires PHP: 7.4
Stable tag: 1.5.0
License: MIT
License URI: https://opensource.org/licenses/MIT

A lightweight, DOM-based invitation card editor for WooCommerce with WhatsApp sharing.

== Description ==

Customers customize invitation card text layers directly on the product page, then
add the design to cart or share the finished invitation via WhatsApp (a public
/davetiye/{token} page with an Open Graph preview image).

The plugin is theme-agnostic: it ships sensible defaults and integrates with any
theme through a settings page (Settings > Altegena Davetiye), `altegena_*` filters,
and CSS custom properties.

Updates are delivered from the plugin's GitHub repository — WordPress shows the
usual "update available" notice when a newer release is tagged.

== Changelog ==

= 1.5.0 =
* New customer editor, built for phones first: one text per step, the card zooms to the text being edited, and a final review shows the whole card.
  * Text fields grow with their text, use 16px type (no iOS zoom) and stay above the keyboard.
  * A steps list (bottom sheet on phones, always open on desktop) jumps to any text; tapping a text on the card does the same.
  * The review marks texts still identical to the template sample and links to them. "Sepete ekle" and "Paylaş" sit together at the bottom of the review.
  * The phone back button closes the steps list or share dialog first, then the editor. Errors are shown inline instead of browser alerts.
  * Progress is remembered per product. The product page button then reads "Düzenlemeye devam et", and after adding to cart the texts stay while the progress resets.
* The editor and the "Davetiyeni Özelleştir" button are styled entirely by the plugin, including the paper texture formerly in the dm-omni theme. They use new names, so older theme rules no longer apply.
* New settings: "Ana buton rengi" and "Devam et buton metni". New default labels: "Sepete ekle", "Paylaş", "Davetiyeni düzenle".
* Fix: autosaved texts on variable products are now stored per product (older autosaves are migrated).
* Removed: typing directly on the card and the `?mode=admin` drag mode (use the visual editor on the product screen).
* Cart, order, print PDF and share-page data are unchanged.

= 1.4.9 =
* Fix: shared images (WhatsApp / share page preview) had no card background when the template stored the background under the other host variant of the site (e.g. bare domain while the site runs on www). The editor now rewrites such URLs to the site's own origin, so the html2canvas capture is same-origin. Stored templates are unchanged; external URLs are left alone.

= 1.4.8 =
* Performance: html2canvas (44 KB) is no longer loaded with every product page. Only Share needs it, so editor.js loads it on demand (prefetched when the editor opens). Mobile LCP on product pages improves.
* editor.js now loads with `defer`.

= 1.4.7 =
* Fix: orders placed before a template's Font denetimi fix failed with "Font dosyası yok" (e.g. TrajanPro-Bold).
  * Their stored snapshot still names the old family. The print engine now uses the same fixed equivalent the safe fix applies to templates, and the order box shows a warning naming both fonts and the layers.
  * The equivalents cover the same font under another name and the approved Liberation fonts. Any other unknown font is still an error, never a fallback.
* The equivalence logic moved from Font denetimi to the print font registry (`equivalent()` / `resolve()`), so templates, PDFs and the order input hash share it.

= 1.4.6 =
* New font: Liberation Sans (`LiberationSans-Regular-TR.ttf`, SIL Open Font License). It is metric-compatible with Arial and appears in the product editor's font list.
* Font denetimi safe fix:
  * It now maps Arial / ArialMT to Liberation Sans.
  * It maps a family that is a bundled file's PostScript name to that file's family. For example "NeutrafaceCondensed-Medium" is the font inside `NeutrafaceCondensed-TR.ttf`, so it becomes "Neutraface Condensed".

= 1.4.5 =
* New font: Liberation Serif (`LiberationSerif-Regular-TR.ttf`). It is metric-compatible with Times New Roman (same widths and vertical metrics) and appears in the product editor's font list.
* Font denetimi: "Güvenli düzeltmeleri uygula" also replaces Times New Roman, Times-Roman and Times with Liberation Serif.
  * A layer is changed only when the same weight/style file exists, and the previous template is backed up.
  * On the local copy this fixes 29 layers in 14 templates, plus 4 TrajanPro-Bold layers.

= 1.4.4 =
* Font files follow one naming standard: every file is `<Name>-TR.<ext>`, and every font includes all Turkish letters.
  * Templates reference font families, not files, so designs and existing orders are unaffected.
  * The new URLs also make browsers fetch fresh copies.
* The print engine now ignores a `?v=` query on a font URL in `fonts.css`. An updated font can keep its file name and use `?v=2` to refresh browser and page caches.

= 1.4.3 =
* Turkish letters for 3 more fonts:
  * Champignon gained Ç, and its Turkish accents were redrawn so they sit on their letters.
  * Mussica Swash gained İ.
  * Candlescript's demo was replaced with the full font (all letters, digits and punctuation).
* Champignon is now TrueType (`Champignon-TR.ttf`), so it no longer needs a print conversion.
  * Its vertical metrics changed, so Champignon text sits 7–9 px lower in templates 4021, 4018 and 3999, on the site and in PDFs alike.
* The updated font files have new `-TR` names, so browsers and page caches pick them up.

= 1.4.2 =
* Turkish letters were added to 7 fonts: Angers Script, Belgedes, Christmas Wish Calligraphy, Lovely Home, Madina, Marquette and Queen Xylophia.
  * The font files have new `-TR` names, so browsers and page caches cannot keep serving the old files.
  * Existing letters keep their widths, so current designs don't move. Marquette's previously blank Ç, ç and ı are now drawn.
* Print TrueType conversions of Christmas Wish Calligraphy and Marquette were regenerated from the new fonts.
* Print items that failed because of these missing letters can be rebuilt with "Yeniden oluştur".

= 1.4.1 =
* Print size removed: PDFs no longer need a print size (mm) on the product. The page is the canvas at its CSS size (1 px = 0.75 pt), and the print shop scales the vector output and adds bleed as needed.
* Removed the product editor's "Baskı" section (mm fields, ratio lock, print background picker, DPI notes). PDFs always use the template background.
* The order screen shows the page size in pixels; DPI and aspect-ratio warnings are gone.
* `wp altegena print-proof` no longer takes `--width-mm`.

= 1.4.0 =
* Print-ready PDFs: after payment, every invitation order item gets two PDFs at the product's physical size — "konturlu" (text as vector outlines) and "metinli" (selectable text with embedded fonts).
* Pure-PHP print engine that works on shared hosting, with no Chromium/Ghostscript/Imagick:
  * Browser-identical layout.
  * OpenType shaping: Turkish locl, ligatures, kerning.
  * Synthetic bold/italic, rotation and letter spacing.
  * Print background with DPI checks.
  * No fallback fonts: a missing font or glyph stops that item with a clear reason.
* Order screen box "Davetiye baskı PDF'leri": download, regenerate, and correct layer texts before printing (the customer's original text is kept). The orders list gets a "Baskı PDF" column.
* Generation runs in the background (Action Scheduler) with retries; PDFs are stored in a protected folder and downloaded through wp-admin only.
* WP-CLI: `wp altegena print-proof <product_id>` renders proof PDFs for a template.

= 1.3.0 =
* Print groundwork: every invitation order item now stores an immutable design snapshot (template layout plus the text the customer saw) for print-ready PDFs.
* Product editor: print size in mm (ratio lock), optional high-resolution print background, and DPI/aspect-ratio checks.
* New Settings > Altegena Davetiye > Font denetimi tab. It lists template layers whose font has no file, applies safe spelling-only fixes, and reports missing Turkish characters per font.
* The admin font list only offers bundled fonts (no system fonts, since print never falls back to another font).
* The default layer line-height is now a setting (1.55) pinned on the canvas, so the editor, share page and admin preview render identically.
* Cart text is sanitized without trimming (visible spaces and blank lines are kept). WooCommerce HPOS compatibility is declared.

= 1.2.1 =
* Fix: text typed directly on the invitation canvas now reaches the cart and share data, with line breaks preserved.
* Fix: the editor's WhatsApp share dialog uses the share message from Settings instead of a hardcoded one.
* Fix: in the admin visual editor, the Delete key and "Sil" button remove all selected layers (confirmation shows the count).

= 1.2.0 =
* Decouple from theme: extension API (filters + admin settings page + CSS variables).
* Personalization visibility is plugin-controlled (default: hidden from customer, shown in admin).
* Theme-agnostic Open Graph de-duplication via the `altegena_seo_suppress_actions` filter.
* GitHub-based automatic updates.

= 1.1.0 =
* WhatsApp sharing: capture the card as a PNG, persist it, and expose a public
  /davetiye/{token} page with an Open Graph preview.

= 1.0.0 =
* Initial release: visual invitation editor + WooCommerce cart/order integration.

Specially made for www.davetiyemakinesi.com
