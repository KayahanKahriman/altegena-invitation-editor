/**
 * Altegena editor — zoom maths (pure).
 *
 * A view is {scale, tx, ty}: the canvas (config px) is drawn with
 * `transform: translate(tx px, ty px) scale(scale)` and `transform-origin: 0 0`
 * inside a stage of {w, h} CSS px.
 */
(function () {
	'use strict';

	var PAD_RATIO = 0.08;      // padding around the layer, × canvas width
	var MIN_REGION_RATIO = 0.4; // smallest visible region width, × canvas width

	function size(v) {
		v = Number(v);
		return isFinite(v) && v > 0 ? v : 0;
	}

	function place(start, length, limit) {
		if (length > limit) {
			return (limit - length) / 2; // wider than the canvas: centre it
		}
		return Math.min(Math.max(start, 0), limit - length);
	}

	var AltegenaZoom = {
		fitAll: function (stage, canvas, pad) {
			var p = size(pad);
			var scale = Math.min((stage.w - 2 * p) / canvas.w, (stage.h - 2 * p) / canvas.h);
			if (!isFinite(scale) || scale <= 0) {
				scale = Math.min(stage.w / canvas.w, stage.h / canvas.h) || 1;
			}
			return {
				scale: scale,
				tx: (stage.w - canvas.w * scale) / 2,
				ty: (stage.h - canvas.h * scale) / 2
			};
		},

		fitBox: function (stage, canvas, box) {
			var pad = PAD_RATIO * canvas.w;
			var bw = size(box.w);
			var bh = size(box.h);
			var cx = (Number(box.x) || 0) + bw / 2;
			var cy = (Number(box.y) || 0) + bh / 2;
			var w = Math.max(bw + 2 * pad, MIN_REGION_RATIO * canvas.w);
			var h = bh + 2 * pad;
			var aspect = stage.w / stage.h;

			if (w / h < aspect) {
				w = h * aspect;
			} else {
				h = w / aspect;
			}

			if (w > canvas.w && h > canvas.h) {
				return AltegenaZoom.fitAll(stage, canvas, 0);
			}

			var x = place(cx - w / 2, w, canvas.w);
			var y = place(cy - h / 2, h, canvas.h);
			var scale = stage.w / w;
			return { scale: scale, tx: -x * scale, ty: -y * scale };
		}
	};

	window.AltegenaZoom = AltegenaZoom;
})();
