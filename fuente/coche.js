// Coches 3D del Copiloto: diseños propios hechos con código, sin archivos de modelo.
// Cada coche sale de dos perfiles (carrocería y cabina) estirados a lo ancho; ventanas, faros y vinilos se pegan encima.
// Ejes: x = lado, y = arriba, z = hacia delante. Unidades: metros.
import * as T from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const S = {
  compacto: { // tres puertas de finales de los 90: corto, cuadrado y bajito
    w: .895, taper: .15, nose: .27, tail: .16, r: .335, rim: 'malla', zf: 1.27, zr: -1.24, sill: .19, flare: .045,
    body: [[-1.98, .3], [-2.06, .52], [-2.02, .76], [-1.88, .98], [-.9, .985], [.78, .92], [1.08, .89], [1.68, .8], [1.95, .68], [2.07, .5], [2.05, .27]],
    cab: { b: [-1.93, 1.12], t: [-1.36, .0], y0: .91, y1: 1.4, w0: .815, w1: .57, crown: .17 }, puertas: [[-.42, .74]], cortes: [-.5], alas: 'labio', escape: [-.53, -.44], color: '#7b8492'
  },
  familiar: { // cinco puertas de 2008: más alto y redondo
    w: .905, taper: .16, nose: .3, tail: .17, r: .345, rim: 'malla', zf: 1.34, zr: -1.3, sill: .22, flare: .035,
    body: [[-2.06, .32], [-2.15, .56], [-2.1, .82], [-1.96, 1.03], [-.9, 1.01], [.92, .95], [1.22, .92], [1.8, .84], [2.06, .72], [2.17, .53], [2.13, .29]],
    cab: { b: [-2.0, 1.26], t: [-1.42, .02], y0: .95, y1: 1.47, w0: .825, w1: .59, crown: .19 }, puertas: [[-.2, .8], [-1.1, -.28]], cortes: [-.24, -1.12], alas: 'visera', escape: [-.52], color: '#7b8492'
  },
  rally: { // cupé japonés de rallies: ancho, bajo y rotulado
    w: .88, taper: .15, nose: .3, tail: .14, r: .33, rim: 'rally', zf: 1.32, zr: -1.24, sill: .22, flare: .085,
    body: [[-2.1, .32], [-2.17, .55], [-2.12, .8], [-2.02, .94], [-1.2, .95], [.6, .88], [.95, .85], [1.6, .76], [2.0, .62], [2.16, .47], [2.14, .27]],
    cab: { b: [-1.72, 1.02], t: [-.86, .0], y0: .86, y1: 1.3, w0: .78, w1: .55, crown: .15 }, puertas: [[-.5, .74]], cortes: [-.6], alas: 'grande', escape: [.5], faros4: true, toma: true, color: '#f3f1ea'
  }
};

let gl, scene, cam, env, sombra, listo = {}, actual;
const M = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: .5, metalness: .1, ...o });
const NEGRO = M('#0b0d0f', { roughness: .75 }), GOMA = M('#121416', { roughness: .95, metalness: 0 }), VIDRIO = M('#0a1116', { roughness: .12, metalness: 0 });

function inicia() {
  const c = document.createElement('canvas'); gl = new T.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = .95; gl.setClearColor(0, 0);
  scene = new T.Scene(); const p = new T.PMREMGenerator(gl); env = p.fromScene(new RoomEnvironment(), .03).texture; scene.environment = env; VIDRIO.envMap = env; VIDRIO.envMapIntensity = .3; scene.environmentIntensity = .36; p.dispose();
  const s = new T.DirectionalLight('#fff', 1.6); s.position.set(-6, 5, -5); scene.add(s); const f = new T.DirectionalLight('#9ec5ff', .8); f.position.set(5, 3, 4); scene.add(f);
  cam = new T.PerspectiveCamera(17, 1, 1, 60);
  const k = document.createElement('canvas'); k.width = k.height = 128; const g = k.getContext('2d'), d = g.createRadialGradient(64, 64, 18, 64, 64, 64); d.addColorStop(0, 'rgba(0,0,0,.75)'); d.addColorStop(.6, 'rgba(0,0,0,.45)'); d.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = d; g.fillRect(0, 0, 128, 128);
  sombra = new T.Mesh(new T.PlaneGeometry(2.9, 5.6), new T.MeshBasicMaterial({ map: new T.CanvasTexture(k), transparent: true, depthWrite: false })); sombra.rotation.x = -Math.PI / 2; sombra.position.y = .005; scene.add(sombra);
}

const liso = (geo, a = .55) => toCreasedNormals(geo, a);
function estira(shape, w, bevel, steps) { // perfil (z,y) → volumen centrado en x
  const g = new T.ExtrudeGeometry(shape, { depth: 2 * (w - bevel), steps, curveSegments: 14, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 4 });
  g.translate(0, 0, -(w - bevel)); g.rotateY(-Math.PI / 2); return g;
}
function deforma(g, f) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = f(p.getX(i), p.getY(i), p.getZ(i)); p.setXYZ(i, ...v); } p.needsUpdate = true; return g; }

