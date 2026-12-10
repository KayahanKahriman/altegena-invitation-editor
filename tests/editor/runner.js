/**
 * Zero-dependency test runner for headless Chrome (--dump-dom).
 * Results are written to <pre id="altegena-test-results">, read by run.sh.
 */
(function () {
	'use strict';

	var tests = [];
	var hooks = [];

	function fmt(v) {
		try {
			return JSON.stringify(v);
		} catch (e) {
			return String(v);
		}
	}

	var T = {
		beforeEach: function (fn) {
			hooks.push(fn);
		},
		test: function (name, fn, opts) {
			tests.push({ name: name, fn: fn, opts: opts || {} });
		},
		eq: function (actual, expected, msg) {
			if (fmt(actual) !== fmt(expected)) {
				throw new Error((msg ? msg + ': ' : '') + 'expected ' + fmt(expected) + ', got ' + fmt(actual));
			}
		},
		ok: function (value, msg) {
			if (!value) {
				throw new Error(msg || 'expected truthy, got ' + fmt(value));
			}
		},
		/** Resolves after ms (virtual time advances in headless runs). */
		wait: function (ms) {
			return new Promise(function (r) { setTimeout(r, ms || 0); });
		},
		run: function () {
			var lines = [];
			var pass = 0;
			var fail = 0;
			var mobile = window.innerWidth < 900;

			function finish() {
				lines.push('DONE pass=' + pass + ' fail=' + fail);
				var pre = document.createElement('pre');
				pre.id = 'altegena-test-results';
				pre.textContent = lines.join('\n');
				document.body.appendChild(pre);
				if (window.console) {
					console.log(pre.textContent);
				}
			}

			function runOne(i) {
				if (i >= tests.length) {
					finish();
					return;
				}
				var t = tests[i];
				if ((t.opts.only === 'mobile' && !mobile) || (t.opts.only === 'desktop' && mobile)) {
					lines.push('SKIP ' + t.name);
					runOne(i + 1);
					return;
				}
				var p = Promise.resolve();
				hooks.forEach(function (h) {
					p = p.then(function () { return h(); });
				});
				p.then(function () { return t.fn(); })
					.then(function () {
						pass++;
						lines.push('PASS ' + t.name);
					}, function (err) {
						fail++;
						lines.push('FAIL ' + t.name + ': ' + (err && err.message ? err.message : String(err)));
					})
					.then(function () { runOne(i + 1); });
			}

			runOne(0);
		}
	};

	window.T = T;
})();
