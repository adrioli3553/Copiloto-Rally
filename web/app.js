{
const VER = '16';
const $ = id => document.getElementById(id), esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const TONE = { 1: '#c4151c', 2: '#cc3f0c', 3: '#ad5a00', 4: '#7d6d00', 5: '#1f7a4a', 6: '#176f78', X: '#4a45b5', B: '#55626d', A: '#a3245f' };
const tone = e => e ? TONE[e.t === 'C' ? e.g : e.t === 'B' || e.t === 'A' ? e.t : 'X'] : '#26323b';
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('copiloto2.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('copiloto2.' + k, JSON.stringify(v)); } catch {} } };
const km = m => m >= 1000 ? (m / 1000).toFixed(m < 10000 ? 1 : 0).replace('.', ',') + ' km' : Math.round(m / 10) * 10 + ' m';
const far = (a, b) => { const p = Motor.projector(a[0], a[1]).xy(b); return Math.hypot(...p); };
let toastT; const toast = (t, ms = 3500) => { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(() => $('toast').hidden = true, ms); };
const opt = store.get('ajustes', { lead: 6, hard: false, mix: false, sat: false, radio: true }); opt.radio ??= true; opt.coche ??= 'rally'; opt.color ??= {}; opt.vuelta ??= 60; opt.chispa ??= true; Voz.radio = opt.radio;
let me = null, from = null, to = null, mode = 'curvy', plans = {}, R = null, run = null, pos = 0;

/* ---------- Mapa ---------- */
const PAINT = { background: ['background-color', '#0f1417'], water: ['fill-color', '#142633'], waterway: ['line-color', '#1b3445'], landcover_wood: ['fill-color', '#13201a'], landuse_park: ['fill-color', '#14231b'], landuse_residential: ['fill-color', '#161c21'], building: ['fill-color', '#1d252b'], highway_path: ['line-color', '#222b32'], highway_minor: ['line-color', '#2c363f'], highway_major_casing: ['line-color', '#10161a'], highway_major_inner: ['line-color', '#46535e'], highway_major_subtle: ['line-color', '#3a4650'], highway_motorway_casing: ['line-color', '#10161a'], highway_motorway_inner: ['line-color', '#5a6873'], highway_motorway_subtle: ['line-color', '#46535e'] };
const EMPTY = { type: 'FeatureCollection', features: [] };
let map, ready, meMark, puck;
async function initMap() {
  let style; try { style = await (await fetch('https://tiles.openfreemap.org/styles/dark')).json(); } catch { style = { version: 8, sources: {}, layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#0f1417' } }] }; }
  for (const l of style.layers) { const p = PAINT[l.id]; if (p) l.paint = { ...l.paint, [p[0]]: p[1] }; if (l.type === 'symbol') l.paint = { ...l.paint, 'text-color': '#b6c2cb', 'text-halo-color': '#0f1417', 'text-halo-width': 1.4 }; }
  map = new maplibregl.Map({ container: 'map', style, center: store.get('centro', [-3.7, 40.25]), zoom: 10, attributionControl: false, maxPitch: 70, fadeDuration: 100 });
  map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: '© OpenStreetMap' }), 'bottom-left');
  window.map = map;
  await new Promise(r => map.isStyleLoaded() ? r() : map.once('style.load', r));
  const L = map.getStyle().layers, first = L[L.findLastIndex(l => l.type === 'line' && /^(highway|railway)/.test(l.id)) + 1]?.id; // encima de las carreteras y debajo de los nombres
  map.addSource('sat', { type: 'raster', tileSize: 256, maxzoom: 19, attribution: 'PNOA CC BY 4.0 scne.es', tiles: ['https://www.ign.es/wmts/pnoa-ma?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=OI.OrthoimageCoverage&STYLE=default&FORMAT=image/jpeg&TILEMATRIXSET=GoogleMapsCompatible&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}'] });
  map.addLayer({ id: 'sat', type: 'raster', source: 'sat', layout: { visibility: opt.sat ? 'visible' : 'none' }, paint: { 'raster-brightness-max': .8 } }, first);
  if (map.getSource('openmaptiles')) try { map.addLayer({ id: 'edif', type: 'fill-extrusion', source: 'openmaptiles', 'source-layer': 'building', minzoom: 15, layout: { visibility: opt.sat ? 'none' : 'visible' }, paint: { 'fill-extrusion-color': '#27323b', 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': .7 } }, first); } catch {}
  map.addSource('ruta', { type: 'geojson', data: EMPTY }); map.addSource('curvas', { type: 'geojson', data: EMPTY });
  const w = (a, b, c) => ['interpolate', ['exponential', 1.5], ['zoom'], 9, a, 14, b, 18, c], round = { 'line-cap': 'round', 'line-join': 'round' };
  map.addLayer({ id: 'r0', type: 'line', source: 'ruta', layout: round, paint: { 'line-color': '#05080a', 'line-width': w(5, 12, 40), 'line-opacity': .8 } }, first);
  map.addLayer({ id: 'r1', type: 'line', source: 'ruta', layout: round, paint: { 'line-color': '#fff', 'line-width': w(2.5, 6, 24) } }, first);
  map.addLayer({ id: 'c1', type: 'line', source: 'curvas', layout: round, paint: { 'line-color': ['match', ['get', 'g'], 1, '#ff2a32', 2, '#ff6326', 3, '#ff9a1f', 4, '#f2d600', 5, '#35d07f', '#2fc4d3'], 'line-width': w(3.5, 9, 30) } }, first);
  { const c = document.createElement('canvas'); c.width = c.height = 36; const g = c.getContext('2d'); g.strokeStyle = '#0d1114'; g.lineWidth = 6; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(12, 8); g.lineTo(23, 18); g.lineTo(12, 28); g.stroke(); map.addImage('sentido', g.getImageData(0, 0, 36, 36), { pixelRatio: 3 }); }
  map.addLayer({ id: 'sentido', type: 'symbol', source: 'ruta', minzoom: 11, layout: { 'symbol-placement': 'line', 'symbol-spacing': 70, 'icon-image': 'sentido', 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-size': ['interpolate', ['linear'], ['zoom'], 11, .6, 17, 1.6] } }, first);
  map.on('dragstart', () => setFollow(false)); map.on('move', () => { if (!run && meH != null) meCar(meH); });
  let hold; map.on('touchstart', e => { clearTimeout(hold); if (e.points.length === 1 && !run) hold = setTimeout(() => pickPoint(e.lngLat), 600); }); for (const ev of ['touchmove', 'touchend', 'touchcancel', 'movestart']) map.on(ev, () => clearTimeout(hold)); map.on('contextmenu', e => !run && pickPoint(e.lngLat));
}
ready = initMap();
const pickPoint = l => goTo({ name: 'Punto del mapa', sub: `${l.lat.toFixed(4)}, ${l.lng.toFixed(4)}`, ll: [l.lat, l.lng] });
function draw() {
  const line = (a, b) => R.pts.slice(Math.max(0, Math.round(a / 5)), Math.round(b / 5) + 1).map(p => { const [la, lo] = R.pr.ll(p); return [lo, la]; });
  map.getSource('ruta').setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line(0, R.len) } });
  map.getSource('curvas').setData({ type: 'FeatureCollection', features: R.ev.filter(e => e.t === 'C').map(e => ({ type: 'Feature', properties: { g: e.g }, geometry: { type: 'LineString', coordinates: line(e.d, e.e) } })) });
}
function fit(ms = 700) { map.stop(); map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 }); const b = new maplibregl.LngLatBounds(); R.line.forEach(([a, o]) => b.extend([o, a])); const wide = innerWidth >= 700; map.fitBounds(b, { padding: wide ? { left: $('plan').getBoundingClientRect().right + 36, top: 50, right: innerWidth - $('fabs').getBoundingClientRect().left + 22, bottom: 50 } : { top: innerHeight < 740 ? 50 : 90, left: 40, right: 74, bottom: Math.min(innerHeight - 160, $('plan').offsetHeight + 14) }, pitch: 0, bearing: 0, duration: ms }); }
function sheetPad() { const s = ['home', 'plan', 'opts', 'garage'].map($).find(e => !e.hidden); document.documentElement.style.setProperty('--sheet', (s && innerWidth < 700 ? s.offsetHeight : run ? 96 : 0) + 'px'); }
function show(id) { for (const s of ['home', 'plan', 'opts', 'garage', 'drive', 'search']) $(s).hidden = s !== id; $('brand').hidden = id !== 'home'; $('fabs').hidden = id === 'drive' || id === 'search'; sheetPad(); }

/* ---------- Ubicación: el GPS está siempre encendido y el mapa te sigue ---------- */
let gpsId = null, gpsState = 'buscando', lastP = null, meT = 0, follow = true, zoomed = false, busy = 0, waiters = [], retryT, slowT;
const PERM = {
  no: ['No tengo permiso para ver dónde estás', 'En el iPhone: Ajustes > Privacidad y seguridad > Localización > Sitios web de Safari. Pon «Al usar la app» y activa «Ubicación exacta». Después vuelve aquí y toca el botón.'],
  lento: ['Buscando tu posición…', 'El GPS está tardando. Si estás dentro de un edificio, acércate a una ventana o sal fuera.'],
  otra: ['Abre esta página en Safari', 'Dentro de otra app (WhatsApp, Claude, Instagram…) el iPhone puede no dar la ubicación. Copia el enlace y pégalo en Safari.']
};
const inApp = /iPhone|iPad/.test(navigator.userAgent) && !/Safari\//.test(navigator.userAgent) && !navigator.standalone;
function perm(k) { $('perm').hidden = !k; if (k) { $('permT').textContent = PERM[k][0]; $('permP').textContent = PERM[k][1]; $('permB').hidden = k === 'otra'; } sheetPad(); }
function setFollow(f) { follow = f; $('bMe').setAttribute('aria-pressed', f); if (f && me) center(true); }
function center(now) { // tú en el centro del trozo de mapa que se ve; en marcha, el mapa gira contigo
  const hoja = ['home', 'garage', 'opts'].map($).find(e => !e.hidden); if (run || !me || !map || !hoja) return; if (now) busy = performance.now() + 700; else if (performance.now() < busy) return; const c = lastP.coords, mov = c.heading >= 0 && c.speed > 2.5; // no corto la animación de acercarme a ti
  map.easeTo({ center: [me[1], me[0]], zoom: zoomed && now !== true ? map.getZoom() : 16, bearing: mov ? c.heading : now ? 0 : map.getBearing(), pitch: mov ? 50 : now ? 0 : map.getPitch(), padding: innerWidth < 700 ? { top: 0, left: 0, right: 0, bottom: hoja.offsetHeight } : { top: 0, right: 0, bottom: 0, left: hoja.getBoundingClientRect().right }, duration: now ? 600 : 950, easing: t => t, essential: true }); zoomed = true;
}
function gpsFix(p) {
  const c = p.coords; if (lastP && c.accuracy > 200 && lastP.coords.accuracy < 60 && Date.now() - meT < 15000) return; // no cambio un punto bueno por uno aproximado
  const first = !me; me = [c.latitude, c.longitude]; meT = Date.now(); lastP = p; gpsState = 'ok'; clearTimeout(slowT); if (!$('perm').hidden) perm(null);
  if (first) store.set('centro', [me[1], me[0]]); waiters.splice(0).forEach(w => w.ok(me));
  if (run) { if (!run.sim) onFix(p); return; }
  ready.then(() => { if (run) return; if (!meMark) { const d = document.createElement('div'); d.className = 'me'; d.innerHTML = '<svg viewBox="0 0 60 60" width="60" height="60"><path d="M30 2 42 22H18z" fill="#3d8bff"/></svg>'; meMark = new maplibregl.Marker({ element: d, rotationAlignment: 'map', pitchAlignment: 'map' }).setLngLat([me[1], me[0]]).addTo(map); }
    meMark.setLngLat([me[1], me[0]]); const mov = c.heading >= 0 && c.speed > 1.5; meMark.getElement().classList.toggle('mov', mov); meCar(mov ? c.heading : null); if (follow) center(first); });
}
function gpsErr(e) {
  if (e.code === 1) { gpsState = 'no'; clearTimeout(slowT); perm('no'); waiters.splice(0).forEach(w => w.no(e)); if (run && !run.sim) $('st').textContent = 'Sin permiso de ubicación'; return; }
  if (run && !run.sim) $('st').textContent = 'Sin señal de GPS'; clearTimeout(retryT); retryT = setTimeout(gpsOn, 2500); // sin señal: sigue intentándolo
}
function gpsOn() {
  if (!navigator.geolocation) return gpsErr({ code: 1 }); if (gpsId != null) navigator.geolocation.clearWatch(gpsId); clearTimeout(retryT);
  gpsId = navigator.geolocation.watchPosition(gpsFix, gpsErr, { enableHighAccuracy: true, maximumAge: 1000, timeout: 25000 });
  if (!me) { navigator.geolocation.getCurrentPosition(gpsFix, () => {}, { enableHighAccuracy: false, maximumAge: 300000, timeout: 15000 }); clearTimeout(slowT); slowT = setTimeout(() => { if (!me && gpsState !== 'no') perm(inApp ? 'otra' : 'lento'); }, 9000); } // la aproximada llega antes que la exacta
}
const here = (ms = 30000) => new Promise((ok, no) => { if (me && Date.now() - meT < 60000) return ok(me); const w = { ok, no }; waiters.push(w); if (gpsState === 'no' || !me) gpsOn(); setTimeout(() => { const i = waiters.indexOf(w); if (i >= 0) { waiters.splice(i, 1); me ? ok(me) : no({ code: 3 }); } }, ms); });
$('permB').onclick = () => { gpsState = 'buscando'; gpsOn(); toast('Buscando tu ubicación…'); };
$('bMe').onclick = () => { if (!$('plan').hidden) return void fit(); if (!me) { gpsOn(); toast(gpsState === 'no' ? 'No tengo permiso de ubicación' : 'Buscando tu ubicación…'); } zoomed = false; setFollow(true); };
$('bSat').onclick = () => { opt.sat = !opt.sat; store.set('ajustes', opt); $('bSat').setAttribute('aria-pressed', opt.sat); map?.setLayoutProperty('sat', 'visibility', opt.sat ? 'visible' : 'none'); if (map?.getLayer('edif')) map.setLayoutProperty('edif', 'visibility', opt.sat ? 'none' : 'visible'); }; $('bSat').setAttribute('aria-pressed', opt.sat);

/* ---------- Buscador ---------- */
const PIN = '<svg class="i" viewBox="0 0 24 24"><path d="M12 21s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>', CLOCK = '<svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
let results = [], act = 'b', qT, qN = 0;
const row = (p, i, ic) => `<button class="item" data-i="${i}">${ic}<span><b>${esc(p.name)}</b><small>${esc(p.sub)}</small></span>${me && p.ll ? `<small>${km(far(me, p.ll))}</small>` : ''}</button>`;
const recents = () => store.get('recientes', []);
const STAR = '<svg class="i" viewBox="0 0 24 24"><path d="M6 3h12v18l-6-4.5L6 21z" fill="currentColor"/></svg>', guardados = () => store.get('tramos', []), ficheros = () => guardados().map(t => ({ id: t.id, name: t.name, sub: t.sub }));
let casa = [];
function paintRecent() { const g = ficheros().slice(0, 2), r = recents().slice(0, 3 - g.length); casa = [...g, ...r]; const L = (h, a, o, ic) => a.length ? `<h2>${h}</h2>` + a.map((p, i) => row(p, i + o, ic)).join('') : ''; $('recent').innerHTML = L('Guardados, también sin cobertura', g, 0, STAR) + L('Recientes', r, g.length, CLOCK); sheetPad(); }
$('recent').onclick = e => { const b = e.target.closest('[data-i]'); if (b) goTo(casa[b.dataset.i]); };
function openSearch(which = 'b') { show('search'); act = which; $('qa').value = from ? from.name : ''; $('qb').value = ''; results = [...(which === 'b' ? ficheros() : []), ...recents()]; $('res').innerHTML = results.map((p, i) => row(p, i, p.id ? STAR : CLOCK)).join(''); $('q' + which).focus(); }
for (const k of ['a', 'b']) { $('q' + k).onfocus = () => { act = k; $('qa').parentNode.classList.toggle('on', k === 'a'); $('qb').parentNode.classList.toggle('on', k === 'b'); $('q' + k).select(); }; $('q' + k).oninput = () => { clearTimeout(qT); act = k; if (k === 'a' && !$('qa').value.trim()) from = null; qT = setTimeout(() => find($('q' + k).value.trim()), 280); }; $('q' + k).onkeydown = e => { if (e.key === 'Enter' && results[0]) choose(0); }; }
async function find(q) {
  if (q.includes('#t=')) return void abreTramo(q); // enlace de un tramo pegado en el buscador
  if (q.length < 3) return; const n = ++qN;
  try { const r = await Buscar.find(q); if (n !== qN) return; results = r; $('res').innerHTML = r.map((p, i) => row(p, i, PIN)).join('') || '<p class="soft">No encuentro ese sitio. Prueba con el nombre del pueblo o con la calle y el pueblo.</p>'; }
  catch { if (n === qN) $('res').innerHTML = '<p class="soft">No hay conexión con el buscador. Inténtalo otra vez.</p>'; }
}
async function choose(i) {
  let p = results[i]; if (!p) return; qN++; if (p.id) return goTo(p); const which = act;
  try { p = await Buscar.sitio(p); } catch { toast('No consigo situar ese sitio. Prueba con otro resultado.'); return; }
  if (which === 'a' && to) { from = p; goTo(to); } else if (which === 'a') { from = p; $('qa').value = p.name; $('res').innerHTML = ''; results = []; act = 'b'; $('qb').focus(); } else goTo(p);
}
$('res').onclick = e => { const b = e.target.closest('[data-i]'); if (b) choose(+b.dataset.i); };
$('where').onclick = () => openSearch(); $('bBack').onclick = () => { document.activeElement?.blur(); if (to && R) show('plan'); else { show('home'); setFollow(true); } };

/* ---------- Ruta ---------- */
const JX = { 10: ['X', 'D'], 11: ['X', 'D'], 14: ['X', 'I'], 15: ['X', 'I'], 12: ['U', 'D'], 13: ['U', 'I'], 18: ['X', 'D'], 19: ['X', 'I'], 20: ['S', 'D'], 21: ['S', 'I'], 23: ['F', 'D'], 24: ['F', 'I'], 25: ['M', ''], 37: ['M', ''], 38: ['M', ''] };
let lastAsk = 0;
const pide = async (u, ms) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { const r = await fetch(u, { signal: c.signal }); return await r.json(); } finally { clearTimeout(t); } };
async function ask(a, b, curvy, heading, via = []) { // primero Valhalla (sabe evitar autovías); si no responde, dos servidores OSRM
  const wait = lastAsk + 1100 - Date.now(); lastAsk = Date.now() + Math.max(0, wait); if (wait > 0) await new Promise(r => setTimeout(r, wait)); // los servidores piden una consulta por segundo
  const q = { locations: [{ lat: a[0], lon: a[1], ...(heading != null ? { heading: Math.round(heading), heading_tolerance: 60 } : {}) }, ...via.map(v => ({ lat: v[0], lon: v[1], type: 'through', radius: 400, search_filter: { min_road_class: 'tertiary', max_road_class: 'primary', exclude_ramp: true } })), { lat: b[0], lon: b[1] }], costing: 'auto', costing_options: { auto: { use_highways: curvy ? 0 : 1, use_tracks: 0, use_tolls: .3 } }, language: 'es-ES' }, why = [];
  try { const j = await pide('https://valhalla1.openstreetmap.de/route?json=' + encodeURIComponent(JSON.stringify(q)), 12000); if (j.trip) return parse(j.trip); why.push('V' + (j.error_code || '?')); } catch (e) { why.push('V ' + e.name); }
  for (const h of ['https://routing.openstreetmap.de/routed-car', 'https://router.project-osrm.org']) try { const j = await pide(`${h}/route/v1/driving/${[a, ...via, b].map(p => p[1] + ',' + p[0]).join(';')}?overview=full&geometries=polyline6&steps=true`, 12000); if (j.routes?.[0]) { if (curvy) toast('El servidor que evita autovías no responde: te doy la ruta normal', 5000); return parseOSRM(j.routes[0]); } why.push('O ' + j.code); } catch (e) { why.push('O ' + e.name); }
  throw Error(why.join(', '));
}
function parse(trip) {
  const line = [], X = [];
  for (const leg of trip.legs) { const o = line.length; line.push(...Motor.decode(leg.shape)); for (const m of leg.maneuvers) { if (m.type === 26) X.push({ t: 'R', n: Math.min(8, Math.max(1, m.roundabout_exit_count || 1)), i: o + m.begin_shape_index, j: o + m.end_shape_index, road: (m.street_names || [])[0] }); else if (JX[m.type]) X.push({ t: JX[m.type][0], side: JX[m.type][1], i: o + m.begin_shape_index, road: (m.street_names || [])[0] }); } }
  return ficha(line, X, trip.summary.time);
}
function parseOSRM(r) {
  const line = Motor.decode(r.geometry), X = []; let k = 0; const idx = ([lo, la]) => { let m = 1e9, b = k; for (let i = k; i < line.length; i++) { const d = Math.abs(line[i][0] - la) + Math.abs(line[i][1] - lo); if (d < m) { m = d; b = i; if (d < 2e-6) break; } } return k = b; };
  const S = r.legs.flatMap(l => l.steps), I = S.map(s => idx(s.maneuver.location));
  S.forEach((s, n) => { const { type: t, modifier: m = '', exit } = s.maneuver, side = /left/.test(m) ? 'I' : /right/.test(m) ? 'D' : '', road = s.ref || s.name, x = { i: I[n], road };
    if (t === 'roundabout' || t === 'rotary') X.push({ ...x, t: 'R', n: Math.min(8, Math.max(1, exit || 1)), j: I[n + 1] }); else if (t === 'merge') X.push({ ...x, t: 'M', side: '' }); else if (m === 'uturn') X.push({ ...x, t: 'U', side: 'I' }); else if (!side) return; else if (t === 'off ramp') X.push({ ...x, t: 'S', side }); else if (t === 'fork' || (t === 'turn' && /slight/.test(m))) X.push({ ...x, t: 'F', side }); else if (/^(turn|end of road|on ramp|roundabout turn)$/.test(t) || (t === 'continue' && !/slight/.test(m))) X.push({ ...x, t: 'X', side }); });
  return ficha(line, X, r.duration);
}
function ficha(line, X, time) {
  const r = Motor.analyse(line, X); r.line = line; r.time = time;
  const fix = store.get('notas', []); for (const e of r.ev) if (e.t === 'C') { e.g0 = e.g; e.ll = r.pr.ll(r.pts[Math.min(r.pts.length - 1, Math.round(e.apex / 5))]); const f = fix.find(f => f.s === e.side && Math.abs(f.ll[0] - e.ll[0]) < 4e-4 && far(f.ll, e.ll) < 25); if (f) e.g = f.g; }
  for (const a of store.get('avisos', [])) metAviso(r, a); r.ev.sort((x, y) => x.d - y.d);
  r.X = X; return r;
}
const extras = r => { radares(r); rasantes(r); tiempo(r); };
async function rasantes(r) { // cambios de rasante: solo los que ven dos modelos de altitud distintos
  if (r.alt || r.len > 150000) return; r.alt = true;
  try {
    const at = d => { const [a, o] = r.pr.ll(r.pts[Math.min(r.pts.length - 1, Math.max(0, Math.round(d / 5)))]); return { lat: +a.toFixed(6), lon: +o.toFixed(6) }; }, P = []; for (let d = 0; d <= r.len; d += 30) P.push(at(d));
    const h = (await (await fetch('https://valhalla1.openstreetmap.de/height', { method: 'POST', body: JSON.stringify({ shape: P, height_precision: 1 }) })).json()).height; if (!h) return;
    const z = h.map((_, i) => { let t = 0, n = 0; for (let j = -2; j <= 2; j++) if (h[i + j] != null) { const w = 3 - Math.abs(j); t += h[i + j] * w; n += w; } return t / n; }), q = i => i < 3 || i > z.length - 4 ? 0 : (z[i - 3] + z[i + 3] - 2 * z[i]) / .9;
    let c = z.map((_, i) => i).filter(i => q(i) <= -6.5 && [1, 2, 3, 4].every(k => q(i) <= q(i - k) && q(i) <= q(i + k))).slice(0, 99); if (!c.length) return; const ok = [];
    for (let k = 0; k < c.length; k += 33) { const s = c.slice(k, k + 33), t = s.flatMap(i => [at(i * 30 - 90), at(i * 30), at(i * 30 + 90)]), e = (await (await fetch(`https://api.open-meteo.com/v1/elevation?latitude=${t.map(p => p.lat)}&longitude=${t.map(p => p.lon)}`)).json()).elevation; if (e) s.forEach((i, n) => (e[3 * n] + e[3 * n + 2] - 2 * e[3 * n + 1]) / .9 <= -2.4 && ok.push(i * 30)); }
    r.ev.push(...ok.filter(d => !r.ev.some(x => x.t !== 'C' && Math.abs(x.d - d) < 60)).map(d => ({ t: 'B', d: d - 15, e: d + 15, apex: d }))); r.ev.sort((a, b) => a.d - b.d); if (R === r) { shown = undefined; if (!$('notes').hidden) notes(); }
  } catch {}
}
const giroDif = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
function metAviso(r, a) { // coloca un aviso vuestro si la ruta pasa por ahí en el mismo sentido
  const q = r.pr.xy(a.ll); let m = 25, k = -1; for (let i = 0; i < r.pts.length; i++) { const x = r.pts[i][0] - q[0], y = r.pts[i][1] - q[1]; if (Math.abs(x) > m || Math.abs(y) > m) continue; const d = Math.hypot(x, y); if (d < m) { const p = r.pts[Math.max(0, i - 2)], n = r.pts[Math.min(r.pts.length - 1, i + 2)]; if (a.h == null || giroDif(Math.atan2(n[0] - p[0], n[1] - p[1]) * 180 / Math.PI, a.h) < 70) { m = d; k = i; } } }
  if (k < 0) return null; const e = { t: 'A', k: a.k, a, d: Math.max(0, k * 5 - 5), e: k * 5 + 15, apex: k * 5 }; r.ev.push(e); return e;
}
function fail(t) { $('pFrom').textContent = t; $('hist').innerHTML = ''; $('sum').innerHTML = '<div class="acts" style="grid-column:1/-1;margin:0"><button class="big alt" data-do="salida">Elegir salida</button><button class="big" data-do="otra">Reintentar</button></div>'; sheetPad(); }
$('sum').onclick = e => { const d = e.target.closest('[data-do]')?.dataset.do; if (d === 'otra') to.loop && !to.via ? sorprende() : goTo(to); if (d === 'salida') { openSearch('a'); } };
const guardaReciente = p => { if (p.name !== 'Punto del mapa') store.set('recientes', [p, ...recents().filter(r => r.name !== p.name || r.sub !== p.sub)].slice(0, 12)); };
async function goTo(p) {
  document.activeElement?.blur(); if (p.id) return abreGuardado(p.id); if (p.loop && !p.via) return sorprende(); turno++; to = p; if (p.desde) from = p.desde; plans = {}; R = null; mode = p.m || 'curvy'; await ready;
  guardaReciente(p);
  show('plan'); $('pName').textContent = p.name; $('pFrom').textContent = from ? 'Desde ' + from.name : me ? 'Desde tu ubicación' : 'Buscando tu ubicación…'; $('sum').innerHTML = '<div class="spin"></div>'; $('hist').innerHTML = ''; $('bGo').disabled = $('bSim').disabled = true; shut(); segs();
  if (!from) try { await here(); } catch (e) { if (p === to) fail(e.code === 1 ? 'No tengo permiso para ver tu ubicación. Actívalo en Ajustes > Privacidad y seguridad > Localización > Sitios web de Safari, o elige tú la salida.' : 'El GPS no responde todavía. Reintenta, o elige tú la salida.'); return; }
  if (p === to) await load();
}
async function load() {
  const p = to, m = mode, a = from?.ll || me; segs(); $('pFrom').textContent = 'Desde ' + (from ? from.name : 'tu ubicación');
  if (!plans[m]) { $('sum').innerHTML = '<div class="spin"></div>'; $('hist').innerHTML = ''; $('bGo').disabled = $('bSim').disabled = true; try { const r = await ask(a, p.ll, m === 'curvy', null, p.via); if (p !== to) return; plans[m] = r; } catch (e) { if (p === to && m === mode) fail(navigator.onLine === false ? 'Estás sin internet. Hace falta para calcular la ruta.' : `Los servidores de rutas no responden (${e.message}).`); return; } }
  if (m !== mode || p !== to || $('plan').hidden) return; R = plans[m]; paintPlan(); draw(); fit(); extras(R);
}
const segs = () => { const l = !!to?.loop; $('durs').hidden = !l; $('bOtra').hidden = !l || !to.via; $('modes').hidden = l; $('durs').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.m === opt.vuelta)); $('bShare').disabled = $('bSave').disabled = !R; $('bSave').textContent = to?.id ? 'Quitar' : 'Guardar'; if (!R) $('clima').hidden = true; $('mCurvy').setAttribute('aria-pressed', mode === 'curvy'); $('mFast').setAttribute('aria-pressed', mode === 'fast'); };
$('mCurvy').onclick = () => { mode = 'curvy'; load(); }; $('mFast').onclick = () => { mode = 'fast'; load(); };
function paintPlan() {
  const C = R.ev.filter(e => e.t === 'C'), n = g => C.filter(e => e.g === g).length, min = Math.round(R.time / 60);
  $('sum').innerHTML = [[km(R.len).replace(/ .*/, ''), R.len >= 1000 ? 'km' : 'm'], [min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}` : min, min >= 60 ? 'de viaje' : 'minutos'], [C.length, C.length === 1 ? 'curva' : 'curvas']].map(([b, s]) => `<div><b class="num">${b}</b><span>${s}</span></div>`).join('');
  $('hist').innerHTML = [1, 2, 3, 4, 5, 6].map(g => `<div class="${n(g) ? '' : 'z'}" style="background:${TONE[g]}"><span class="num">${g}</span><small>${n(g)}</small></div>`).join(''); $('hist').setAttribute('aria-label', 'Curvas de cada número');
  $('bGo').disabled = $('bSim').disabled = $('bShare').disabled = $('bSave').disabled = false; if (!$('notes').hidden) notes(); sheetPad();
}
const ARROW = s => `<svg class="i" viewBox="0 0 24 24" style="stroke-width:3">${s === 'I' ? '<path d="M19 20v-6a5 5 0 0 0-5-5H5M10 4 5 9l5 5"/>' : '<path d="M5 20v-6a5 5 0 0 1 5-5h9M14 4l5 5-5 5"/>'}</svg>`, RING = '<svg class="i" viewBox="0 0 24 24" style="stroke-width:3"><circle cx="12" cy="9" r="5.5"/><path d="M12 15v7"/></svg>', UP = '<svg class="i" viewBox="0 0 24 24" style="stroke-width:3"><path d="M12 21V4M6 10l6-6 6 6"/></svg>';
const HILL = '<svg class="i" viewBox="0 0 24 24" style="stroke-width:3"><path d="M2 19c6 0 6-12 10-12s4 12 10 12"/></svg>', TRI = '<svg class="i" viewBox="0 0 24 24" style="stroke-width:2.6"><path d="M12 4 2.5 20h19zM12 10v5M12 17.6v.2"/></svg>', icon = e => e.t === 'A' ? TRI : e.t === 'B' ? HILL : e.t === 'R' ? RING : e.t === 'M' ? UP : ARROW(e.side), cap = s => s[0].toUpperCase() + s.slice(1);
const keys = e => e.t === 'C' ? [e.hair ? 'H' + e.side : e.side + e.g, ...(e.long ? ['larga'] : []), ...(e.mod ? [e.mod] : [])] : [e.t === 'A' ? Voz.has(e.k) ? e.k : 'ojo' : e.t === 'B' ? 'rasante' : e.t === 'R' ? 'R' + e.n : e.t === 'M' || e.t === 'U' ? e.t : e.t + e.side];
const phrase = e => e.t === 'A' ? AVISO[e.k] : cap(keys(e).map(k => Voz.T[k]).join(' '));
function shut() { $('notes').hidden = $('bookTip').hidden = true; $('book').textContent = 'Libreta'; $('book').setAttribute('aria-expanded', false); }
$('book').onclick = () => { if (!$('notes').hidden) { shut(); sheetPad(); return; } if (!R) return; $('notes').hidden = $('bookTip').hidden = false; $('book').textContent = 'Cerrar'; $('book').setAttribute('aria-expanded', true); notes(); };
let shownN = 80;
function notes() { const N = R.ev.slice(0, shownN); $('notes').innerHTML = N.map((e, i) => `<li><span class="chip num" style="background:${tone(e)}">${e.t === 'C' ? e.g : icon(e)}</span><span>${esc(phrase(e))}<br><small class="soft">${(e.d / 1000).toFixed(1).replace('.', ',')} km${e.t === 'C' ? `, radio ${e.r} m${e.g !== e.g0 ? `, era ${e.g0}` : ''}` : e.road ? ', ' + esc(e.road) : ''}</small></span>${e.t === 'C' ? `<button data-i="${i}" data-n="-1" aria-label="Más cerrada">−</button><button data-i="${i}" data-n="1" aria-label="Más abierta">+</button>` : e.a ? `<span></span><button data-i="${i}" data-borra aria-label="Borrar aviso">×</button>` : ''}</li>`).join('') + (R.ev.length > shownN ? '<li style="display:block"><button data-more style="width:100%;font-size:16px">Ver más</button></li>' : ''); }
$('notes').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; if ('more' in b.dataset) { shownN += 200; return notes(); } const e = R.ev[b.dataset.i]; if ('borra' in b.dataset) { store.set('avisos', store.get('avisos', []).filter(a => a.k !== e.k || far(a.ll, e.a.ll) > 5)); R.ev.splice(b.dataset.i, 1); return notes(); } e.g = Math.min(6, Math.max(1, e.g + +b.dataset.n)); if (e.g > 2) e.hair = false; guardaNota(e); paintPlan(); draw(); };
const guardaNota = e => { const f = store.get('notas', []).filter(f => !(f.s === e.side && far(f.ll, e.ll) < 25)); if (e.g !== e.g0) f.push({ ll: e.ll, s: e.side, g: e.g }); store.set('notas', f); };
$('bClose').onclick = () => { turno++; to = null; R = null; map.getSource('ruta').setData(EMPTY); map.getSource('curvas').setData(EMPTY); from = null; paintRecent(); show('home'); zoomed = false; setFollow(true); };

/* ---------- Ajustes ---------- */
let back = 'home'; $('bOpts').onclick = () => { back = $('plan').hidden ? 'home' : 'plan'; show('opts'); Voz.load.then(ok => $('vState').textContent = ok ? 'ElevenLabs' : 'La del iPhone, hasta que añadas voz.mp3'); }; $('bOk').onclick = () => { show(back); if (back === 'home') { paintRecent(); recoloca(); } else fit(); };
const leads = () => document.querySelectorAll('#lead button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.s === opt.lead)); leads();
$('lead').onclick = e => { const s = e.target.dataset.s; if (s) { opt.lead = +s; store.set('ajustes', opt); leads(); } };
for (const [id, k] of [['oHard', 'hard'], ['oMix', 'mix'], ['oRadio', 'radio'], ['oChispa', 'chispa']]) { $(id).checked = opt[k]; $(id).onchange = () => { opt[k] = $(id).checked; Voz.radio = opt.radio; store.set('ajustes', opt); }; }
$('bTest').onclick = async e => { e.preventDefault(); await Voz.unlock(opt.mix); Voz.say(['100', 'D3', 'cierra', 'enlaza', 'I5']); };

/* ---------- Sorpréndeme: una vuelta con curvas que acaba donde empieza ---------- */
let vueltas = [], turno = 0;
const mueve = (a, g, m) => { const k = Math.PI / 180; return [a[0] + m * Math.cos(g * k) / 111100, a[1] + m * Math.sin(g * k) / (111300 * Math.cos(a[0] * k))]; };
function puntua(r, D) { // curvas por km, con más valor para las medias; resta carretera repetida, cambios de sentido y pueblos
  const visto = new Map(); let rep = 0; r.pts.forEach((p, i) => { const k = Math.round(p[0] / 25) + ',' + Math.round(p[1] / 25), v = visto.get(k); if (v == null) visto.set(k, i); else if (i - v > 60) rep++; });
  const n = r.len / 1000, val = r.ev.reduce((s, e) => s + (e.t === 'C' ? [0, 2, 3.5, 4, 3, 1.8, .8][e.g] : e.t === 'U' ? -25 : e.t === 'R' ? -2.5 : e.t === 'X' ? -1 : 0), 0) / n;
  r.rep = rep / r.pts.length; return val * (1 - r.rep * 1.6) - Math.abs(Math.log(r.len / D)) * 5;
}
async function sorprende() {
  const T = ++turno, min = opt.vuelta; to = { name: 'Sorpréndeme', sub: '', loop: true }; from = null; plans = {}; vueltas = []; R = null; mode = 'curvy'; await ready; map.getSource('ruta').setData(EMPTY); map.getSource('curvas').setData(EMPTY);
  show('plan'); $('pName').textContent = 'Buscando curvas…'; $('pFrom').textContent = me ? 'Desde tu ubicación' : 'Buscando tu ubicación…'; $('sum').innerHTML = '<div class="spin"></div>'; $('hist').innerHTML = ''; $('bGo').disabled = $('bSim').disabled = true; shut(); segs();
  let a; try { a = [...await here()]; } catch (e) { if (T === turno) fail(e.code === 1 ? 'No tengo permiso para ver tu ubicación.' : 'El GPS no responde todavía. Reintenta.'); return; }
  const D = min * 700, s = D / 4.7, giro = Math.random() * 60; let mal = 0; // unos 42 km/h de media por carretera de curvas
  for (let k = 0; k < 6 && mal < 2; k++) { if (T !== turno) return; $('pFrom').textContent = `Probando la ruta ${k + 1} de 6`; const via = [mueve(a, giro + k * 60, s), mueve(a, giro + k * 60 + 60, s)]; try { const r = await ask(a, a, true, null, via); r.via = via; r.nota = puntua(r, D); if (r.len > D * .5 && r.len < D * 1.8) vueltas.push(r); } catch { mal++; } }
  if (T !== turno || $('plan').hidden) return; if (!vueltas.length) return fail(mal ? 'Los servidores de rutas no responden ahora mismo.' : 'No he encontrado una buena vuelta desde aquí. Prueba con otra duración.');
  vueltas.sort((x, y) => y.nota - x.nota); ponVuelta(a);
}
function ponVuelta(a) { const r = vueltas.shift(); R = r; to = { name: `Vuelta de ${Math.round(r.len / 1000)} km`, sub: `${r.ev.filter(e => e.t === 'C').length} curvas`, ll: a, loop: true, via: r.via }; plans = { curvy: r }; guardaReciente(to); $('pName').textContent = to.name; $('pFrom').textContent = 'Sale y acaba en tu ubicación'; shut(); segs(); paintPlan(); draw(); fit(); extras(r); }
$('bLoop').onclick = () => sorprende(); $('bOtra').onclick = () => vueltas.length ? ponVuelta(to.ll) : sorprende();
$('durs').onclick = e => { const m = +e.target.dataset.m; if (m) { opt.vuelta = m; store.set('ajustes', opt); sorprende(); } };

/* ---------- Avisos vuestros: gravilla, baches… ---------- */
const AVISO = { gravilla: 'Gravilla', bache: 'Bache', peligro: 'Peligro', animales: 'Animales', radar: 'Radar' }; let marca = null, flagT;
function cierraFlag() { $('flag').hidden = true; $('bFlag').hidden = false; clearTimeout(flagT); }
$('bFlag').onclick = () => { if (!run) return; marca = { pos, ll: at(pos), h: Math.round((head(pos) + 360) % 360) }; $('flag').hidden = false; $('bFlag').hidden = true; clearTimeout(flagT); flagT = setTimeout(cierraFlag, 8000); }; // cuenta dónde estabas al tocar, no al elegir
$('flag').onclick = ev => { const b = ev.target.closest('button'); if (!b || !marca) return; cierraFlag(); if (b.dataset.k) return void apunta(b.dataset.k);
  const C = R.ev.filter(e => e.t === 'C'), e = C.filter(e => e.d <= marca.pos + 10 && e.e > marca.pos - 200).pop() || C.find(e => e.d > marca.pos && e.d < marca.pos + 150); if (!e) return toast('No veo ninguna curva justo ahí');
  const g = Math.min(6, Math.max(1, e.g + +b.dataset.g)); if (g === e.g) return toast(`Ya es un ${g}`); e.g = g; if (g > 2) e.hair = false; guardaNota(e); draw(); toast(`Corregida: ${phrase(e).toLowerCase()}`); };
function apunta(k) { const a = { k, ll: marca.ll.map(x => +x.toFixed(5)), h: marca.h }, L = store.get('avisos', []).filter(x => x.k !== k || far(x.ll, a.ll) > 20); L.push(a); store.set('avisos', L.slice(-500)); const e = metAviso(R, a); if (e) { said.add(e); R.ev.sort((x, y) => x.d - y.d); } toast(`${AVISO[k]}: apuntado`); }

/* ---------- Radares fijos, el tiempo en la ruta y tramos guardados ---------- */
let RAD; const cargaRadares = () => RAD ??= fetch('radares.json').then(r => r.json()).then(({ p }) => { const C = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', n = i => C.indexOf(p[i]) << 12 | C.indexOf(p[i + 1]) << 6 | C.indexOf(p[i + 2]), L = []; for (let i = 0; i < p.length; i += 6) L.push([n(i) / 1e4 + 27, n(i + 3) / 1e4 - 19]); return L; }).catch(() => (RAD = null, []));
async function radares(r) { // lista oficial de la DGT, con 11 m de precisión
  if (r.rad) return; r.rad = true; const la = r.line.map(p => p[0]), lo = r.line.map(p => p[1]), min = a => a.reduce((x, y) => Math.min(x, y)), max = a => a.reduce((x, y) => Math.max(x, y)), [a, b, c, d] = [min(la) - .001, max(la) + .001, min(lo) - .001, max(lo) + .001]; let n = 0;
  for (const p of await cargaRadares()) { if (p[0] < a || p[0] > b || p[1] < c || p[1] > d) continue; const q = r.pr.xy(p); let m = 40, k = -1; r.pts.forEach((x, i) => { const z = Math.hypot(x[0] - q[0], x[1] - q[1]); if (z < m) { m = z; k = i; } }); if (k >= 0 && !r.ev.some(e => e.k === 'radar' && Math.abs(e.apex - k * 5) < 150)) { r.ev.push({ t: 'A', k: 'radar', d: Math.max(0, k * 5 - 5), e: k * 5 + 15, apex: k * 5 }); n++; } }
  if (n) { r.ev.sort((x, y) => x.d - y.d); if (R === r) { shown = undefined; if (!$('notes').hidden) notes(); } }
}
const CLIMA = { nieve: ['Nieve', '#2a6fb0'], hielo: ['Posible hielo', '#2a6fb0'], lluvia: ['Lluvia', '#2f6f86'], mojado: ['Suelo mojado', '#2f6f86'], niebla: ['Niebla', '#5b6670'], viento: ['Viento fuerte', '#5b6670'], seco: ['Seco', '#26323b'] };
async function tiempo(r) { // previsión en cada zona a la hora a la que pasarías
  const pinta = () => { if (R !== r || !r.clima) return; const c = $('clima'); c.textContent = r.clima.txt; c.style.background = CLIMA[r.clima.k][1]; const nuevo = c.hidden; c.hidden = false; sheetPad(); if (nuevo && !$('plan').hidden && $('notes').hidden && !run) fit(300); }; if (r.clima) return pinta(); if (R === r) $('clima').hidden = true; if (r.met) return; r.met = true;
  try {
    const N = Math.min(8, Math.max(2, Math.ceil(r.len / 8000) + 1)), D = Array.from({ length: N }, (_, i) => r.len * i / (N - 1)), P = D.map(d => r.pr.ll(r.pts[Math.min(r.pts.length - 1, Math.round(d / 5))]));
    const j = await pide(`https://api.open-meteo.com/v1/forecast?latitude=${P.map(p => p[0].toFixed(3))}&longitude=${P.map(p => p[1].toFixed(3))}&hourly=temperature_2m,relative_humidity_2m,precipitation,snowfall,soil_temperature_0cm,visibility,wind_gusts_10m&timeformat=unixtime&past_hours=12&forecast_hours=${Math.min(24, Math.ceil(r.time / 3600) + 2)}`, 9000), now = Date.now() / 1000;
    const Z = (Array.isArray(j) ? j : [j]).map((x, i) => { const h = x.hourly, t = now + r.time * i / (N - 1); let k = h.time.findIndex(s => s + 3600 > t); if (k < 0) k = h.time.length - 1; const sum = (a, n) => a.slice(Math.max(0, k - n), k + 1).reduce((s, v) => s + (v || 0), 0), T = h.temperature_2m[k], S = h.soil_temperature_0cm?.[k] ?? T;
      const q = h.snowfall[k] >= .1 ? 'nieve' : (S <= .5 || T <= 1) && (sum(h.precipitation, 12) >= .2 || h.relative_humidity_2m[k] >= 92) ? 'hielo' : h.precipitation[k] >= .2 ? 'lluvia' : sum(h.precipitation, 3) >= .3 ? 'mojado' : h.visibility?.[k] != null && h.visibility[k] < 800 ? 'niebla' : h.wind_gusts_10m[k] >= 65 ? 'viento' : 'seco'; return { q, T: Math.round(T), d: D[i] }; });
    const k = Object.keys(CLIMA).find(c => Z.some(z => z.q === c)), z = Z.filter(z => z.q === k), T = Z.map(z => z.T), g = Math.min(...T) === Math.max(...T) ? `${T[0]}°` : `${Math.min(...T)}° a ${Math.max(...T)}°`, n = d => Math.round(d / 1000), a = Math.max(0, z[0].d - r.len / (N - 1) / 2), b = Math.min(r.len, z.at(-1).d + r.len / (N - 1) / 2);
    r.clima = { k, txt: k === 'seco' ? `Previsión: seco, ${g}` : `Previsión: ${CLIMA[k][0].toLowerCase()}${n(b) - n(a) >= n(r.len) - 1 ? '' : ','} ${n(b) - n(a) >= n(r.len) - 1 ? 'en toda la ruta' : `km ${n(a)} a ${n(b)}`}, ${g}` }; pinta();
  } catch { r.met = false; }
}
function tesela(la, lo, z) { const n = 2 ** z, s = Math.sin(la * Math.PI / 180); return [Math.floor((lo + 180) / 360 * n), Math.floor((.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n)]; }
async function bajaMapa(r, dice) { // el mapa de alrededor de la ruta, para verlo sin cobertura
  const src = map.getSource('openmaptiles'), url = src?.tiles?.[0]; if (!url || !window.caches) return 0; const S = new Set();
  for (let i = 0; i < r.pts.length; i += 20) for (const [x, y] of [[0, 0], [700, 700], [-700, 700], [700, -700], [-700, -700]]) { const [a, o] = r.pr.ll([r.pts[i][0] + x, r.pts[i][1] + y]); for (let z = 6; z <= 14; z++) S.add([z, ...tesela(a, o, z)].join('/')); }
  const L = [...S], c = await caches.open('copiloto-tramos-1'); let n = 0, mal = 0; await Promise.all([fetch('https://tiles.openfreemap.org/styles/dark'), src.url && fetch(src.url)]).catch(() => {});
  await Promise.all(Array.from({ length: 6 }, async () => { while (L.length) { const k = L.pop(); try { if (!await c.match('/_t/' + k)) { const [z, x, y] = k.split('/'), q = await fetch(url.replace('{z}', z).replace('{x}', x).replace('{y}', y)); if (!q.ok && q.status !== 204) throw 0; await c.put('/_t/' + k, new Response(await q.arrayBuffer(), { headers: { 'content-type': 'application/x-protobuf' } })); } } catch { mal++; } n++; if (n % 8 === 0) dice(Math.round(n / S.size * 100)); } }));
  return mal / S.size;
}
$('bSave').onclick = async () => {
  if (!R) return; const b = $('bSave'), G = guardados();
  if (to.id) { store.set('tramos', G.filter(t => t.id !== to.id)); if (G.length <= 1) window.caches?.delete('copiloto-tramos-1'); delete to.id; to.sub = ''; segs(); return toast('Quitado de guardados'); }
  if (R.len > 200000) return toast('Es demasiado largo para guardarlo: máximo 200 km'); const r = R, t = to; b.disabled = true; b.textContent = 'Guardando…';
  const o = { id: 't' + Date.now().toString(36), name: t.name, sub: `${km(r.len)}, ${r.ev.filter(e => e.t === 'C').length} curvas`, ll: t.ll, via: t.via, loop: t.loop, m: mode, time: Math.round(r.time), line: Motor.encode(r.line), X: r.X, B: r.ev.filter(e => e.t === 'B').map(e => e.apex) }; store.set('tramos', [o, ...G].slice(0, 25));
  if (!guardados().some(x => x.id === o.id)) { segs(); return toast('No queda sitio en el móvil para guardarlo'); } navigator.storage?.persist?.().catch?.(() => {}); t.id = o.id;
  const mal = await bajaMapa(r, p => { if (to === t) b.textContent = `Mapa ${p} %`; }).catch(() => 1); if (to === t) segs(); toast(mal > .05 ? 'Ruta y notas guardadas, pero falta parte del mapa. Con mejor cobertura, quítalo y guárdalo otra vez' : 'Guardado: funciona sin cobertura', 5000);
};
async function abreGuardado(id) {
  const t = guardados().find(t => t.id === id); if (!t) return; turno++; to = { id, name: t.name, sub: t.sub, ll: t.ll, via: t.via, loop: t.loop }; mode = t.m; vueltas = []; await ready; const line = Motor.decode(t.line), r = ficha(line, t.X, t.time); from = { name: 'la salida del tramo', ll: line[0] };
  r.alt = navigator.onLine === false || t.B.length > 0; r.ev.push(...t.B.map(d => ({ t: 'B', d: d - 15, e: d + 15, apex: d }))); r.ev.sort((a, b) => a.d - b.d); R = r; plans = { [mode]: r }; show('plan'); $('pName').textContent = t.name; $('pFrom').textContent = 'Guardado en este móvil'; shut(); segs(); paintPlan(); draw(); fit(); extras(r);
}

/* ---------- Compartir un tramo por enlace ---------- */
const KS = ['gravilla', 'bache', 'peligro', 'animales'], n5 = p => p.map(x => Math.round(x * 1e5));
function enlace() {
  const o = { v: 1, n: to.name, a: n5(R.line[0]), b: n5(to.ll), m: mode, l: to.loop ? 1 : 0, w: (to.via || []).map(n5), c: R.ev.filter(e => e.t === 'C' && e.g !== e.g0).map(e => [...n5(e.ll), e.side, e.g]), x: R.ev.filter(e => e.a).map(e => [...n5(e.a.ll), e.a.h ?? -1, KS.indexOf(e.k)]) };
  return `${location.origin}${location.pathname}#t=` + btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
$('bShare').onclick = async () => { if (!R) return; const url = enlace(), n = R.ev.filter(e => e.t === 'C').length; if (!from) toast('El enlace lleva tu punto de salida: pásalo solo a quien quieras', 5000);
  try { if (navigator.share) await navigator.share({ title: to.name, text: `${to.name}: ${km(R.len)} y ${n} curvas`, url }); else { await navigator.clipboard.writeText(url); toast(from ? 'Enlace copiado' : 'Enlace copiado. Ojo: lleva tu punto de salida', 5000); } } catch (e) { if (e.name !== 'AbortError') toast('No se ha podido compartir'); } };
function abreTramo(txt) { // el enlace viene de fuera: no se usa nada sin comprobarlo
  const m = /#t=([\w-]+)/.exec(txt); if (!m) return false;
  try {
    const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))), P = p => { const [a, b] = p.map(x => x / 1e5); if (!(Math.abs(a) <= 85 && Math.abs(b) <= 180)) throw 0; return [a, b]; };
    const desde = { name: 'la salida del tramo', ll: P(o.a) }, p = { name: String(o.n || 'Tramo').slice(0, 60), sub: 'Tramo compartido', ll: P(o.b), desde, m: o.m === 'fast' ? 'fast' : 'curvy', ...(o.l ? { loop: true } : {}), via: (o.w || []).slice(0, 6).map(P) };
    let N = store.get('notas', []), A = store.get('avisos', []), n = 0;
    for (const [a, b, s, g] of (o.c || []).slice(0, 400)) if (/^[ID]$/.test(s) && g >= 1 && g <= 6) { const ll = P([a, b]); N = N.filter(f => !(f.s === s && far(f.ll, ll) < 25)); N.push({ ll, s, g: Math.round(g) }); n++; }
    for (const [a, b, h, k] of (o.x || []).slice(0, 400)) if (KS[k]) { const ll = P([a, b]); if (!A.some(x => x.k === KS[k] && far(x.ll, ll) < 20)) A.push({ k: KS[k], ll, h: h >= 0 && h <= 360 ? h : null }); n++; }
    store.set('notas', N); store.set('avisos', A.slice(-500)); goTo(p); if (n) toast(`Tramo con ${n} ${n === 1 ? 'apunte' : 'apuntes'} de tu copiloto`); return true;
  } catch { toast('Ese enlace no es de un tramo válido'); return false; }
}
const miraEnlace = () => { if (/^#t=/.test(location.hash)) { const h = location.hash; history.replaceState(null, '', location.pathname); abreTramo(h); } }; addEventListener('hashchange', miraEnlace);

/* ---------- Tu coche ---------- */
const FLECHA = '<svg viewBox="0 0 46 46" width="46" height="46"><path d="M23 4 39 40 23 32 7 40z" fill="#ff4a1c" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg>', LADO = 136;
let cocheOk = false, cargando, meH = null, giraT = 0;
const cargaCoche = () => cargando ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'coche.js'; s.onload = ok; s.onerror = no; document.head.append(s); }).then(() => Promise.all(['italic 800 20px Barlow', '700 20px Barlow'].map(f => document.fonts.load(f)))).then(() => { const c = lienzoDe(8, 8); Coche.pinta(c, opt.coche === 'flecha' ? 'rally' : opt.coche); cocheOk = true; }).catch(() => { cocheOk = false; cargando = null; throw 0; }); // sin 3D se queda la flecha
const lienzoDe = (w, h) => { const c = document.createElement('canvas'), k = Math.min(3, devicePixelRatio || 1); c.width = Math.round(w * k); c.height = Math.round(h * k); c.style.cssText = `width:${w}px;height:${h}px`; return c; };
function dibuja(cv, giro, inclina, fuego = 0) { giro = ((giro + 540) % 360) - 180; const k = opt.coche + (opt.color[opt.coche] || ''); if (!fuego && !cv.f && cv.k === k && Math.abs(cv.g - giro) < .7 && Math.abs(cv.i - inclina) < 1) return; cv.k = k; cv.g = giro; cv.i = inclina; cv.f = fuego; try { Coche.pinta(cv, opt.coche, { color: opt.color[opt.coche], giro, inclina, alto: -.25, fuego }); } catch { cocheOk = false; } }
// Petardeos: al levantar el pie y, muy de vez en cuando, porque sí. Dos o tres llamaradas cortas
let petT = -1e9, petN = 0, petV = 0, petU = 0; const quieto = matchMedia('(prefers-reduced-motion:reduce)');
const petardea = () => { petT = performance.now(); petN = 2 + Math.floor(Math.random() * 3); };
const llama = () => { const t = performance.now() - petT, k = Math.floor(t / 170); return k >= petN || quieto.matches ? 0 : Math.max(0, 1 - (t - k * 170) / 120) * (k ? .75 : 1); };
function escape(v, now) { if (now - petU < 1100) return; const a = (v - petV) / ((now - petU) / 1000); petV = v; petU = now; const s = (now - petT) / 1000; if (v > 7 && s > 8 && (a < -1.2 && Math.random() < .6 || s > 20 && Math.random() < .05)) petardea(); }
function hazPuck() {
  const d = document.createElement('div'), car = cocheOk && opt.coche !== 'flecha'; let m;
  if (car) { const cv = lienzoDe(LADO, LADO); d.className = 'puck car'; d.append(cv); dibuja(cv, 0, 58); m = new maplibregl.Marker({ element: d, rotationAlignment: 'viewport', pitchAlignment: 'viewport', offset: [0, 5] }); m.cv = cv; }
  else { d.className = 'puck'; d.innerHTML = FLECHA; m = new maplibregl.Marker({ element: d, rotationAlignment: 'map', pitchAlignment: 'map' }); }
  return m;
}
function meCar(h) { // fuera de la ruta también vas en tu coche, si te estás moviendo
  meH = h; if (!meMark) return; const e = meMark.getElement(), car = h != null && cocheOk && opt.coche !== 'flecha', a = car ? 'viewport' : 'map';
  e.classList.toggle('car', car); if (meMark.getRotationAlignment() !== a) { meMark.setRotationAlignment(a); meMark.setPitchAlignment(a); }
  if (car) { if (!e.cv) e.append(e.cv = lienzoDe(LADO, LADO)); meMark.setRotation(0); dibuja(e.cv, h - map.getBearing(), Math.max(15, map.getPitch())); } else if (h != null) meMark.setRotation(h);
}
function garaje() {
  const L = [['flecha', 'Flecha'], ...(cocheOk ? Coche.MODELOS : [])]; $('gList').innerHTML = L.map(([id, n]) => `<button data-c="${id}" aria-pressed="${opt.coche === id}"><span></span>${n}</button>`).join('');
  $('gList').querySelectorAll('button').forEach(b => { const id = b.dataset.c, s = b.firstChild; if (id === 'flecha') s.innerHTML = FLECHA; else { const c = lienzoDe(84, 58); Coche.pinta(c, id, { color: opt.color[id], giro: 215, inclina: 72, zoom: 1.3 }); s.append(c); } });
  const col = cocheOk && !['flecha', 'rally'].includes(opt.coche); $('gCol').hidden = !col; if (col) $('gCol').innerHTML = Coche.COLORES.map((c, i) => `<button data-k="${c}" style="background:${c}" aria-label="Color ${i + 1}" aria-pressed="${(opt.color[opt.coche] || Coche.base(opt.coche)) === c}"></button>`).join('');
  $('gView').hidden = opt.coche === 'flecha' || !cocheOk;
}
let gG = 215, gDrag = null; const gv = $('gView');
gv.onpointerdown = e => { petardea(); gDrag = e.clientX; gv.setPointerCapture(e.pointerId); }; gv.onpointermove = e => { if (gDrag != null) { gG -= (e.clientX - gDrag) * .6; gDrag = e.clientX; } }; gv.onpointerup = gv.onpointercancel = () => gDrag = null;
function gira(t) { if ($('garage').hidden) return; requestAnimationFrame(gira); const dt = Math.min(60, t - giraT); if (dt < 30) return; giraT = t; if (gv.hidden) return; const k = Math.min(2, devicePixelRatio || 1), w = Math.round(gv.clientWidth * k), h = Math.round(gv.clientHeight * k); if (!w) return; if (gv.width !== w || gv.height !== h) { gv.width = w; gv.height = h; } if (gDrag == null && !matchMedia('(prefers-reduced-motion:reduce)').matches) gG += dt * .022; Coche.pinta(gv, opt.coche, { color: opt.color[opt.coche], giro: gG, inclina: 73, zoom: 1.75, fuego: llama() }); }
$('bCar').onclick = async () => { back = $('plan').hidden ? 'home' : 'plan'; show('garage'); $('gList').innerHTML = '<div class="spin"></div>'; $('gCol').hidden = gv.hidden = true; try { await cargaCoche(); } catch { toast('No se han podido cargar los coches. Te dejo la flecha.'); } if ($('garage').hidden) return; garaje(); sheetPad(); recoloca(); requestAnimationFrame(gira); };
$('bCarOk').onclick = () => { show(back); if (back === 'home') { paintRecent(); recoloca(); } else fit(); };
$('gList').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; opt.coche = b.dataset.c; store.set('ajustes', opt); garaje(); if (meH != null) meCar(meH); };
$('gCol').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; opt.color[opt.coche] = b.dataset.k; store.set('ajustes', opt); garaje(); };

