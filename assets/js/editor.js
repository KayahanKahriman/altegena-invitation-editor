/**
 * Altegena customer editor: mobile-first, one text per step, final review.
 *
 * PHP prints only the trigger (#altegena-open-editor), the empty root
 * (#card-designer) and the hidden field (#altegena-custom-data). Everything
 * inside the root is rendered here and styled by editor.css.
 *
 * Pure logic lives in editor-steps.js (AltegenaSteps) and editor-zoom.js
 * (AltegenaZoom). Layer positioning must stay identical to the print engine
 * (includes/print/class-print-layout.php): left+width/2 % centre,
 * translateX(-50%) + rotate, white-space: pre, canvas at config px size.
 */
(function ($) {
	'use strict';

	var Steps = window.AltegenaSteps;
	var Zoom = window.AltegenaZoom;
	var NS = '.altegenaEd';
	var DESKTOP_QUERY = '(min-width: 900px)';
	// Each opening tags its history entries, so stale ones are recognised. The page id
	// keeps entries left by an earlier load of this page (reload, back from the cart) apart.
	var PAGE_ID = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
	var openSeq = 0;

	function isDesktop() {
		return !!(window.matchMedia && window.matchMedia(DESKTOP_QUERY).matches);
	}

	function getStorage() {
		try {
			return window.localStorage;
		} catch (e) {
			return null;
		}
	}

	var PREV_ICON = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="M15 5l-7 7 7 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>';
	var WA_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true" focusable="false"><path d="M17.5 14.4c-.3-.15-1.77-.87-2.04-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51-.17-.01-.37-.01-.57-.01-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.06 2.87 1.21 3.07.15.2 2.09 3.2 5.07 4.49.71.31 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.09 1.77-.72 2.02-1.42.25-.7.25-1.29.17-1.42-.07-.13-.27-.2-.57-.35zM12.05 21.5h-.01a9.4 9.4 0 0 1-4.79-1.31l-.34-.2-3.56.93.95-3.47-.22-.36a9.38 9.38 0 0 1-1.44-5.01c0-5.19 4.23-9.41 9.43-9.41 2.52 0 4.88.98 6.66 2.76a9.35 9.35 0 0 1 2.76 6.66c-.01 5.19-4.24 9.41-9.4 9.41zm5.5-14.9A11.02 11.02 0 0 0 12.04.5C5.95.5 1 5.45 1 11.53c0 1.94.51 3.84 1.47 5.51L.91 22.5l5.58-1.46a11.03 11.03 0 0 0 5.55 1.42h.01c6.09 0 11.04-4.95 11.04-11.03a10.98 10.98 0 0 0-3.24-7.83z"/></svg>';
	var FIELD_SIZING = !!(window.CSS && CSS.supports && CSS.supports('field-sizing', 'content'));

	var CLOSE_ICON = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/></svg>';

	var Altegena_Editor = {
		config: null,
		layers: [],
		state: { steps: [], index: 0, visited: [], sheetOpen: false },
		view: { scale: 1, tx: 0, ty: 0 },
		labels: {},
		productId: '',
		storage: null,
		_texts: {},
		_open: false,
		_historyDepth: 0,
		_savedOverflow: null,

		/* ------------------------------------------------------------------
		 * Lifecycle
		 * ---------------------------------------------------------------- */

		init: function () {
			if (typeof altegena_config === 'undefined' || !altegena_config.raw_config) {
				return;
			}
			var cfg;
			try {
				cfg = JSON.parse(altegena_config.raw_config);
			} catch (e) {
				console.error('Altegena: Invalid JSON configuration', e);
				return;
			}
			this.setup(cfg);
		},

		/** Tear down and re-init with another config (tests). */
		reset: function (config) {
			this.teardown();
			this.setup(JSON.parse(JSON.stringify(config)));
		},

		setup: function (cfg) {
			if (!cfg || !cfg.canvas || !Array.isArray(cfg.layers)) {
				return;
			}
			this.config = cfg;
			this.config.canvas.bg_image = this.sameOriginUrl(this.config.canvas.bg_image);
			this.layers = cfg.layers.filter(function (l) { return l && l.type === 'text'; });
			this.labels = $.extend({
				title: 'Davetiyeni düzenle',
				customize: 'Davetiyeni Özelleştir',
				continue: 'Düzenlemeye devam et',
				add_to_cart: 'Sepete ekle',
				share: 'Paylaş'
			}, altegena_config.labels || {});
			this.productId = String(altegena_config.product_id || '');
			this.storage = getStorage();
			this.state = { steps: Steps.buildSteps(cfg.layers), index: 0, visited: [], sheetOpen: false };
			this.view = { scale: 1, tx: 0, ty: 0 };

			this.$root = $('#card-designer');
			this.$trigger = $('#altegena-open-editor');
			this.$form = this.$trigger.closest('form');
			if (!this.$form.length) {
				this.$form = $('form.cart').first();
			}
			if (!this.$root.length) {
				return;
			}
			// Escape stacking contexts of the product page.
			if (!this.$root.parent().is('body')) {
				this.$root.appendTo(document.body);
			}

			this.loadTexts();
			this.render();
			this.bindTrigger();
			this.bindEvents();
			this.updateHiddenInput();
		},

		teardown: function () {
			if (this._open) {
				this.close({ silent: true });
			}
			$(document).off(NS);
			$(window).off(NS);
			if (this.$form) {
				this.$form.off(NS);
			}
			if (this.$trigger) {
				this.$trigger.off(NS);
			}
			if (this._vvSync && window.visualViewport) {
				window.visualViewport.removeEventListener('resize', this._vvSync);
				window.visualViewport.removeEventListener('scroll', this._vvSync);
				this._vvSync = null;
			}
			if (this._ro) {
				this._ro.disconnect();
				this._ro = null;
			}
			if (this.$root) {
				this.$root.off(NS).empty().removeAttr('style');
			}
		},

		/* ------------------------------------------------------------------
		 * Texts, hidden field, autosave
		 * ---------------------------------------------------------------- */

		loadTexts: function () {
			var saved = Steps.loadAutosave(this.storage, this.productId, [window.location.pathname]) || {};
			var texts = {};
			this.layers.forEach(function (layer) {
				var def = Steps.templateText(layer);
				var s = saved[layer.id];
				texts[layer.id] = (!layer.hidden_on_frontend && s && typeof s.text === 'string') ? s.text : def;
			});
			this._texts = texts;
		},

		/** {layerId: text} for every text layer, hidden ones included. */
		texts: function () {
			return $.extend({}, this._texts);
		},

		/** Same shape as #altegena-custom-data ({id: {label, text, fontFamily}}). */
		buildTextMap: function () {
			var self = this;
			var data = {};
			this.layers.forEach(function (layer) {
				data[layer.id] = {
					label: layer.label,
					text: self._texts[layer.id] !== undefined ? self._texts[layer.id] : Steps.templateText(layer),
					fontFamily: layer.style ? layer.style.fontFamily : undefined
				};
			});
			return data;
		},

		/**
		 * Cart payload. Fixed (hidden) layers carry no text, as in 1.4.9, so orders get
		 * no meta row for them (print uses the template text for those layers anyway).
		 */
		updateHiddenInput: function () {
			var data = this.buildTextMap();
			this.layers.forEach(function (layer) {
				if (layer.hidden_on_frontend) {
					delete data[layer.id].text;
				}
			});
			$('#altegena-custom-data').val(JSON.stringify(data));
		},

		/* ------------------------------------------------------------------
		 * Rendering
		 * ---------------------------------------------------------------- */

		render: function () {
			var $root = this.$root;
			$root.attr({ role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'altegena-ed-title' });
			$root.html(
				'<div class="altegena-ed__top">' +
					'<button type="button" class="altegena-ed__close" aria-label="Kapat">' + CLOSE_ICON + '</button>' +
					'<h2 id="altegena-ed-title" class="altegena-ed__title"></h2>' +
					'<button type="button" class="altegena-ed__pill" aria-haspopup="dialog" aria-expanded="false"></button>' +
					'<span class="altegena-ed__top-end" aria-hidden="true"></span>' +
				'</div>' +
				'<div class="altegena-ed__progress" aria-hidden="true"><i></i></div>' +
				'<div class="altegena-ed__body">' +
					'<div class="altegena-ed__stage"><div class="altegena-canvas"></div></div>' +
					'<div class="altegena-ed__panel"></div>' +
				'</div>' +
				'<div class="altegena-ed__scrim" hidden></div>' +
				'<div class="altegena-ed__sheet" role="dialog" aria-modal="true" aria-label="Metinler" hidden>' +
					'<div class="altegena-ed__handle" aria-hidden="true"></div>' +
				'</div>' +
				'<div class="altegena-ed__live" aria-live="polite"></div>'
			);
			$root.find('.altegena-ed__title').text(this.labels.title);

			this.$stage = $root.find('.altegena-ed__stage');
			this.$canvas = $root.find('.altegena-canvas');
			this.$panel = $root.find('.altegena-ed__panel');
			this.$sheet = $root.find('.altegena-ed__sheet');
			this.$scrim = $root.find('.altegena-ed__scrim');

			var canvas = this.config.canvas;
			this.$canvas.css({ width: canvas.width + 'px', height: canvas.height + 'px' });
			$root[0].style.setProperty('--ed-card-aspect', String(canvas.width / canvas.height));
			if (canvas.bg_image) {
				this.$canvas.css('background-image', 'url("' + String(canvas.bg_image).replace(/"/g, '\\"') + '")');
			}

			var self = this;
			this.layers.forEach(function (layer) {
				self.$canvas.append(self.buildLayer(layer));
			});

			if (window.ResizeObserver) {
				this._desktop = isDesktop();
				this._ro = new ResizeObserver(function () {
					if (!self._open) {
						return;
					}
					if (self._desktop !== isDesktop()) {
						self._desktop = isDesktop();
						if (self._desktop && self.state.sheetOpen) {
							self.closeSheet();
						}
						self.renderState();
					} else {
						self.applyView(self.computeView());
					}
				});
				this._ro.observe(this.$stage[0]);
			}
		},

		buildLayer: function (layer) {
			var style = $.extend({}, layer.style);

			// Convert left+width to center-point positioning
			if (style.left && style.width) {
				var left = parseFloat(style.left);
				var width = parseFloat(style.width);
				style.left = (left + width / 2) + '%';
				delete style.width;
			}

			var transform = 'translateX(-50%)';
			if (style.rotate) {
				transform += ' rotate(' + style.rotate + 'deg)';
				delete style.rotate;
			}
			style.transform = transform;

			var $el = $('<div>', {
				'class': 'altegena-layer' + (layer.hidden_on_frontend ? ' is-fixed' : ''),
				id: 'altegena-layer-' + layer.id,
				'data-layer-id': layer.id,
				text: this._texts[layer.id]
			}).css(style);
			return $el;
		},

		$layer: function (id) {
			return this.$canvas.children('.altegena-layer').filter(function () {
				return this.getAttribute('data-layer-id') === String(id);
			});
		},

		isReview: function () {
			return this.state.index >= this.state.steps.length;
		},

		/** Re-render everything that depends on the current step. */
		renderState: function (animate) {
			var st = this.state;
			var total = st.steps.length;
			var $pill = this.$root.find('.altegena-ed__pill').empty();

			if (this.isReview()) {
				$pill.append($('<span class="altegena-ed__pill-label">').text('Son kontrol'));
			} else {
				$pill.append($('<span class="altegena-ed__pill-label">').text(st.steps[st.index].label));
				$pill.append($('<small class="altegena-ed__pill-count">').text((st.index + 1) + ' / ' + total));
			}
			$pill.append('<span class="altegena-ed__pill-caret" aria-hidden="true">▾</span>');

			var done = total ? st.steps.filter(function (s) { return st.visited.indexOf(s.id) !== -1; }).length / total : 1;
			if (this.isReview()) {
				done = 1;
			}
			this.$root.find('.altegena-ed__progress > i').css('width', (done * 100) + '%');

			var current = this.isReview() ? null : st.steps[st.index].id;
			var untouched = this.isReview() ? Steps.untouched(st.steps, this._texts).map(function (s) { return s.id; }) : [];
			this.$canvas.children('.altegena-layer').each(function () {
				var id = this.getAttribute('data-layer-id');
				$(this).toggleClass('is-current', id === current)
					.toggleClass('is-untouched', untouched.indexOf(id) !== -1);
			});

			this.renderPanel();
			this.applyView(this.computeView(), animate);
		},

		renderPanel: function () {
			var listTop = this.$panel.find('.altegena-ed__list').scrollTop() || 0;
			this.$panel.empty();
			if (this.isReview()) {
				this.$panel.append(this.buildReview());
			} else {
				this.$panel.append(this.buildStep());
				this.autosize();
			}
			if (isDesktop()) {
				var $list = this.buildList();
				this.$panel.append($list);
				$list.scrollTop(listTop);
				this.revealCurrent($list);
			}
		},

		/** Scroll the list (only the list) so the current item is in view. */
		revealCurrent: function ($list) {
			var list = $list[0];
			var item = $list.find('.altegena-ed__item[aria-current]')[0];
			if (!list || !item) {
				return;
			}
			var l = list.getBoundingClientRect();
			var r = item.getBoundingClientRect();
			if (r.top < l.top) {
				list.scrollTop -= l.top - r.top;
			} else if (r.bottom > l.bottom) {
				list.scrollTop += r.bottom - l.bottom;
			}
		},

		buildReview: function () {
			var st = this.state;
			var $review = $('<div class="altegena-ed__review">');
			var $body = $('<div class="altegena-ed__review-body">');
			var untouched = Steps.untouched(st.steps, this._texts);
			var $notice = $('<p class="altegena-ed__notice">');
			if (untouched.length) {
				$notice.append(document.createTextNode(untouched.length + ' metin hâlâ örnekteki gibi: '));
				untouched.forEach(function (step, i) {
					if (i) {
						$notice.append(document.createTextNode(', '));
					}
					$notice.append($('<button type="button" class="altegena-ed__notice-link">')
						.attr('data-step', st.steps.indexOf(step)).text(step.label));
				});
				$notice.append(document.createTextNode('. Bilerek bıraktıysan sorun yok.'));
			} else {
				$notice[0].hidden = true;
			}
			$body.append($notice);
			if (st.steps.length) {
				$body.append($('<p class="altegena-ed__help">').text('Düzeltmek istediğin yazıya kartta dokun.'));
			}
			var $actions = $('<div class="altegena-ed__actions">');
			var $error = $('<p class="altegena-ed__error" role="alert">');
			$error[0].hidden = true;
			$actions.append($error);
			var $row = $('<div class="altegena-ed__actions-row">');
			$row.append($('<button type="button" class="altegena-ed__share">').html(WA_ICON)
				.append($('<span class="altegena-ed__share-label">').text(this.labels.share)));
			$row.append($('<button type="button" class="altegena-ed__cart">').text(this.labels.add_to_cart));
			$actions.append($row);
			$review.append($body, $actions);
			return $review;
		},

		showError: function (message) {
			var $e = this.$root.find('.altegena-ed__error');
			$e.text(message || '');
			if ($e[0]) {
				$e[0].hidden = !message;
			}
		},

		addToCart: function ($btn) {
			var self = this;
			if ($btn.prop('disabled')) {
				return;
			}
			this.showError('');
			var $form = this.$form;
			var variation = $form.find('input[name="variation_id"]');
			if ($form.find('.variations').length && !(parseInt(variation.val(), 10) > 0)) {
				this.showError('Önce bir seçenek seç.');
				return;
			}
			var productId = $form.find('input[name="product_id"]').val() ||
				$form.find('button[name="add-to-cart"]').val() || altegena_config.product_id;

			this.updateHiddenInput();
			var label = $btn.text();
			$btn.prop('disabled', true).text('Ekleniyor…');

			$.ajax({
				url: $form.attr('action') || window.location.href,
				type: 'POST',
				data: $form.serialize() + '&add-to-cart=' + encodeURIComponent(productId)
			}).then(function () {
				$btn.text('Eklendi');
				// Texts stay for a later order; the next visit starts at step 1.
				Steps.clearProgress(self.storage, self.productId);
				self.state.visited = [];
				var cart = altegena_config.cart_url ||
					(window.wc_add_to_cart_params && wc_add_to_cart_params.cart_url) || '/';
				setTimeout(function () { self.navigate(cart); }, 600);
			}, function () {
				$btn.prop('disabled', false).text(label);
				self.showError('Sepete eklenemedi. Bağlantını kontrol edip tekrar dene.');
			});
		},

		/** Steps list: one renderer, placed in the phone sheet or under the desktop step. */
		buildList: function () {
			var self = this;
			var st = this.state;
			var $list = $('<div class="altegena-ed__list">');
			$list.append($('<h3 class="altegena-ed__list-title">').text('Metinler'));
			var item = function (i, label, value, done) {
				var current = st.index === i;
				var $mark = $('<span class="altegena-ed__mark" aria-hidden="true">')
					.toggleClass('is-current', current)
					.toggleClass('is-done', done && !current);
				var $btn = $('<button type="button" class="altegena-ed__item">').attr('data-step', i)
					.append($mark)
					.append($('<span class="altegena-ed__item-text">')
						.append($('<strong class="altegena-ed__item-label">').text(label))
						.append($('<span class="altegena-ed__item-value">').text(value)));
				if (current) {
					$btn.attr('aria-current', 'step');
				}
				return $btn;
			};
			st.steps.forEach(function (step, i) {
				$list.append(item(i, step.label, self.listValue(step.id), st.visited.indexOf(step.id) !== -1));
			});
			$list.append(item(st.steps.length, 'Son kontrol', 'Kartın tamamı', false).addClass('is-review'));
			return $list;
		},

		listValue: function (id) {
			return String(this._texts[id] || '').replace(/\s*\n\s*/g, ' ');
		},

		openSheet: function () {
			if (!this._open || this.state.sheetOpen) {
				return;
			}
			this.state.sheetOpen = true;
			this.$sheet.children('.altegena-ed__list').remove();
			this.$sheet.append(this.buildList());
			this.$sheet[0].hidden = false;
			this.$scrim[0].hidden = false;
			this.$root.find('.altegena-ed__pill').attr('aria-expanded', 'true');
			this.pushHistory({ altegenaEditor: this._token, sheet: 1 });
			var $focus = this.$sheet.find('.altegena-ed__item[aria-current]').first();
			($focus.length ? $focus : this.$sheet.find('.altegena-ed__item').first()).trigger('focus');
		},

		/** opts.fromPop: the browser already went back; opts.noFocus: caller moves focus. */
		closeSheet: function (opts) {
			opts = opts || {};
			if (!this.state.sheetOpen) {
				return;
			}
			this.state.sheetOpen = false;
			this.$sheet[0].hidden = true;
			this.$scrim[0].hidden = true;
			this.$root.find('.altegena-ed__pill').attr('aria-expanded', 'false');
			if (!opts.fromPop && this._historyDepth > 1) {
				this._historyDepth--;
				try {
					this.hist().back();
				} catch (e) {
					// ignore
				}
			}
			if (!opts.noFocus) {
				this.$root.find('.altegena-ed__pill').trigger('focus');
			}
		},

		buildStep: function () {
			var st = this.state;
			var step = st.steps[st.index];
			var $step = $('<div class="altegena-ed__step">');
			$step.append($('<p class="altegena-ed__counter">').text('Adım ' + (st.index + 1) + ' / ' + st.steps.length));
			$step.append($('<label class="altegena-ed__label" for="altegena-ed-input">').text(step.label));
			$step.append($('<textarea>', {
				id: 'altegena-ed-input',
				'class': 'altegena-ed__input',
				rows: 1,
				enterkeyhint: 'enter',
				autocomplete: 'off'
			}).val(this._texts[step.id]));
			var $nav = $('<div class="altegena-ed__nav">');
			var $prev = $('<button type="button" class="altegena-ed__prev" aria-label="Önceki">').html(PREV_ICON);
			$prev[0].hidden = st.index === 0;
			$nav.append($prev);
			$nav.append($('<button type="button" class="altegena-ed__next">').text(Steps.nextLabel(st.steps[st.index + 1] || null)));
			$step.append($nav);
			return $step;
		},

		/** Textarea as tall as its text (CSS field-sizing where supported); max-height in CSS. */
		autosize: function () {
			// this.fieldSizing overrides detection (tests exercise the fallback).
			if (this.fieldSizing !== undefined ? this.fieldSizing : FIELD_SIZING) {
				return;
			}
			var el = this.$panel.find('.altegena-ed__input')[0];
			if (!el) {
				return;
			}
			el.style.height = 'auto';
			var cs = getComputedStyle(el);
			var border = parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
			el.style.height = (el.scrollHeight + border) + 'px';
		},

		onInput: function (el) {
			var step = this.state.steps[this.state.index];
			if (!step) {
				return;
			}
			var text = el.value;
			this._texts[step.id] = text;
			this.$layer(step.id).text(text);
			this.$root.find('.altegena-ed__item[data-step="' + this.state.index + '"] .altegena-ed__item-value').text(this.listValue(step.id));
			this.updateHiddenInput();
			Steps.saveAutosave(this.storage, this.productId, this.buildTextMap());
			this.autosize();
			this.applyView(this.computeView());
		},

		announce: function () {
			var st = this.state;
			var text = this.isReview()
				? 'Son kontrol'
				: 'Adım ' + (st.index + 1) + ' / ' + st.steps.length + ', ' + st.steps[st.index].label;
			this.$root.find('.altegena-ed__live').text(text);
		},

		/* ------------------------------------------------------------------
		 * Canvas view (zoom)
		 * ---------------------------------------------------------------- */

		stageSize: function () {
			return { w: this.$stage[0].clientWidth, h: this.$stage[0].clientHeight };
		},

		computeView: function () {
			var stage = this.stageSize();
			if (!stage.w || !stage.h) {
				return null;
			}
			var canvas = { w: this.config.canvas.width, h: this.config.canvas.height };
			if (isDesktop() || this.isReview()) {
				return Zoom.fitAll(stage, canvas, isDesktop() ? 32 : 16);
			}
			var box = this.layerBox(this.state.steps[this.state.index].id);
			return box ? Zoom.fitBox(stage, canvas, box) : Zoom.fitAll(stage, canvas, 16);
		},

		/**
		 * Layer bounding box in canvas px, rotation included. Read from offset* (which
		 * ignore the canvas transform) so a running zoom transition does not skew it.
		 */
		layerBox: function (id) {
			var $l = this.$layer(id);
			var el = $l[0];
			if (!el) {
				return null;
			}
			var w = el.offsetWidth;
			var h = el.offsetHeight;
			var cx = el.offsetLeft;            // translateX(-50%): offsetLeft is the centre
			var cy = el.offsetTop + h / 2;
			var layer = this.layers.filter(function (l) { return String(l.id) === String(id); })[0];
			var deg = layer && layer.style ? parseFloat(layer.style.rotate) || 0 : 0;
			var rad = deg * Math.PI / 180;
			var bw = Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad));
			var bh = Math.abs(w * Math.sin(rad)) + Math.abs(h * Math.cos(rad));
			return { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh };
		},

		applyView: function (view, animate) {
			if (!view) {
				return;
			}
			var $stage = this.$stage;
			if (animate) {
				$stage.addClass('is-animating');
				clearTimeout(this._animTimer);
				this._animTimer = setTimeout(function () { $stage.removeClass('is-animating'); }, 300);
			} else {
				$stage.removeClass('is-animating');
			}
			this.view = view;
			this.$canvas.css('transform', 'translate(' + view.tx + 'px, ' + view.ty + 'px) scale(' + view.scale + ')');
		},

		/* ------------------------------------------------------------------
		 * Navigation (filled in by the step screen)
		 * ---------------------------------------------------------------- */

		goTo: function (index) {
			var st = this.state;
			var target = Math.max(0, Math.min(st.steps.length, index));
			var hadFocus = $(document.activeElement).is('.altegena-ed__input');
			if (target !== st.index) {
				var leaving = st.steps[st.index];
				if (leaving && st.visited.indexOf(leaving.id) === -1) {
					st.visited.push(leaving.id);
					Steps.saveProgress(this.storage, this.productId, st.visited);
				}
			}
			st.index = target;
			this.renderState(true);
			this.announce();
			if (hadFocus) {
				var input = this.$panel.find('.altegena-ed__input')[0];
				if (input) {
					input.focus({ preventScroll: true });
				}
			}
		},

		next: function () {
			this.goTo(this.state.index + 1);
		},

		prev: function () {
			this.goTo(this.state.index - 1);
		},

		/* ------------------------------------------------------------------
		 * Open / close, trigger, history, viewport
		 * ---------------------------------------------------------------- */

		isOpen: function () {
			return this._open;
		},

		bindTrigger: function () {
			var self = this;
			var $t = this.$trigger;
			if (!$t.length) {
				return;
			}
			var hasVariations = this.$form.find('.variations').length > 0;
			var chosen = parseInt(this.$form.find('input[name="variation_id"]').val(), 10) > 0;
			$t.prop('disabled', hasVariations && !chosen);
			if (hasVariations) {
				this.$form.on('found_variation' + NS, function () { $t.prop('disabled', false); });
				this.$form.on('reset_data' + NS, function () { $t.prop('disabled', true); });
			}
			$t.on('click' + NS, function (e) {
				e.preventDefault();
				self.open();
			});
			this.refreshTrigger();
		},

		refreshTrigger: function () {
			if (!this.$trigger || !this.$trigger.length) {
				return;
			}
			var progress = Steps.loadProgress(this.storage, this.productId);
			this.$trigger.text(progress.length ? this.labels.continue : this.labels.customize);
		},

		open: function () {
			if (this._open || !this.$root || !this.$root.length) {
				return;
			}
			this._open = true;
			this.state.visited = Steps.loadProgress(this.storage, this.productId);
			this.state.index = Steps.startIndex(this.state.steps, this.state.visited);
			this.state.sheetOpen = false;

			this.$root[0].hidden = false;
			this.lockScroll(true);
			this.syncViewport();
			this._token = PAGE_ID + '-' + (++openSeq);
			this._historyDepth = 0;
			this.pushHistory({ altegenaEditor: this._token });
			this.loadHtml2canvas().catch(function () { /* retried on Share */ });

			this.renderState();
			this.announce();
			this.$root.find('.altegena-ed__close').trigger('focus');
		},

		/**
		 * Close the editor. opts.fromPop: the browser already went back.
		 * opts.silent: no focus move (teardown).
		 */
		close: function (opts) {
			opts = opts || {};
			if (!this._open) {
				return;
			}
			this._open = false;
			this.state.sheetOpen = false;
			if (this.$shareOverlay) {
				this.$shareOverlay.remove();
				this.$shareOverlay = null;
			}
			this.$sheet[0].hidden = true;
			this.$scrim[0].hidden = true;
			this.$root[0].hidden = true;
			this.$root.css({ top: '', height: '', bottom: '' });
			this.lockScroll(false);

			if (!opts.fromPop && this._historyDepth > 0) {
				try {
					this.hist().go(-this._historyDepth);
				} catch (e) {
					// ignore
				}
			}
			this._historyDepth = 0;

			this.refreshTrigger();
			if (!opts.silent && this.$trigger && this.$trigger.length) {
				this.$trigger.trigger('focus');
			}
		},

		/** window.history, or a stand-in (tests). */
		hist: function () {
			return this.historyApi || window.history;
		},

		pushHistory: function (state) {
			try {
				this.hist().pushState(state, '');
				this._historyDepth++;
			} catch (e) {
				// History unavailable (sandboxed): the back button just leaves the page.
			}
		},

		/**
		 * The history entry we arrived at says what should be open, so the
		 * traversals we start ourselves (closing the sheet or the editor) need
		 * no bookkeeping: they land where the UI already is.
		 */
		onPopState: function () {
			if (!this._open) {
				return;
			}
			var st = this.hist().state || {};
			if (st.altegenaEditor !== this._token) {
				this._historyDepth = 0;
				this.close({ fromPop: true });
				return;
			}
			if (st.sheet || st.share) {
				return;
			}
			// Back on the editor's own entry: close whatever overlay is open.
			this._historyDepth = 1;
			if (this.$shareOverlay) {
				this.closeShareDialog({ fromPop: true });
			}
			if (this.state.sheetOpen) {
				this.closeSheet({ fromPop: true });
			}
		},

		lockScroll: function (lock) {
			var html = document.documentElement;
			var body = document.body;
			if (lock) {
				this._savedOverflow = { html: html.style.overflow, body: body.style.overflow };
				html.style.overflow = 'hidden';
				body.style.overflow = 'hidden';
			} else if (this._savedOverflow) {
				html.style.overflow = this._savedOverflow.html;
				body.style.overflow = this._savedOverflow.body;
				this._savedOverflow = null;
			}
		},

		/** Fit the root to the visual viewport (the iOS keyboard does not shrink the layout viewport). */
		syncViewport: function () {
			var vv = window.visualViewport;
			if (!this._open || !vv) {
				return;
			}
			var offset = 0;
			var bar = document.getElementById('wpadminbar');
			if (bar && $(document.body).hasClass('admin-bar') && getComputedStyle(bar).position === 'fixed') {
				offset = bar.offsetHeight;
			}
			var height = Math.max(0, vv.height - offset);
			this.$root.css({
				top: (vv.offsetTop + offset) + 'px',
				height: height + 'px',
				bottom: 'auto'
			});
			this.$root[0].style.setProperty('--ed-h', height + 'px');
		},

		focusables: function () {
			var $scope = this.$shareOverlay || (this.state.sheetOpen ? this.$sheet : this.$root);
			return $scope.find('button, [href], textarea, input, select, [tabindex]:not([tabindex="-1"])')
				.filter(function () {
					return !this.disabled && $(this).is(':visible');
				}).toArray();
		},

		trapTab: function (e) {
			var f = this.focusables();
			if (!f.length) {
				return;
			}
			var first = f[0];
			var last = f[f.length - 1];
			var active = document.activeElement;
			var inside = (this.$shareOverlay || (this.state.sheetOpen ? this.$sheet : this.$root))[0].contains(active);
			if (e.shiftKey && (active === first || !inside)) {
				e.preventDefault();
				last.focus();
			} else if (!e.shiftKey && (active === last || !inside)) {
				e.preventDefault();
				first.focus();
			}
		},

		onKeydown: function (e) {
			if (!this._open) {
				return;
			}
			if (e.key === 'Tab') {
				this.trapTab(e);
			} else if (e.key === 'Escape' || e.key === 'Esc') {
				e.preventDefault();
				if (this.$shareOverlay) {
					this.closeShareDialog();
				} else if (this.state.sheetOpen) {
					this.closeSheet();
				} else {
					this.close();
				}
			}
		},

		bindEvents: function () {
			var self = this;
			this.$root.on('click' + NS, '.altegena-ed__close', function () {
				self.close();
			});
			// Keep the field focused (the phone keyboard open) when Next / Back is tapped.
			this.$root.on('mousedown' + NS, '.altegena-ed__next, .altegena-ed__prev', function (e) {
				if ($(document.activeElement).is('.altegena-ed__input')) {
					e.preventDefault();
				}
			});
			this.$root.on('click' + NS, '.altegena-ed__next', function () {
				self.next();
			});
			this.$root.on('click' + NS, '.altegena-ed__prev', function () {
				self.prev();
			});
			this.$root.on('click' + NS, '.altegena-ed__notice-link', function () {
				self.goTo(parseInt(this.getAttribute('data-step'), 10));
			});
			this.$root.on('click' + NS, '.altegena-ed__cart', function () {
				self.addToCart($(this));
			});
			this.$root.on('click' + NS, '.altegena-ed__share', function () {
				self.shareHandler($(this));
			});
			this.$root.on('click' + NS, '.altegena-ed__pill', function () {
				self.openSheet();
			});
			this.$root.on('click' + NS, '.altegena-ed__scrim', function () {
				self.closeSheet();
			});
			this.$root.on('click' + NS, '.altegena-ed__item', function () {
				var i = parseInt(this.getAttribute('data-step'), 10);
				var fromSheet = self.state.sheetOpen;
				self.closeSheet({ noFocus: true });
				self.goTo(i);
				if (fromSheet) {
					self.$root.find('.altegena-ed__pill').trigger('focus');
				} else {
					self.$panel.find('.altegena-ed__item[data-step="' + i + '"]').trigger('focus');
				}
			});
			this.$root.on('input' + NS, '.altegena-ed__input', function () {
				self.onInput(this);
			});
			this.$root.on('click' + NS, '.altegena-layer', function () {
				if ($(this).hasClass('is-fixed')) {
					return;
				}
				var id = this.getAttribute('data-layer-id');
				var idx = self.state.steps.map(function (s) { return s.id; }).indexOf(id);
				if (idx !== -1) {
					self.goTo(idx);
				}
			});
			$(document).on('keydown' + NS, function (e) {
				self.onKeydown(e.originalEvent || e);
			});
			// Back from the cart via the back-forward cache: the page comes back with the
			// editor open on a spent review; close it and step back to the page's entry.
			$(window).on('pageshow' + NS, function (e) {
				var ev = e.originalEvent || e;
				if (!ev.persisted || !self._open) {
					return;
				}
				var st = self.hist().state || {};
				self.close({ fromPop: st.altegenaEditor !== self._token, silent: true });
			});
			$(window).on('popstate' + NS, function () {
				self.onPopState();
			});
			if (window.visualViewport) {
				this._vvSync = function () { self.syncViewport(); };
				window.visualViewport.addEventListener('resize', this._vvSync);
				window.visualViewport.addEventListener('scroll', this._vvSync);
			}
		},

		/* ------------------------------------------------------------------
		 * Share (PNG capture + public page)
		 * ---------------------------------------------------------------- */

		// Templates may store the background under the other host variant of this site
		// (www vs bare domain, http vs https). Display works either way, but Share's
		// html2canvas capture needs a same-origin image: a cross-origin one without CORS
		// headers is dropped and the shared PNG has no background. Only the host variant
		// is rewritten; genuinely external URLs are left alone.
		sameOriginUrl: function (url) {
			if (!url) return url;
			try {
				const u = new URL(url, window.location.href);
				const bare = function (h) { return h.replace(/^www\./i, '').toLowerCase(); };
				if (u.origin !== window.location.origin && bare(u.hostname) === bare(window.location.hostname)) {
					return window.location.origin + u.pathname + u.search + u.hash;
				}
			} catch (e) { /* not a parsable URL: keep as is */ }
			return url;
		},

		// Wait for the specific custom fonts used by the layers so the PNG does
		// not capture the swap fallback (fonts.css uses font-display: swap).
		waitForFonts: function () {
			if (!document.fonts || !document.fonts.ready) return Promise.resolve();

			const families = [];
			this.config.layers.forEach(layer => {
				const fam = layer.style && layer.style.fontFamily;
				if (fam && families.indexOf(fam) === -1) families.push(fam);
			});

			return document.fonts.ready.then(() => {
				const missing = families.filter(f => {
					try { return !document.fonts.check("1em '" + f + "'"); }
					catch (e) { return false; }
				});
				if (!missing.length) return;
				return Promise.race([
					Promise.all(missing.map(f => document.fonts.load("1em '" + f + "'").catch(() => { }))),
					new Promise(resolve => setTimeout(resolve, 1500))
				]);
			});
		},

		// html2canvas is only needed for Share, so it is not enqueued with the page
		// (44 KB off every product page view). Loaded on demand from altegena_config;
		// a failed load is not cached, so the next attempt retries.
		loadHtml2canvas: function () {
			if (typeof html2canvas !== 'undefined') return Promise.resolve();
			if (this._h2cPromise) return this._h2cPromise;
			const self = this;
			this._h2cPromise = new Promise(function (resolve, reject) {
				const s = document.createElement('script');
				s.src = altegena_config.html2canvas_url;
				s.async = true;
				s.onload = function () {
					if (typeof html2canvas !== 'undefined') return resolve();
					self._h2cPromise = null;
					reject(new Error('html2canvas missing after load'));
				};
				s.onerror = function () {
					self._h2cPromise = null;
					s.remove();
					reject(new Error('html2canvas failed to load'));
				};
				document.head.appendChild(s);
			});
			return this._h2cPromise;
		},

		/**
		 * Un-zoomed copy of the card for html2canvas. Appended outside the editor,
		 * so the editor-only paper texture and shadow do not apply; editor marks
		 * (current/untouched outlines) are removed.
		 */
		buildCaptureClone: function () {
			const clone = this.$canvas[0].cloneNode(true);
			clone.style.transform = 'none';
			clone.style.margin = '0';
			clone.style.width = this.config.canvas.width + 'px';
			clone.style.height = this.config.canvas.height + 'px';
			clone.style.boxShadow = 'none';
			$(clone).find('.altegena-layer').removeClass('is-current is-untouched');
			return clone;
		},

		// Capture the card at native resolution. The live .altegena-canvas carries a
		// transform from the zoom, which html2canvas does not honor reliably, so we
		// capture an un-scaled off-screen clone instead.
		captureCard: function () {
			const self = this;
			const baseW = this.config.canvas.width;
			const baseH = this.config.canvas.height;

			return this.waitForFonts().then(() => {
				const clone = self.buildCaptureClone();

				const host = document.createElement('div');
				host.style.cssText = 'position:fixed;left:-100000px;top:0;width:' + baseW + 'px;height:' + baseH + 'px;overflow:hidden;';
				host.appendChild(clone);
				document.body.appendChild(host);

				return html2canvas(clone, {
					backgroundColor: null,
					scale: 1,
					width: baseW,
					height: baseH,
					windowWidth: baseW,
					windowHeight: baseH,
					useCORS: true,
					logging: false
				}).then(canvas => {
					document.body.removeChild(host);
					return canvas.toDataURL('image/png');
				}).catch(err => {
					if (host.parentNode) document.body.removeChild(host);
					throw err;
				});
			});
		},

		shareHandler: function ($btn) {
			const self = this;
			if ($btn.hasClass('altegena-loading')) return;

			const originalHtml = $btn.html();
			self.showError('');
			$btn.addClass('altegena-loading').text('Hazırlanıyor…').prop('disabled', true);

			self.updateHiddenInput();
			const textMap = self.buildTextMap();

			self.loadHtml2canvas().catch(err => {
				throw Object.assign(err, { altegenaMessage: 'Paylaşım aracı yüklenemedi. Sayfayı yenileyip tekrar dene.' });
			}).then(() => self.captureCard()).then(imageDataUrl => {
				return $.ajax({
					url: altegena_config.ajax_url,
					type: 'POST',
					data: {
						action: altegena_config.share_action,
						nonce: altegena_config.share_nonce,
						product_id: altegena_config.product_id,
						custom_data: JSON.stringify(textMap),
						image: imageDataUrl
					}
				}).then(res => {
					if (!res || !res.success || !res.data || !res.data.url) {
						throw new Error('bad response');
					}
					if (!self._open) {
						return; // closed while preparing
					}
					self.showShareDialog({
						url: res.data.url,
						imageUrl: res.data.image_url,
						imageDataUrl: imageDataUrl
					});
				});
			}).catch(err => {
				console.error('Altegena share error', err);
				self.showError((err && err.altegenaMessage) || 'Paylaşım hazırlanamadı. Tekrar dene.');
			}).then(() => {
				$btn.removeClass('altegena-loading').html(originalHtml).prop('disabled', false);
			});
		},

		showShareDialog: function (opts) {
			const self = this;
			const message = altegena_config.share_message || 'Davetiyemize göz atın:';
			const waHref = 'https://wa.me/?text=' + encodeURIComponent(message + ' ' + opts.url);

			if (this.$shareOverlay) {
				this.closeShareDialog();
			}

			const $overlay = $(`
				<div class="altegena-ed__share-overlay">
					<div class="altegena-ed__share-dialog" role="dialog" aria-modal="true" aria-labelledby="altegena-ed-share-title">
						<button type="button" class="altegena-ed__share-close" aria-label="Kapat">${CLOSE_ICON}</button>
						<h3 id="altegena-ed-share-title" class="altegena-ed__share-title">Davetiyeni paylaş</h3>
						<img class="altegena-ed__share-preview" alt="Davetiye">
						<div class="altegena-ed__share-actions">
							<a class="altegena-ed__share-action is-wa" target="_blank" rel="noopener">${WA_ICON}<span>WhatsApp'ta bağlantı gönder</span></a>
							<button type="button" class="altegena-ed__share-action is-image">Görseli paylaş</button>
							<button type="button" class="altegena-ed__share-action is-copy">Bağlantıyı kopyala</button>
							<a class="altegena-ed__share-action is-download" download="davetiye.png">Görseli indir</a>
						</div>
					</div>
				</div>
			`);

			$overlay.find('.altegena-ed__share-preview').attr('src', opts.imageUrl || opts.imageDataUrl);
			$overlay.find('.is-wa').attr('href', waHref);
			$overlay.find('.is-download').attr('href', opts.imageDataUrl);

			// Image share via Web Share API (mobile). Hide when unsupported.
			const $imgBtn = $overlay.find('.is-image');
			let shareFile = null;
			try {
				const bstr = atob(opts.imageDataUrl.split(',')[1]);
				let n = bstr.length;
				const u8 = new Uint8Array(n);
				while (n--) u8[n] = bstr.charCodeAt(n);
				shareFile = new File([u8], 'davetiye.png', { type: 'image/png' });
			} catch (e) { shareFile = null; }

			if (shareFile && navigator.canShare && navigator.canShare({ files: [shareFile] })) {
				$imgBtn.on('click', function () {
					navigator.share({
						files: [shareFile],
						title: 'Davetiye',
						text: message + ' ' + opts.url
					}).catch(function () { /* cancelled/unsupported */ });
				});
			} else {
				$imgBtn.remove();
			}

			// Copy link
			$overlay.find('.is-copy').on('click', function () {
				const $b = $(this);
				const restore = $b.text();
				const done = function () { $b.text('Kopyalandı'); setTimeout(() => $b.text(restore), 1500); };
				if (navigator.clipboard && navigator.clipboard.writeText) {
					navigator.clipboard.writeText(opts.url).then(done).catch(done);
				} else {
					const $tmp = $('<input>').val(opts.url).appendTo('body').select();
					try { document.execCommand('copy'); } catch (e) { }
					$tmp.remove();
					done();
				}
			});

			$overlay.find('.altegena-ed__share-close').on('click', function () {
				self.closeShareDialog();
			});
			$overlay.on('click', function (e) {
				if (e.target === this) self.closeShareDialog();
			});

			this.$shareOverlay = $overlay;
			this.$root.append($overlay);
			this.pushHistory({ altegenaEditor: this._token, share: 1 });
			$overlay.find('.altegena-ed__share-close').trigger('focus');
		},

		/** opts.fromPop: the browser already went back. */
		closeShareDialog: function (opts) {
			opts = opts || {};
			if (!this.$shareOverlay) {
				return;
			}
			this.$shareOverlay.remove();
			this.$shareOverlay = null;
			if (!opts.fromPop && this._historyDepth > 1) {
				this._historyDepth--;
				try {
					this.hist().back();
				} catch (e) {
					// ignore
				}
			}
			this.$root.find('.altegena-ed__share').trigger('focus');
		},

		/** Wraps location changes so tests can observe them. */
		navigate: function (url) {
			window.location.href = url;
		}
	};

	window.Altegena_Editor = Altegena_Editor;

	$(function () {
		Altegena_Editor.init();
	});
})(jQuery);