const EJES = { x: [2, 1, 0], y: [0, 2, 1], z: [0, 1, 2] }, CEL = .12;
function toca(malla, eje, sn, a, b) { // punto de chapa más exterior en (a,b), buscando solo en la casilla que toca
  const [ia, ib, id] = EJES[eje], ks = malla.userData.reja ??= {}, p = malla.geometry.attributes.position.array; let R = ks[eje];
  if (!R) { R = ks[eje] = new Map(); for (let t = 0; t < p.length; t += 9) { const A = [p[t + ia], p[t + 3 + ia], p[t + 6 + ia]], B = [p[t + ib], p[t + 3 + ib], p[t + 6 + ib]]; for (let x = Math.floor(Math.min(...A) / CEL); x <= Math.floor(Math.max(...A) / CEL); x++) for (let y = Math.floor(Math.min(...B) / CEL); y <= Math.floor(Math.max(...B) / CEL); y++) { const k = x * 1000 + y; R.has(k) ? R.get(k).push(t) : R.set(k, [t]); } } }
  let m = null; for (const t of R.get(Math.floor(a / CEL) * 1000 + Math.floor(b / CEL)) || []) { const x0 = p[t + ia], y0 = p[t + ib], x1 = p[t + 3 + ia] - x0, y1 = p[t + 3 + ib] - y0, x2 = p[t + 6 + ia] - x0, y2 = p[t + 6 + ib] - y0, D = x1 * y2 - x2 * y1; if (Math.abs(D) < 1e-12) continue; const u = ((a - x0) * y2 - x2 * (b - y0)) / D, v = (x1 * (b - y0) - (a - x0) * y1) / D; if (u < -1e-5 || v < -1e-5 || u + v > 1.00001) continue; const d = p[t + id] * (1 - u - v) + p[t + 3 + id] * u + p[t + 6 + id] * v; if (m == null || d * sn > m * sn) m = d; }
  return m;
}
function pega(mallas, eje, sentido, rect, mat, nx = 10, ny = 4, sep = .006, forma, tope = .2) { // proyecta un parche sobre la chapa: eje 'x' (lados), 'y' (arriba) o 'z' (delante y detrás)
  const pos = [], uv = [], idx = [], ok = [], [a0, a1, b0, b1] = rect, sn = eje === 'y' ? 1 : sentido, dir = new T.Vector3(eje === 'x' ? -sn : 0, eje === 'y' ? -1 : 0, eje === 'z' ? -sn : 0), [ia, ib, id] = EJES[eje];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    let u = i / nx, v = j / ny, a = a0 + (a1 - a0) * u, b = b0 + (b1 - b0) * v; if (forma) [a, b] = forma(u, v, a, b);
    let d = null; for (const m of mallas) { const q = toca(m, eje, sn, a, b); if (q != null && (d == null || q * sn > d * sn)) d = q; } ok.push(d != null); const q = [0, 0, 0]; q[ia] = a; q[ib] = b; q[id] = (d ?? 0) + sn * sep; pos.push(...q); uv.push(u, v);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const p = j * (nx + 1) + i, t = [p, p + 1, p + nx + 2, p + nx + 1]; for (const f of [[0, 1, 2], [0, 2, 3]]) { const e = eje === 'x' ? 0 : eje === 'y' ? 1 : 2, d = f.map(k => pos[t[k] * 3 + e]); if (f.every(k => ok[t[k]]) && Math.max(...d) - Math.min(...d) < tope) idx.push(...f.map(k => t[k])); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal; let t = 0; for (let i = 0; i < n.count; i++) t += n.getX(i) * dir.x + n.getY(i) * dir.y + n.getZ(i) * dir.z; if (t > 0) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; g.setIndex(idx); g.computeVertexNormals(); }
  const m = new T.Mesh(g, mat); return m;
}
function lienzo(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }

