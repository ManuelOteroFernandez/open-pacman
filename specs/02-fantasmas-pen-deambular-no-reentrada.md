# SPEC 02 — Fantasmas deambulan en la pen y no vuelven a entrar

> **Estado:** Implementado
> **Depende de:** SPEC 01
> **Fecha:** 2026-08-10
> **Objetivo:** Hacer que los fantasmas no liberados se muevan por el interior de la pen hasta su turno de salida y garantizar que, una vez fuera, un fantasma liberado no vuelve a entrar durante la partida.

## Scope

**In:**

- Los fantasmas no liberados deambulan por el interior de la pen en lugar de quedarse quietos (hoy: `moveGhost` los congela hasta su `releaseDelay`).
- El deambular elige una celda-destino aleatoria dentro de las 6 celdas interiores del pen (cols 13-14, filas 13-15) y avanza hacia ella con la lógica voraz actual.
- Mientras deambulan, nunca pisan la fila de la puerta (12): quedan confinados a `PEN_INTERIOR`.
- El deambular usa la `speed` propia de cada fantasma.
- Al cumplir `game.time >= g.releaseDelay`, el fantasma sale escalonado como hoy (0/2/4/6 s): el `ghostTarget` existente le da `PEN_EXIT` mientras está dentro.
- No-reentrada durante la partida: un fantasma liberado y fuera de la pen nunca vuelve a entrar, aunque su objetivo (p.ej. el del emboscador o el del cambiante) caiga dentro de la pen.
- Al perder una vida se mantiene el reset clásico del SPEC 01: los 4 vuelven a la pen y el escalonamiento se reinicia.

**Out of scope (para futuros specs):**

- Patrón "sube y baja" clásico de la pen (descartado por decisión del usuario).
- Fantasmas que permanecen fuera tras perder una vida (rompería el balance y el SPEC 01).
- Ojos que regresan a la pen al ser comido un fantasma (requiere power pellets, no existen).
- Cambios en el laberinto, la geometría de la pen o los colores.

## Data model

```js
// game.js — cada fantasma añade un campo
{
  x, y, dir, speed, kind,
  released: false,
  releaseDelay,
  penTarget: null,   // celda-destino dentro de la pen mientras deambula
}

// game.js — nuevo: área interior de la pen (sin la fila de la puerta)
const PEN_INTERIOR = { x1: 13, x2: 14, y1: 13, y2: 15 };
```

Convenciones:

- Deambular solo cuando `!g.released`. En cada alineación, si `penTarget` es `null` o el fantasma ya está en esa celda, se elige una celda aleatoria dentro de `PEN_INTERIOR`.
- La dirección se decide con la misma lógica voraz de `decideGhost`, restringida a movimientos cuyo destino quede dentro de `PEN_INTERIOR`. Sin opción válida (esquina), se permite la reversa (patrón actual).
- No-reentrada: en `decideGhost`, si `g.released && !insidePen(g)`, se excluyen las direcciones cuyo destino esté dentro de la pen (`insidePen`, filas 12-15).
- `maze.js` y `render.js` no cambian: `releaseDelay`, `released`, colores y dibujo se conservan.

## Implementation plan

1. **game.js — deambular en la pen:** añadir `penTarget: null` a cada fantasma en `createGame()` y en `resetPositions()`. Definir `PEN_INTERIOR`. En `moveGhost`, sustituir el bloqueo actual por deambular: cuando `!g.released` y alineado, (a) asegurar `penTarget` (nuevo si es `null` o ya alcanzado), (b) elegir dirección hacia él restringida a `PEN_INTERIOR` (reversa como fallback), (c) mover con `g.speed`. Manual: al jugar, los 4 se mueven dentro de la pen sin salir antes de su delay.
2. **game.js — no-reentrada:** en `decideGhost`, cuando el fantasma está liberado y fuera de la pen, excluir de `options` todo movimiento cuyo destino esté dentro de `insidePen`. Manual: estacionar a Pacman junto a la puerta (13,11) mirando hacia abajo; ningún fantasma entra a la pen.
3. **game.js — verificar salida:** confirmar que al cruzar `game.time >= releaseDelay`, `ghostTarget` da `PEN_EXIT` y el fantasma sale aunque haya estado deambulando lejos de la puerta. Manual: el escalonamiento 0/2/4/6 s sigue intacto.

## Acceptance criteria

- [ ] El juego carga sin errores en la consola.
- [ ] Antes de su delay, los 4 fantasmas se mueven dentro de la pen (nunca están quietos).
- [ ] Los fantasmas no liberados permanecen siempre en las 6 celdas interiores (cols 13-14, filas 13-15) y no cruzan la fila de la puerta.
- [ ] Siguen saliendo escalonados: cazador al instante, emboscador ~2 s, cambiante ~4 s, tímido ~6 s.
- [ ] Al liberarse, cada fantasma se dirige a la puerta y sale de la pen.
- [ ] Un fantasma liberado no vuelve a entrar a la pen durante la partida, ni cuando su objetivo cae dentro de ella.
- [ ] Al perder una vida, los 4 vuelven a la pen y el escalonamiento se reinicia.
- [ ] Cada fantasma conserva su color y su comportamiento.

## Decisions

- **Sí:** deambular libre eligiendo destinos dentro de la pen. Elegido por el usuario sobre el "sube y baja" clásico.
- **Sí:** confinar el deambular al interior de la pen (nunca pisar la fila de la puerta). Evita que "asomen" a la salida antes de tiempo.
- **Sí:** no-reentrada solo durante la partida. Al perder vida se mantiene el reset clásico del SPEC 01.
- **Sí:** velocidad propia en el deambular. Sin coste adicional y mantiene la personalidad por fantasma.
- **Sí:** mantener `releaseDelay` y `released`. Evita tocar maze.js y el SPEC 01.
- **No:** "sube y baja" clásico de la pen. Lo decidiste en contra; el deambular es más vivo.
- **No:** reentrada al perder vida. Rompería el balance y contradice el SPEC 01.
- **No:** ojos que vuelven a la pen al ser comido. Requiere power pellets; va en otra spec.

## Risks

| Riesgo                                            | Mitigación                                                             |
| ------------------------------------------------- | ---------------------------------------------------------------------- |
| Fantasma deambulando atrapado en esquina del pen  | Fallback de reversa en `decideGhost` (patrón actual), sin bloqueos.    |
| Objetivo del emboscador/cambiante cae en la pen   | Filtro de no-reentrada excluye esos destinos para liberados.           |
| Puerta es la única entrada a la pen               | Un liberado fuera siempre tiene una opción no-pen (el pen es una isla), nunca se fuerza a entrar. |

## What is **not** in this spec

- Patrón "sube y baja" clásico.
- Fantasmas que no reentran al perder una vida.
- Ojos / poder aterrado (frightened).
- Cambios de laberinto, geometría de la pen o colores.

Cada uno de esos, si llega, va en su propia spec.
