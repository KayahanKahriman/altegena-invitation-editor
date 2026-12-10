/* Unit specs for editor-steps.js and editor-zoom.js (pure logic, no DOM). */
(function () {
	'use strict';

	function memoryStorage(initial) {
		var data = Object.assign({}, initial || {});
		return {
			data: data,
			getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
			setItem: function (k, v) { data[k] = String(v); },
			removeItem: function (k) { delete data[k]; }
		};
	}

	function steps() {
		return AltegenaSteps.buildSteps(ALTEGENA_FIXTURE.layers);
	}

	function defaults() {
		var t = {};
		steps().forEach(function (s) { t[s.id] = s.defaultText; });
		return t;
	}

	T.test('buildSteps skips hidden and keeps order', function () {
		var s = steps();
		T.eq(s.map(function (x) { return x.id; }), ['tarih', 'saat', 'salon_adi', 'salon', 'mesaj', 'kiz_ailesi', 'erkek_ailesi']);
		T.ok(s[4].defaultText.split('\n').length === 3, 'mesaj has real newlines');
		T.eq(s[2].label, 'Salon adı');
	});

	T.test('empty label next text', function () {
		T.eq(AltegenaSteps.nextLabel({ id: 'x', label: '', defaultText: '' }), 'Sonraki');
		T.eq(AltegenaSteps.nextLabel({ id: 'x', label: 'Salon', defaultText: '' }), 'Sonraki: Salon');
		T.eq(AltegenaSteps.nextLabel(null), 'Kontrol et');
	});

	T.test('untouched compares with default text', function () {
		var texts = defaults();
		Object.keys(texts).forEach(function (k) { texts[k] = texts[k] + ' x'; });
		texts.kiz_ailesi = 'Ayşe & Mehmet Yılmaz';
		texts.mesaj = 'Hayatımızın en güzel gününde\nsizleri de aramızda\ngörmekten mutluluk duyarız';
		T.eq(AltegenaSteps.untouched(steps(), texts).map(function (s) { return s.id; }), ['mesaj', 'kiz_ailesi']);
	});

	T.test('startIndex', function () {
		var s = steps();
		T.eq(AltegenaSteps.startIndex(s, []), 0);
		T.eq(AltegenaSteps.startIndex(s, ['tarih', 'saat']), 2);
		T.eq(AltegenaSteps.startIndex(s, ['saat']), 0);
		T.eq(AltegenaSteps.startIndex(s, s.map(function (x) { return x.id; })), 7);
		T.eq(AltegenaSteps.startIndex([], []), 0);
	});

	T.test('progress round trip and clear', function () {
		var st = memoryStorage();
		T.eq(AltegenaSteps.loadProgress(st, 42), []);
		AltegenaSteps.saveProgress(st, 42, ['tarih', 'saat']);
		T.eq(JSON.parse(st.data.altegena_progress_42), { visited: ['tarih', 'saat'] });
		T.eq(AltegenaSteps.loadProgress(st, 42), ['tarih', 'saat']);
		AltegenaSteps.clearProgress(st, 42);
		T.eq(st.getItem('altegena_progress_42'), null);
		st.setItem('altegena_progress_42', '{bad json');
		T.eq(AltegenaSteps.loadProgress(st, 42), []);
	});

	T.test('legacy autosave migrates', function () {
		var saved = { tarih: { label: 'Tarih', text: '1 Mayıs', fontFamily: 'Vollkorn SC' } };
		var st = memoryStorage({ 'altegena_autosave_/urun/x': JSON.stringify(saved) });
		T.eq(AltegenaSteps.loadAutosave(st, 42, ['/urun/x']), saved);
		T.eq(JSON.parse(st.getItem('altegena_autosave_42')), saved);
		T.eq(st.getItem('altegena_autosave_/urun/x'), null);
		// The new key wins over a legacy one.
		st.setItem('altegena_autosave_/urun/x', JSON.stringify({ old: 1 }));
		T.eq(AltegenaSteps.loadAutosave(st, 42, ['/urun/x']), saved);
		AltegenaSteps.saveAutosave(st, 7, saved);
		T.eq(JSON.parse(st.getItem('altegena_autosave_7')), saved);
		T.eq(AltegenaSteps.loadAutosave(memoryStorage(), 42, ['/urun/x']), null);
	});

	T.test('unknown autosave ids ignored', function () {
		var texts = defaults();
		texts.eski = 'artık olmayan katman';
		T.eq(AltegenaSteps.untouched(steps(), texts).length, 7);
	});

	T.test('storage errors are swallowed', function () {
		var bad = {
			getItem: function () { throw new Error('x'); },
			setItem: function () { throw new Error('x'); },
			removeItem: function () { throw new Error('x'); }
		};
		T.eq(AltegenaSteps.loadProgress(bad, 1), []);
		AltegenaSteps.saveProgress(bad, 1, ['a']);
		AltegenaSteps.clearProgress(bad, 1);
		T.eq(AltegenaSteps.loadAutosave(bad, 1, ['/p']), null);
		AltegenaSteps.saveAutosave(bad, 1, {});
		T.eq(AltegenaSteps.loadProgress(null, 1), []);
	});

	/* ---- editor-zoom.js ---- */
	var stage = { w: 292, h: 150 };
	var canvas = { w: 1345, h: 955 };
	var near = function (a, b) { return Math.abs(a - b) < 1e-6; };

	T.test('small centred box uses minimum region', function () {
		var v = AltegenaZoom.fitBox(stage, canvas, { x: 600, y: 300, w: 100, h: 40 });
		T.ok(near(v.scale, 292 / (0.4 * 1345)), 'scale ' + v.scale);
		// Region is centred on the box.
		var cx = (-v.tx + stage.w / 2) / v.scale;
		T.ok(Math.abs(cx - 650) < 1e-6, 'centre x ' + cx);
	});

	T.test('region keeps stage aspect', function () {
		var v = AltegenaZoom.fitBox(stage, canvas, { x: 200, y: 300, w: 900, h: 60 });
		var rw = stage.w / v.scale;
		var rh = stage.h / v.scale;
		T.ok(near(rw / rh, 292 / 150), 'aspect ' + rw / rh);
		T.ok(near(rw, 900 + 2 * 0.08 * 1345), 'padded width ' + rw);
	});

	T.test('box at left edge clamps to canvas', function () {
		var v = AltegenaZoom.fitBox(stage, canvas, { x: 0, y: 300, w: 100, h: 40 });
		T.ok(near(v.tx, 0), 'tx ' + v.tx);
	});

	T.test('box at bottom-right clamps', function () {
		var v = AltegenaZoom.fitBox(stage, canvas, { x: 1300, y: 930, w: 45, h: 25 });
		T.ok(-v.tx / v.scale + stage.w / v.scale <= canvas.w + 1e-6, 'right edge');
		T.ok(-v.ty / v.scale + stage.h / v.scale <= canvas.h + 1e-6, 'bottom edge');
		T.ok(v.tx <= 0 && v.ty <= 0, 'no gap at top-left');
	});

	T.test('huge box falls back to fitAll', function () {
		var v = AltegenaZoom.fitBox(stage, canvas, { x: 0, y: 0, w: 1345, h: 955 });
		T.eq(v, AltegenaZoom.fitAll(stage, canvas, 0));
	});

	T.test('tall box wider than canvas is centred horizontally', function () {
		var v = AltegenaZoom.fitBox(stage, canvas, { x: 600, y: 100, w: 40, h: 700 });
		var rw = stage.w / v.scale;
		T.ok(rw > canvas.w, 'region wider than canvas');
		T.ok(near(-v.tx / v.scale, (canvas.w - rw) / 2), 'centred');
		T.ok(-v.ty / v.scale >= -1e-6, 'top inside');
	});

	T.test('zero-size box uses minimum region', function () {
		var v = AltegenaZoom.fitBox(stage, canvas, { x: 700, y: 500, w: 0, h: 0 });
		T.ok(isFinite(v.scale) && isFinite(v.tx) && isFinite(v.ty), 'finite');
		T.ok(near(v.scale, 292 / (0.4 * 1345)), 'scale ' + v.scale);
	});

	T.test('fitAll centres', function () {
		var st = { w: 1000, h: 600 };
		var v = AltegenaZoom.fitAll(st, canvas, 20);
		var s = Math.min(960 / 1345, 560 / 955);
		T.ok(near(v.scale, s), 'scale');
		T.ok(near(v.tx, (1000 - 1345 * s) / 2), 'tx');
		T.ok(near(v.ty, (600 - 955 * s) / 2), 'ty');
	});
})();
