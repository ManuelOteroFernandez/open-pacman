# SPEC 03 — Bolitas de poder y modo aterrado

> **Estado:** Implementado
> **Depende de:** SPEC 01, SPEC 02
> **Fecha:** 2026-08-10
> **Objetivo:** Añadir 8 bolitas de poder que activan un modo aterrado de 6 s en el que los fantasmas huyen, pueden ser comidos y reaparecen en la pen tras un retraso.

## Scope

**In:**

- 8 bolitas de poder: 4 en las filas superiores `(1,1)`, `(26,1)`, `(1,8)`, `(26,8)` + 4 simétricas en `(1,23)`, `(26,23)`, `(1,29)`, `(26,29)`.
- Nueva celda en el laberinto: `o` → valor `4` en `maze.js`, más grande que un dot y parpadeante en `render.js`.
- Comer una bolita suma 50 puntos, cuenta para `dotsRemaining` y activa el aterrado.
- Modo aterrado de 6 s: los fantasmas se vuelven azules, huyen de Pacman y van más lento (velocidad fija 0.07).
- Parpadeo los últimos 2 s (alterna azul/blanco) avisando del fin del aterrado.
- Comer un fantasma aterrado: desaparece y da puntos con racha clásica doblada (200/400/800/1600).
- Un fantasma comido reaparece en la pen tras ~3 s y vuelve a salir tras su `releaseDelay` propio (0/2/4/6 s).
- La no-reentrada a la pen del SPEC 02 se mantiene, también para fantasmas aterrados.
- Al perder una vida se reinicia el reset clásico (SPEC 01): los 4 a la pen, escalonamiento reiniciado y el aterrado termina.

**Out of scope (para futuros specs):**

- Ojos que caminan de vuelta a la pen (descartado: el fantasma desaparece y reaparece, como pidió el usuario).
- Congelar a los fantasmas restantes al comer uno (detalle clásico).
- HUD con el tiempo restante de aterrado.
- Scatter, velocidad variable del cazador y dificultad progresiva (ya diferidos).

## Data model

```js
// maze.js — parseTile añade el char 'o'
if ( ch === 'o' ) return 4; // bolita de poder

// game.js — constantes nuevas
const POWER_SCORE = 50;
const FRIGHTENED_TIME = 6;      // segundos de aterrado
const FRIGHTENED_BLINK = 2;     // segundos finales de parpadeo
const FRIGHTENED_SPEED = 0.07;  // velocidad fija de los aterrados
const EATEN_RESPAWN_TIME = 3;   // segundos hasta reaparecer en la pen
const EATEN_SCORES = [ 200, 400, 800, 1600 ];
```

```js
// game.js — cada fantasma añade
{
  mode: 'normal',   // 'normal' | 'frightened' | 'eaten'
  eatenTimer: 0,    // cuenta atrás mientras mode === 'eaten'
  releaseAt,        // game.time en que sale de la pen (inicial = releaseDelay)
}

// game.js — el juego añade
{
  frightenedTimer: 0,  // > 0 => modo aterrado activo
  eatCombo: 0,         // fantasmas comidos en la racha actual
}
```

Convenciones:

- `releaseAt` sustituye el check actual `game.time >= g.releaseDelay`: unifica la liberación inicial y la re-salida tras ser comido (el delay se vuelve a cronometrar desde la reaparición).
- Huir = minimizar distancia al punto espejo de Pacman `{ x: 27 - px, y: 30 - py }` con la misma lógica voraz de `decideDirection`.
- Comer una bolita durante un aterrado reinicia `frightenedTimer = 6` y `eatCombo = 0`.
- Un fantasma en `eaten` no se dibuja, no se mueve y no colisiona.
- `dotsRemaining` cuenta los valores `2` y `4`.

## Implementation plan

1. **maze.js:** `parseTile` acepta `o` → `4` y sustituye los 8 dots por `o`. Manual: el juego sigue cargando (las bolitas aún no se pintan).
2. **render.js:** `drawPowerPellets` pinta el valor `4` como círculo mayor que el dot (radio ~5) parpadeando con `frame`. Manual: se ven 8 bolitas grandes parpadeando.
3. **game.js — comer la bolita:** contar `4` en `dotsRemaining`; en `movePacman`, si `grid == 4`: `score += 50`, celda a 0, `dotsRemaining--`. Manual: comer una bolita la borra y suma 50.
4. **game.js — modo aterrado:** añadir `frightenedTimer`, `mode` y `eatCombo`; al comer la bolita: `frightenedTimer = 6`, todos los fantasmas a `mode = 'frightened'`; en `update()` descontar el temporizador y revertir a `normal` al llegar a 0; en `decideGhost`, si aterrado y fuera de la pen, huir del punto espejo; velocidad `FRIGHTENED_SPEED` en `advance`. Manual: al comer una bolita los 4 huyen 6 s y van más lentos.
5. **render.js:** `drawGhost` pinta `#00d0ff` cuando está aterrado y, si `frightenedTimer < 2`, alterna azul/blanco por frame. Manual: se ven azules y parpadean al final.
6. **game.js — comer un fantasma aterrado:** en el bucle de colisión, `mode === 'frightened'` → `eatCombo++`, `score += EATEN_SCORES[min(eatCombo - 1, 3)]`, `mode = 'eaten'`, `eatenTimer = 3`; `mode === 'eaten'` se ignora; `normal` mantiene la pérdida de vida. Manual: comer un azul lo hace desaparecer y suma 200.
7. **game.js — reaparición y re-salida:** en `moveGhost`, si `eaten`, descontar `eatenTimer` y al llegar a 0: volver a su celda de `GHOST_STARTS[i]`, `mode = 'normal'`, `released = false`, `releaseAt = game.time + releaseDelay`, `penTarget = null`. Sustituir el check de liberación por `game.time >= g.releaseAt`. En `resetPositions` restaurar `mode`, `eatenTimer`, `releaseAt`, `eatCombo` y `frightenedTimer`. Manual: un comido reaparece a los ~3 s, deambula en la pen y sale escalonado (0/2/4/6 s).

