// Drives headless Chrome over the DevTools protocol with true device emulation
// (plain --window-size cannot go below 500 CSS px). No packages: Node >= 22
// (built-in WebSocket and fetch).
//
//   node tests/editor/cdp.mjs results <url> <w> <h>        → prints the test results <pre>
//   node tests/editor/cdp.mjs shot <url> <w> <h> <out.png> → writes a screenshot
//
// Width < 900 is emulated as a phone (touch, devicePixelRatio 2).

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [mode, url, w, h, out] = process.argv.slice(2);
const width = parseInt(w, 10);
const height = parseInt(h, 10);
const phone = width < 900;
const chromePath = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const profile = mkdtempSync(join(tmpdir(), 'altegena-cdp-'));
const port = 9300 + Math.floor(Math.random() * 500);

const chrome = spawn(chromePath, [
	'--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
	'--hide-scrollbars', `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`,
	'--allow-file-access-from-files', 'about:blank'
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws;
let seq = 0;
const pending = new Map();

function send(method, params = {}) {
	const id = ++seq;
	ws.send(JSON.stringify({ id, method, params }));
	return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

async function connect() {
	for (let i = 0; i < 100; i++) {
		try {
			const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
			const page = list.find((t) => t.type === 'page');
			if (page) {
				return page.webSocketDebuggerUrl;
			}
		} catch (e) { /* not up yet */ }
		await sleep(100);
	}
	throw new Error('Chrome did not start');
}

async function evaluate(expr) {
	const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
	return r.result ? r.result.value : undefined;
}

async function main() {
	ws = new WebSocket(await connect());
	await new Promise((r) => ws.addEventListener('open', r, { once: true }));
	ws.addEventListener('message', (ev) => {
		const msg = JSON.parse(ev.data);
		if (msg.id && pending.has(msg.id)) {
			const p = pending.get(msg.id);
			pending.delete(msg.id);
			msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result);
		}
	});

	await send('Page.enable');
	await send('Runtime.enable');
	await send('Emulation.setDeviceMetricsOverride', {
		width, height, deviceScaleFactor: phone ? 2 : 1, mobile: phone
	});
	if (phone) {
		await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
	}
	await send('Page.navigate', { url });

	if (mode === 'results') {
		let text = null;
		for (let i = 0; i < 600 && !text; i++) {
			await sleep(100);
			text = await evaluate("(document.getElementById('altegena-test-results') || {}).textContent || null");
		}
		process.stdout.write((text || 'NO RESULTS (page crashed or timed out)') + '\n');
	} else {
		// Let fonts and layout settle.
		for (let i = 0; i < 50; i++) {
			await sleep(100);
			if (await evaluate("document.readyState === 'complete' && document.fonts.status === 'loaded'")) {
				break;
			}
		}
		await sleep(600);
		const shot = await send('Page.captureScreenshot', { format: 'png' });
		writeFileSync(out, Buffer.from(shot.data, 'base64'));
	}
}

main().catch((e) => {
	process.stdout.write('NO RESULTS (' + e.message + ')\n');
	process.exitCode = 1;
}).finally(() => {
	try { ws && ws.close(); } catch (e) { /* ignore */ }
	chrome.kill();
	setTimeout(() => {
		try { rmSync(profile, { recursive: true, force: true }); } catch (e) { /* ignore */ }
		process.exit();
	}, 300);
});
