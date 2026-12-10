/* UI specs for the customer editor (editor.js + editor.css) on ui.html. */
(function ($) {
	'use strict';

	var E = window.Altegena_Editor;
	var labels = window.altegena_config.labels;
	var hostile = /[?&]theme=hostile/.test(location.search);

	function root() { return $('#card-designer'); }
	function trigger() { return $('#altegena-open-editor'); }
	function rect(el) { return $(el)[0].getBoundingClientRect(); }
	function visible(el) {
		var $el = $(el);
		if (!$el.length) { return false; }
		var r = rect($el);
		return r.width > 0 && r.height > 0 && getComputedStyle($el[0]).visibility !== 'hidden';
	}
	function layer(id) { return root().find('.altegena-layer[data-layer-id="' + id + '"]'); }
	function inside(inner, outer, tol) {
		tol = tol || 1;
		return inner.left >= outer.left - tol && inner.top >= outer.top - tol &&
			inner.right <= outer.right + tol && inner.bottom <= outer.bottom + tol;
	}
	function waitFor(cond, ms) {
		var end = Date.now() + (ms || 1000);
		return new Promise(function (resolve, reject) {
			(function poll() {
				if (cond()) { return resolve(); }
				if (Date.now() > end) { return reject(new Error('timed out waiting')); }
				setTimeout(poll, 10);
			})();
		});
	}
	function key(name, target) {
		var ev = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
		(target || document.activeElement || document.body).dispatchEvent(ev);
		return ev;
	}
	function openEditor() {
		$('.variations_form').trigger('found_variation', [{}]);
		trigger().trigger('click');
	}
	function allHidden() {
		var cfg = JSON.parse(JSON.stringify(window.ALTEGENA_FIXTURE));
		cfg.layers.forEach(function (l) { l.hidden_on_frontend = true; });
		return cfg;
	}

	window.AltegenaTestHelpers = { root: root, layer: layer, openEditor: openEditor, waitFor: waitFor, key: key, rect: rect, visible: visible, inside: inside };

	/**
	 * Deterministic stand-in for window.history: traversals apply in order on a
	 * timer and fire popstate on window. Headless Chrome runs real traversals on
	 * real time while test timers run on virtual time, and drops one of two
	 * back-to-back traversals, so most tests use this. Tests named "(real history)"
	 * use the browser's own.
	 */
	function FakeHistory() {
		this.entries = [null];
		this.index = 0;
		this.alive = true;
		this.leftPage = false;
	}
	FakeHistory.prototype = {
		get state() { return this.entries[this.index]; },
		pushState: function (state) {
			this.entries = this.entries.slice(0, this.index + 1);
			this.entries.push(state);
			this.index++;
		},
		back: function () { this.go(-1); },
		go: function (n) {
			var self = this;
			setTimeout(function () {
				if (!self.alive) { return; }
				var to = self.index + n;
				if (to < 0) { self.leftPage = true; to = 0; }
				self.index = Math.min(to, self.entries.length - 1);
				window.dispatchEvent(new PopStateEvent('popstate', { state: self.state }));
			}, 0);
		}
	};
	var fakeHistory = null;

	function realHistory(fn) {
		return function () {
			E.historyApi = null;
			return Promise.resolve().then(fn).then(function () {
				// Leave the browser history clean for the next real-history test.
				if (!E.isOpen()) { return; }
				var popped = new Promise(function (r) { window.addEventListener('popstate', r, { once: true }); });
				E.close();
				return popped;
			});
		};
	}

	T.beforeEach(function () {
		if (E.isOpen()) { E.close(); }
		if (fakeHistory) {
			T.ok(!fakeHistory.leftPage, 'previous test went back past the product page');
			fakeHistory.alive = false;
		}
		fakeHistory = new FakeHistory();
		E.historyApi = fakeHistory;
		try { localStorage.clear(); } catch (e) { /* ignore */ }
		$('.variation_id').val('');
		E.reset(window.ALTEGENA_FIXTURE);
	});

	/* ---------------- Task 4: shell ---------------- */

	T.test('trigger waits for variation', function () {
		T.ok(trigger().prop('disabled'), 'disabled before a variation');
		$('.variations_form').trigger('found_variation', [{}]);
		T.ok(!trigger().prop('disabled'), 'enabled after found_variation');
		$('.variations_form').trigger('reset_data');
		T.ok(trigger().prop('disabled'), 'disabled again after reset_data');
		T.eq(trigger().text(), labels.customize);
	});

	T.test('open shows dialog, locks scroll, focuses close', function () {
		openEditor();
		T.ok(E.isOpen(), 'isOpen');
		T.ok(!root()[0].hidden, 'root shown');
		T.eq(root().attr('role'), 'dialog');
		T.eq(root().attr('aria-modal'), 'true');
		T.eq(root().attr('aria-labelledby'), 'altegena-ed-title');
		T.ok($(document.activeElement).is('.altegena-ed__close'), 'focus on close');
		T.eq(getComputedStyle(document.body).overflow, 'hidden');
		T.ok(root().parent().is('body'), 'root moved to <body>');
		E.close();
		T.ok(getComputedStyle(document.body).overflow !== 'hidden', 'scroll restored');
	});

	T.test('layers keep print positioning', function () {
		var tarih = layer('tarih')[0];
		T.eq(tarih.style.left, '50%');
		T.eq(tarih.style.top, '8%');
		T.ok(tarih.style.transform.indexOf('translateX(-50%)') === 0, 'translateX first: ' + tarih.style.transform);
		var kiz = layer('kiz_ailesi')[0];
		T.eq(kiz.style.left, '26%');
		T.ok(kiz.style.transform.indexOf('rotate(-8deg)') > 0, 'rotate: ' + kiz.style.transform);
		T.eq(root().find('[contenteditable]').length, 0, 'no contenteditable');
		T.eq(getComputedStyle(tarih).whiteSpace, 'pre');
		T.eq(layer('mesaj').text().split('\n').length, 3, 'real newlines');
		T.ok(layer('davetlisiniz').hasClass('is-fixed'), 'hidden layer is fixed');
		var canvas = root().find('.altegena-canvas')[0];
		T.eq(canvas.style.width, '1345px');
		T.eq(canvas.style.height, '955px');
	});

	T.test('canvas fits stage', function () {
		openEditor();
		E.goTo(E.state.steps.length); // review shows the whole card (steps zoom on phones)
		var stage = rect(root().find('.altegena-ed__stage'));
		var canvas = rect(root().find('.altegena-canvas'));
		T.ok(canvas.width > 50, 'canvas has size');
		T.ok(inside(canvas, stage), 'canvas ' + JSON.stringify(canvas) + ' inside stage ' + JSON.stringify(stage));
	});

	T.test('escape and back close editor (real history)', realHistory(function () {
		openEditor();
		key('Escape');
		T.ok(!E.isOpen(), 'closed by Escape');
		T.ok(root()[0].hidden, 'root hidden');
		T.ok(document.activeElement === trigger()[0], 'focus back on trigger');
		return waitFor(function () { return !(history.state && history.state.altegenaEditor); }).then(function () {
			trigger().trigger('click');
			T.ok(E.isOpen(), 'reopened');
			history.back();
			return waitFor(function () { return !E.isOpen(); });
		}).then(function () {
			T.ok(document.activeElement === trigger()[0], 'focus back on trigger after back');
		});
	}));

	T.test('tab focus stays in dialog', function () {
		openEditor();
		var f = E.focusables();
		T.ok(f.length >= 1, 'has focusables');
		f[f.length - 1].focus();
		var ev = key('Tab');
		T.ok(document.activeElement === f[0], 'wrapped to first');
		T.ok(ev.defaultPrevented, 'default prevented');
		var back = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
		document.activeElement.dispatchEvent(back);
		T.ok(document.activeElement === f[f.length - 1], 'shift+tab wrapped to last');
	});

	T.test('trigger says continue after progress', function () {
		openEditor();
		T.eq(trigger().text(), labels.customize);
		AltegenaSteps.saveProgress(localStorage, 42, ['tarih']);
		E.close();
		T.eq(trigger().text(), labels.continue);
	});

	T.test('no editable layers opens on review', function () {
		E.reset(allHidden());
		openEditor();
		T.eq(E.state.steps.length, 0);
		T.eq(E.state.index, 0);
		T.ok(root().find('.altegena-ed__pill').text().indexOf('Son kontrol') !== -1, 'pill says Son kontrol');
		T.ok(root().find('.altegena-ed__pill').text().indexOf('0 / 0') === -1, 'no 0 / 0');
	});

	T.test('phone pill shows step and count', function () {
		openEditor();
		var text = root().find('.altegena-ed__pill').text();
		T.ok(text.indexOf('Tarih') !== -1 && text.indexOf('1 / 7') !== -1, 'pill: ' + text);
		T.ok(visible(root().find('.altegena-ed__pill')), 'pill visible');
	}, { only: 'mobile' });

	T.test('desktop shows title and two columns', function () {
		openEditor();
		var title = root().find('#altegena-ed-title');
		T.eq(title.text(), labels.title);
		T.ok(visible(title), 'title visible');
		var stage = rect(root().find('.altegena-ed__stage'));
		var panel = rect(root().find('.altegena-ed__panel'));
		T.ok(panel.left >= stage.right - 1, 'panel right of stage');
		T.ok(panel.width >= 360 && panel.width <= 400, 'panel width ' + panel.width);
	}, { only: 'desktop' });

	T.test('theme rules do not leak', function () {
		T.eq(getComputedStyle(trigger()[0]).textTransform, 'none', 'trigger text-transform');
		T.ok(rect(trigger()).height >= 48, 'trigger height ' + rect(trigger()).height);
		openEditor();
		var close = root().find('.altegena-ed__close');
		T.ok(rect(close).height >= 44 && rect(close).width >= 44, 'close 44px');
		T.eq(getComputedStyle(close[0]).textTransform, 'none');
		T.eq(getComputedStyle(close[0]).letterSpacing, 'normal');
		if (window.innerWidth < 900) {
			T.ok(visible(root().find('.altegena-ed__pill')), 'pill visible');
		} else {
			T.ok(visible(root().find('#altegena-ed-title')), 'title visible');
		}
	});

	/* ---------------- Task 5: step screen ---------------- */

	function input() { return root().find('#altegena-ed-input'); }
	function type(value) { input().val(value).trigger('input'); }
	function fitAllView(pad) {
		return AltegenaZoom.fitAll(E.stageSize(), { w: 1345, h: 955 }, pad);
	}

	T.test('typing updates layer, hidden input and autosave', function () {
		openEditor();
		E.goTo(2);
		T.eq(root().find('.altegena-ed__label').text(), 'Salon adı');
		T.eq(root().find('.altegena-ed__label').attr('for'), 'altegena-ed-input');
		T.eq(input().val(), 'Kadıköy Evlendirme Dairesi');
		type('Saray Düğün Salonu');
		T.eq(layer('salon_adi').text(), 'Saray Düğün Salonu');
		T.eq(JSON.parse($('#altegena-custom-data').val()).salon_adi.text, 'Saray Düğün Salonu');
		T.eq(JSON.parse(localStorage.getItem('altegena_autosave_42')).salon_adi.text, 'Saray Düğün Salonu');
		T.eq(E.texts().salon_adi, 'Saray Düğün Salonu');
	});

	T.test('autosaved text is restored after reset', function () {
		openEditor();
		E.goTo(1);
		type('Saat 20.30');
		E.reset(window.ALTEGENA_FIXTURE);
		T.eq(layer('saat').text(), 'Saat 20.30');
		openEditor();
		E.goTo(1);
		T.eq(input().val(), 'Saat 20.30');
	});

	T.test('hidden input keeps all layers and shape', function () {
		var data = JSON.parse($('#altegena-custom-data').val());
		T.eq(Object.keys(data), ['tarih', 'saat', 'salon_adi', 'salon', 'mesaj', 'davetlisiniz', 'kiz_ailesi', 'erkek_ailesi']);
		Object.keys(data).forEach(function (k) {
			T.eq(Object.keys(data[k]), ['label', 'text', 'fontFamily'], k);
		});
		T.eq(data.davetlisiniz.text, 'Davetlisiniz');
		T.eq(data.mesaj.text.split('\n').length, 3);
	});

	T.test('next marks visited and moves', function () {
		openEditor();
		T.eq(root().find('.altegena-ed__next').text(), 'Sonraki: Saat');
		E.next();
		T.eq(E.state.index, 1);
		T.eq(E.state.visited, ['tarih']);
		T.eq(AltegenaSteps.loadProgress(localStorage, 42), ['tarih']);
		T.ok(rect(root().find('.altegena-ed__progress > i')).width > 0, 'progress bar grew');
		T.eq(root().find('.altegena-ed__next').text(), 'Sonraki: Salon adı');
		root().find('.altegena-ed__next').trigger('click');
		T.eq(E.state.index, 2);
		root().find('.altegena-ed__prev').trigger('click');
		T.eq(E.state.index, 1);
		T.eq(E.state.visited, ['tarih', 'saat', 'salon_adi']);
	});

	T.test('prev hidden on first step', function () {
		openEditor();
		T.ok(!visible(root().find('.altegena-ed__prev')), 'prev hidden on step 1');
		E.goTo(1);
		T.ok(visible(root().find('.altegena-ed__prev')), 'prev visible on step 2');
		T.eq(root().find('.altegena-ed__prev').attr('aria-label'), 'Önceki');
		T.ok(rect(root().find('.altegena-ed__prev')).width >= 44, 'prev 44px wide');
	});

	T.test('last text step says Kontrol et', function () {
		openEditor();
		E.goTo(6);
		T.eq(root().find('.altegena-ed__next').text(), 'Kontrol et');
		E.next();
		T.eq(E.state.index, 7);
	});

	T.test('tapping a layer jumps to its step', function () {
		openEditor();
		layer('kiz_ailesi').trigger('click');
		T.eq(E.state.index, 5);
		T.ok(layer('kiz_ailesi').hasClass('is-current'), 'current layer outlined');
		T.eq(root().find('.altegena-layer.is-current').length, 1);
		layer('davetlisiniz').trigger('click');
		T.eq(E.state.index, 5, 'fixed layer ignores taps');
	});

	T.test('open does not focus the field', function () {
		openEditor();
		T.ok(!$(document.activeElement).is('#altegena-ed-input'), 'keyboard stays closed');
	});

	T.test('focus follows to the next field when it had focus', function () {
		openEditor();
		input().trigger('focus');
		E.next();
		T.ok($(document.activeElement).is('#altegena-ed-input'), 'new field focused');
		T.eq(input().val(), 'Saat 19.00');
	});

	T.test('phone zooms to the layer', function () {
		openEditor();
		E.goTo(2);
		T.ok(E.view.scale > fitAllView(16).scale * 1.2, 'zoomed in: ' + E.view.scale);
		T.ok(inside(rect(layer('salon_adi')), rect(root().find('.altegena-ed__stage'))), 'layer inside stage');
		E.goTo(5);
		T.ok(inside(rect(layer('kiz_ailesi')), rect(root().find('.altegena-ed__stage'))), 'rotated layer inside stage');
	}, { only: 'mobile' });

	T.test('typing re-zooms to the grown layer', function () {
		openEditor();
		E.goTo(0);
		type('Cumartesi, yirmi beş ekim iki bin yirmi dört saat on dokuz');
		T.ok(inside(rect(layer('tarih')), rect(root().find('.altegena-ed__stage')), 2), 'long layer still framed');
	}, { only: 'mobile' });

	T.test('desktop does not zoom', function () {
		openEditor();
		E.goTo(2);
		T.eq(E.view, fitAllView(32));
		T.eq(root().find('.altegena-ed__counter').text(), 'Adım 3 / 7');
		T.ok(visible(root().find('.altegena-ed__counter')), 'counter visible');
	}, { only: 'desktop' });

	T.test('textarea grows with text', function () {
		openEditor();
		E.goTo(0);
		type('bir');
		var el = input()[0];
		var h1 = el.getBoundingClientRect().height;
		var lh = parseFloat(getComputedStyle(el).lineHeight);
		type('bir\niki\nüç');
		var h3 = el.getBoundingClientRect().height;
		T.ok(h3 - h1 >= 2 * lh - 1, 'grew by two lines: ' + h1 + ' → ' + h3 + ' (lh ' + lh + ')');
		T.ok(el.scrollHeight <= el.clientHeight + 1, 'no inner scroll');
		type('bir');
		T.ok(Math.abs(el.getBoundingClientRect().height - h1) < 1, 'shrinks back');
	});

	T.test('textarea grows without field-sizing (JS fallback)', function () {
		var css = $('<style>#card-designer .altegena-ed__input{field-sizing:fixed}</style>').appendTo('head');
		E.fieldSizing = false;
		try {
			openEditor();
			E.goTo(0);
			type('bir');
			var el = input()[0];
			var h1 = el.getBoundingClientRect().height;
			var lh = parseFloat(getComputedStyle(el).lineHeight);
			type('bir\niki\nüç');
			var h3 = el.getBoundingClientRect().height;
			T.ok(h3 - h1 >= 2 * lh - 1, 'grew: ' + h1 + ' → ' + h3);
			T.ok(el.scrollHeight <= el.clientHeight + 1, 'no inner scroll');
			E.goTo(1);
			T.ok(input()[0].getBoundingClientRect().height < h3 - lh, 'new step sized to its own text');
		} finally {
			css.remove();
			delete E.fieldSizing;
		}
	});

	T.test('long text caps textarea and keeps nav visible', function () {
		openEditor();
		E.goTo(4);
		var lines = [];
		for (var i = 0; i < 40; i++) { lines.push('satır ' + i); }
		type(lines.join('\n'));
		var el = input()[0];
		T.ok(el.getBoundingClientRect().height <= 0.34 * window.innerHeight, 'capped: ' + el.getBoundingClientRect().height);
		T.ok(el.scrollHeight > el.clientHeight, 'scrolls inside');
		T.ok(rect(root().find('.altegena-ed__next')).bottom <= window.innerHeight, 'next on screen');
		T.ok(isFinite(E.view.scale) && E.view.scale > 0, 'zoom finite');
	});

	T.test('input font is at least 16px', function () {
		openEditor();
		T.ok(parseFloat(getComputedStyle(input()[0]).fontSize) >= 16, 'font-size');
		T.ok(rect(root().find('.altegena-ed__next')).height >= 46, 'next 46px tall');
	});

	T.test('live region announces step', function () {
		openEditor();
		E.goTo(2);
		T.eq(root().find('.altegena-ed__live').text(), 'Adım 3 / 7, Salon adı');
		T.eq(root().find('.altegena-ed__live').attr('aria-live'), 'polite');
	});

	T.test('empty text keeps a finite zoom', function () {
		openEditor();
		E.goTo(3);
		type('');
		T.ok(isFinite(E.view.scale) && isFinite(E.view.tx) && isFinite(E.view.ty), 'finite view');
		T.eq(layer('salon').text(), '');
	});

	/* ---------------- Task 6: steps list ---------------- */

	var phone = window.innerWidth < 900;
	function list() { return root().find('.altegena-ed__list'); }
	function item(i) { return list().find('.altegena-ed__item[data-step="' + i + '"]'); }
	function showList() { if (phone) { E.openSheet(); } }

	T.test('list shows label above value with marks', function () {
		openEditor();
		E.next();
		E.next();
		showList();
		T.ok(visible(list()), 'list visible');
		T.eq(list().find('.altegena-ed__list-title').text(), 'Metinler');
		T.eq(list().find('.altegena-ed__item').length, 8, '7 texts + review');
		T.ok(item(0).find('.altegena-ed__mark').hasClass('is-done'), 'step 1 done');
		T.ok(item(1).find('.altegena-ed__mark').hasClass('is-done'), 'step 2 done');
		T.ok(item(2).find('.altegena-ed__mark').hasClass('is-current'), 'step 3 current');
		T.ok(!item(3).find('.altegena-ed__mark').is('.is-done, .is-current'), 'step 4 empty');
		var label = item(2).find('.altegena-ed__item-label');
		var value = item(2).find('.altegena-ed__item-value');
		T.eq(label.text(), 'Salon adı');
		T.eq(value.text(), 'Kadıköy Evlendirme Dairesi');
		T.ok(rect(value).top >= rect(label).bottom - 1, 'value below label');
		T.eq(item(4).find('.altegena-ed__item-value').text(), 'Hayatımızın en güzel gününde sizleri de aramızda görmekten mutluluk duyarız');
		T.ok(item(2).attr('aria-current') === 'step', 'aria-current on current item');
	});

	T.test('list value follows typing', function () {
		openEditor();
		E.goTo(1);
		type('Saat 21.00');
		showList();
		T.eq(item(1).find('.altegena-ed__item-value').text(), 'Saat 21.00');
	});

	T.test('list item jumps to step', function () {
		openEditor();
		showList();
		item(5).trigger('click');
		T.eq(E.state.index, 5);
		T.ok(!E.state.sheetOpen, 'sheet closed');
		T.eq(E.state.visited, ['tarih'], 'step left via the list counts as visited');
	});

	T.test('review item jumps to review', function () {
		openEditor();
		showList();
		var last = item(7);
		T.ok(last.text().indexOf('Son kontrol') !== -1 && last.text().indexOf('Kartın tamamı') !== -1, 'review item text');
		last.trigger('click');
		T.eq(E.state.index, 7);
	});

	T.test('sheet opens from pill and closes on back (real history)', realHistory(function () {
		openEditor();
		root().find('.altegena-ed__pill').trigger('click');
		T.ok(E.state.sheetOpen, 'sheetOpen');
		T.ok(visible(root().find('.altegena-ed__sheet')), 'sheet visible');
		T.ok(visible(root().find('.altegena-ed__scrim')), 'scrim visible');
		history.back();
		return waitFor(function () { return !E.state.sheetOpen; }).then(function () {
			T.ok(E.isOpen(), 'editor still open');
			T.ok(!visible(root().find('.altegena-ed__sheet')), 'sheet hidden');
		});
	}), { only: 'mobile' });

	T.test('escape closes sheet before editor', function () {
		openEditor();
		E.openSheet();
		key('Escape');
		T.ok(!E.state.sheetOpen, 'sheet closed');
		T.ok(E.isOpen(), 'editor open');
		T.ok($(document.activeElement).is('.altegena-ed__pill'), 'focus back on pill');
	}, { only: 'mobile' });

	T.test('scrim tap closes sheet', function () {
		openEditor();
		E.openSheet();
		root().find('.altegena-ed__scrim').trigger('click');
		T.ok(!E.state.sheetOpen, 'sheet closed');
		T.ok(E.isOpen(), 'editor open');
	}, { only: 'mobile' });

	T.test('tab stays inside the open sheet', function () {
		openEditor();
		E.openSheet();
		var f = E.focusables();
		T.ok(f.length >= 8, 'items focusable');
		T.ok(f.every(function (el) { return $(el).closest('.altegena-ed__sheet').length === 1; }), 'only sheet elements');
	}, { only: 'mobile' });

	T.test('closing with the sheet open unwinds history', function () {
		openEditor();
		E.openSheet();
		root().find('.altegena-ed__close').trigger('click');
		T.ok(!E.isOpen(), 'closed');
		return T.wait(10).then(function () {
			T.eq(fakeHistory.index, 0, 'history back on the product page entry');
			openEditor();
			fakeHistory.back();
			return waitFor(function () { return !E.isOpen(); });
		}).then(function () {
			T.ok(!E.isOpen(), 'one back closes the reopened editor');
		});
	}, { only: 'mobile' });

	T.test('desktop list always visible', function () {
		openEditor();
		T.ok(visible(list()), 'list visible without clicking');
		T.ok(list().closest('.altegena-ed__panel').length === 1, 'in the right column');
		T.ok(rect(list()).top >= rect(root().find('.altegena-ed__nav')).bottom - 1, 'under the step');
		T.eq(getComputedStyle(list()[0]).overflowY, 'auto');
		item(3).trigger('click');
		T.eq(E.state.index, 3);
	}, { only: 'desktop' });

	T.test('back onto an entry of an earlier opening closes the editor', function () {
		fakeHistory.pushState({ altegenaEditor: -1 }, ''); // left behind by an earlier opening
		openEditor();
		fakeHistory.back();
		return waitFor(function () { return !E.isOpen(); });
	});
})(jQuery);
