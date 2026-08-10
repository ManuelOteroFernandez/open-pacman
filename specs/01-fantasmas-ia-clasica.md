# SPEC 01 — Cuatro fantasmas con IA clásica

> **Estado:** Implementado
> **Depende de:** —
> **Fecha:** 2026-08-10
> **Objetivo:** Sustituir los 2 fantasmas actuales por 4 con comportamientos clásicos diferenciados (cazador agresivo, emboscador, cambiante y tímido) con liberación escalonada desde la pen.

## Scope

**In:**

- 4 fantasmas con 4 comportamientos clásicos: cazador, emboscador, cambiante y tímido.
- El cazador persigue agresivamente a Pacman (mantiene y sustituye al `hunter` actual).
- El emboscador apunta a 4 celdas delante de Pacman en su dirección actual.
- El cambiante calcula su objetivo a partir de la posición del cazador: dobla el vector que va del cazador a 2 celdas delante de Pacman.
- El tímido persigue a Pacman si está a más de 8 celdas; si está más cerca, se retira a la esquina inferior-izquierda.
- Liberación escalonada: cazador 0 s, emboscador 2 s, cambiante 4 s, tímido 6 s.
- Los fantasmas esperan quietos en la pen hasta ser liberados.
- Velocidad propia por fantasma (campo `speed`).
- Colores clásicos por comportamiento: rojo=cazador, rosa=emboscador, cian=cambiante, naranja=tímido.
- Al perder una vida, los 4 vuelven a la pen y el escalonamiento se reinicia.

**Out of scope (para futuros specs):**

- Power pellets y modo aterrado (frightened).
- Modo dispersión (scatter).
- Velocidad variable del cazador según dots restantes.
- Ralentización en el túnel.
- Dificultad progresiva entre niveles.
- Pathfinding (A*/BFS): la decisión se toma en cada intersección, como hoy.

## Data model

```js
// maze.js — GHOST_STARTS pasa de 2 a 4 entradas
const GHOST_STARTS = [
  { x: 13, y: 14, kind: 'hunter',    speed: 0.11, releaseDelay: 0 },
  { x: 14, y: 14, kind: 'ambusher',  speed: 0.10, releaseDelay: 2 },
  { x: 13, y: 13, kind: 'fickle',    speed: 0.10, releaseDelay: 4 },
  { x: 14, y: 13, kind: 'timid',     speed: 0.09, releaseDelay: 6 },
];
```

Cada fantasma en `createGame()` añade:

```js
{
  x, y, dir: 'up', kind, speed,
  released: false,   // true cuando sale de la pen
  releaseDelay,      // segundos
}
```

El juego acumula tiempo con paso fijo de 1/60 s por `update()` (coherente con el modelo celdas/frame existente). Un fantasma se libera cuando `game.time >= g.releaseDelay`.

Convenciones:

- Objetivos por comportamiento = celda (punto) hacia la que se avanza minimizando distancia, eligiendo en cada intersección igual que hoy.
- Distancias euclídeas; los objetivos que caen fuera del grid se recortan (clamp) a los límites.
- `decideGhost` se llama solo cuando el fantasma está alineado a una celda (patrón actual).

## Implementation plan

1. **maze.js:** expandir `GHOST_STARTS` a 4 entradas con `kind`, `speed` y `releaseDelay`. Manual: se ven 4 fantasmas (los `kind` nuevos caen en la rama aleatoria hasta el paso 3).
2. **game.js:** añadir a cada fantasma `released`, usar `speed` por fantasma (quitar `GHOST_SPEED` global), acumular `game.time` en `update()`, no mover fantasmas sin liberar, y resetear `released`/temporizador en `resetPositions()`. Manual: salen escalonados de la pen.
3. **game.js:** reescribir `decideGhost` con una función de objetivo por `kind` (cazador→celda de Pacman, emboscador→4 celdas delante, cambiante→vector doblado desde el cazador, tímido→Pacman o esquina inferior-izquierda `{x:1, y:29}` según distancia) y elección voraz hacia el objetivo. Manual: los 4 se comportan distinto.
4. **render.js:** sustituir `GHOST_COLORS` por un mapa `kind→color` (`hunter:#ff0000`, `ambusher:#ffb8ff`, `fickle:#00ffff`, `timid:#ffb852`) y dibujar con `GHOST_STYLE[g.kind]`. Manual: rojo/rosa/cian/naranja persistentes.

## Acceptance criteria

- [ ] El juego carga sin errores en la consola.
- [ ] Se ven 4 fantasmas de color rojo, rosa, cian y naranja.
- [ ] El rojo se dirige a la celda de Pacman en cada intersección (persecución agresiva).
- [ ] El rosa se dirige a la celda situada 4 delante de Pacman según su dirección.
- [ ] El cian cambia su objetivo según dónde esté el rojo (estrategia distinta a rojo y rosa).
- [ ] El naranja huye a la esquina inferior-izquierda cuando está a ≤8 celdas de Pacman y lo persigue cuando está más lejos.
- [ ] Al empezar: el rojo sale de la pen al instante, el rosa ~2 s, el cian ~4 s, el naranja ~6 s.
- [ ] Mientras esperan, los fantasmas están quietos en la pen.
- [ ] Al perder una vida, los 4 vuelven a la pen y el escalonamiento se reinicia.
- [ ] Tras perder vidas, cada fantasma conserva su color y su comportamiento.

## Decisions

- **Sí:** comportamientos clásicos (cazador/emboscador/cambiante/tímido). Cuatro formas bien diferenciadas y fieles al original; el cazador cubre la persecución agresiva pedida.
- **No:** mantener `random` como segundo comportamiento. Queda reemplazado por la IA clásica.
- **Sí:** liberación escalonada (0/2/4/6 s). Fiel al clásico y evita que 4 fantasmas abrumen al inicio.
- **No:** liberación libre inmediata. Haría los primeros segundos demasiado difíciles.
- **No:** scatter y frightened. Frightened necesita power pellets (no existen en el laberinto); scatter añade estados sin aportar a la diferenciación pedida. Van a otra spec si se piden.
- **Sí:** espera quieta en la pen. Simple; el "sube y baja" clásico es cosmético.
- **Sí:** velocidad por fantasma (cazador 0.11, emboscador 0.10, cambiante 0.10, tímido 0.09). Refuerza la personalidad sin dificultad progresiva.
- **No:** prohibir la reentrada a la pen. Los objetivos clásicos no apuntan a la pen, así que es rara y cosmética.
- **No:** pathfinding. La decisión voraz por intersección es el patrón actual y suficiente.

## Risks

| Riesgo                                     | Mitigación                                                             |
| ------------------------------------------ | ---------------------------------------------------------------------- |
| Objetivo "4 delante" cae fuera del grid    | Clamp del objetivo a los límites del laberinto.                        |
| El cambiante depende del rojo              | El rojo siempre existe (4 fantasmas fijos); sin caso degradado.         |
| Temporizador asume 60 fps                  | Paso fijo 1/60 s por `update()`, igual que el movimiento celdas/frame. |

## What is **not** in this spec

- Power pellets y modo aterrado.
- Modo dispersión (scatter).
- Velocidad variable del cazador / dificultad progresiva.
- Ralentización en el túnel.
- Niveles múltiples.
- Pathfinding.

Cada uno de esos, si llega, va en su propia spec.
