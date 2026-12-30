// Coches 3D del Copiloto: diseños propios hechos con código, sin archivos de modelo.
// Cada coche sale de dos perfiles (carrocería y cabina) estirados a lo ancho; ventanas, faros y vinilos se pegan encima.
// Ejes: x = lado, y = arriba, z = hacia delante. Unidades: metros.
import * as T from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const S = {
  compacto: { // tres puertas de finales de los 90: corto, cuadrado y bajito
    w: .87, taper: .1, nose: .13, tail: .07, r: .315, rim: 'malla', zf: 1.27, zr: -1.24, sill: .2, flare: .035,
    body: [[-2.02, .3], [-2.05, .5], [-2.0, .72], [-1.93, .95], [-.9, .965], [.72, .93], [1.0, .9], [1.7, .8], [1.93, .7], [2.0, .52], [2.0, .3]],
    cab: { b: [-1.96, .92], t: [-1.62, -.02], y0: .9, y1: 1.4, w0: .8, w1: .6, crown: .1 }, puertas: [[-.42, .74]], cortes: [-.5], alas: 'labio', escape: [-.53, -.44], color: '#6f767c'
  },
  familiar: { // cinco puertas de 2008: más alto y redondo
    w: .89, taper: .13, nose: .24, tail: .12, r: .325, rim: 'malla', zf: 1.34, zr: -1.3, sill: .22, flare: .02,
    body: [[-2.05, .32], [-2.12, .55], [-2.08, .78], [-1.96, 1.0], [-.9, .99], [.8, .95], [1.15, .92], [1.75, .8], [2.0, .66], [2.1, .5], [2.08, .3]],
    cab: { b: [-1.98, 1.2], t: [-1.55, .1], y0: .94, y1: 1.5, w0: .82, w1: .6, crown: .16 }, puertas: [[-.2, .8], [-1.1, -.28]], cortes: [-.24, -1.12], alas: 'visera', escape: [-.52], color: '#9aa1a7'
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
  scene = new T.Scene(); const p = new T.PMREMGenerator(gl); env = p.fromScene(new RoomEnvironment(), .03).texture; scene.environment = env; VIDRIO.envMap = env; VIDRIO.envMapIntensity = .3; scene.environmentIntensity = .42; p.dispose();
  const s = new T.DirectionalLight('#fff', 1.9); s.position.set(-6, 5, -5); scene.add(s); const f = new T.DirectionalLight('#9ec5ff', .8); f.position.set(5, 3, 4); scene.add(f);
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

function pega(mallas, eje, sentido, rect, mat, nx = 10, ny = 4, sep = .006, forma, tope = .2) { // proyecta un parche sobre la chapa: eje 'x' (lados), 'y' (arriba) o 'z' (delante y detrás)
  const ray = new T.Raycaster(), pos = [], uv = [], idx = [], ok = [], [a0, a1, b0, b1] = rect, dir = new T.Vector3(eje === 'x' ? -sentido : 0, eje === 'y' ? -1 : 0, eje === 'z' ? -sentido : 0);
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    let u = i / nx, v = j / ny, a = a0 + (a1 - a0) * u, b = b0 + (b1 - b0) * v; if (forma) [a, b] = forma(u, v, a, b);
    const o = eje === 'x' ? new T.Vector3(sentido * 4, b, a) : eje === 'y' ? new T.Vector3(a, 5, b) : new T.Vector3(a, b, sentido * 5); ray.set(o, dir); const h = ray.intersectObjects(mallas, false)[0];
    ok.push(!!h); const q = h ? h.point.addScaledVector(dir, -sep) : o; pos.push(q.x, q.y, q.z); uv.push(u, v);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const p = j * (nx + 1) + i, t = [p, p + 1, p + nx + 2, p + nx + 1]; for (const f of [[0, 1, 2], [0, 2, 3]]) { const e = eje === 'x' ? 0 : eje === 'y' ? 1 : 2, d = f.map(k => pos[t[k] * 3 + e]); if (f.every(k => ok[t[k]]) && Math.max(...d) - Math.min(...d) < tope) idx.push(...f.map(k => t[k])); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal; let t = 0; for (let i = 0; i < n.count; i++) t += n.getX(i) * dir.x + n.getY(i) * dir.y + n.getZ(i) * dir.z; if (t > 0) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; g.setIndex(idx); g.computeVertexNormals(); }
  const m = new T.Mesh(g, mat); return m;
}
function lienzo(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }

function rueda(tipo, r) {
  const g = new T.Group(), an = .21, neu = new T.LatheGeometry([[r * .62, -an / 2], [r * .93, -an / 2], [r, -an / 2 + .03], [r, an / 2 - .03], [r * .93, an / 2], [r * .62, an / 2]].map(p => new T.Vector2(...p)), 36); neu.rotateZ(Math.PI / 2); g.add(new T.Mesh(liso(neu, .7), GOMA));
  const color = tipo === 'rally' ? '#f4f4f2' : '#c6cbcf', met = M(color, { metalness: tipo === 'rally' ? .1 : .75, roughness: .3 });
  const fondo = new T.Mesh(new T.CylinderGeometry(r * .66, r * .66, an * .5, 32), NEGRO); fondo.rotation.z = Math.PI / 2; g.add(fondo);
  const aro = new T.Mesh(new T.TorusGeometry(r * .66, .02, 8, 40), met); aro.rotation.y = Math.PI / 2; aro.position.x = an / 2 - .012; g.add(aro);
  const disco = new T.Mesh(new T.CylinderGeometry(r * .5, r * .5, .02, 28), M('#7d8489', { metalness: .8, roughness: .4 })); disco.rotation.z = Math.PI / 2; disco.position.x = an * .25 + .012; g.add(disco);
  if (tipo === 'malla') { // radios finos que se cruzan en X, con garganta pulida
    const pul = M('#dfe3e6', { metalness: .9, roughness: .15 }), N = 14, r0 = .05, r1 = r * .64; const boca = new T.Mesh(new T.CylinderGeometry(r * .66, r * .6, .04, 40, 1, true), pul); boca.material.side = T.DoubleSide; boca.rotation.z = Math.PI / 2; boca.position.x = an / 2 - .03; g.add(boca);
    for (let i = 0; i < N; i++) for (const sg of [-1, 1]) { const a = i / N * Math.PI * 2, b = a + sg * .42, p0 = new T.Vector3(0, Math.cos(a) * r0, Math.sin(a) * r0), p1 = new T.Vector3(0, Math.cos(b) * r1, Math.sin(b) * r1), d = p1.clone().sub(p0), m = new T.Mesh(new T.BoxGeometry(.018, d.length(), .013), met); m.position.copy(p0).addScaledVector(d, .5); m.position.x = an / 2 - .035 + sg * .003; m.rotation.x = Math.atan2(d.z, d.y); g.add(m); }
  }
  const n = { rally: 6 }[tipo] || 0, w = .062;
  for (let i = 0; i < n; i++) { const b = new T.Mesh(new T.BoxGeometry(.03, r * .66, w), met); b.geometry.translate(0, r * .33, 0); b.rotation.x = i / n * Math.PI * 2; b.position.x = an / 2 - .028; g.add(b); }
  const eje = new T.Mesh(new T.CylinderGeometry(.055, .06, .04, 20), met); eje.rotation.z = Math.PI / 2; eje.position.x = an / 2 - .02; g.add(eje); return g;
}

function monta(id, color) {
  const s = S[id], G = new T.Group(), pintura = M(color, { metalness: id === 'rally' ? .05 : .4, roughness: .36 }), aR = s.r + .055, L1 = s.body.at(-1)[0], L0 = s.body[0][0];
  // Carrocería, con el hueco de las ruedas recortado en el perfil
  const h = new T.Shape(), P = s.body; h.moveTo(P[0][0] + .06, s.sill); h.lineTo(...P[0]);
  h.splineThru(P.slice(1, 4).map(p => new T.Vector2(...p))); for (const p of P.slice(4, 6)) h.lineTo(...p); h.splineThru(P.slice(6).map(p => new T.Vector2(...p))); h.lineTo(L1 - .08, s.sill);
  const dy = s.r - s.sill, da = Math.sqrt(aR * aR - dy * dy), an = Math.asin(-dy / aR); h.lineTo(s.zf + da, s.sill); h.absarc(s.zf, s.r, aR, -Math.abs(an) * Math.sign(dy), Math.PI + Math.abs(an) * Math.sign(dy), false); h.lineTo(s.zr + da, s.sill); h.absarc(s.zr, s.r, aR, -Math.abs(an) * Math.sign(dy), Math.PI + Math.abs(an) * Math.sign(dy), false); h.closePath();
  const planta = z => { const m = (L1 + L0) / 2, l = (L1 - L0) / 2, t = Math.max(0, (Math.abs(z - m) / l - .45) / .55); return 1 - s.taper * t * t; };
  const bg = deforma(estira(h, s.w, .07, 10), (x, y, z) => { const k = Math.min(1, Math.abs(x) / s.w); let X = x * planta(z) * (y > .62 ? 1 - .16 * (y - .62) : 1 - .1 * (.62 - y)); let Z = z; if (z > 1.2) Z -= s.nose * k * k * (z - 1.2) / (L1 - 1.2); if (z < -1.5) Z += s.tail * k * k * (z + 1.5) / (L0 + 1.5); return [X, y + (y > .7 ? .03 * (1 - k * k) : 0), Z]; });
  const lb = liso(bg, .5), np = lb.attributes.normal, pp = lb.attributes.position, X = (y, z) => s.w * planta(z) * (y > .62 ? 1 - .16 * (y - .62) : 1 - .1 * (.62 - y)); // en los lados, la normal sale de la fórmula: sin aristas falsas
  for (let i = 0; i < np.count; i++) if (Math.abs(np.getX(i)) > .9) { const y = pp.getY(i), z = pp.getZ(i), v = new T.Vector3(1, -(X(y + .02, z) - X(y - .02, z)) / .04 + (y - .6) * .5, -(X(y, z + .05) - X(y, z - .05)) / .1).normalize(); np.setXYZ(i, Math.sign(np.getX(i)) * v.x, v.y, v.z); }
  const cuerpo = new T.Mesh(lb, pintura); G.add(cuerpo);
  // Cabina: del color del coche, con cristales encima
  const c = s.cab, cs = new T.Shape(); cs.moveTo(c.b[0], c.y0); cs.lineTo(c.t[0], c.y1 - .02); cs.quadraticCurveTo((c.t[0] + c.t[1]) / 2, c.y1 + .045, c.t[1], c.y1 - .015); cs.lineTo(c.b[1], c.y0); cs.closePath();
  const ancho = y => c.w0 + (c.w1 - c.w0) * (y - c.y0) / (c.y1 - c.y0), curva = (x, y, z) => { const k = Math.min(1, Math.abs(x) / c.w0), mid = (c.b[0] + c.b[1]) / 2; return [x * ancho(y) / c.w0, y - .03 * k * k * (y > c.y1 - .1 ? 1 : 0), z - Math.sign(z - mid) * c.crown * k * k * (Math.abs(z - mid) > .5 ? 1 : 0)]; };
  const cabina = new T.Mesh(liso(deforma(estira(cs, c.w0, .06, 10), curva), .45), pintura); G.add(cabina);
  const todo = [cuerpo, cabina]; G.updateMatrixWorld(true);
  const alt = c.y1 - c.y0, y0 = c.y0 + .1 * alt + .02, y1 = c.y1 - .15 * alt, zB = (y, e) => { const t = (y - c.y0) / alt; return c.b[e] + (c.t[e] - c.b[e]) * t; };
  // Parabrisas y luneta
  for (const [e, sn] of [[1, 1], [0, -1]]) G.add(pega([cabina], 'z', sn, [-1, 1, y0 - .02, y1 + .035], VIDRIO, 14, 6, .008, (u, v, a, b) => [a * (ancho(b) - .1), b]));
  // Ventanas laterales, entre montantes
  const zc = s.cortes, tramos = [zc.length > 1 ? [zc[0] + .04, null] : [zc[0] + .04, null], zc.length > 1 ? [zc[1] + .04, zc[0] - .04] : [null, zc[0] - .05]]; if (zc.length > 1) tramos.push([null, zc[1] - .04]);
  for (const sd of [-1, 1]) for (const [a, b] of tramos) G.add(pega([cabina], 'x', sd, [0, 1, y0, y1], VIDRIO, 8, 5, .008, (u, v, _, y) => { const za = a ?? zB(y, 0) + .2, zb = b ?? zB(y, 1) - .15; return [za + (Math.max(za + .01, zb) - za) * u, y]; }));
  // Juntas de puertas, manillas y taloneras
  for (const sd of [-1, 1]) {
    for (const [a, b] of s.puertas) { for (const z of [a, b]) G.add(pega([cuerpo], 'x', sd, [z - .006, z + .006, .34, .9], NEGRO, 1, 8, .004)); G.add(pega([cuerpo], 'x', sd, [a, b, .335, .345], NEGRO, 6, 1, .004)); G.add(pega([cuerpo], 'x', sd, [a + .07, a + .22, .79, .82], id === 'rally' ? NEGRO : pintura.clone(), 3, 1, .02)); }
    G.add(pega([cuerpo], 'x', sd, [s.zr + aR + .02, s.zf - aR - .02, s.sill + .03, s.sill + .1], NEGRO, 8, 1, .006));
    for (const z of [s.zf, s.zr]) { // aletas y ruedas
      const t = new T.Mesh(new T.TorusGeometry(aR + .012, s.flare + .012, 10, 36, Math.PI * 1.08), pintura); t.rotation.y = Math.PI / 2; t.scale.set(1, 1, s.flare > .05 ? 1.15 : .8); t.geometry.rotateZ(-Math.PI * .04); t.position.set(sd * (s.w * planta(z) - .035), s.r, z); G.add(t);
      const hueco = new T.Mesh(new T.CylinderGeometry(aR + .01, aR + .01, .5, 28), NEGRO); hueco.rotation.z = Math.PI / 2; hueco.position.set(sd * (s.w * planta(z) - .32), s.r, z); G.add(hueco);
      const w = rueda(s.rim, s.r); if (sd < 0) w.rotation.y = Math.PI; w.position.set(sd * (s.w * planta(z) - .085 + s.flare * .5), s.r, z); G.add(w);
    }
    const r = new T.Mesh(new T.SphereGeometry(.1, 18, 12), pintura); r.scale.set(.95, .62, .55); r.position.set(sd * (c.w0 + .14), c.y0 + .12, zB(c.y0 + .1, 1) - .22); G.add(r); const re = new T.Mesh(new T.CircleGeometry(.07, 20), M('#8fa3b0', { metalness: 1, roughness: .1 })); re.scale.set(1.1, .7, 1); re.rotation.y = Math.PI; re.position.set(r.position.x, r.position.y, r.position.z - .056); G.add(re);
  }
  // Frontal
  const luz = M('#eef6ff', { emissive: '#cfe4ff', emissiveIntensity: .55, roughness: .12, metalness: .2 }), roja = M('#c3121a', { emissive: '#ff1a22', emissiveIntensity: .75, roughness: .2 }), ambar = M('#ff9a2a', { emissive: '#ff8a10', emissiveIntensity: .3 });
  const F = (r, m, nx = 8, ny = 3, f) => G.add(pega([cuerpo], 'z', 1, r, m, nx, ny, .012, f)), B = (r, m, nx = 8, ny = 3, f) => G.add(pega([cuerpo, cabina], 'z', -1, r, m, nx, ny, .012, f));
  const yF = { compacto: .635, familiar: .64, rally: .56 }[id];
  for (const sd of [-1, 1]) {
    if (id === 'compacto') { F([sd * .42, sd * .72, yF - .075, yF + .065], NEGRO); for (const x of [.5, .645]) { const f = new T.Mesh(new T.CircleGeometry(.056, 22), luz); G.add(sobre(cuerpo, f, sd * x, yF - .005, 1, .022)); } }
    else F([sd * (id === 'rally' ? .5 : .44), sd * .75, yF - .07, yF + .08], luz, 8, 4, (u, v, a, b) => [a, b + (id === 'familiar' ? .06 : .035) * u + (v - .5) * -.05 * (1 - u)]);
    F([sd * .5, sd * .68, .33, .41], id === 'compacto' ? ambar : NEGRO);
    const yT = { compacto: [.64, .84], familiar: [.72, .98], rally: [.68, .8] }[id], xT = id === 'rally' ? .34 : .54; B([sd * xT, sd * .77, ...yT], roja, 6, 4); if (id === 'rally') B([sd * xT, sd * .77, .705, .72], NEGRO, 6, 1);
  }
  F([-.4, .4, yF - .05, yF + .045], NEGRO, 10, 3); F([-.44, .44, .32, .44], NEGRO, 10, 3); if (id !== 'rally') for (const d of [-.018, .02]) F([-.4, .4, yF + d - .005, yF + d + .005], M('#59636b', { metalness: .8, roughness: .3 }), 10, 1);
  B([-.72, .72, .3, .4], NEGRO, 12, 2);
  const placa = new T.MeshStandardMaterial({ roughness: .5, map: lienzo(256, 56, (g, w, h) => { g.fillStyle = '#f5f5f0'; g.fillRect(0, 0, w, h); g.fillStyle = '#1746a0'; g.fillRect(0, 0, 26, h); g.fillStyle = '#111'; g.font = '700 46px Barlow,Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('COPILOTO', w / 2 + 12, h / 2 + 3); }) }), pl = placa.clone();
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
function sobre(malla, o, x, y, sn, sep) { const r = new T.Raycaster(new T.Vector3(x, y, sn * 5), new T.Vector3(0, 0, -sn)), h = r.intersectObject(malla)[0]; o.position.set(x, y, (h ? h.point.z : sn * 2) + sn * sep); if (sn < 0) o.rotation.y = Math.PI; return o; }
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
  for (const sd of [-1, 1]) G.add(pega([cuerpo], 'x', sd, [-1.88, 1.88, .3, .9], lado(sd < 0 ? false : true), 150, 24, .012, (u, vv, a, b) => [sd < 0 ? a : -a, b], .12));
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
export const MODELOS = [['compacto', '3 puertas'], ['familiar', '5 puertas'], ['rally', 'Rally']];
export const COLORES = ['#6f767c', '#9aa1a7', '#15191c', '#f1f1ec', '#1e4fa3', '#c4151c', '#1d6b43'];
export const base = id => S[id].color;
export { pinta };
