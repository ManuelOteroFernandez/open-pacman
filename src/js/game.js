// game.js
// Estado y reglas. Depende de globals de maze.js: MAZE, TUNNEL_ROW,
// PACMAN_START, GHOST_STARTS.

const DIRS = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
};
const OPPOSITE = { left: 'right', right: 'left', up: 'down', down: 'up' };

const PACMAN_SPEED = 0.125; // 1/8 celda/frame -> alinea cada 8 frames
const POWER_SCORE = 50;     // puntos por bolita de poder
const FRIGHTENED_TIME = 6;     // segundos de aterrado
const FRIGHTENED_BLINK = 2;    // segundos finales de parpadeo
const FRIGHTENED_SPEED = 0.07; // velocidad fija de los aterrados
const EATEN_RESPAWN_TIME = 3;  // segundos hasta reaparecer en la pen
const EATEN_SCORES = [ 200, 400, 800, 1600 ];

// Crea una partida nueva. Copia MAZE (pristino) a game.grid para poder comer
// dots sin destruir el original, y reiniciar.
function createGame() {
  const grid = MAZE.map( ( row ) => row.slice() );
  // La celda de inicio de Pacman arranca sin dot.
  grid[ PACMAN_START.y ][ PACMAN_START.x ] = 0;

  let dots = 0;
  for ( const row of grid ) for ( const v of row ) if ( v === 2 || v === 4 ) dots++;

  return {
    state: 'start',
    score: 0,
    lives: 3,
    dotsRemaining: dots,
    frightenedTimer: 0, // > 0 => modo aterrado activo
    eatCombo: 0,        // fantasmas comidos en la racha actual
    time: 0,
    grid,
    pacman: {
      x: PACMAN_START.x,
      y: PACMAN_START.y,
      dir: 'left',
      nextDir: null,
      speed: PACMAN_SPEED,
    },
    ghosts: GHOST_STARTS.map( ( g ) => ( {
      x: g.x,
      y: g.y,
      dir: 'up',
      speed: g.speed,
      kind: g.kind,
      mode: 'normal', // 'normal' | 'frightened' | 'eaten'
      eatenTimer: 0,  // cuenta atras mientras mode === 'eaten'
      released: false,
      releaseDelay: g.releaseDelay,
      releaseAt: g.releaseDelay, // game.time en que sale de la pen
      penTarget: null, // celda-destino dentro de la pen mientras deambula
    } ) ),
  };
}

function aligned( v ) {
  return Math.abs( v - Math.round( v ) ) < 1e-3;
}

// Una celda es muro para el actor dado?
//   pacman: bloqueado por pared (1) y puerta (3)
//   ghost:  bloqueado solo por pared (1)
function isWall( grid, x, y, actor ) {
  if ( y < 0 || y >= grid.length ) return true;
  if ( x < 0 || x >= grid[ 0 ].length ) return true;
  const v = grid[ y ][ x ];
  if ( v === 1 ) return true;
  if ( v === 3 && actor === 'pacman' ) return true;
  return false;
}

// Puede el actor avanzar desde (x,y) en la direccion dir?
function canMove( grid, x, y, dir, actor ) {
  const d = DIRS[ dir ];
  if ( !d ) return false;
  const tx = x + d.x;
  const ty = y + d.y;
  // Tunel: salir por un borde en la fila del tunel siempre es valido.
  if ( ty === TUNNEL_ROW && ( tx < 0 || tx >= grid[ 0 ].length ) ) return true;
  return !isWall( grid, tx, ty, actor );
}

function wrapTunnel( a, width ) {
  if ( Math.round( a.y ) === TUNNEL_ROW ) {
    if ( a.x < 0 ) a.x += width;
    else if ( a.x >= width ) a.x -= width;
  }
}

