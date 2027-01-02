// Voz del copiloto. voz.mp3 lleva todas las frases seguidas y voz.json dice dónde empieza y cuánto dura cada una.
// Si falta el archivo o una frase, esa llamada la dice la voz del móvil.
const Voz = (() => {
  const DIST = [30, 40, 50, 60, 80, 100, 150, 200, 250, 300, 400, 500, 600, 800, 1000], OPC = ['rasante', 'ojo', 'gravilla', 'bache', 'peligro', 'animales', 'radar', 'hielo', 'mojado'];
  const T = { HI: 'horquilla izquierda', HD: 'horquilla derecha', cierra: 'se cierra', abre: 'se abre', larga: 'larga', enlaza: 'enlaza', XI: 'cruce a la izquierda', XD: 'cruce a la derecha', SD: 'salida a la derecha', SI: 'salida a la izquierda', FI: 'mantente a la izquierda', FD: 'mantente a la derecha', M: 'incorpórate', U: 'cambio de sentido', rasante: 'rasante', ojo: 'atención', gravilla: 'gravilla', bache: 'bache', peligro: 'peligro', animales: 'animales', radar: 'radar', hielo: 'hielo', mojado: 'mojado', leche: 'ojo, que esta tiene mala leche', guapa: 'vaya carretera más guapa', vuelta: 'Vuelta completa. Muy buena, equipo.',
    listo: 'Copiloto listo. ¡Vamos!', recalcula: 'Recalculando', fuera: 'Te has salido de la ruta', singps: 'Sin señal de GPS', gps: 'Señal recuperada', fin: 'Fin del tramo. Buen trabajo.', prueba: 'Esto es una prueba. Tú conduces, yo canto.' };
  for (let g = 1; g <= 6; g++) { T['I' + g] = 'izquierda ' + g; T['D' + g] = 'derecha ' + g; }
  ['primera', 'segunda', 'tercera', 'cuarta', 'quinta', 'sexta', 'séptima', 'octava'].forEach((o, i) => T['R' + (i + 1)] = `rotonda, ${o} salida`);
  DIST.forEach(d => T[d] = String(d));
  let ctx, buf, idx, playing = [], mute = false, sys = null;
  const load = (async () => { try { const [a, j] = await Promise.all([fetch('voz.mp3'), fetch('voz.json')]); if (!a.ok || !j.ok) return false; idx = await j.json(); buf = await a.arrayBuffer(); return true; } catch { return false; } })();
  const pick = () => { const v = speechSynthesis.getVoices().filter(v => /^es/i.test(v.lang)); sys = v.find(x => /es.ES/i.test(x.lang) && /enhanced|premium|mejorada/i.test(x.name)) || v.find(x => /es.ES/i.test(x.lang)) || v[0] || null; };
  if ('speechSynthesis' in window) { pick(); speechSynthesis.addEventListener?.('voiceschanged', pick); }
  const hush = () => { playing.forEach(s => { try { s.stop(); } catch {} }); playing = []; if ('speechSynthesis' in window && (speechSynthesis.speaking || speechSynthesis.pending)) speechSynthesis.cancel(); };
  // Radio de casco: clic al abrir el micro, voz estrecha y saturada, ruido de fondo y cola de estática al soltar. Todo se genera aquí.
  const noise = c => { const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
  function rig(c) { // cadena de efectos; se monta una vez por contexto de audio
    if (c.rig) return c.rig;
    const f = (type, freq, q = .7, g = 0) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = freq; n.Q.value = q; n.gain.value = g; return n; }, vol = v => { const n = c.createGain(); n.gain.value = v; return n; };
    const drive = c.createWaveShaper(), k = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; k[i] = Math.tanh(x * 3.2 + .12) - Math.tanh(.12); } drive.curve = k; drive.oversample = '2x';
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -22; comp.ratio.value = 6; comp.attack.value = .003; comp.release.value = .09;
    const chain = [vol(1.7), f('highpass', 420), f('highpass', 420), f('peaking', 1900, .9, 7), drive, f('lowpass', 2900), f('lowpass', 3100), comp, vol(.8), c.destination]; chain.forEach((n, i) => i && chain[i - 1].connect(n));
    const air = [f('bandpass', 1900, .5), vol(.55), c.destination]; air.forEach((n, i) => i && air[i - 1].connect(n));
    return c.rig = { in: chain[0], air: air[0], noise: noise(c) };
  }
  function hiss(c, t, d, a, b = a) { const { air, noise } = rig(c), s = c.createBufferSource(), g = c.createGain(); s.buffer = noise; s.loop = true; g.gain.setValueAtTime(a, t); g.gain.linearRampToValueAtTime(b, t + d); s.connect(g).connect(air); s.start(t, Math.random()); s.stop(t + d); return s; }
  const open = (c, t) => [hiss(c, t, .016, .9, .2), hiss(c, t + .03, .06, .38, .1)], close = (c, t) => [hiss(c, t, .15, .34, .22), hiss(c, t + .15, .014, .9, .3)]; // chk… / …kshh-tk
  function mix(c, b, ix, keys, t, radio) { // programa la frase entera; devuelve los sonidos y cuándo acaba
    const S = [], out = radio ? rig(c).in : c.destination; if (radio) { S.push(...open(c, t)); t += .11; } const t0 = t;
    keys.forEach((k, i) => { const s = c.createBufferSource(), [a, d] = ix[k]; s.buffer = b; s.connect(out); s.start(t, a, d); S.push(s); t += d + (/^\d+$/.test(k) || k === 'enlaza' ? .02 : /^(cierra|abre|larga)$/.test(keys[i + 1]) ? -.04 : .1); });
    if (radio) { S.push(hiss(c, t0, t - t0, .035)); S.push(...close(c, t)); t += .17; } return { S, end: t };
  }
  // El iPhone corta el sonido con una llamada, con Siri o al cambiar de app, y a veces dice que suena y no suena. Se intenta recuperar solo;
  // mientras no vuelve, canta la voz del móvil, y el primer toque en la pantalla monta un sonido nuevo.
  let activo = false, sucio = false, parado = false, reloj = -1, mal = 0, aviso = () => {}, montando = null;
  const AC = window.AudioContext || window.webkitAudioContext, corre = () => !!ctx && ctx.state === 'running' && !parado;
  const reanuda = reinicia => { if (!ctx || ctx.state === 'closed') return; try { if (reinicia) ctx.suspend().catch(() => {}); ctx.resume().catch(() => {}); } catch {} };
  const sano = () => { const antes = mal; mal = 0; if (antes >= 2) aviso(false); };
  function revisa() { // cada 2 s en marcha: el reloj del sonido tiene que avanzar
    if (!activo || !ctx || document.hidden) { reloj = -1; return; }
    const t = ctx.currentTime; parado = ctx.state === 'running' && reloj >= 0 && t === reloj; reloj = t;
    if (corre()) return sano(); reanuda(parado); if (++mal === 2) aviso(true);
  }
  setInterval(revisa, 2000);
  function vuelve() { if (!ctx) return; sucio = true; reloj = -1; setTimeout(() => reanuda(true), 300); setTimeout(() => { if (!corre()) reanuda(); }, 1200); } // pegado al regreso, el iPhone ignora la orden
  function nuevo() { // solo desde un toque. No suelta el sonido viejo hasta que el nuevo funciona
    return montando ||= (async () => { const c = new AC(); c.resume().catch(() => {}); for (let i = 0; i < 30 && c.state !== 'running'; i++) await new Promise(r => setTimeout(r, 50));
      if (c.state !== 'running') { c.close().catch(() => {}); return; } const v = ctx; ctx = c; sucio = parado = false; reloj = -1; sano(); v?.close?.().catch(() => {}); })().catch(() => {}).finally(() => montando = null);
  }
  const toque = () => { if (!activo || !ctx || (!sucio && corre())) return; if (corre() && ctx.currentTime < acaba) return; nuevo(); }; // si está cantando bien, no lo corto
  for (const ev of ['touchend', 'click']) document.addEventListener(ev, toque, true);
  let acaba = 0;
  return {
    marcha(v) { activo = v; mal = 0; reloj = -1; if (!v) aviso(false); }, vuelve, alCortarse(f) { aviso = f; },
    T, load, hush, has: k => !(buf && idx) || !!idx[k], rec: k => !!(buf && idx?.[k]), mix, radio: true, setMute(m) { mute = m; if (m) hush(); }, near: m => DIST.filter(d => !(buf && idx) || idx[d]).reduce((a, b) => Math.abs(b - m) < Math.abs(a - m) ? b : a),
    async unlock(mezcla) { // hay que llamarlo desde un toque: el iPhone no deja sonar nada antes
      try { if (navigator.audioSession) navigator.audioSession.type = mezcla ? 'transient' : 'playback'; } catch {}
      if (ctx && (sucio || !corre())) await nuevo(); else ctx ||= new AC(); reanuda();
      if (await load && buf instanceof ArrayBuffer) buf = await ctx.decodeAudioData(buf).catch(() => null);
      for (let i = 0; i < 20 && !corre(); i++) await new Promise(r => setTimeout(r, 50));
    },
    say(keys) { try { return this.canta(keys); } catch (e) { console.warn('voz', e); } }, // un fallo de sonido nunca debe parar el copiloto
    canta(keys) {
      if (buf && idx) { keys = keys.filter(k => idx[k] || !OPC.includes(k)); if (keys.every(k => /^\d+$/.test(k))) return; } // palabra aún sin grabar: se ve en pantalla, pero no se cambia de voz por ella
      const text = keys.map(k => T[k] || k).join(', ').replace(/(izquierda|derecha) (\d), (se cierra|se abre|larga)/g, '$1 $2 $3'); (window.dicho ||= []).push(text); if (mute) return text; hush();
      if (corre() && buf && !(buf instanceof ArrayBuffer) && keys.every(k => idx[k])) { const m = mix(ctx, buf, idx, keys, ctx.currentTime + .03, this.radio); playing = m.S; acaba = m.end; (window.cantado ||= []).push('copiloto'); }
      else if ('speechSynthesis' in window) { // la voz del móvil no se puede filtrar: solo lleva los clics y la estática
        (window.cantado ||= []).push('movil'); const u = new SpeechSynthesisUtterance(text); u.lang = 'es-ES'; if (sys) u.voice = sys; u.rate = 1.12; if (this.radio && corre()) { playing = open(ctx, ctx.currentTime + .01); u.onend = () => { if (!mute && corre()) playing = close(ctx, ctx.currentTime); }; } speechSynthesis.speak(u);
      }
      return text;
    }
  };
})();
