import { ARENA_COUNT, arenaVariant, splitArenaId } from './arenas.js';
// Competition presets. Values are starting points inspired by the public rules of each
// event and can be changed in the competition settings before a match.
export const COMPETITIONS = [
  {
    id: 'sumo_mini', arena: 'sumo_mini', robots: 2, duration: 180, rounds: 3, pointsToWin: 2,
    limits: { width: 0.10, length: 0.10, height: null, mass: 0.5 },
    name: { en: 'Mini Sumo', pt: 'Mini Sumô', es: 'Minisumo' },
    info: {
      en: 'Ring 77 cm. Robot up to 10 x 10 cm and 500 g. Best of 3 rounds, 3 minutes each.',
      pt: 'Ringue de 77 cm. Robô até 10 x 10 cm e 500 g. Melhor de 3 rounds de 3 minutos.',
      es: 'Ring de 77 cm. Robot hasta 10 x 10 cm y 500 g. Mejor de 3 rondas de 3 minutos.'
    }
  },
  {
    id: 'sumo_3kg', arena: 'sumo', robots: 2, duration: 180, rounds: 3, pointsToWin: 2,
    limits: { width: 0.20, length: 0.20, height: null, mass: 3 },
    name: { en: 'Sumo 3 kg', pt: 'Sumô 3 kg', es: 'Sumo 3 kg' },
    info: {
      en: 'Ring 154 cm. Robot up to 20 x 20 cm and 3 kg. Best of 3 rounds.',
      pt: 'Ringue de 154 cm. Robô até 20 x 20 cm e 3 kg. Melhor de 3 rounds.',
      es: 'Ring de 154 cm. Robot hasta 20 x 20 cm y 3 kg. Mejor de 3 rondas.'
    }
  },
  {
    id: 'combat', arena: 'combat', robots: 2, duration: 180, rounds: 1, immobile: 10,
    limits: { width: 0.30, length: 0.30, height: 0.25, mass: 1.36 },
    name: { en: 'Robot combat', pt: 'Combate de robôs', es: 'Combate de robots' },
    info: {
      en: 'Arena with pits. You win by knocking the opponent into a pit or leaving it stuck for 10 s (count out). Weight class: 1.36 kg (3 lb).',
      pt: 'Arena com buracos. Vence quem derrubar o adversário num buraco ou deixá-lo parado por 10 s (contagem). Categoria: 1,36 kg (3 lb).',
      es: 'Arena con pozos. Gana quien tire al rival a un pozo o lo deje inmóvil 10 s (cuenta). Categoría: 1,36 kg (3 lb).'
    }
  },
  {
    id: 'rcj_line', arena: 'rcj_line', robots: 1, duration: 480, profile: 'rcj', rounds: 3, dropWorst: true,
    limits: { width: 0.25, length: 0.25, height: 0.25, mass: null },
    name: { en: 'RoboCup Junior Rescue Line', pt: 'RoboCup Junior Rescue Line', es: 'RoboCup Junior Rescue Line' },
    info: {
      en: '2026 rules: 5/3/1 points per tile by attempt, 10 per gap, bump, intersection and ramp tile, 20 per obstacle and seesaw, x1.4 per rescued victim, exit bonus 60 - 5 per lack of progress. 8 minutes, 6 arenas, worst round dropped.',
      pt: 'Regras 2026: 5/3/1 pontos por ladrilho conforme a tentativa, 10 por gap, lombada, interseção e rampa, 20 por obstáculo e gangorra, x1,4 por vítima resgatada, bônus de saída 60 - 5 por falha de progresso. 8 minutos, 6 arenas, pior rodada descartada.',
      es: 'Reglas 2026: 5/3/1 puntos por baldosa según el intento, 10 por hueco, reductor, intersección y rampa, 20 por obstáculo y balancín, x1,4 por víctima rescatada, bono de salida 60 - 5 por falta de progreso. 8 minutos, 6 arenas, peor ronda descartada.'
    }
  },
  {
    id: 'rcj_maze', arena: 'rcj_maze', robots: 1, duration: 480, rounds: 3, dropWorst: true,
    limits: { width: 0.25, length: 0.25, height: 0.25, mass: null },
    points: { tile: 5, victim: 15, wrongReport: -5, blackTile: -10, exitPerVictim: 10 },
    name: { en: 'RoboCup Junior Rescue Maze', pt: 'RoboCup Junior Rescue Maze', es: 'RoboCup Junior Rescue Maze' },
    info: {
      en: 'Maze of 30 cm tiles with black tiles, a blue tile, checkpoints and colour victims on the walls. 8 minutes.',
      pt: 'Labirinto de ladrilhos de 30 cm com ladrilhos pretos, azul, pontos de controle e vítimas coloridas nas paredes. 8 minutos.',
      es: 'Laberinto de baldosas de 30 cm con baldosas negras, azul, puntos de control y víctimas de color en las paredes. 8 minutos.'
    }
  },
  {
    id: 'obr', arena: 'obr', robots: 1, duration: 300, profile: 'obr', rounds: 3, dropWorst: true,
    limits: { width: 0.25, length: 0.25, height: 0.25, mass: null },
    name: { en: 'OBR (Brazilian Robotics Olympiad) rescue', pt: 'OBR (Olimpíada Brasileira de Robótica) resgate', es: 'OBR (Olimpiada Brasileña de Robótica) rescate' },
    info: {
      en: '2026 rules: 5/3/1 points per tile by attempt, 10 per gap, bump, intersection and ramp tile, 20 per obstacle and seesaw, x1.3 per victim in the right area (x1.1 in the wrong one), exit bonus 60 - 5 per lack of progress, 10 s stopped is a lack of progress. 5 minutes, 3 rounds on different arenas, worst dropped.',
      pt: 'Regras 2026: 5/3/1 pontos por ladrilho conforme a tentativa, 10 por gap, lombada, interseção e rampa, 20 por obstáculo e gangorra, x1,3 por vítima na área certa (x1,1 na errada), bônus de chegada 60 - 5 por falha de progresso, 10 s parado é falha de progresso. 5 minutos, 3 rodadas em arenas diferentes, a pior é descartada.',
      es: 'Reglas 2026: 5/3/1 puntos por baldosa según el intento, 10 por hueco, reductor, intersección y rampa, 20 por obstáculo y balancín, x1,3 por víctima en el área correcta (x1,1 en la otra), bono de llegada 60 - 5 por falta de progreso, 10 s detenido es falta de progreso. 5 minutos, 3 rondas en arenas distintas, la peor se descarta.'
    }
  },
  {
    id: 'line_race', arena: 'line', robots: 1, duration: 180, limits: {},
    name: { en: 'Line follower race', pt: 'Corrida de seguidor de linha', es: 'Carrera de seguidor de línea' },
    info: { en: 'One lap as fast as possible.', pt: 'Uma volta no menor tempo.', es: 'Una vuelta en el menor tiempo.' }
  },
  {
    id: 'maze_free', arena: 'maze', robots: 1, duration: 300, limits: {},
    name: { en: 'Maze escape', pt: 'Fuga do labirinto', es: 'Escape del laberinto' },
    info: { en: 'Reach the red square.', pt: 'Chegue ao quadrado vermelho.', es: 'Llega al cuadrado rojo.' }
  },
  {
    id: 'rescue_room', arena: 'rescue', robots: 1, duration: 240, limits: {}, points: { ball: 10 },
    name: { en: 'Rescue room', pt: 'Sala de resgate', es: 'Sala de rescate' },
    info: { en: 'Carry the balls to the green area.', pt: 'Leve as bolinhas até a área verde.', es: 'Lleva las bolas al área verde.' }
  },
  {
    id: 'free', arena: 'free', robots: 2, duration: 0, limits: {},
    name: { en: 'Free practice', pt: 'Treino livre', es: 'Práctica libre' },
    info: { en: 'No rules and no clock.', pt: 'Sem regras e sem cronômetro.', es: 'Sin reglas ni reloj.' }
  }
];