const brillo = (w, h, f, o = {}) => { const map = lienzo(w, h, f); return new T.MeshStandardMaterial({ map, roughness: .14, metalness: 0, envMap: env, envMapIntensity: .3, ...(o.luz ? { emissive: '#fff', emissiveMap: map, emissiveIntensity: o.luz } : {}) }); };
const fondoCristal = (g, w, h) => { const d = g.createLinearGradient(0, 0, 0, h); d.addColorStop(0, '#070b0e'); d.addColorStop(1, '#1b242b'); g.fillStyle = d; g.fillRect(0, 0, w, h); };
const asiento = (g, x, y, a, c = '#39434b') => { g.fillStyle = c; g.beginPath(); g.roundRect(x - a * .5, y, a, a * 1.6, a * .22); g.fill(); g.beginPath(); g.roundRect(x - a * .28, y - a * .42, a * .56, a * .36, a * .12); g.fill(); g.fillRect(x - a * .14, y - a * .1, a * .05, a * .14); g.fillRect(x + a * .09, y - a * .1, a * .05, a * .14); };
const reflejo = (g, w, h, x) => { g.fillStyle = 'rgba(190,215,230,.10)'; for (const [a, b] of [[0, .16], [.2, .05]]) { g.beginPath(); g.moveTo((x + a) * w, 0); g.lineTo((x + a + b) * w, 0); g.lineTo((x + a + b - .22) * w, h); g.lineTo((x + a - .22) * w, h); g.fill(); } };
const marco = (g, w, h, n) => { g.strokeStyle = '#030506'; g.lineWidth = n; g.strokeRect(0, 0, w, h); };
// lo que se ve a través de cada cristal
const cristal = (tipo, jaula) => brillo(tipo === 'lado' ? 384 : 768, 320, (g, w, h) => {
  fondoCristal(g, w, h);
  if (tipo === 'delante') { asiento(g, w * .3, h * .36, w * .17); asiento(g, w * .7, h * .36, w * .17); g.fillStyle = '#0d1317'; g.fillRect(0, h * .8, w, h * .2); g.strokeStyle = '#59656e'; g.lineWidth = 9; g.beginPath(); g.ellipse(w * .7, h * .83, w * .085, h * .17, 0, Math.PI, Math.PI * 2); g.stroke(); g.fillStyle = '#20292f'; g.beginPath(); g.roundRect(w * .45, h * .05, w * .1, h * .09, 8); g.fill(); }
  if (tipo === 'detras') { for (const x of [.24, .5, .76]) asiento(g, w * x, h * .62, w * .16, '#333d45'); g.strokeStyle = 'rgba(200,120,70,.28)'; g.lineWidth = 2; for (let i = 1; i < 9; i++) { g.beginPath(); g.moveTo(w * .05, h * i / 9); g.lineTo(w * .95, h * i / 9); g.stroke(); } }
  if (tipo === 'lado') asiento(g, w * .45, h * .42, w * .3);
  if (jaula) { g.strokeStyle = '#d9dcd8'; g.lineWidth = 11; g.beginPath(); if (tipo === 'lado') { g.moveTo(0, h); g.lineTo(w, h * .1); } else { g.moveTo(w * .08, h); g.lineTo(w * .92, h * .05); g.moveTo(w * .92, h); g.lineTo(w * .08, h * .05); } g.stroke(); }
  reflejo(g, w, h, tipo === 'lado' ? .55 : .3); marco(g, w, h, 14);
});
const optica = tipo => brillo(256, 160, (g, w, h) => { // u: de dentro hacia fuera
  const d = g.createLinearGradient(0, 0, 0, h); d.addColorStop(0, '#4d5a64'); d.addColorStop(1, '#98a6b0'); g.fillStyle = d; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 2; for (let i = 0; i < 16; i++) { g.beginPath(); g.moveTo(i * 17, 0); g.lineTo(i * 17 - 12, h); g.stroke(); }
  if (tipo === 'doble') { g.fillStyle = 'rgba(8,12,15,.86)'; g.fillRect(0, 0, w, h); for (const y of [.2, .62]) { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(w * .06, h * y, w * .88, h * .13, 8); g.fill(); } g.fillStyle = '#8fa0ac'; for (const x of [.18, .38, .58, .78]) g.fillRect(w * x - 12, h * .41, 24, h * .13); marco(g, w, h, 8); return; }
  if (tipo === 'led') { g.fillStyle = 'rgba(8,12,15,.82)'; g.fillRect(0, 0, w, h); for (const x of [.2, .42, .64]) { g.fillStyle = '#3a454d'; g.beginPath(); g.roundRect(w * x - 24, h * .24, 48, h * .36, 9); g.fill(); g.fillStyle = '#f4faff'; g.beginPath(); g.roundRect(w * x - 15, h * .31, 30, h * .22, 6); g.fill(); } g.fillStyle = '#fff'; g.fillRect(w * .04, h * .74, w * .9, h * .1); g.fillRect(w * .86, h * .2, w * .08, h * .6); marco(g, w, h, 8); return; }
  for (const [x, q] of [[.3, .33], [.68, .38]]) { for (const [k, c] of [[1.16, '#1a2127'], [1, '#dfe8ee'], [.8, '#8b99a4'], [.62, '#f6fbff'], [.3, '#ffffff']]) { g.fillStyle = c; g.beginPath(); g.arc(w * x, h * .5, h * q * k, 0, 7); g.fill(); } }
  g.fillStyle = '#ff9a2a'; g.fillRect(w * .93, h * .12, w * .07, h * .76); marco(g, w, h, 8);
}, { luz: .3 });
const piloto = tipo => brillo(192, 224, (g, w, h) => {
  g.fillStyle = '#a40d15'; g.fillRect(0, 0, w, h); if (tipo === 'arco') { g.fillStyle = '#4d060b'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ff3a40'; g.lineWidth = 24; g.beginPath(); g.moveTo(w * .1, h * .2); g.lineTo(w * .78, h * .2); g.lineTo(w * .78, h * .8); g.lineTo(w * .1, h * .8); g.stroke(); g.fillStyle = '#c9272d'; g.fillRect(w * .1, h * .42, w * .44, h * .15); marco(g, w, h, 9); return; } if (tipo === 'led') { g.fillStyle = '#4d060b'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff3a40'; g.fillRect(0, h * .2, w * .92, h * .2); g.fillRect(w * .76, h * .2, w * .16, h * .6); for (let i = 0; i < 6; i++) g.fillRect(w * (.05 + i * .115), h * .56, w * .07, h * .22); marco(g, w, h, 9); return; } g.fillStyle = '#ff3038'; if (tipo === 'ancho') { g.fillRect(w * .06, h * .16, w * .88, h * .3); g.fillStyle = '#ffb14a'; g.fillRect(w * .62, h * .58, w * .32, h * .26); g.fillStyle = '#f3f3f0'; g.fillRect(w * .06, h * .58, w * .24, h * .26); }
  else { g.beginPath(); g.arc(w * .5, h * .27, w * .32, 0, 7); g.fill(); g.fillStyle = '#ffd0d0'; g.beginPath(); g.arc(w * .5, h * .27, w * .13, 0, 7); g.fill(); g.fillStyle = '#ffb14a'; g.fillRect(w * .1, h * .56, w * .8, h * .14); g.fillStyle = '#f3f3f0'; g.fillRect(w * .1, h * .76, w * .8, h * .13); }
  g.strokeStyle = 'rgba(60,0,0,.35)'; g.lineWidth = 1.5; for (let i = 0; i < 20; i++) { g.beginPath(); g.moveTo(i * 10, 0); g.lineTo(i * 10, h); g.stroke(); } marco(g, w, h, 9);
}, { luz: .45 });
const rejilla = (nx, ny) => brillo(512, 128, (g, w, h) => { g.fillStyle = '#07090b'; g.fillRect(0, 0, w, h); g.strokeStyle = '#38424a'; g.lineWidth = 3; const a = w / nx, b = h / ny; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = (i + (j % 2) / 2) * a, y = j * b; g.beginPath(); g.moveTo(x - a / 2, y); g.lineTo(x, y - b / 2); g.lineTo(x + a / 2, y); g.lineTo(x, y + b / 2); g.closePath(); g.stroke(); } marco(g, w, h, 8); });

