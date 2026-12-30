// Buscador de destinos: CartoCiudad (IGN, España) y Open-Meteo (pueblos y ciudades de fuera).
const Buscar = (() => {
  const IGN = 'https://www.cartociudad.es/geocoder/api/geocoder/', ORD = { poblacion: 0, Municipio: 1, toponimo: 2, portal: 3, callejero: 4 };
  const bien = s => s === s.toUpperCase() || /^[A-ZÁÉÍÓÚÑ]{4,} /.test(s) ? s.toLowerCase().replace(/(^|[\s(\-\/'"])([a-záéíóúñü])/g, (m, a, b) => a + b.toUpperCase()).replace(/ (De|Del|La|Las|Los|El|Y)(?= )/g, m => m.toLowerCase()) : s;
  const json = async (u, ms = 8000) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { const r = await fetch(u, { signal: c.signal }); if (!r.ok) throw Error(r.status); return await r.json(); } finally { clearTimeout(t); } };
  return {
    async find(q) {
      const num = /\d/.test(q), [a, b] = await Promise.allSettled([json(IGN + 'candidates?limit=12&q=' + encodeURIComponent(q)), num ? [] : json('https://geocoding-api.open-meteo.com/v1/search?count=5&language=es&name=' + encodeURIComponent(q), 5000)]);
      if (a.status === 'rejected' && b.status === 'rejected') throw a.reason;
      const out = [], ya = new Set(), mete = p => { const k = (p.name + '|' + p.sub).toLowerCase(); if (!ya.has(k)) { ya.add(k); out.push(p); } };
      (a.value || []).filter(x => x.type in ORD).map((x, i) => ({ x, i, o: num && x.type === 'portal' ? -1 : ORD[x.type] })).sort((p, q) => p.o - q.o || p.i - q.i).forEach(({ x }) => {
        const [n, ...r] = x.address.replace(/ ?\[[^\]]*\]/g, '').replace(/ \(([^()]*)\)$/, ', $1').split(', '), name = bien(n);
        if (x.type === 'Municipio' && out.some(p => p.name === name && p.muni === x.muni)) return;
        mete({ name, sub: [...new Set([x.type === 'poblacion' ? (x.muni !== name ? x.muni : '') : r.pop(), x.province])].filter(s => s && s !== name).join(', ') || 'España', muni: x.muni, ll: x.lat && x.lng ? [x.lat, x.lng] : null, ref: { id: x.id, type: x.type, q: x.address } });
      });
      (b.value?.results || []).filter(x => x.country_code !== 'ES').forEach(x => mete({ name: x.name, sub: [x.admin1, x.country].filter(Boolean).join(', '), ll: [x.latitude, x.longitude] }));
      return out.slice(0, 9);
    },
    async sitio(p) { // CartoCiudad da el punto exacto en una segunda consulta
      if (p.ll) return { name: p.name, sub: p.sub, ll: p.ll };
      const j = await json(IGN + 'find?q=' + encodeURIComponent(p.ref.q) + '&type=' + p.ref.type + '&id=' + p.ref.id); if (!j?.lat || !j?.lng) throw Error('sin punto'); return { name: p.name, sub: p.sub, ll: [j.lat, j.lng] };
    }
  };
})();