/* ---------- En marcha ---------- */
let said, shown, fix, prev, off, wake, cam, mute = false, lastRe = 0, lost = false;
const sung = e => e.t !== 'C' || !opt.hard || e.g <= 4;
function near(ll, a = 0, b = R.pts.length, h = null) { // si la ruta pasa dos veces por el mismo sitio, manda el sentido en que vas y lo que llevas hecho
  const q = R.pr.xy(ll); let m = 1e9, i = 0, o = 1e9; for (let n = Math.max(0, a); n < Math.min(R.pts.length, b); n++) { const d = Math.hypot(R.pts[n][0] - q[0], R.pts[n][1] - q[1]); if (d > m) continue; const c = d + Math.min(20, Math.abs(n * 5 - pos) * .004) + (h != null && giroDif(head(n * 5), h) > 100 ? 60 : 0); if (c < m) { m = c; i = n; o = d; } } return { d: i * 5, off: o }; }
const head = d => { const i = Math.min(R.pts.length - 2, Math.max(0, Math.round(d / 5))), a = R.pts[i], b = R.pts[Math.min(R.pts.length - 1, i + 5)]; return Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI; };
const at = d => { const f = Math.min(R.pts.length - 1.001, Math.max(0, d / 5)), i = Math.floor(f), t = f - i, a = R.pts[i], b = R.pts[i + 1]; return R.pr.ll([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); };
function glyph(e) {
  const G = $('glyph'); if (!e) return void (G.innerHTML = '');
  if (e.t === 'R') return void (G.innerHTML = '<circle cx="0" cy="-58" r="27" fill="none" stroke="#fff" stroke-width="14"/><path d="M0 4v-34" stroke="#fff" stroke-width="14"/>');
  if (e.t === 'A') return void (G.innerHTML = '<path d="M0-98 52-8H-52z" fill="none" stroke="#fff" stroke-width="12" stroke-linejoin="round"/><path d="M0-66v26M0-24v1" stroke="#fff" stroke-width="12" stroke-linecap="round"/>');
  if (e.t === 'B') return void (G.innerHTML = '<path d="M-52-8c30 0 32-78 52-78s22 78 52 78" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round"/>');
  if (e.t !== 'C') return void (G.innerHTML = `<path transform="scale(${e.side === 'I' ? -1 : 1} 1)" d="${e.t === 'X' ? 'M-24 2v-42a22 22 0 0 1 22-22h34M12-86l24 24-24 24' : e.t === 'U' ? 'M22 2v-58a22 22 0 0 0-44 0v34M-42-42l20 20 20-20' : 'M-14 2v-40l28-28v-26M-6-82l20-20 20 20'}" fill="none" stroke="#fff" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>`);
  const a = Math.max(0, Math.round(e.d / 5) - 6), b = Math.min(R.pts.length - 1, Math.round(e.e / 5) + 6), p = R.pts.slice(a, b + 1), o = p[0], h = head(a * 5) * Math.PI / 180;
  let l = p.map(([x, y]) => { x -= o[0]; y -= o[1]; return [x * Math.cos(h) - y * Math.sin(h), -(x * Math.sin(h) + y * Math.cos(h))]; });
  const xs = l.map(v => v[0]), ys = l.map(v => v[1]), X = [Math.min(...xs), Math.max(...xs)], Y = [Math.min(...ys), Math.max(...ys)], s = Math.min(94 / (X[1] - X[0] || 1), 92 / (Y[1] - Y[0] || 1));
  l = l.map(([x, y]) => [((x - (X[0] + X[1]) / 2) * s).toFixed(1), ((y - (Y[0] + Y[1]) / 2) * s - 50).toFixed(1)]); const z = l.length, [p1, p2] = [l[Math.max(0, z - 4)], l[z - 1]], an = Math.atan2(p2[1] - p1[1], p2[0] - p1[0]) * 180 / Math.PI;
  G.innerHTML = `<polyline points="${l.map(v => v.join()).join(' ')}" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/><path transform="translate(${p2}) rotate(${an})" d="M-9-15 9 0-9 15" fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>`;
}
function hud(v) {
  const i = R.ev.findIndex(e => e.e > pos && sung(e)), e = R.ev[i];
  if (e !== shown || !e) {
    shown = e; glyph(e); document.documentElement.style.setProperty('--tone', tone(e)); const N = $('n');
    N.className = e?.t === 'C' ? 'num' : 'w'; N.textContent = !e ? 'Recto' : e.t === 'C' ? e.g : e.t === 'R' ? `Salida ${e.n}` : /^[A-Z]{1,3}-?\d+\w?$/.test(e.road) ? e.road : { X: 'Cruce', S: 'Salida', F: 'Sigue', M: 'Entra', U: 'Vuelta', B: 'Rasante', A: AVISO[e.k] }[e.t];
    $('side').textContent = !e ? 'Hasta el final' : e.t === 'C' ? cap(e.hair ? 'horquilla' : e.side === 'I' ? 'izquierda' : 'derecha') + (e.mod === 'cierra' ? ' se cierra' : e.mod === 'abre' ? ' se abre' : e.long ? ' larga' : '') : e.t === 'R' ? 'Rotonda' : e.t === 'M' ? 'Incorporación' : e.t === 'B' ? 'Sin visibilidad' : e.t === 'A' ? e.k === 'radar' ? 'Fijo, según la DGT' : 'Aviso vuestro' : e.side === 'I' ? 'Izquierda' : 'Derecha';
    let last = e, k = 0; $('next').innerHTML = e ? R.ev.slice(i + 1).filter(sung).slice(0, 3).map(n => { const g = Math.max(0, n.d - last.e); last = n; return `<div class="cond" style="background:${tone(n)}">${icon(n)}${n.t === 'C' ? n.g : n.t === 'R' ? n.n + 'ª' : ''}<small>${g < 30 ? 'enlaza' : km(g)}</small></div>`; }).join('') : '';
  }
  const m = e ? e.d - pos : R.len - pos; $('dist').innerHTML = m > 8 ? (m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} <small>km</small>` : `${m >= 100 ? Math.round(m / 10) * 10 : Math.round(m / 5) * 5} <small>m</small>`) : 'Ya';
  $('kmh').textContent = Math.round(v * 3.6); const l = Math.max(0, R.len - pos); $('left').textContent = km(l);
}
const canta = e => sung(e) && (e.t !== 'B' || Voz.has('rasante')); // en pantalla sale siempre; en voz, solo si está grabada
function sing(v) { // canta con margen, encadena lo que viene pegado y acaba con los metros hasta la siguiente curva
  const i = R.ev.findIndex(e => !said.has(e) && e.d > pos - 5 && canta(e)); if (i < 0) return; const e = R.ev[i], m = e.d - pos; if (m > Math.max(45, v * opt.lead + (e.t === 'C' ? 15 : e.k === 'radar' ? 250 : 50))) return;
  const antes = R.ev.slice(0, i).filter(canta).pop(), k = [...(e.t === 'C' && e.g <= 2 && e.d - (antes ? antes.e : 0) > 250 ? [opt.chispa && Voz.rec('leche') && m > v * 5.5 && Math.random() < .3 ? 'leche' : 'ojo'] : []), ...(m >= 28 ? [String(Voz.near(m))] : []), ...keys(e)]; said.add(e); let last = e, n = 1;
  for (let j = i + 1; j < R.ev.length && n < 4; j++) { const x = R.ev[j]; if (!canta(x)) continue; const g = x.d - last.e; if (g > Math.max(60, v * 3)) { if (last.t === 'C' && g >= 70 && g < 1200) k.push(String(Voz.near(g))); break; } if (g < 25) { if (last.t === 'C' && x.t === 'C') k.push('enlaza'); } else k.push(String(Voz.near(g))); k.push(...keys(x)); said.add(x); last = x; n++; }
  Voz.say(k); run.van = (run.van || 0) + n;
}
function chispa(v) { // «vaya carretera más guapa»: una vez por salida, tras muchas curvas y sin nada cerca
  if (!opt.chispa || run.guapa || (run.van || 0) < 25 || !Voz.rec('guapa') || R.ev.some(e => e.d > pos && e.d < pos + Math.max(250, v * 12))) return; run.guapa = true; Voz.say(['guapa']);
}
async function reroute(ll, h) {
  if (Date.now() - lastRe < 15000) return; lastRe = Date.now(); $('st').textContent = 'Recalculando…'; Voz.say(['recalcula']);
  try { const V = run.via || to.via || [], rest = V.filter(p => near(p).d > pos + 300), r = await ask(ll, to.ll, mode === 'curvy', h, rest); if (!run) return; run.via = rest; R = r; reset(); draw(); extras(r); $('st').textContent = 'Ruta nueva'; } catch { $('st').textContent = 'Fuera de la ruta'; }
}
function reset() { said = new Set(); shown = undefined; fix = prev = null; off = 0; pos = 0; run.from = null; }
function onFix(p) {
  if (!run) return; const c = p.coords, t = performance.now(), ll = [c.latitude, c.longitude]; if (c.accuracy > 80) { $('st').textContent = 'GPS flojo'; return; }
  let v = c.speed; if (v == null || v < 0) { v = prev ? far(prev.ll, ll) / Math.max(.3, (t - prev.t) / 1000) : 0; if (v > 70) v = 0; }
  if (lost) { lost = false; Voz.say(['gps']); }
  let n = fix ? near(ll, Math.round(fix.d / 5) - 20, Math.round((fix.d + v * (t - fix.t) / 1000) / 5) + 60) : null;
  const h = c.heading >= 0 && v > 3 ? c.heading : prev && far(prev.ll, ll) > 8 ? Math.atan2((ll[1] - prev.ll[1]) * Math.cos(ll[0] * Math.PI / 180), ll[0] - prev.ll[0]) * 180 / Math.PI : null; if (!n || n.off > 45) { const g = near(ll, 0, R.pts.length, h); if (!n || g.off < 30) n = g; }
  if (n.off < 45) run.dentro = true; else if (!run.dentro && from) { prev = { ll, t }; $('st').textContent = `A ${km(n.off)} de la ruta`; return; } // aún no has llegado a la salida: no se recalcula
  const wrong = h != null && v > 4 && Math.abs(((h - head(n.d) + 540) % 360) - 180) > 120;
  prev = { ll, t };
  if (n.off > Math.max(45, c.accuracy * 1.5) || wrong) { off++; if (off >= 3 && (v > 2 || off > 8)) { off = 0; reroute(ll, h == null ? null : (h + 360) % 360); } else if (n.off > 45) $('st').textContent = `A ${km(n.off)} de la ruta`; if (n.off > 45) fix = null; return; }
  off = 0; fix = { d: n.d, v, t }; $('st').textContent = c.accuracy > 30 ? 'GPS flojo' : to.name;
}
let lastT = 0, lastHud = 0;
function frame(now) {
  if (!run) return; requestAnimationFrame(frame); const dt = Math.min(.25, (now - lastT) / 1000); lastT = now; let v = 0;
  if (run.sim) { const e = R.ev.find(e => e.e > pos && e.d - pos < 70), lim = !e ? 22 : e.t === 'C' ? Math.min(22, Math.sqrt(3 * Math.max(12, e.r))) : e.t === 'R' ? 7 : e.t === 'X' ? 6 : 16; run.v += Math.max(-4 * dt, Math.min(2.5 * dt, lim - run.v)); pos += run.v * dt * run.x; v = run.v; }
  else if (fix) { const age = (performance.now() - fix.t) / 1000; v = fix.v; if (age > 8 && !lost) { lost = true; $('st').textContent = 'Sin señal de GPS'; Voz.say(['singps']); } const want = fix.d + v * Math.min(age, 4); pos = Math.abs(want - pos) > 60 ? want : pos + (want - pos) * Math.min(1, dt * 6) + 0; }
  else return;
  run.from ??= pos; const h = head(pos + 8), dh = ((h - cam + 540) % 360) - 180; cam = cam == null || isNaN(dh) ? h : cam + dh * Math.min(1, dt * 3.5); const [la, lo] = at(pos), port = innerHeight > innerWidth || innerHeight > 520;
  puck.setLngLat([lo, la]); if (puck.cv) { escape(v, now); dibuja(puck.cv, h - cam, 58, llama()); } else puck.setRotation(h); map.jumpTo({ center: [lo, la], bearing: cam, pitch: 58, zoom: 17.3 - Math.min(1.3, v / 25), padding: port ? { top: innerHeight * .5, bottom: 90, left: 0, right: 0 } : { left: innerWidth * .46, top: 120, right: 0, bottom: 60 } });
  if (now - lastHud > 100) { lastHud = now; if (run.sim || v > 1.5) { sing(v); chispa(v); } hud(v); if (pos >= R.len - 25 && pos - run.from > 150) { Voz.say([to.loop && Voz.rec('vuelta') ? 'vuelta' : 'fin']); finish(); } }
}
async function lock() { try { wake = await navigator.wakeLock.request('screen'); } catch { wake = null; } } document.addEventListener('visibilitychange', () => { if (document.hidden) return; Voz.vuelve(); if (run) { lock(); if (!run.sim && fix) { fix = null; lost = true; $('st').textContent = 'Buscando GPS…'; } } if (gpsState !== 'no') gpsOn(); fresh(); }); // el iPhone corta el GPS al salir de la app: se vuelve a encender
const fresh = () => fetch('version.json', { cache: 'no-store' }).then(r => r.json()).then(j => { if (j.v !== VER && !run && sessionStorage.getItem('v') !== j.v) { sessionStorage.setItem('v', j.v); location.reload(); } }).catch(() => {});
async function start(sim) {
  const p = Voz.unlock(opt.mix); run = { sim, v: 0, x: 1 }; Voz.marcha(true); lost = false; cam = null; reset(); window.dicho = []; lock(); show('drive'); $('bFast').hidden = !sim; $('bFast').textContent = '×1'; $('st').textContent = sim ? 'Simulación' : 'Buscando GPS…'; meMark?.remove(); meMark = null; zoomed = false;
  puck?.remove(); puck = hazPuck(); const [la, lo] = at(0); puck.setLngLat([lo, la]).addTo(map); hud(0);
  await Promise.race([p, new Promise(r => setTimeout(r, 2000))]).catch(() => {}); if (!run) return; { const k = { hielo: 'hielo', nieve: 'hielo', lluvia: 'mojado', mojado: 'mojado' }[R.clima?.k]; Voz.say(['listo', ...(k && Voz.rec(k) ? ['ojo', k] : [])]); } // si la voz tarda en cargar, no retrasa la salida
  if (!sim) { gpsOn(); if (lastP && Date.now() - meT < 15000) onFix(lastP); }
  setTimeout(() => { if (run) { lastT = performance.now(); requestAnimationFrame(frame); } }, sim ? 1800 : 300);
}
function stop() { run = null; Voz.marcha(false); cierraFlag(); wake?.release?.(); wake = null; puck?.remove(); map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 }); show('plan'); fit(); }
Voz.alCortarse(m => { if (m) toast('El iPhone ha cortado la voz. Que el copiloto toque la pantalla', 30000); else if (/^El iPhone ha cortado/.test($('toast').textContent)) $('toast').hidden = true; });
function finish() { stop(); toast('Fin del tramo'); }
$('bGo').onclick = () => { if (from && me && far(me, from.ll) > 300 || from && !me) toast(`Sales desde ${from.name}: empezará a cantar cuando llegues a la ruta`, 6000); start(false); }; $('bSim').onclick = () => start(true); $('x').onclick = () => { Voz.hush(); stop(); };
$('bFast').onclick = () => { run.x = { 1: 2, 2: 5, 5: 1 }[run.x]; $('bFast').textContent = '×' + run.x; }; $('bMute').onclick = () => { mute = !mute; Voz.setMute(mute); $('bMute').setAttribute('aria-pressed', mute); };
// Al girar el móvil, el hueco del panel y el encuadre cambian: se recalcula todo, y otra vez cuando iOS termina de girar
let ancho = innerWidth, giros = [];
function recoloca() { scrollTo(0, 0); document.body.scrollTop = 0; if (!map) return; map.resize(); sheetPad(); if (run) return; if (!$('plan').hidden && R) return fit(0); map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 }); if (follow && me) { busy = 0; center('gira'); } }
addEventListener('resize', () => { sheetPad(); if (innerWidth === ancho) return; ancho = innerWidth; giros.forEach(clearTimeout); giros = [60, 400, 900].map(t => setTimeout(recoloca, t)); }); if (window.ResizeObserver) { const o = new ResizeObserver(sheetPad); for (const s of ['home', 'plan', 'opts', 'garage']) o.observe($(s), { box: 'border-box' }); } // la hoja puede crecer después (cartel de Netlify, recientes…)
if (opt.coche !== 'flecha') ready.then(() => cargaCoche()).catch(() => {});
paintRecent(); show('home'); setFollow(true); if (inApp) perm('otra'); gpsOn(); fresh(); miraEnlace();
window.C = { get me() { return me; }, get follow() { return follow; }, get R() { return R; }, get pos() { return pos; }, onFix, parse, ask, get run() { return run; } };
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