## Acceptance criteria

- [ ] El juego carga sin errores en la consola.
- [ ] Se ven 8 bolitas de poder en `(1,1)`, `(26,1)`, `(1,8)`, `(26,8)`, `(1,23)`, `(26,23)`, `(1,29)`, `(26,29)`, más grandes que los dots y parpadeando.
- [ ] Comer una bolita suma 50 puntos y la elimina del grid.
- [ ] Al comer una bolita, todos los fantasmas fuera de la pen se vuelven azules y huyen de Pacman durante ~6 s.
- [ ] Durante el aterrado los fantasmas van más lentos que en modo normal.
- [ ] Los últimos ~2 s de aterrado los fantasmas parpadean y luego vuelven a su color y comportamiento.
- [ ] Comer un fantasma aterrado lo hace desaparecer y suma 200, 400, 800 o 1600 según la racha.
- [ ] Un fantasma comido reaparece dentro de la pen tras ~3 s y sale de nuevo tras su `releaseDelay` (0/2/4/6 s) conservando color y comportamiento.
- [ ] Un fantasma en estado `eaten` no se dibuja, no se mueve ni afecta a Pacman.
- [ ] Comer una bolita durante un aterrado reinicia el temporizador y la racha de puntos.
- [ ] Comer un fantasma normal sigue quitando una vida y aplica el reset clásico.
- [ ] Ningún fantasma (aterrado o no) vuelve a entrar a la pen durante la partida.
- [ ] Al perder una vida, el aterrado termina, los 4 vuelven a la pen y el escalonamiento se reinicia.
- [ ] Se sigue ganando al comer todos los dots y bolitas (`dotsRemaining` cuenta ambos).

## Decisions

- **Sí:** 8 bolitas en `(1,1)`, `(26,1)`, `(1,8)`, `(26,8)`, `(1,23)`, `(26,23)`, `(1,29)`, `(26,29)`, todas en celdas-dot existentes. El original solo tiene 4; el usuario pidió ≥8. La ubicación final (filas 1 y 8 en vez de las 3 y 5 iniciales del borrador) la fijó el commit `[FIX] Power up location`.
- **Sí:** aterrado de 6 s con parpadeo los últimos 2 s. Fiel al clásico y avisa del fin.
- **Sí:** reaparición en 3 s + re-salida con `releaseDelay` propio cronometrado desde la reaparición (`releaseAt`). Respeta el escalonamiento del SPEC 01.
- **Sí:** racha clásica 200/400/800/1600. Con 4 fantasmas por aterrado, el índice queda acotado.
- **Sí:** velocidad aterrada fija 0.07. Más fácil escapar, como el clásico.
- **Sí:** huir minimizando distancia al punto espejo. Reutiliza la lógica voraz existente.
- **Sí:** mantener la no-reentrada a la pen también en aterrado. Fiel al clásico (los aterrados no cruzan la puerta).
- **Sí:** morir termina el aterrado (reset clásico del SPEC 01).
- **No:** ojos que caminan de vuelta a la pen. Descartado por decisión del usuario: desaparece y reaparece.
- **No:** congelar a los otros fantasmas al comer uno. Detalle clásico diferido.
- **No:** HUD de tiempo restante de aterrado. Cosmético, se puede pedir luego.

## Risks

| Riesgo                                      | Mitigación                                                         |
| ------------------------------------------- | ------------------------------------------------------------------ |
| `releaseDelay` evaluado contra tiempo global en el respawn | `releaseAt` ancla el crono por fantasma desde la reaparición. |
| Racha de puntos fuera de índice             | Máx 4 fantasmas por aterrado; índice con `min(eatCombo - 1, 3)`.   |
| Fantasma aterrado atrapado en callejón      | Fallback de reversa en `decideDirection` (patrón actual).          |
| Temporizador asume 60 fps                   | Paso fijo 1/60 s por `update()`, igual que hoy.                    |
| Parpadeo ligado a `frame`                   | Solo cosmético; no afecta al estado.                               |

## What is **not** in this spec

- Ojos que caminan de vuelta a la pen.
- Congelar a los fantasmas restantes al comer uno.
- HUD de tiempo restante de aterrado.
- Scatter, velocidad variable del cazador y dificultad progresiva.
- Niveles múltiples.

Cada uno de esos, si llega, va en su propia spec.