function movePacman( game ) {
  const p = game.pacman;
  const grid = game.grid;
  const width = grid[ 0 ].length;

  if ( aligned( p.x ) && aligned( p.y ) ) {
    p.x = Math.round( p.x );
    p.y = Math.round( p.y );

    // Aplicar giro pendiente si es posible.
    if ( p.nextDir && canMove( grid, p.x, p.y, p.nextDir, 'pacman' ) ) {
      p.dir = p.nextDir;
      p.nextDir = null;
    }
    // Comer dot.
    if ( grid[ p.y ][ p.x ] === 2 ) {
      grid[ p.y ][ p.x ] = 0;
      game.score += 10;
      game.dotsRemaining--;
    }
    // Comer bolita de poder.
    if ( grid[ p.y ][ p.x ] === 4 ) {
      grid[ p.y ][ p.x ] = 0;
      game.score += POWER_SCORE;
      game.dotsRemaining--;
      game.frightenedTimer = FRIGHTENED_TIME;
      game.eatCombo = 0;
      game.ghosts.forEach( ( g ) => {
        if ( g.mode === 'normal' ) g.mode = 'frightened';
      } );
    }
    // Si no puede seguir, se detiene en la celda.
    if ( !canMove( grid, p.x, p.y, p.dir, 'pacman' ) ) return;
  }

  const d = DIRS[ p.dir ];
  p.x += d.x * p.speed;
  p.y += d.y * p.speed;
  wrapTunnel( p, width );
}

const PEN_EXIT = { x: 13, y: 11 }; // celda justo encima de la puerta de la pen
const TIMID_CORNER = { x: 1, y: 29 }; // esquina inferior-izquierda

// Area interior de la pen (sin la fila de la puerta): 6 celdas donde deambulan.
const PEN_INTERIOR = { x1: 13, x2: 14, y1: 13, y2: 15 };

// Celda dentro de la pen (incluye la fila de la puerta): obliga a salir.
function insidePenCell( x, y ) {
  return x >= 13 && x <= 14 && y >= 12 && y <= 15;
}

function insidePen( g ) {
  return insidePenCell( g.x, g.y );
}

function clampTarget( x, y, grid ) {
  const W = grid[ 0 ].length;
  const H = grid.length;
  return { x: Math.max( 0, Math.min( W - 1, x ) ), y: Math.max( 0, Math.min( H - 1, y ) ) };
}

// Objetivo (celda) de cada fantasma segun su comportamiento. Dentro de la pen
// el objetivo es siempre la salida: al ser liberados salen cuanto antes.
function ghostTarget( game, g ) {
  const grid = game.grid;
  const p = game.pacman;
  const px = Math.round( p.x );
  const py = Math.round( p.y );
  const dir = DIRS[ p.dir ];

  if ( insidePen( g ) ) return PEN_EXIT;

  const ahead = ( k ) => clampTarget( px + dir.x * k, py + dir.y * k, grid );

  switch ( g.kind ) {
    case 'hunter':
      return { x: px, y: py };
    case 'ambusher':
      return ahead( 4 );
    case 'fickle': {
      const a = ahead( 2 );
      const hunter = game.ghosts.find( ( h ) => h.kind === 'hunter' );
      const hx = hunter ? hunter.x : px;
      const hy = hunter ? hunter.y : py;
      return clampTarget( 2 * a.x - hx, 2 * a.y - hy, grid );
    }
    case 'timid': {
      const dist = Math.hypot( g.x - px, g.y - py );
      if ( dist <= 8 ) return TIMID_CORNER;
      return { x: px, y: py };
    }
    default:
      return { x: px, y: py };
  }
}