function rueda(tipo, r) { const cp = tipo === 'rally' ? '#c4151c' : '#4a5157';
  const g = new T.Group(), an = .21, neu = new T.LatheGeometry([[r * .62, -an / 2], [r * .93, -an / 2], [r, -an / 2 + .03], [r, an / 2 - .03], [r * .93, an / 2], [r * .62, an / 2]].map(p => new T.Vector2(...p)), 36); neu.rotateZ(Math.PI / 2); g.add(new T.Mesh(liso(neu, .7), GOMA));
  const color = tipo === 'rally' ? '#f4f4f2' : '#c6cbcf', met = M(color, { metalness: tipo === 'rally' ? .1 : .75, roughness: .3 });
  const fondo = new T.Mesh(new T.CylinderGeometry(r * .66, r * .66, an * .5, 32), NEGRO); fondo.rotation.z = Math.PI / 2; g.add(fondo);
  const aro = new T.Mesh(new T.TorusGeometry(r * .66, .02, 8, 40), met); aro.rotation.y = Math.PI / 2; aro.position.x = an / 2 - .012; g.add(aro);
  const disco = new T.Mesh(new T.CylinderGeometry(r * .5, r * .5, .02, 28), M('#7d8489', { metalness: .8, roughness: .4 })); disco.rotation.z = Math.PI / 2; disco.position.x = an * .25 + .012; g.add(disco); const pz = new T.Mesh(new T.BoxGeometry(.05, r * .34, r * .2), M(cp, { roughness: .4 })); pz.position.set(an * .25 + .02, r * .12, -r * .42); pz.rotation.x = -.3; pz.name = 'pinza'; g.add(pz); for (const q of [.76, .86]) { const l = new T.Mesh(new T.TorusGeometry(r * q, .003, 5, 40), M('#2a2e31', { roughness: .8 })); l.rotation.y = Math.PI / 2; l.position.x = an / 2 + .001; g.add(l); }
  if (tipo === 'malla') { // radios finos que se cruzan en X, con garganta pulida
    const pul = M('#dfe3e6', { metalness: .9, roughness: .15 }), N = 14, r0 = .05, r1 = r * .64; const boca = new T.Mesh(new T.CylinderGeometry(r * .66, r * .6, .04, 40, 1, true), pul); boca.material.side = T.DoubleSide; boca.rotation.z = Math.PI / 2; boca.position.x = an / 2 - .03; g.add(boca);
    for (let i = 0; i < N; i++) for (const sg of [-1, 1]) { const a = i / N * Math.PI * 2, b = a + sg * .42, p0 = new T.Vector3(0, Math.cos(a) * r0, Math.sin(a) * r0), p1 = new T.Vector3(0, Math.cos(b) * r1, Math.sin(b) * r1), d = p1.clone().sub(p0), m = new T.Mesh(new T.BoxGeometry(.018, d.length(), .013), met); m.position.copy(p0).addScaledVector(d, .5); m.position.x = an / 2 - .035 + sg * .003; m.rotation.x = Math.atan2(d.z, d.y); g.add(m); }
  }
  const n = { rally: 6 }[tipo] || 0, w = .062;
  for (let i = 0; i < n; i++) { const b = new T.Mesh(new T.BoxGeometry(.03, r * .66, w), met); b.geometry.translate(0, r * .33, 0); b.rotation.x = i / n * Math.PI * 2; b.position.x = an / 2 - .028; g.add(b); }
  const eje = new T.Mesh(new T.CylinderGeometry(.055, .06, .04, 20), met); eje.rotation.z = Math.PI / 2; eje.position.x = an / 2 - .02; g.add(eje); return g;
}

