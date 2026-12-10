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
	var openSeq = 0; // each opening tags its history entries, so stale ones are recognised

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

		updateHiddenInput: function () {
			$('#altegena-custom-data').val(JSON.stringify(this.buildTextMap()));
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
			this.$canvas.children('.altegena-layer').each(function () {
				$(this).toggleClass('is-current', this.getAttribute('data-layer-id') === current);
			});

			this.renderPanel();
			this.applyView(this.computeView(), animate);
		},

		renderPanel: function () {
			this.$panel.empty();
			if (!this.isReview()) {
				this.$panel.append(this.buildStep());
				this.autosize();
			}
			if (isDesktop()) {
				this.$panel.append(this.buildList());
			}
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
			this._token = ++openSeq;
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
			if (st.altegenaEditor === this._token && st.sheet) {
				return;
			}
			if (st.altegenaEditor === this._token) {
				if (this.state.sheetOpen) {
					this._historyDepth = 1;
					this.closeSheet({ fromPop: true });
				}
				return;
			}
			this._historyDepth = 0;
			this.close({ fromPop: true });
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
			var $scope = this.state.sheetOpen ? this.$sheet : this.$root;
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
			var inside = (this.state.sheetOpen ? this.$sheet : this.$root)[0].contains(active);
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
				if (this.state.sheetOpen) {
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
			this.$root.on('click' + NS, '.altegena-ed__next', function () {
				self.next();
			});
			this.$root.on('click' + NS, '.altegena-ed__prev', function () {
				self.prev();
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

		// Capture the card at native resolution. The live .altegena-canvas carries a
		// transform from the zoom, which html2canvas does not honor reliably, so we
		// capture an un-scaled off-screen clone instead.
		captureCard: function () {
			const self = this;
			const baseW = this.config.canvas.width;
			const baseH = this.config.canvas.height;

			return this.waitForFonts().then(() => {
				const clone = self.$canvas[0].cloneNode(true);
				clone.style.transform = 'none';
				clone.style.margin = '0';
				clone.style.width = baseW + 'px';
				clone.style.height = baseH + 'px';
				clone.style.boxShadow = 'none';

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

			const originalText = $btn.text();
			$btn.addClass('altegena-loading').text('Hazırlanıyor...').prop('disabled', true);

			self.updateHiddenInput();
			const textMap = self.buildTextMap();

			self.loadHtml2canvas().catch(err => {
				alert('Paylaşım aracı yüklenemedi. Lütfen sayfayı yenileyin.');
				throw Object.assign(err, { altegenaHandled: true });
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
					self.showShareDialog({
						url: res.data.url,
						imageUrl: res.data.image_url,
						imageDataUrl: imageDataUrl
					});
				});
			}).catch(err => {
				console.error('Altegena share error', err);
				if (!err || !err.altegenaHandled) {
					alert('Paylaşım oluşturulurken bir hata oluştu. Lütfen tekrar deneyin.');
				}
			}).then(() => {
				$btn.removeClass('altegena-loading').text(originalText).prop('disabled', false);
			});
		},

		showShareDialog: function (opts) {
			const message = altegena_config.share_message || 'Davetiyemize göz atın:';
			const waHref = 'https://wa.me/?text=' + encodeURIComponent(message + ' ' + opts.url);

			$('.altegena-share-overlay').remove();

			const $overlay = $(`
				<div class="altegena-share-overlay">
					<div class="altegena-share-dialog" role="dialog" aria-label="Paylaş">
						<button type="button" class="altegena-share-close" aria-label="Kapat">&times;</button>
						<h3>Davetiyeni Paylaş</h3>
						<img class="altegena-share-preview" alt="Davetiye">
						<div class="altegena-share-actions">
							<a class="altegena-share-action altegena-wa-link" target="_blank" rel="noopener">WhatsApp'ta bağlantı gönder</a>
							<button type="button" class="altegena-share-action altegena-wa-image">Görseli paylaş</button>
							<button type="button" class="altegena-share-action altegena-copy-link">Bağlantıyı kopyala</button>
							<a class="altegena-share-action altegena-download-img" download="davetiye.png">Görseli indir</a>
						</div>
					</div>
				</div>
			`);

			$overlay.find('.altegena-share-preview').attr('src', opts.imageUrl || opts.imageDataUrl);
			$overlay.find('.altegena-wa-link').attr('href', waHref);
			$overlay.find('.altegena-download-img').attr('href', opts.imageDataUrl);

			// Image share via Web Share API (mobile). Hide when unsupported.
			const $imgBtn = $overlay.find('.altegena-wa-image');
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
			$overlay.find('.altegena-copy-link').on('click', function () {
				const $b = $(this);
				const restore = $b.text();
				const done = function () { $b.text('Kopyalandı ✓'); setTimeout(() => $b.text(restore), 1500); };
				if (navigator.clipboard && navigator.clipboard.writeText) {
					navigator.clipboard.writeText(opts.url).then(done).catch(done);
				} else {
					const $tmp = $('<input>').val(opts.url).appendTo('body').select();
					try { document.execCommand('copy'); } catch (e) { }
					$tmp.remove();
					done();
				}
			});

			// Close interactions
			const close = function () {
				$(document).off('keydown.altegena-share');
				$overlay.remove();
			};
			$overlay.find('.altegena-share-close').on('click', close);
			$overlay.on('click', function (e) {
				if (e.target === this) close();
			});
			$(document).on('keydown.altegena-share', function (e) {
				if (e.key === 'Escape') close();
			});

			$('#card-designer').append($overlay);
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