// Elige la direccion hacia `target` con la logica voraz: entre las opciones
// permitidas por `isAllowed` (y que no sea la reversa), la de menor distancia
// a target. Sin opcion valida (callejon) se permite la reversa.
function decideDirection( game, g, target, isAllowed ) {
  const grid = game.grid;

  const options = Object.keys( DIRS ).filter( ( dir ) => {
    if ( dir === OPPOSITE[ g.dir ] ) return false;
    if ( !canMove( grid, g.x, g.y, dir, 'ghost' ) ) return false;
    const d = DIRS[ dir ];
    return isAllowed( g.x + d.x, g.y + d.y );
  } );
  // Sin salida (callejon): permitir el giro de 180.
  const choices = options.length ? options : [ '' + OPPOSITE[ g.dir ] ];

  let best = choices[ 0 ];
  let bestDist = Infinity;
  for ( const dir of choices ) {
    const d = DIRS[ dir ];
    const nx = g.x + d.x;
    const ny = g.y + d.y;
    const dist = Math.hypot( nx - target.x, ny - target.y );
    if ( dist < bestDist ) {
      bestDist = dist;
      best = dir;
    }
  }
  g.dir = best;
}

function decideGhost( game, g ) {
  let target = ghostTarget( game, g );
  if ( g.mode === 'frightened' && !insidePen( g ) ) {
    // Huir: minimizar distancia al punto espejo de Pacman.
    const p = game.pacman;
    target = { x: 27 - Math.round( p.x ), y: 30 - Math.round( p.y ) };
  }

  let isAllowed;
  if ( insidePen( g ) ) {
    // Dentro de la pen: solo destinos dentro de ella o la celda sobre la
    // puerta (PEN_EXIT). Asi un liberado siempre sale por la puerta (13,11)
    // aunque deambulara lejos de ella al liberarse.
    isAllowed = ( x, y ) =>
      insidePenCell( x, y ) || ( x === PEN_EXIT.x && y === PEN_EXIT.y );
  } else {
    // No-reentrada: un liberado fuera de la pen excluye los destinos dentro de
    // ella (el pen es una isla; siempre queda una opcion no-pen).
    isAllowed = ( x, y ) => !( g.released && insidePenCell( x, y ) );
  }
  decideDirection( game, g, target, isAllowed );
}

// Celda aleatoria dentro del area interior de la pen.
function randomPenCell() {
  return {
    x: PEN_INTERIOR.x1 + Math.floor( Math.random() * ( PEN_INTERIOR.x2 - PEN_INTERIOR.x1 + 1 ) ),
    y: PEN_INTERIOR.y1 + Math.floor( Math.random() * ( PEN_INTERIOR.y2 - PEN_INTERIOR.y1 + 1 ) ),
  };
}

// Avanza un paso con la velocidad propia del fantasma y ancla a la frontera de
// la celda para que vuelva a alinearse (velocidades no divisoras de 1).
function advance( game, g ) {
  const grid = game.grid;
  const width = grid[ 0 ].length;
  const d = DIRS[ g.dir ];
  const speed = g.mode === 'frightened' ? FRIGHTENED_SPEED : g.speed;
  g.x += d.x * speed;
  g.y += d.y * speed;
  if ( d.x !== 0 && Math.abs( g.x - Math.round( g.x ) ) <= speed / 2 ) g.x = Math.round( g.x );
  if ( d.y !== 0 && Math.abs( g.y - Math.round( g.y ) ) <= speed / 2 ) g.y = Math.round( g.y );
  wrapTunnel( g, width );
}

// Deambular: fantasma no liberado vaga por el interior de la pen hacia una
// celda-destino aleatoria, confinado a PEN_INTERIOR (nunca pisa la puerta).
function wanderInPen( game, g ) {
  const grid = game.grid;

  if ( aligned( g.x ) && aligned( g.y ) ) {
    g.x = Math.round( g.x );
    g.y = Math.round( g.y );

    // (a) Asegurar destino: nuevo si es null o ya alcanzado.
    if ( !g.penTarget || ( g.penTarget.x === g.x && g.penTarget.y === g.y ) ) {
      g.penTarget = randomPenCell();
    }
    // (b) Direccion voraz hacia el destino, restringida al interior de la pen.
    decideDirection( game, g, g.penTarget, ( x, y ) =>
      x >= PEN_INTERIOR.x1 && x <= PEN_INTERIOR.x2 &&
      y >= PEN_INTERIOR.y1 && y <= PEN_INTERIOR.y2
    );
    if ( !canMove( grid, g.x, g.y, g.dir, 'ghost' ) ) return;
  }

  // (c) Avanzar con la velocidad propia del fantasma.
  advance( game, g );
}

