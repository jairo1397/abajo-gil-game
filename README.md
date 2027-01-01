# Descenso: Cordillera Brava

Prototipo web de una carrera de descenso en bicicleta entre montañas flotantes. Se juega en el celular o en la computadora, con táctil, teclado o mando. Está hecho con [Three.js](https://threejs.org) y no necesita compilarse.

## Publicar en GitHub Pages

En **Settings → Pages**, elige *Deploy from a branch*, rama `main`, carpeta `/ (root)` y guarda. La página queda en `https://jairo1397.github.io/abajo-gil-game/`.

## Controles

| Acción | Celular | Teclado | Mando |
|---|---|---|---|
| Girar | Pulgar izquierdo | A / D | Stick izquierdo |
| Pedalear / sprint | Automático / SPRINT | W / Shift | RT / RT + B |
| Frenar | FRENO | S | LT |
| Saltar | Mantener y soltar SALTO | Espacio | A |
| Truco en el aire | TRUCO + dirección | K + dirección | X + stick |
| Golpear | GOLPE izquierda / derecha | J / L | LB / RB |
| Cámara | Botón de cámara | C | Y |
| Pausa | Botón de pausa | Esc | Start |

## Dónde está cada cosa

- `src/track.js`: curvas, rutas (ancho, separación y altura), rampas, huecos, rocas y objetos.
- `src/sim.js`: física, trucos, golpes y rivales. Los valores de manejo están en `TUNE`; `crashSpeed` es la fuerza (m/s) desde la que un choque tira al corredor.
- `src/world.js`: lo que se ve de la montaña. `src/rider.js`: bicicleta y corredor.
- `src/input.js`: controles. `src/audio.js`: sonido. `src/main.js`: cámaras, marcador y menús.
- `vendor/three.js`: Three.js 0.188.0 reducido (licencia MIT). Se regenera con `npm install && npm run vendor`.

Para probarlo en la computadora: `npx serve .` y abre la dirección que aparece. Las pruebas corren con `npm test`.
