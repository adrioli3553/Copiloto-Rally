// Motor de notas: convierte el trazado de una carretera en llamadas de rally.
(function (g) {
  const R = Math.PI / 180;

  function decode(s, p = 1e6) { // polilínea codificada -> [[lat, lon], ...]
    const out = []; let i = 0, a = 0, o = 0;
    const next = () => { let r = 0, sh = 0, b; do { b = s.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32); return r & 1 ? ~(r >> 1) : r >> 1; };
    while (i < s.length) { a += next(); o += next(); out.push([a / p, o / p]); }
    return out;
  }

  function encode(a, p = 1e6) { let s = '', x = 0, y = 0; const e = v => { v = v < 0 ? ~(v << 1) : v << 1; let r = ''; while (v >= 32) { r += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } return r + String.fromCharCode(v + 63); }; for (const [la, lo] of a) { const A = Math.round(la * p), O = Math.round(lo * p); s += e(A - x) + e(O - y); x = A; y = O; } return s; }

  function projector(lat0, lon0) { // metros en un plano local
    const ky = 111132.95 - 559.85 * Math.cos(2 * lat0 * R), kx = 111412.88 * Math.cos(lat0 * R) - 93.5 * Math.cos(3 * lat0 * R);
    return { xy: ([la, lo]) => [(lo - lon0) * kx, (la - lat0) * ky], ll: ([x, y]) => [lat0 + y / ky, lon0 + x / kx] };
  }

  const STEP = 5;
  function resample(p) { // un punto cada 5 m, con su distancia desde la salida
    const c = [0]; for (let i = 1; i < p.length; i++) c.push(c[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const L = c[c.length - 1], out = []; let j = 1;
    for (let d = 0; d <= L; d += STEP) {
      while (j < p.length - 1 && c[j] < d) j++;
      const t = (d - c[j - 1]) / ((c[j] - c[j - 1]) || 1);
      out.push([p[j - 1][0] + (p[j][0] - p[j - 1][0]) * t, p[j - 1][1] + (p[j][1] - p[j - 1][1]) * t]);
    }
    return { pts: out, len: L };
  }

  function gauss(a, s) { const w = [], n = Math.ceil(s * 3); for (let i = -n; i <= n; i++) w.push(Math.exp(-i * i / (2 * s * s)));
    return a.map((_, i) => { let v = 0, t = 0; for (let k = -n; k <= n; k++) { const q = a[i + k]; if (q !== undefined) { v += q * w[k + n]; t += w[k + n]; } } return v / t; }); }

  const GRADES = [[20, 1], [38, 2], [70, 3], [130, 4], [260, 5], [1400, 6]]; // radio máximo (m) -> número. El 6 son los giros suaves que casi no piden frenar
  const grade = r => { for (const [m, n] of GRADES) if (r < m) return n; return 0; };

  // line: [[lat, lon], ...]; cruces: [{ i, j, ... }] con i, j = primer y último vértice del cruce o la rotonda
  function analyse(line, cruces = []) {
    const pr = projector(line[0][0], line[0][1]);
    const xy = line.map(pr.xy), { pts, len } = resample(xy), cum = [0]; for (let i = 1; i < xy.length; i++) cum.push(cum[i - 1] + Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]));
    const X = cruces.map(({ i, j, ...x }) => ({ ...x, d: cum[i], e: Math.max(cum[i] + 10, cum[j ?? i]), apex: cum[i] })), tapa = X.map(x => x.t === 'R' ? [x.d - 25, x.e + 25] : x.t === 'X' || x.t === 'U' ? [x.d - 40, x.d + 40] : null).filter(Boolean);
    const h = []; for (let i = 0; i < pts.length - 1; i++) { let a = Math.atan2(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); if (i) { while (a - h[i - 1] > Math.PI) a -= 2 * Math.PI; while (a - h[i - 1] < -Math.PI) a += 2 * Math.PI; } h.push(a); }
    // curvatura (1/radio); positiva = derecha. Los vértices del mapa se reparten con un suavizado de ~8 m.
    const raw = h.map((v, i) => i ? (v - h[i - 1]) / STEP : 0), k = gauss(raw, 8 / STEP), wide = gauss(raw, 16 / STEP);
    const curves = []; let i = 0; const TH = 1 / 400;
    while (i < k.length) {
      if (Math.abs(k[i]) < TH) { i++; continue; }
      const s = Math.sign(k[i]); let j = i; while (j < k.length && k[j] * s >= TH) j++;
      curves.push({ a: i, b: j - 1, s }); i = j;
    }
    // une trozos del mismo lado separados por menos de 20 m si el tramo entre ellos no es recto
    const m = []; for (const c of curves) { const q = m[m.length - 1]; if (q && q.s === c.s && (c.a - q.b) * STEP <= 20) q.b = c.b; else m.push({ ...c }); }
    const out = [];
    for (const c of m) {
      let ang = 0; for (let n = c.a; n <= c.b; n++) ang += raw[n] * STEP; ang = Math.abs(ang) / R;
      const L = (c.b - c.a + 1) * STEP; if (ang < 12 || (ang < 25 && L * ang * R / 8 < .9)) continue;
      // radio mínimo sostenido en ~20 m
      const W = Math.min(4, c.b - c.a + 1); let best = 0, at = c.a;
      for (let n = c.a; n + W - 1 <= c.b; n++) { let v = 0; for (let q = 0; q < W; q++) v += Math.abs(k[n + q]); v /= W; if (v > best) { best = v; at = n + W / 2; } }
      let r = 1 / best;
      if (r > 100) { let v = 0; for (let n = c.a; n <= c.b; n++) v = Math.max(v, Math.abs(wide[n])); r = Math.max(r, 1 / v); } // curvas amplias: más suavizado, menos ruido
      const gr = grade(r); if (!gr) continue;
      // ¿se cierra o se abre? compara la primera y la última parte de la curva
      const third = Math.max(2, Math.floor((c.b - c.a + 1) / 3)); let f = 0, l = 0;
      for (let n = 0; n < third; n++) { f += Math.abs(k[c.a + n]); l += Math.abs(k[c.b - n]); }
      let mod = ''; if (L >= 60 && ang > 25) { if (l > f * 2 && at > (c.a + c.b) / 2) mod = 'cierra'; else if (f > l * 2 && at < (c.a + c.b) / 2) mod = 'abre'; }
      out.push({ d: c.a * STEP, e: (c.b + 1) * STEP, apex: at * STEP, side: c.s > 0 ? 'D' : 'I', g: gr, r: Math.round(r), ang: Math.round(ang), len: L, mod, hair: ang >= 135 && r < 30, long: (ang > 60 && L > 110) || L > 200 });
    }
    // Segunda pasada: giros amplios que la primera no ve. Se suaviza más para no confundir el temblor del mapa con una curva.
    const suave = gauss(raw, 26 / STEP), TS = 1 / 1700; i = 0;
    while (i < suave.length) {
      if (Math.abs(suave[i]) < TS) { i++; continue; } const sg = Math.sign(suave[i]); let j = i, a = 0, mx = 0, at = i; while (j < suave.length && suave[j] * sg >= TS) { a += suave[j] * STEP; if (Math.abs(suave[j]) > mx) { mx = Math.abs(suave[j]); at = j; } j++; }
      const d = i * STEP, e = j * STEP, ang = Math.abs(a) / R; i = j;
      if (ang < 6 || e - d < 40 || (e - d) * Math.abs(a) / 8 < 2.4) continue; // si se separa menos de 2,4 m de la recta, puede ser el dibujo del mapa
      if (out.some(c => c.d < e + 10 && c.e > d - 10 && (c.side === (sg > 0 ? 'D' : 'I') || (c.apex > d && c.apex < e)))) continue; // ya cantada
      out.push({ d, e, apex: at * STEP, side: sg > 0 ? 'D' : 'I', g: Math.max(5, grade(1 / mx) || 6), r: Math.round(1 / mx), ang: Math.round(ang), len: e - d, mod: '', hair: false, long: e - d > 220 });
    }
    out.sort((a, b) => a.d - b.d); for (let q = 1; q < out.length; q++) if (out[q].d < out[q - 1].e) out[q].d = Math.min(out[q - 1].e, out[q].apex);
    const curves2 = out.filter(c => !tapa.some(([a, b]) => c.apex > a && c.apex < b)); // la curva de un cruce ya la canta el cruce
    return { pts, len, curves: curves2, ev: [...curves2.map(c => ({ ...c, t: 'C' })), ...X].sort((a, b) => a.d - b.d), pr };
  }

  const g2 = { decode, encode, projector, analyse, grade, STEP };
  if (typeof module !== 'undefined') module.exports = g2; else g.Motor = g2;
})(typeof window !== 'undefined' ? window : globalThis);
