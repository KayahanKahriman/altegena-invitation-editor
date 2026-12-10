/**
 * Altegena editor — step logic (pure, no DOM, no jQuery).
 *
 * Steps are the template's editable text layers in template order. Storage is
 * passed in (localStorage in the editor, a stub in tests); every storage call
 * swallows errors so private mode or a full quota never breaks the editor.
 */
(function () {
	'use strict';

	var AUTOSAVE = 'altegena_autosave_';
	var PROGRESS = 'altegena_progress_';

	function read(storage, key) {
		try {
			var raw = storage.getItem(key);
			return raw === null || raw === undefined ? null : JSON.parse(raw);
		} catch (e) {
			return null;
		}
	}

	function write(storage, key, value) {
		try {
			storage.setItem(key, JSON.stringify(value));
		} catch (e) {
			// Ignore: progress simply isn't remembered.
		}
	}

	function remove(storage, key) {
		try {
			storage.removeItem(key);
		} catch (e) {
			// Ignore.
		}
	}

	var AltegenaSteps = {
		/** Template default text with literal "\n" sequences as real newlines (as rendered). */
		templateText: function (layer) {
			return String(layer.default_text || '').replace(/\\n/g, '\n');
		},

		buildSteps: function (layers) {
			return (layers || []).filter(function (l) {
				return l && l.type === 'text' && !l.hidden_on_frontend;
			}).map(function (l) {
				return { id: String(l.id), label: String(l.label || ''), defaultText: AltegenaSteps.templateText(l) };
			});
		},

		nextLabel: function (step) {
			if (!step) {
				return 'Kontrol et';
			}
			return step.label ? 'Sonraki: ' + step.label : 'Sonraki';
		},

		untouched: function (steps, texts) {
			return steps.filter(function (s) {
				return texts[s.id] === s.defaultText;
			});
		},

		startIndex: function (steps, visitedIds) {
			var visited = visitedIds || [];
			for (var i = 0; i < steps.length; i++) {
				if (visited.indexOf(steps[i].id) === -1) {
					return i;
				}
			}
			return steps.length;
		},

		loadProgress: function (storage, productId) {
			var data = read(storage, PROGRESS + productId);
			if (!data || !Array.isArray(data.visited)) {
				return [];
			}
			return data.visited.filter(function (id) { return typeof id === 'string'; });
		},

		saveProgress: function (storage, productId, ids) {
			write(storage, PROGRESS + productId, { visited: ids });
		},

		clearProgress: function (storage, productId) {
			remove(storage, PROGRESS + productId);
		},

		loadAutosave: function (storage, productId, legacyKeys) {
			var data = read(storage, AUTOSAVE + productId);
			if (data && typeof data === 'object') {
				return data;
			}
			var keys = legacyKeys || [];
			for (var i = 0; i < keys.length; i++) {
				var legacy = read(storage, AUTOSAVE + keys[i]);
				if (legacy && typeof legacy === 'object') {
					write(storage, AUTOSAVE + productId, legacy);
					remove(storage, AUTOSAVE + keys[i]);
					return legacy;
				}
			}
			return null;
		},

		saveAutosave: function (storage, productId, data) {
			write(storage, AUTOSAVE + productId, data);
		}
	};

	window.AltegenaSteps = AltegenaSteps;
})();
