// Bloop suite (song names, the six shows, the colour sets and Doors mode).   node tests/bloop/serve.mjs 8765   then   node tests/bloop/run.js http://127.0.0.1:8765
// Covers the bloop-now function (as the Shortcut and the page use it) and the page showing what the Shortcut posts.
// CHROME=/path/to/chrome picks the browser; otherwise Playwright's own Chromium is used.
const { chromium } = require('playwright');
const base = (process.argv[2] || 'http://127.0.0.1:8765').replace(/\/+$/, '');
const FN = base + '/.netlify/functions/bloop-now';
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'];
let fail = 0;
const ok = (name, cond, extra = '') => { if (!cond) fail++; console.log(cond ? 'PASS' : 'FAIL', name, extra); };
const call = async (method, room, body) => {
  const r = await fetch(`${FN}?room=${room}`, { method, headers: body === undefined ? {} : { 'content-type': 'application/json' }, body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)) });
  return { status: r.status, json: await r.json().catch(() => null) };
};
const post = (room, body) => call('POST', room, body);

(async () => {
  // ---- the function on its own
  const R = 'TestRoomAAAAAAAAAAAA' + Math.random().toString(36).slice(2, 8);
  let r = await call('GET', 'short');                    ok('bad room refused', r.status === 400 && r.json.error === 'room');
  r = await call('GET', R);                               ok('empty room answers null', r.status === 200 && r.json.ok && r.json.song === null);
  r = await post(R, '[1,2]');                             ok('non-object JSON refused', r.status === 400 && r.json.error === 'json');
  r = await post(R, { artist: 'x' });                     ok('missing title refused', r.status === 400 && r.json.error === 'title');
  r = await post(R, { title: 'x'.repeat(3000) });         ok('oversize body refused', r.status === 413);
  r = await call('DELETE', R);                            ok('other methods refused', r.status === 405);
  r = await post(R, { title: '  One\nSong  ', artist: 'A'.repeat(500) });
  ok('post stored, cleaned and trimmed', r.status === 200 && r.json.song.title === 'One Song' && r.json.song.artist.length === 200);
  r = await call('GET', R);                               ok('get returns it with server time', r.json.song.title === 'One Song' && r.json.now >= r.json.song.at);
  r = await call('GET', R + 'x');                         ok('rooms are separate', r.json.song === null);
  // the phone builds the Shortcut, so accept the shapes it might send
  const raw = async (method, qs, body, type) => { const q = await fetch(`${FN}?room=${R}${qs}`, { method, headers: type ? { 'content-type': type } : {}, body }); await q.json(); return (await call('GET', R)).json.song; };
  let g = await raw('POST', '', JSON.stringify({ Title: 'Caps Keys', Artist: 'Someone' }), 'application/json');   ok('capitalised keys', g.title === 'Caps Keys' && g.artist === 'Someone');
  g = await raw('POST', '', JSON.stringify({ song: 'One Piece by The Band' }), 'application/json');               ok('"Song by Artist" split', g.title === 'One Piece' && g.artist === 'The Band');
  g = await raw('POST', '', 'title=Form+Song&artist=Form+Artist', 'application/x-www-form-urlencoded');           ok('form body', g.title === 'Form Song' && g.artist === 'Form Artist');
  g = await raw('POST', '', 'Plain Text by Somebody', 'text/plain');                                              ok('plain text body', g.title === 'Plain Text' && g.artist === 'Somebody');
  g = await raw('POST', '&title=In%20Link&artist=Linker', undefined);                                             ok('POST with values in the link', g.title === 'In Link' && g.artist === 'Linker');
  g = await raw('GET', '&title=Get%20Song&artist=Getter', undefined);                                             ok('GET with values in the link', g.title === 'Get Song' && g.artist === 'Getter');
  r = await call('GET', R);                                                                                       ok('plain GET still only reads', r.json.song.title === 'Get Song' && typeof r.json.now === 'number');

  // ---- the page
  const errors = [];
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: [...GL, '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const page = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => errors.push(String(e)));
  let gets = 0; page.on('request', q => { if (q.url().includes('bloop-now') && q.method() === 'GET') gets++; });
  await page.goto(base + '/bloop/'); await page.waitForTimeout(600);
  ok('graphics start', await page.evaluate(() => window.__bloop.glOK));
  const room = await page.evaluate(() => window.__bloop.room);
  ok('room code made', /^[A-Za-z0-9]{16,40}$/.test(room), room.length + ' chars');
  await page.waitForTimeout(9000);
  ok('idle page does not poll', gets === 0, gets + ' requests');

  await page.click('#what');
  ok('setup panel opens', await page.isVisible('#pair'));
  ok('pasted text carries this page and room', (await page.inputValue('#pair-url')).includes(` ${FN}?room=${room} `) && (await page.inputValue('#pair-url')).startsWith('Recognize the music'));
  ok('no sideways overflow at 390px', await page.evaluate(() => { const s = document.getElementById('sheet'); return s.scrollWidth <= s.clientWidth; }));
  await page.screenshot({ path: 'tests/bloop/shot-setup.png' });
  await page.click('#what');
  ok('setup panel closes', !(await page.isVisible('#pair')));

  await page.click('#mic'); await page.waitForFunction(() => window.__bloop.mic);
  await post(room, { title: 'Test Song <b>x</b>', artist: 'Test Artist' });       // what the Shortcut sends
  const t0 = Date.now();
  await page.waitForFunction(() => document.getElementById('toast').classList.contains('on'), null, { timeout: 15000 });
  ok('song appears within one poll', Date.now() - t0 < 10000, ((Date.now() - t0) / 1000).toFixed(1) + ' s');
  ok('title shown as text, not HTML', (await page.textContent('#song .s-title')) === 'Test Song <b>x</b>' && (await page.locator('#song b, #toast b').count()) === 0);
  ok('artist shown', (await page.textContent('#song .s-sub')) === 'Test Artist');
  ok('TV banner carries title and artist', (await page.textContent('#toast-title')).startsWith('Test Song') && (await page.textContent('#toast-sub')) === 'Test Artist');
  ok('header shows the song', (await page.textContent('#now')).includes('Test Song'));
  ok('mic still following the room', await page.evaluate(() => window.__bloop.mic));
  await page.screenshot({ path: 'tests/bloop/shot-song.png' });

  await post(room, { title: 'Second Song', artist: '' });
  await page.waitForFunction(() => document.querySelector('#song .s-title').textContent === 'Second Song', null, { timeout: 15000 });
  ok('next song replaces it, blank artist handled', (await page.locator('#song .s-sub').count()) === 0);
  await post(room.split('').reverse().join(''), { title: 'Someone Else', artist: 'x' });
  await page.waitForTimeout(9000);
  ok('another room does not leak in', (await page.textContent('#song .s-title')) === 'Second Song');

  await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(300);
  await post(room, { title: 'Sideways Song', artist: 'Landscape' });
  await page.waitForFunction(() => document.querySelector('#song .s-title').textContent === 'Sideways Song', null, { timeout: 15000 });
  await page.screenshot({ path: 'tests/bloop/shot-landscape.png' });
  ok('landscape shows it', true);

  // reload: same room, recent song comes back; a copy of the page with no function behind it says so
  await page.reload(); await page.waitForTimeout(500);
  ok('room survives a reload', (await page.evaluate(() => window.__bloop.room)) === room);
  const p2 = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p2.route('**/bloop-now**', q => q.fulfill({ status: 404, contentType: 'text/html', body: '<h1>404</h1>' }));
  await p2.goto(base + '/bloop/'); await p2.click('#what'); await p2.waitForTimeout(800);
  ok('page without the function explains itself', (await p2.textContent('#pair-note')).includes('only work on the boblemieux.ai copy'));
  // ---- six shows, each with its own shader ('graphics start' above fails if any one does not compile), and eight colour sets
  const p3 = await b.newPage({ viewport: { width: 844, height: 390 } });
  p3.on('pageerror', e => errors.push(String(e)));
  await p3.goto(base + '/bloop/'); await p3.waitForTimeout(500);
  ok('opens on the lava lamp', (await p3.evaluate(() => window.__bloop.style)) === 'lava' && (await p3.getAttribute('[data-look="lava"]', 'aria-pressed')) === 'true');
  const lit = sel => p3.evaluate(s => Array.from(document.querySelectorAll(s)).filter(x => x.getAttribute('aria-pressed') === 'true').map(x => x.getAttribute('data-look') || x.getAttribute('data-pal')).join(), sel);
  for (const st of ['oil', 'amoeba', 'acid', 'wave', 'fire', 'lava']) {
    await p3.click(`[data-look="${st}"]`); await p3.waitForTimeout(400);
    ok(`${st} show switches on and is the only chip lit`, (await p3.evaluate(() => window.__bloop.style)) === st && (await lit('[data-look]')) === st);
    await p3.evaluate(() => document.body.classList.add('hidden-ui')); await p3.waitForTimeout(300);
    await p3.screenshot({ path: `tests/bloop/shot-style-${st}.png` });
    await p3.evaluate(() => document.body.classList.remove('hidden-ui'));
  }
  ok('eight colour sets offered', (await p3.locator('[data-pal]').count()) === 8);
  const seen = new Set();
  for (const pl of ['sunset', 'black', 'flower', 'shag', 'lagoon', 'cherry', 'mono', 'rainbow']) {
    await p3.click(`#pal-${pl}`);
    ok(`${pl} colours switch on without changing the show`, (await p3.evaluate(() => window.__bloop.pal)) === pl && (await lit('[data-pal]')) === pl && (await p3.evaluate(() => window.__bloop.style)) === 'lava');
    seen.add((await p3.evaluate(() => window.__bloop.colors)).join('|'));
  }
  ok('every colour set is different', seen.size === 8);
  // the Color slider: far left and far right must not look alike, and neither may the stops in between
  await p3.click('#pal-sunset');
  const at = async v => { await p3.evaluate(x => { const k = document.getElementById('k-hue'); k.value = x; k.dispatchEvent(new Event('input')); }, v); return p3.evaluate(() => window.__bloop.colors[0].match(/\d+/g).map(Number)); };
  const far = (x, y) => Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) + Math.abs(x[2] - y[2]);
  const stops = []; for (const v of [0, 0.2125, 0.425, 0.6375, 0.85]) stops.push(await at(v));
  let nearest = 999; for (let i = 0; i < stops.length; i++) for (let j = i + 1; j < stops.length; j++) nearest = Math.min(nearest, far(stops[i], stops[j]));
  ok('Color slider ends differ', far(stops[0], stops[4]) > 150, 'left ' + stops[0] + ' right ' + stops[4]);
  ok('no two Color slider stops look alike', nearest > 100, 'closest pair differs by ' + nearest);
  await p3.click('[data-look="oil"]'); await p3.click('#pal-cherry'); await p3.reload(); await p3.waitForTimeout(500);
  ok('show and colours survive a reload', (await p3.evaluate(() => window.__bloop.style + '/' + window.__bloop.pal)) === 'oil/cherry' && (await lit('[data-pal]')) === 'cherry');
  await p3.click('#surprise'); await p3.waitForTimeout(300);
  ok('surprise picks a real show and colour set', ['lava', 'oil', 'amoeba', 'acid', 'wave', 'fire'].includes(await p3.evaluate(() => window.__bloop.style)) && (await lit('[data-pal]')).length > 0);
  await p3.evaluate(() => localStorage.setItem('bloop.look', JSON.stringify({ style: 'opart', hue: 0.97, spread: 0.5, speed: 0.3, bloop: 0.5, count: 6, kick: 0.5, swirl: 0.5, glow: 0.5 })));
  await p3.reload(); await p3.waitForTimeout(500);
  ok('a look saved under an old version still loads', (await p3.evaluate(() => window.__bloop.glOK && (window.__bloop.style + '/' + window.__bloop.pal))) === 'lava/sunset');
  // Sound wave draws what is playing; Fireworks launches shells without being asked
  await p3.click('[data-look="wave"]'); await p3.waitForTimeout(500);
  ok('sound wave idles when there is nothing to hear', (await p3.evaluate(() => window.__bloop.waveLive)) === false);
  // a steady tone as the "song": the headless fake microphone only beeps now and then, which made this check a coin toss
  const sr = 22050, secs = 6, wavBuf = Buffer.alloc(44 + sr * secs * 2);
  wavBuf.write('RIFF', 0); wavBuf.writeUInt32LE(36 + sr * secs * 2, 4); wavBuf.write('WAVEfmt ', 8); wavBuf.writeUInt32LE(16, 16); wavBuf.writeUInt16LE(1, 20); wavBuf.writeUInt16LE(1, 22);
  wavBuf.writeUInt32LE(sr, 24); wavBuf.writeUInt32LE(sr * 2, 28); wavBuf.writeUInt16LE(2, 32); wavBuf.writeUInt16LE(16, 34); wavBuf.write('data', 36); wavBuf.writeUInt32LE(sr * secs * 2, 40);
  for (let i = 0; i < sr * secs; i++) wavBuf.writeInt16LE(Math.round(20000 * Math.sin(2 * Math.PI * 220 * i / sr)), 44 + i * 2);
  await p3.setInputFiles('#files', { name: 'Test Tone.wav', mimeType: 'audio/wav', buffer: wavBuf });
  await p3.waitForFunction(() => window.__bloop.waveLive === true, null, { timeout: 8000 }).catch(() => {});
  ok('sound wave follows the song', (await p3.evaluate(() => window.__bloop.waveLive)) === true, await p3.textContent('#now'));
  await p3.click('#play');
  await p3.click('[data-look="fire"]');
  await p3.waitForFunction(() => window.__bloop.shells > 0, null, { timeout: 8000 }).catch(() => {});
  ok('fireworks launch', (await p3.evaluate(() => window.__bloop.shells)) > 0);
  await p3.waitForTimeout(4000);
  ok('fireworks stay within the Blobs limit', (await p3.evaluate(() => window.__bloop.shells)) <= 7);
  // ---- Doors mode: nineteen layers that stack, with the same controls (Your pictures moves real artwork live)
  await p3.click('#play'); await p3.click('[data-look="lava"]');
  ok('Doors is off to begin with and its layers are hidden', (await p3.evaluate(() => window.__bloop.doors)) === false && !(await p3.isVisible('#doors-panel')));
  await p3.click('#doors'); await p3.waitForTimeout(800);
  ok('Doors opens on a starter mix', (await p3.evaluate(() => window.__bloop.doors && window.__bloop.layers)) === 'picture,ripples' && (await p3.isVisible('#doors-panel')));
  ok('nineteen layers offered', (await p3.locator('[data-layer]').count()) === 19);
  ok('the six shows step aside but colours and sliders stay', !(await p3.isVisible('[data-look="lava"]')) && (await p3.isVisible('#pal-sunset')) && (await p3.isVisible('#k-bloop')) && (await p3.isVisible('#k-hue')));
  // Your pictures: eleven pictures served beside the page, moved live; one can be picked, or all taken in turn
  ok('ten picture buttons (all in turn + nine pictures)', (await p3.locator('[data-pic]').count()) === 10 && (await p3.getAttribute('#pic-auto', 'aria-pressed')) === 'true');
  await p3.waitForFunction(() => window.__bloop.pic === 'liquid', null, { timeout: 8000 }).catch(() => {});
  ok('the first picture loads and shows', (await p3.evaluate(() => window.__bloop.pic)) === 'liquid');
  await p3.click('#pic-mandala');
  await p3.waitForFunction(() => window.__bloop.pic === 'mandala', null, { timeout: 12000 }).catch(() => {});
  ok('picking a picture melts over to it', (await p3.evaluate(() => window.__bloop.pic + '/' + window.__bloop.picWant)) === 'mandala/mandala' && (await p3.getAttribute('#pic-mandala', 'aria-pressed')) === 'true');
  for (const k of ['liquid', 'cells', 'mandala', 'peaks', 'projections', 'poster', 'cosmic', 'tunnel', 'tv']) {
    const r = await p3.request.get(base + '/bloop/pics/' + k + '.jpg');
    ok(`picture ${k} is served`, r.status() === 200 && /image\/jpeg/.test(r.headers()['content-type'] || '') && (await r.body()).length > 50000);
  }
  await p3.click('#pic-auto');
  for (const gone of ['dancers', 'meadow']) ok(`picture ${gone} is no longer offered or served`, (await p3.locator('#pic-' + gone).count()) === 0 && (await p3.request.get(base + '/bloop/pics/' + gone + '.jpg')).status() === 404);
  await p3.click('#layers-clear');
  for (const key of await p3.evaluate(() => Array.from(document.querySelectorAll('[data-layer]')).map(b => b.getAttribute('data-layer')))) {
    await p3.click('#layer-' + key); await p3.waitForTimeout(250);
    const st = await p3.evaluate(k => ({ on: document.getElementById('layer-' + k).getAttribute('aria-pressed'), err: JSON.stringify(window.__bloop.layerErr), layers: window.__bloop.layers }), key);
    ok(`layer ${key} switches on and builds`, st.on === 'true' && st.err === '{}' && st.layers.split(',').includes(key), st.err === '{}' ? '' : st.err);
  }
  await p3.waitForTimeout(1500);
  ok('all nineteen run together without an error', (await p3.evaluate(() => window.__bloop.layers.split(',').length)) === 19 && errors.length === 0, errors.join(' | '));
  await p3.evaluate(() => document.body.classList.add('hidden-ui')); await p3.waitForTimeout(300);
  await p3.screenshot({ path: 'tests/bloop/shot-doors-all.png' });
  await p3.evaluate(() => document.body.classList.remove('hidden-ui'));
  await p3.click('#layer-fractal');
  ok('a layer switches back off', (await p3.getAttribute('#layer-fractal', 'aria-pressed')) === 'false' && !(await p3.evaluate(() => window.__bloop.layers)).includes('fractal'));
  await p3.click('#layers-clear'); await p3.click('#layer-moire'); await p3.click('#layer-lissa'); await p3.click('#pal-black');
  await p3.reload(); await p3.waitForTimeout(700);
  ok('Doors, its layers and colours survive a reload', (await p3.evaluate(() => [window.__bloop.doors, window.__bloop.layers, window.__bloop.pal].join('/'))) === 'true/moire,lissa/black' && (await p3.isVisible('#doors-panel')));
  await p3.click('#surprise'); await p3.waitForTimeout(400);
  const mix = (await p3.evaluate(() => window.__bloop.layers)).split(',');
  ok('surprise in Doors picks a mix of layers', (await p3.evaluate(() => window.__bloop.doors)) === true && mix.length >= 3 && mix.length <= 4 && (await p3.evaluate(() => JSON.stringify(window.__bloop.layerErr))) === '{}', mix.join());
  ok('Doors controls do not overflow sideways', await p3.evaluate(() => { const s = document.getElementById('sheet'); return s.scrollWidth <= s.clientWidth; }));
  await p3.click('#doors'); await p3.waitForTimeout(400);
  ok('closing Doors brings the six shows back', (await p3.evaluate(() => window.__bloop.doors)) === false && (await p3.isVisible('[data-look="lava"]')) && !(await p3.isVisible('#doors-panel')) && (await p3.evaluate(() => window.__bloop.glOK)));
  // ---- Full screen: a button and the F key
  ok('Full screen button is offered', (await p3.isVisible('#fs')) && (await p3.textContent('#fs')) === 'Full screen');
  await p3.click('#fs'); await p3.waitForFunction(() => window.__bloop.fullscreen === true, null, { timeout: 5000 }).catch(() => {});
  ok('the button goes full screen and hides the controls', (await p3.evaluate(() => !!document.fullscreenElement && document.body.classList.contains('hidden-ui'))) === true);
  await p3.keyboard.press('f'); await p3.waitForFunction(() => window.__bloop.fullscreen === false, null, { timeout: 5000 }).catch(() => {});
  ok('F leaves full screen', (await p3.evaluate(() => !document.fullscreenElement)) === true);
  await p3.keyboard.press('f'); await p3.waitForFunction(() => window.__bloop.fullscreen === true, null, { timeout: 5000 }).catch(() => {});
  ok('F goes full screen again', (await p3.evaluate(() => !!document.fullscreenElement)) === true);
  await p3.evaluate(() => document.exitFullscreen()); await p3.waitForTimeout(400);
  await p3.evaluate(() => document.body.classList.remove('hidden-ui'));
  // the iPhone route: no page full screen there, so the show is fed into a video and the video goes full screen.
  // #fsvideo forces that route here so the feed can be checked.
  const p5 = await b.newPage({ viewport: { width: 844, height: 390 } });
  p5.on('pageerror', x => errors.push(String(x)));
  await p5.goto(base + '/bloop/#fsvideo'); await p5.waitForTimeout(700);
  ok('video route is chosen when the page cannot go full screen', (await p5.evaluate(() => window.__bloop.fsMode)) === 'video' && (await p5.isVisible('#fs')));
  await p5.click('#fs');
  await p5.waitForFunction(() => window.__bloop.fsVideo && window.__bloop.fsVideo.videoWidth > 0, null, { timeout: 8000 }).catch(() => {});
  const feed = await p5.evaluate(() => { const v = window.__bloop.fsVideo; return v ? { w: v.videoWidth, h: v.videoHeight, paused: v.paused, cw: document.getElementById('show').width } : null; });
  ok('the show is feeding the video at the picture size', !!feed && feed.w === feed.cw && feed.h > 0 && feed.paused === false, JSON.stringify(feed));
  const t1 = await p5.evaluate(() => window.__bloop.fsVideo ? window.__bloop.fsVideo.currentTime : -1); await p5.waitForTimeout(1200);
  ok('the video keeps moving', t1 >= 0 && (await p5.evaluate(() => window.__bloop.fsVideo.currentTime)) > t1 + 0.5);
  await p5.close();
  // sideways iPhone: Safari's visible area is a thin strip (844x340 here) but the screen is 844x390 (reported upright).
  // The video must take the whole screen's shape, or the player and the mirrored TV show a ribbon.
  const p6 = await b.newPage({ viewport: { width: 844, height: 340 }, screen: { width: 390, height: 844 } });
  p6.on('pageerror', x => errors.push(String(x)));
  await p6.goto(base + '/bloop/#fsvideo'); await p6.waitForTimeout(700);
  await p6.click('#fs');
  await p6.waitForFunction(() => window.__bloop.fsVideo && window.__bloop.fsVideo.videoWidth > 0, null, { timeout: 8000 }).catch(() => {});
  const wide = await p6.evaluate(() => { const v = window.__bloop.fsVideo; return v ? { w: v.videoWidth, h: v.videoHeight } : null; });
  ok('sideways, the video takes the whole screen shape, not the browser strip', !!wide && Math.abs(wide.w / wide.h - 844 / 390) < 0.02 && wide.h % 2 === 0, JSON.stringify(wide));
  await p6.close();
  // upright: unchanged, the video follows the page
  const p7 = await b.newPage({ viewport: { width: 390, height: 700 }, screen: { width: 390, height: 844 } });
  p7.on('pageerror', x => errors.push(String(x)));
  await p7.goto(base + '/bloop/#fsvideo'); await p7.waitForTimeout(700);
  await p7.click('#fs');
  await p7.waitForFunction(() => window.__bloop.fsVideo && window.__bloop.fsVideo.videoWidth > 0, null, { timeout: 8000 }).catch(() => {});
  const tall = await p7.evaluate(() => { const v = window.__bloop.fsVideo; return v ? { w: v.videoWidth, h: v.videoHeight } : null; });
  ok('upright, the video still follows the page shape', !!tall && Math.abs(tall.w / tall.h - 390 / 700) < 0.02, JSON.stringify(tall));
  await p7.close();
  ok('controls do not overflow sideways in landscape', await p3.evaluate(() => { const s = document.getElementById('sheet'); return s.scrollWidth <= s.clientWidth; }));
  // ---- Home Screen: full-screen tags, and the room travels in the address because the icon gets its own storage
  ok('page asks to run full-screen from the Home Screen', (await p3.getAttribute('meta[name="apple-mobile-web-app-capable"]', 'content')) === 'yes');
  ok('address carries the room', new URL(page.url()).searchParams.get('room') === room);
  const ctx2 = await b.newContext({ viewport: { width: 390, height: 844 } }); const p4 = await ctx2.newPage();
  await p4.goto(base + '/bloop/?room=' + room); await p4.waitForTimeout(500);
  ok('fresh storage opened from that address keeps the room', (await p4.evaluate(() => window.__bloop.room)) === room && (await p4.evaluate(() => window.__bloop.link)).endsWith('?room=' + room));
  await p4.goto(base + '/bloop/?room=bad'); await p4.waitForTimeout(500);
  ok('bad room in the address is ignored', (await p4.evaluate(() => window.__bloop.room)) === room);
  ok('no page errors', errors.length === 0, errors.join(' | '));
  await b.close();
  console.log(fail ? `BLOOP: ${fail} FAILED` : 'BLOOP: ALL PASS'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