function monta(id, color) {
  const s = S[id], G = new T.Group(), pintura = M(color, { metalness: id === 'rally' ? .05 : .25, roughness: id === 'rally' ? .36 : .5 }), aR = s.r + .055, L1 = s.body.at(-1)[0], L0 = s.body[0][0];
  // Carrocería, con el hueco de las ruedas recortado en el perfil
  const h = new T.Shape(), P = s.body; h.moveTo(P[0][0] + .06, s.sill); h.lineTo(...P[0]);
  h.splineThru(P.slice(1, 4).map(p => new T.Vector2(...p))); for (const p of P.slice(4, 6)) h.lineTo(...p); h.splineThru(P.slice(6).map(p => new T.Vector2(...p))); h.lineTo(L1 - .08, s.sill);
  const dy = s.r - s.sill, da = Math.sqrt(aR * aR - dy * dy), an = Math.asin(-dy / aR); h.lineTo(s.zf + da, s.sill); h.absarc(s.zf, s.r, aR, -Math.abs(an) * Math.sign(dy), Math.PI + Math.abs(an) * Math.sign(dy), false); h.lineTo(s.zr + da, s.sill); h.absarc(s.zr, s.r, aR, -Math.abs(an) * Math.sign(dy), Math.PI + Math.abs(an) * Math.sign(dy), false); h.closePath();
  const planta = z => { const m = (L1 + L0) / 2, l = (L1 - L0) / 2, t = Math.max(0, (Math.abs(z - m) / l - .45) / .55); return 1 - s.taper * t * t; };
  const bg = deforma(new TessellateModifier(.26, 22).modify(estira(h, s.w, .07, 8)), (x, y, z) => { const k = Math.min(1, Math.abs(x) / s.w); let X = x * planta(z) * (y > .62 ? 1 - .16 * (y - .62) : 1 - .1 * (.62 - y)); let Z = z; if (z > 1.2) Z -= s.nose * k * k * (z - 1.2) / (L1 - 1.2); if (z < -1.5) Z += s.tail * k * k * (z + 1.5) / (L0 + 1.5); return [X, y + (y > .7 ? .03 * (1 - k * k) : 0), Z]; });
  const lb = liso(bg, .5), np = lb.attributes.normal, pp = lb.attributes.position, X = (y, z) => s.w * planta(z) * (y > .62 ? 1 - .16 * (y - .62) : 1 - .1 * (.62 - y)); // en los lados, la normal sale de la fórmula: sin aristas falsas
  const A = new T.Vector3(), B1 = new T.Vector3(), C1 = new T.Vector3();
  for (let t = 0; t < np.count; t += 3) { A.fromBufferAttribute(pp, t); B1.fromBufferAttribute(pp, t + 1).sub(A); C1.fromBufferAttribute(pp, t + 2).sub(A); const fx = B1.cross(C1).normalize().x; if (Math.abs(fx) < .93 && isFinite(fx) && B1.lengthSq() > .5) continue; for (let i = t; i < t + 3; i++) { const y = pp.getY(i), z = pp.getZ(i); if (Math.abs(pp.getX(i)) < X(y, z) * .93) continue; const v = new T.Vector3(1, -(X(y + .02, z) - X(y - .02, z)) / .04 + (y - .6) * .5, -(X(y, z + .05) - X(y, z - .05)) / .1).normalize(); np.setXYZ(i, Math.sign(pp.getX(i)) * v.x, v.y, v.z); } }
  const cuerpo = new T.Mesh(lb, pintura); G.add(cuerpo);
  // Cabina: del color del coche, con cristales encima
  const c = s.cab, cs = new T.Shape(); cs.moveTo(c.b[0], c.y0); cs.lineTo(c.t[0], c.y1 - .02); cs.quadraticCurveTo((c.t[0] + c.t[1]) / 2, c.y1 + .045, c.t[1], c.y1 - .015); cs.lineTo(c.b[1], c.y0); cs.closePath();
  const ancho = y => c.w0 + (c.w1 - c.w0) * (y - c.y0) / (c.y1 - c.y0), curva = (x, y, z) => { const k = Math.min(1, Math.abs(x) / c.w0), mid = (c.b[0] + c.b[1]) / 2; return [x * ancho(y) / c.w0, y - .03 * k * k * (y > c.y1 - .1 ? 1 : 0), z - Math.sign(z - mid) * c.crown * k * k * (Math.abs(z - mid) > .5 ? 1 : 0)]; };
  const cabina = new T.Mesh(liso(deforma(estira(cs, c.w0, .06, 10), curva), .45), pintura); G.add(cabina);
  const jaula = id === 'rally', VL = cristal('lado', jaula); G.updateMatrixWorld(true);
  const alt = c.y1 - c.y0, y0 = c.y0 + .1 * alt + .02, y1 = c.y1 - .15 * alt, zB = (y, e) => { const t = (y - c.y0) / alt; return c.b[e] + (c.t[e] - c.b[e]) * t; };
  // Parabrisas y luneta
  for (const [e, sn] of [[1, 1], [0, -1]]) G.add(pega([cabina], 'z', sn, [-1, 1, y0 - .02, y1 + .035], cristal(e ? 'delante' : 'detras', jaula), 14, 6, .008, (u, v, a, b) => [a * (ancho(b) - .1), b]));
  // Ventanas laterales, entre montantes
  const zc = s.cortes, tramos = [zc.length > 1 ? [zc[0] + .04, null] : [zc[0] + .04, null], zc.length > 1 ? [zc[1] + .04, zc[0] - .04] : [null, zc[0] - .05]]; if (zc.length > 1) tramos.push([null, zc[1] - .04]);
  for (const sd of [-1, 1]) for (const [a, b] of tramos) G.add(pega([cabina], 'x', sd, [0, 1, y0, y1], VL, 8, 5, .008, (u, v, _, y) => { const za = a ?? zB(y, 0) + .2, zb = b ?? zB(y, 1) - .15; return [za + (Math.max(za + .01, zb) - za) * u, y]; }));
  // Juntas de puertas, manillas y taloneras
  for (const sd of [-1, 1]) {
    for (const [a, b] of s.puertas) { for (const z of [a, b]) G.add(pega([cuerpo], 'x', sd, [z - .006, z + .006, .34, .9], NEGRO, 1, 8, .004)); G.add(pega([cuerpo], 'x', sd, [a, b, .335, .345], NEGRO, 6, 1, .004)); G.add(pega([cuerpo], 'x', sd, [a + .07, a + .22, .79, .82], id === 'rally' ? NEGRO : pintura.clone(), 3, 1, .02)); }
    G.add(pega([cuerpo], 'x', sd, [s.zr + aR + .02, s.zf - aR - .02, s.sill + .03, s.sill + .1], NEGRO, 8, 1, .006));
    for (const z of [s.zf, s.zr]) { // aletas y ruedas
      const t = new T.Mesh(new T.TorusGeometry(aR + .012, s.flare + .012, 10, 36, Math.PI * 1.08), pintura); t.rotation.y = Math.PI / 2; t.scale.set(1, 1, s.flare > .05 ? 1.15 : .8); t.geometry.rotateZ(-Math.PI * .04); t.position.set(sd * (s.w * planta(z) - .035), s.r, z); G.add(t);
      const hueco = new T.Mesh(new T.CylinderGeometry(aR + .01, aR + .01, .5, 28, 1, false, 0, Math.PI), NEGRO); hueco.rotation.z = Math.PI / 2; hueco.position.set(sd * (s.w * planta(z) - .32), s.r, z); G.add(hueco);
      const w = rueda(s.rim, s.r); if (sd < 0) w.rotation.y = Math.PI; w.position.set(sd * (s.w * planta(z) - .085 + s.flare * .5), s.r, z); G.add(w);
    }
    const r = new T.Mesh(new T.SphereGeometry(.1, 18, 12), pintura); r.scale.set(.95, .62, .55); r.position.set(sd * (c.w0 + .14), c.y0 + .12, zB(c.y0 + .1, 1) - .22); G.add(r); const re = new T.Mesh(new T.CircleGeometry(.07, 20), M('#8fa3b0', { metalness: 1, roughness: .1 })); re.scale.set(1.1, .7, 1); re.rotation.y = Math.PI; re.position.set(r.position.x, r.position.y, r.position.z - .056); G.add(re); const pt = new T.Mesh(new T.BoxGeometry(.12, .03, .05), NEGRO); pt.position.set(sd * (c.w0 + .04), r.position.y - .035, r.position.z); G.add(pt);
  }
  // Frontal
  const luz = M('#eef6ff', { emissive: '#cfe4ff', emissiveIntensity: .55, roughness: .12, metalness: .2 }), roja = M('#c3121a', { emissive: '#ff1a22', emissiveIntensity: .75, roughness: .2 });
  const F = (r, m, nx = 8, ny = 3, f) => G.add(pega([cuerpo], 'z', 1, r, m, nx, ny, .012, f)), B = (r, m, nx = 8, ny = 3, f) => G.add(pega([cuerpo, cabina], 'z', -1, r, m, nx, ny, .012, f));
  const LZ = optica({ compacto: 'led', familiar: 'doble' }[id]), PT = piloto({ rally: 'ancho', compacto: 'led', familiar: 'arco' }[id]), RJ = rejilla(30, 6), RB = rejilla(34, 5), yF = { compacto: .63, familiar: .69, rally: .56 }[id];
  for (const sd of [-1, 1]) {
    if (id === 'compacto') F([sd * .4, sd * .77, yF - .035, yF + .075], LZ, 12, 5, (u, v, a, b) => [a, b + .05 * u - .03 * (1 - u) * v]);
    else F(id === 'rally' ? [sd * .5, sd * .75, yF - .07, yF + .08] : [sd * .46, sd * .79, yF - .06, yF + .04], LZ, 10, 5, (u, v, a, b) => [a, b + (id === 'familiar' ? .035 : .035) * u + (v - .5) * -.05 * (1 - u)]);
    F([sd * .5, sd * .68, .33, .41], RB);
    const yT = { compacto: [.74, .86], familiar: [.66, .93], rally: [.68, .8] }[id], xT = { rally: .34, familiar: .46, compacto: .3 }[id]; B([sd * xT, sd * .77, ...yT], PT, 8, 5);
  }
  F([-.4, .4, yF - .05, yF + .045], RJ, 12, 3); F([-.44, .44, .32, .44], RB, 12, 3); if (id !== 'rally') for (const d of [-.018, .02]) F([-.4, .4, yF + d - .005, yF + d + .005], M('#59636b', { metalness: .8, roughness: .3 }), 10, 1);
  B([-.72, .72, .3, .4], NEGRO, 12, 2);
  const nom = { compacto: 'MARCOS', familiar: 'OLI', rally: 'RALLY JAPO' }[id], placa = new T.MeshStandardMaterial({ roughness: .5, map: lienzo(256, 56, (g, w, h) => { g.fillStyle = '#f5f5f0'; g.fillRect(0, 0, w, h); g.fillStyle = '#1746a0'; g.fillRect(0, 0, 26, h); g.fillStyle = '#111'; g.font = '700 46px Barlow,Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(nom, w / 2 + 12, h / 2 + 3); }) }), pl = placa.clone();
  G.add(cartel(cuerpo, placa, 0, .47, 1), cartel(cuerpo, pl, 0, id === 'rally' ? .55 : .58, -1));
  const eR = id === 'rally' ? .055 : .033, fuego = new T.Group(); fuego.visible = false; G.add(fuego); G.userData.fuego = fuego;
  for (const x of s.escape) {
    const e = new T.Mesh(new T.CylinderGeometry(eR, eR, .16, 18, 1, true), M('#cfd4d8', { metalness: 1, roughness: .2, side: T.DoubleSide })); e.rotation.x = Math.PI / 2; e.position.set(x, .27, L0 + .03); G.add(e);
    for (const [col, rr, l, o] of [['#ff5a0a', 3.4, 1.4, .6], ['#ffb52e', 2.3, 1, .85], ['#e8f3ff', 1.3, .55, 1]]) { const c = new T.Mesh(new T.LatheGeometry([[.001, 0], [.7, .1], [1, .3], [.62, .62], [.001, 1]].map(p => new T.Vector2(p[0] * eR * rr, p[1] * l)), 14), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: o, depthWrite: false, toneMapped: false })); c.rotation.x = -Math.PI / 2; c.position.set(x, .27, L0 - .04); c.renderOrder = 5 + (rr < 2) + (rr < 1); fuego.add(c); }
  }
  // Alerones
  if (s.alas === 'grande') {
    const a = new T.Mesh(new T.BoxGeometry(1.5, .035, .3), pintura); a.position.set(0, 1.28, -1.98); a.rotation.x = -.12; G.add(a); const lt = new T.Mesh(new T.PlaneGeometry(1.4, .24), new T.MeshStandardMaterial({ roughness: .4, map: lienzo(1024, 176, (g, w, h) => { g.fillStyle = '#ff4a1c'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = 'italic 800 170px Barlow,Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('COPILOTO', w / 2, h / 2 + 10); }) })); lt.rotation.set(-Math.PI / 2 - .12, 0, Math.PI); lt.position.set(0, 1.302, -1.98); G.add(lt); for (const x of [-.74, .74]) { const l = new T.Mesh(new T.BoxGeometry(.025, .17, .34), M('#ff4a1c')); l.position.set(x, 1.27, -1.98); G.add(l); } for (const x of [-.5, .5]) { const l = new T.Mesh(new T.BoxGeometry(.03, .36, .14), NEGRO); l.position.set(x, 1.1, -1.95); G.add(l); }
  } else { const a = new T.Mesh(new T.BoxGeometry(1.08, .03, .2, 6), s.alas === 'labio' ? NEGRO : pintura); deforma(a.geometry, (x, y, z) => [x, y - .05 * x * x, z]); a.position.set(0, c.y1 - .012, c.t[0] - .03); a.rotation.x = -.2; G.add(a); }
  if (id !== 'rally') { const a = new T.Mesh(new T.CylinderGeometry(.006, .009, .3, 8), NEGRO); a.rotation.x = -.7; a.position.set(0, c.y1 + .12, c.t[0] + .12); G.add(a); }
  if (s.faros4) { const b = new T.Mesh(new T.BoxGeometry(1.16, .2, .1), NEGRO); b.position.set(0, .8, 1.86); b.rotation.x = -.1; G.add(b); for (const x of [-.43, -.15, .15, .43]) { const f = new T.Mesh(new T.CylinderGeometry(.115, .09, .1, 24), NEGRO); f.rotation.x = Math.PI / 2; f.position.set(x, .82, 1.92); G.add(f); const l = new T.Mesh(new T.CircleGeometry(.1, 24), M('#fff3c8', { emissive: '#ffd873', emissiveIntensity: .8, roughness: .15 })); l.position.set(x, .82, 1.973); G.add(l); } }
  if (s.toma) { const t = new T.Mesh(new T.BoxGeometry(.24, .05, .16), NEGRO); t.position.set(0, c.y1 + .02, -.05); G.add(t); for (const sd of [-1, 1]) for (const z of [s.zf, s.zr]) { const f = new T.Mesh(new T.BoxGeometry(.24, .26, .015), M('#ff4a1c', { roughness: .8 })); f.position.set(sd * .77, .2, z - aR - .07); G.add(f); } }
  if (id !== 'rally') {
    for (const sd of [-1, 1]) for (const z of [s.zf + aR + .05, s.zr - aR - .05]) G.add(pega([cuerpo], 'x', sd, [z - .005, z + .005, .42, .62], NEGRO, 1, 5, .004)); // unión de los paragolpes
    const tz = s.zr - .1; for (const [a, b, c1, d] of [[tz - .08, tz + .08, .87, .876], [tz - .08, tz + .08, .74, .746], [tz - .083, tz - .077, .74, .876], [tz + .077, tz + .083, .74, .876]]) G.add(pega([cuerpo], 'x', 1, [a, b, c1, d], NEGRO, 2, 1, .004)); // tapa del depósito
    for (const x of [-.42, .12]) G.add(pega([cabina], 'z', 1, [x, x + .44, y0 - .01, y0 + .012], NEGRO, 5, 1, .018, (u, v, a, b) => [a, b + .035 * u])); G.add(pega([cabina], 'z', -1, [-.02, .32, y0 + .01, y0 + .03], NEGRO, 4, 1, .02)); // limpias
    B([-.66, .66, .455, .465], NEGRO, 12, 1); G.add(pega([cuerpo, cabina], 'z', -1, [-.13, .13, c.y0 - .035, c.y0 - .01], NEGRO, 3, 1, .014)); // portón y tirador
    for (const sd of [-1, 1]) G.add(pega([cuerpo], 'y', 1, [sd * .62 - .005, sd * .62 + .005, 1.0, 1.7], NEGRO, 1, 8, .004)); G.add(pega([cuerpo], 'y', 1, [-.62, .62, 1.695, 1.705], NEGRO, 10, 1, .004)); // capó
  }
  if (id === 'rally') rotula(G, cuerpo, cabina, s);
  return G;
}
function sobre(malla, o, x, y, sn, sep) { o.position.set(x, y, (toca(malla, 'z', sn, x, y) ?? sn * 2) + sn * sep); if (sn < 0) o.rotation.y = Math.PI; return o; }
const cartel = (malla, mat, x, y, sn) => sobre(malla, new T.Mesh(new T.PlaneGeometry(.5, .11), mat), x, y, sn, .03);

function rotula(G, cuerpo, cabina, s) { // vinilo inventado: ninguna marca real
  const R = '#ff4a1c', K = '#14181b', C = '#2fc4d3', W = '#f3f1ea', v = (w, h, f) => new T.MeshStandardMaterial({ roughness: .3, metalness: .05, map: lienzo(w, h, f), transparent: true });
  const txt = (g, t, x, y, px, col, al = 'center', st = 'italic 800') => { g.font = `${st} ${px}px Barlow,"Arial Narrow",Arial`; g.textAlign = al; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(t, x, y); };
  const lado = esp => v(2048, 420, (g, w, h) => { // de la cola (izquierda) al morro (derecha) vistos desde un lado
    const X = z => (z + 1.88) / 3.76 * w, X2 = z => esp ? w - X(z) : X(z), pol = (c, p) => { g.fillStyle = c; g.beginPath(); p.forEach(([z, y], i) => g[i ? 'lineTo' : 'moveTo'](X2(z), y * h)); g.fill(); };
    pol(K, [[-2.05, 0], [-.95, 0], [-1.5, 1], [-2.05, 1]]); pol(R, [[-.95, 0], [-.7, 0], [-1.25, 1], [-1.5, 1]]); pol(C, [[-.62, 0], [-.55, 0], [-1.1, 1], [-1.17, 1]]); pol(R, [[2.05, .62], [.5, .8], [.4, 1], [2.05, 1]]); pol(K, [[2.05, .52], [.62, .72], [.6, .78], [2.05, .6]]);
    g.fillStyle = '#fff'; g.strokeStyle = K; g.lineWidth = 8; const q = X2(.12); g.beginPath(); g.roundRect(q - 150, h * .1, 300, h * .7, 16); g.fill(); g.stroke(); txt(g, '53', q - 8, h * .48, 270, K);
    txt(g, 'TAJUÑA RACING', X2(.12), h * .9, 48, K);
  });
  for (const sd of [-1, 1]) G.add(pega([cuerpo], 'x', sd, [-1.88, 1.88, .3, .9], lado(sd < 0 ? false : true), 100, 14, .012, (u, vv, a, b) => [sd < 0 ? a : -a, b], .12));
  G.add(pega([cuerpo], 'y', 1, [-.68, .68, 1.0, 1.98], v(1024, 720, (g, w, h) => { g.fillStyle = R; g.beginPath(); g.moveTo(0, h); g.lineTo(w * .36, h); g.lineTo(w * .1, 0); g.lineTo(0, 0); g.fill(); g.fillStyle = K; g.beginPath(); g.moveTo(w * .36, h); g.lineTo(w * .44, h); g.lineTo(w * .18, 0); g.lineTo(w * .1, 0); g.fill(); g.save(); g.translate(w * .66, h * .27); txt(g, '53', 0, 0, 260, K); g.restore(); }), 16, 14, .006, (u, vv, a, b) => [a, 2.98 - b]));
  G.add(pega([cabina], 'y', 1, [-.5, .5, -.84, -.16], v(1024, 700, (g, w, h) => { g.fillStyle = K; g.fillRect(0, 0, w, h); g.fillStyle = R; g.fillRect(0, h * .84, w, h * .16); g.fillStyle = C; g.fillRect(0, h * .79, w, h * .03); txt(g, '53', w / 2 - 14, h * .43, 480, '#fff'); }), 12, 10, .006, (u, vv, a, b) => [-a, b]));
  const c = s.cab; G.add(pega([cabina], 'z', 1, [-1, 1, c.y1 - .15, c.y1 - .075], v(1024, 90, (g, w, h) => { g.fillStyle = R; g.fillRect(0, 0, w, h); txt(g, 'COPILOTO', w / 2, h / 2 + 4, 82, '#fff'); }), 14, 3, .02, (u, vv, a, b) => [a * .5, b]));
}

function pide(id, color) {
  if (!gl) inicia(); const k = id + (id === 'rally' ? '' : color || S[id].color); if (!listo[k]) { listo[k] = monta(id, id === 'rally' ? S.rally.color : color || S[id].color); listo[k].visible = false; scene.add(listo[k]); }
  if (actual) actual.visible = false; actual = listo[k]; actual.visible = true; return actual;
}
// Dibuja un coche en un <canvas>. giro: grados respecto a «hacia arriba en la pantalla»; inclina: 0 = desde el cielo, 60 = casi a ras
function pinta(cv, id, { color, giro = 0, inclina = 58, zoom = 1, alto = .55, fondo = true, fuego = 0 } = {}) {
  pide(id, color); const w = cv.width, h = cv.height, c = gl.domElement; if (c.width !== w || c.height !== h) gl.setSize(w, h, false);
  actual.rotation.y = -giro * Math.PI / 180; sombra.rotation.z = -giro * Math.PI / 180; sombra.visible = fondo;
  const f = actual.userData.fuego; f.visible = fuego > .02; if (f.visible) f.children.forEach((c, i) => { const j = .8 + Math.random() * .4; c.scale.set(.75 + fuego * .4, Math.max(.05, fuego * j), .75 + fuego * .4); });
  const a = inclina * Math.PI / 180, d = 17.5 / zoom; cam.aspect = w / h; cam.position.set(0, alto + d * Math.cos(a), -d * Math.sin(a)); cam.up.set(0, Math.sin(a), Math.cos(a)); cam.lookAt(0, alto, 0); cam.updateProjectionMatrix();
  gl.render(scene, cam); const x = cv.getContext('2d'); x.clearRect(0, 0, w, h); x.drawImage(c, 0, 0);
}
export const MODELOS = [['compacto', 'Marcos'], ['familiar', 'Oli'], ['rally', 'Rally japo']];
export const COLORES = ['#7b8492', '#a9b0b6', '#15191c', '#f1f1ec', '#1e4fa3', '#c4151c', '#1d6b43'];
export const base = id => S[id].color;
export { pinta };
