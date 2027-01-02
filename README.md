# Copiloto Rally

Copiloto que calcula la ruta desde donde estás y canta las curvas como en un rally, sobre carreteras reales.

Web: https://copiloto-rally.netlify.app

Es una ayuda para conducir dentro de los límites. No ve tráfico, gravilla, obras ni hielo, y el mapa puede tener errores.

## Cómo está hecho

Todo es una web estática en `web/`, sin compilación. Netlify publica esa carpeta con cada cambio en `main`.

| Archivo | Qué hace |
| --- | --- |
| `motor.js` | Convierte el trazado en notas: radio, ángulo, número del 1 al 6, si cierra o abre |
| `app.js` | Mapa, GPS, rutas, pantalla de conducción y cuándo se canta cada nota |
| `buscador.js` | Busca destinos |
| `voz.js` | Junta las frases grabadas y les pone el efecto de radio |
| `voz.mp3`, `voz.json` | Frases de ElevenLabs seguidas, y dónde empieza y cuánto dura cada una |
| `sw.js` | Guarda la app en el móvil para cuando no hay cobertura |

Escala por radio en metros: 1 menos de 20, 2 menos de 38, 3 menos de 70, 4 menos de 130, 5 menos de 260, 6 hasta 1.400.

Las rasantes solo se marcan si coinciden dos modelos de altitud (SRTM y Copernicus).

## Al publicar un cambio

Sube el número en tres sitios: `VER` en `app.js`, `version.json` y el nombre de la caché en `sw.js`. Los móviles que tengan la versión vieja se recargan solos.

## Pruebas

    node pruebas/motor.js
    node pruebas/carretera-real.js
    python3 pruebas/sonido.py   (cortes de voz con GPS simulado; necesita Playwright y Chrome)

## Servicios

Mapa OpenFreeMap y OpenStreetMap. Rutas Valhalla y OSRM (FOSSGIS). Buscador CartoCiudad (IGN) y Open-Meteo. Satélite PNOA, CC BY 4.0 scne.es. Voz elevenlabs.io.

Las rutas y el mapa usan servidores públicos gratuitos, pensados para poco uso. Si la app crece, hará falta un servidor propio o de pago.

## Coches 3D

`fuente/coche.js` dibuja los tres coches con código (three.js), sin archivos de modelo. Son diseños propios, sin marcas. Para cambiarlos:

```
cd fuente && npm install && npm run build
```

Eso genera `web/coche.js`. Si el móvil no puede con el 3D, la app usa la flecha.
