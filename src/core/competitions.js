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
    id: 'rcj_line', arena: 'rcj_line', robots: 1, duration: 480,
    limits: { width: 0.25, length: 0.25, height: 0.25, mass: null },
    points: { tile: 5, intersection: 10, gap: 10, obstacle: 15, room: 20, alive: 30, dead: 20 },
    name: { en: 'RoboCup Junior Rescue Line', pt: 'RoboCup Junior Rescue Line', es: 'RoboCup Junior Rescue Line' },
    info: {
      en: 'Line course on 30 cm tiles with intersections, a gap, an obstacle and an evacuation room. 8 minutes.',
      pt: 'Percurso de linha em ladrilhos de 30 cm com interseções, gap, obstáculo e sala de evacuação. 8 minutos.',
      es: 'Recorrido de línea en baldosas de 30 cm con intersecciones, hueco, obstáculo y sala de evacuación. 8 minutos.'
    }
  },
  {
    id: 'rcj_maze', arena: 'rcj_maze', robots: 1, duration: 480,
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
    id: 'obr', arena: 'obr', robots: 1, duration: 300,
    limits: { width: 0.25, length: 0.25, height: 0.25, mass: null },
    points: { tile: 5, intersection: 15, gap: 10, obstacle: 20, room: 20, alive: 40, dead: 20 },
    name: { en: 'OBR (Brazilian Robotics Olympiad) rescue', pt: 'OBR (Olimpíada Brasileira de Robótica) resgate', es: 'OBR (Olimpiada Brasileña de Robótica) rescate' },
    info: {
      en: 'Practical rescue: follow the line, solve markers, gap and obstacle, then rescue victims in the room. 5 minutes.',
      pt: 'Modalidade prática: siga a linha, resolva marcadores, gap e obstáculo e resgate as vítimas da sala. 5 minutos.',
      es: 'Rescate práctico: sigue la línea, resuelve marcadores, hueco y obstáculo, y rescata a las víctimas de la sala. 5 minutos.'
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
  return structuredClone(COMPETITIONS.find(c => c.id === id) || COMPETITIONS[COMPETITIONS.length - 1]);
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
