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

	T.beforeEach(function () {
		var wasOpen = E.isOpen();
		if (wasOpen) { E.close(); }
		try { localStorage.clear(); } catch (e) { /* ignore */ }
		$('.variation_id').val('');
		E.reset(window.ALTEGENA_FIXTURE);
		// Let a pending history.back() from close() settle before the next pushState.
		return wasOpen ? T.wait(80) : undefined;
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
		var stage = rect(root().find('.altegena-ed__stage'));
		var canvas = rect(root().find('.altegena-canvas'));
		T.ok(canvas.width > 50, 'canvas has size');
		T.ok(inside(canvas, stage), 'canvas ' + JSON.stringify(canvas) + ' inside stage ' + JSON.stringify(stage));
	});

	T.test('escape and back close editor', function () {
		openEditor();
		key('Escape');
		T.ok(!E.isOpen(), 'closed by Escape');
		T.ok(root()[0].hidden, 'root hidden');
		T.ok(document.activeElement === trigger()[0], 'focus back on trigger');
		return T.wait(80).then(function () {
			trigger().trigger('click');
			T.ok(E.isOpen(), 'reopened');
			history.back();
			return waitFor(function () { return !E.isOpen(); });
		}).then(function () {
			T.ok(document.activeElement === trigger()[0], 'focus back on trigger after back');
		});
	});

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
})(jQuery);