function moveGhost( game, g, i ) {
  const grid = game.grid;

  // Un fantasma comido no se mueve: cuenta atras hasta reaparecer en la pen.
  if ( g.mode === 'eaten' ) {
    g.eatenTimer -= 1 / 60;
    if ( g.eatenTimer <= 0 ) {
      g.x = GHOST_STARTS[ i ].x;
      g.y = GHOST_STARTS[ i ].y;
      g.dir = 'up';
      g.mode = 'normal';
      g.eatenTimer = 0;
      g.released = false;
      g.penTarget = null;
      // La re-salida se cronometra desde la reaparicion.
      g.releaseAt = game.time + g.releaseDelay;
    }
    return;
  }

  // Liberacion escalonada: mientras no se libera, deambula por la pen.
  if ( !g.released ) {
    if ( game.time >= g.releaseAt ) g.released = true;
    else {
      wanderInPen( game, g );
      return;
    }
  }

  if ( aligned( g.x ) && aligned( g.y ) ) {
    g.x = Math.round( g.x );
    g.y = Math.round( g.y );
    decideGhost( game, g );
    if ( !canMove( grid, g.x, g.y, g.dir, 'ghost' ) ) return;
  }

  advance( game, g );
}

function resetPositions( game ) {
  const p = game.pacman;
  p.x = PACMAN_START.x;
  p.y = PACMAN_START.y;
  p.dir = 'left';
  p.nextDir = null;
  game.time = 0;
  game.frightenedTimer = 0;
  game.eatCombo = 0;
  game.ghosts.forEach( ( g, i ) => {
    g.x = GHOST_STARTS[ i ].x;
    g.y = GHOST_STARTS[ i ].y;
    g.dir = 'up';
    g.mode = 'normal';
    g.eatenTimer = 0;
    g.released = false;
    g.releaseAt = g.releaseDelay;
    g.penTarget = null;
  } );
}

function collides( a, b ) {
  return Math.abs( a.x - b.x ) < 0.5 && Math.abs( a.y - b.y ) < 0.5;
}

function update( game ) {
  game.time += 1 / 60;
  if ( game.frightenedTimer > 0 ) {
    game.frightenedTimer -= 1 / 60;
    if ( game.frightenedTimer <= 0 ) {
      game.frightenedTimer = 0;
      game.ghosts.forEach( ( g ) => {
        if ( g.mode === 'frightened' ) g.mode = 'normal';
      } );
    }
  }
  movePacman( game );
  game.ghosts.forEach( ( g, i ) => moveGhost( game, g, i ) );

  for ( const g of game.ghosts ) {
    if ( !collides( game.pacman, g ) ) continue;
    if ( g.mode === 'frightened' ) {
      // Comer un aterrado: racha clásica doblada y desaparece.
      game.eatCombo++;
      game.score += EATEN_SCORES[ Math.min( game.eatCombo - 1, EATEN_SCORES.length - 1 ) ];
      g.mode = 'eaten';
      g.eatenTimer = EATEN_RESPAWN_TIME;
      continue;
    }
    if ( g.mode === 'eaten' ) continue;
    // Normal: perder una vida y reset clasico.
    game.lives--;
    if ( game.lives <= 0 ) {
      game.state = 'lost';
      return;
    }
    resetPositions( game );
    break;
  }

  if ( game.dotsRemaining <= 0 ) game.state = 'won';
}

window.createGame = createGame;
window.update = update;
window.DIRS = DIRS;