export function getCompetition(id) {
  const c = structuredClone(COMPETITIONS.find(c => c.id === id) || COMPETITIONS[COMPETITIONS.length - 1]);
  c.arenaCount = ARENA_COUNT[c.arena] || 1;
  c.baseArena = c.arena;
  return c;
}

/** The same competition on its n-th arena (1-based). */
export function withArena(comp, n) {
  if (!comp || typeof comp.arena !== 'string' || !comp.arenaCount || comp.arenaCount < 2) return comp;
  const k = ((Math.max(1, n | 0) - 1) % comp.arenaCount) + 1;
  return { ...comp, arena: arenaVariant(comp.baseArena || splitArenaId(comp.arena)[0], k), arenaNo: k };
}

// Checks a robot against the limits of a competition. Returns a list of problems.
export function checkLimits(stats, limits = {}) {
  const issues = [];
  const cm = v => Math.round(v * 1000) / 10;
  if (limits.width && stats.width > limits.width + 1e-4) issues.push({ key: 'width', value: cm(stats.width), max: cm(limits.width) });
  if (limits.length && stats.length > limits.length + 1e-4) issues.push({ key: 'length', value: cm(stats.length), max: cm(limits.length) });
  if (limits.height && stats.height > limits.height + 1e-4) issues.push({ key: 'height', value: cm(stats.height), max: cm(limits.height) });
  if (limits.mass && stats.mass > limits.mass + 1e-4) issues.push({ key: 'mass', value: Math.round(stats.mass * 1000), max: Math.round(limits.mass * 1000) });
  return issues;
}
