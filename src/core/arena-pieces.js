// Custom arenas: a library of pieces grouped by competition and a compiler that turns an
// arena document (size, rules and a list of placed pieces) into the same arena data the
// built-in arenas use, so the simulator, the renderer and the rules work unchanged.
//
// Units: metres and degrees. A piece is { id, kind, x, z, rot, p: {params} }.
// Pieces are built in their own coordinates (+Z forward) and then turned by rot around Y.
import { Euler, Quaternion, Vector3 } from 'three';
import { COLORS, borderWalls, pathLength, checkpointsAlong } from './arena-shapes.js';

const DEG = Math.PI / 180;
const T = 0.30; // RoboCup / OBR tile
const L = (en, pt, es) => ({ en, pt, es: es || en });

export const ARENA_COLORS = {
  ...COLORS, wood: '#a87b4f', mdf: '#c9a27a', concrete: '#9aa0a6', hazard: '#f2c230', gray2: '#5b6270', darkgray: '#3d434d', purple: '#8e5bd6', cyan: '#18b5c9'
};

export const CATEGORIES = [
  { id: 'floor', icon: 'format_paint', name: L('Floor and tape', 'Piso e fitas', 'Piso y cintas') },
  { id: 'walls', icon: 'fence', name: L('Walls and structures', 'Paredes e estruturas', 'Paredes y estructuras') },
  { id: 'props', icon: 'deployed_code', name: L('Objects', 'Objetos', 'Objetos') },
  { id: 'sumo', icon: 'sports_mma', name: L('Sumo', 'Sumô', 'Sumo') },
  { id: 'combat', icon: 'swords', name: L('Robot combat', 'Combate', 'Combate') },
  { id: 'line', icon: 'route', name: L('Line following', 'Seguidor de linha', 'Seguidor de línea') },
  { id: 'tiles', icon: 'grid_on', name: L('RoboCup Jr / OBR tiles', 'Ladrilhos RoboCup Jr / OBR', 'Baldosas RoboCup Jr / OBR') },
  { id: 'course', icon: 'flag_circle', name: L('Course scoring (OBR / RoboCup 2026)', 'Pontuação do percurso (OBR / RoboCup 2026)', 'Puntuación del recorrido (OBR / RoboCup 2026)') },
  { id: 'rescue', icon: 'emergency', name: L('Rescue (victims)', 'Resgate (vítimas)', 'Rescate (víctimas)') },
  { id: 'maze', icon: 'grid_4x4', name: L('Maze', 'Labirinto', 'Laberinto') },
  { id: 'markers', icon: 'flag', name: L('Start and scoring', 'Largada e pontuação', 'Salida y puntuación') }
];

export const RULE_TYPES = ['free', 'sumo', 'combat', 'line', 'rescue_line', 'rescue', 'maze'];
export const HAZARDS = ['intersection', 'deadend', 'gap', 'speedbump', 'debris', 'ramp', 'obstacle', 'seesaw'];

// ---------- helpers that produce parts in local coordinates ----------
const rect = (x, z, w, d, color) => ({ floor: [{ shape: 'rect', x, z, w, d, color }] });
const wall = (x, y, z, w, h, d, color, extra = {}) => ({ pos: [x, y, z], size: [w, h, d], color, ...extra });
const merge = (...parts) => {
  const o = {};
  for (const p of parts) for (const [k, v] of Object.entries(p || {})) {
    if (Array.isArray(v)) o[k] = (o[k] || []).concat(v); else o[k] = v;
  }
  return o;
};
const lineTape = (pts, width, color = COLORS.black) => ({ floor: [{ shape: 'path', points: pts, width, color }] });
const tileBase = (p) => rect(0, 0, T, T, p.tile || COLORS.white);
const tileEdges = () => ({ floor: [
  { shape: 'rect', x: 0, z: T / 2 - 0.0015, w: T, d: 0.003, color: '#dcdcd6' },
  { shape: 'rect', x: T / 2 - 0.0015, z: 0, w: 0.003, d: T, color: '#dcdcd6' }
] });
const greenMark = (x, z) => rect(x, z, 0.025, 0.025, COLORS.green);

// ---------- the library ----------
// params: default values. edit: [key, kind] where kind = 'cm' (metres shown in cm), 'deg', 'num', 'int', 'color', 'bool', 'select:a,b'.
const P = [];
const def = (kind, cat, icon, name, params, edit, build) => P.push({ kind, cat, icon, name, params, edit, build });

// Floor and tape
def('floor_rect', 'floor', 'rectangle', L('Coloured area', 'Área colorida', 'Área de color'), { w: 0.4, d: 0.3, color: COLORS.green },
  [['w', 'cm'], ['d', 'cm'], ['color', 'color']], (p) => rect(0, 0, p.w, p.d, p.color));
def('floor_circle', 'floor', 'circle', L('Coloured circle', 'Círculo colorido', 'Círculo de color'), { r: 0.15, color: COLORS.blue },
  [['r', 'cm'], ['color', 'color']], (p) => ({ floor: [{ shape: 'circle', x: 0, z: 0, r: p.r, color: p.color }] }));
def('floor_ring', 'floor', 'radio_button_unchecked', L('Ring stripe', 'Anel', 'Anillo'), { r: 0.3, width: 0.02, color: COLORS.black },
  [['r', 'cm'], ['width', 'cm'], ['color', 'color']], (p) => ({ floor: [{ shape: 'ring', x: 0, z: 0, r1: p.r - p.width / 2, r2: p.r + p.width / 2, color: p.color }] }));
def('tape', 'floor', 'horizontal_rule', L('Tape strip', 'Fita', 'Cinta'), { len: 0.5, width: 0.02, color: COLORS.black },
  [['len', 'cm'], ['width', 'cm'], ['color', 'color']], (p) => rect(0, 0, p.width, p.len, p.color));
def('arrow', 'floor', 'arrow_upward', L('Floor arrow', 'Seta no chão', 'Flecha en el piso'), { size: 0.15, color: COLORS.yellow },
  [['size', 'cm'], ['color', 'color']], (p) => { const s = p.size; return { floor: [{ shape: 'poly', points: [[0, s / 2], [s / 2.5, 0], [s / 7, 0], [s / 7, -s / 2], [-s / 7, -s / 2], [-s / 7, 0], [-s / 2.5, 0]], color: p.color }] }; });
def('checker', 'floor', 'sports_score', L('Checkered area', 'Área quadriculada', 'Área a cuadros'), { w: 0.3, d: 0.15, cells: 6 },
  [['w', 'cm'], ['d', 'cm'], ['cells', 'int']], (p) => {
    const n = Math.max(2, Math.min(16, p.cells | 0)), c = p.w / n, rows = Math.max(1, Math.round(p.d / c));
    const fl = [{ shape: 'rect', x: 0, z: 0, w: p.w, d: rows * c, color: COLORS.white }];
    for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) if ((i + j) % 2) fl.push({ shape: 'rect', x: -p.w / 2 + (i + 0.5) * c, z: -rows * c / 2 + (j + 0.5) * c, w: c, d: c, color: COLORS.black });
    return { floor: fl };
  });
def('grid_paint', 'floor', 'grid_4x4', L('Grid lines', 'Grade no chão', 'Cuadrícula'), { w: 1.2, d: 0.9, step: 0.3, color: '#c4c4be' },
  [['w', 'cm'], ['d', 'cm'], ['step', 'cm'], ['color', 'color']], (p) => {
    const fl = [], t = 0.004;
    for (let x = -p.w / 2; x <= p.w / 2 + 1e-6; x += p.step) fl.push({ shape: 'rect', x, z: 0, w: t, d: p.d, color: p.color });
    for (let z = -p.d / 2; z <= p.d / 2 + 1e-6; z += p.step) fl.push({ shape: 'rect', x: 0, z, w: p.w, d: t, color: p.color });
    return { floor: fl };
  });
def('color_bands', 'floor', 'palette', L('Colour test bands', 'Faixas de cores', 'Franjas de colores'), { w: 0.5, band: 0.05 },
  [['w', 'cm'], ['band', 'cm']], (p) => ({ floor: ['black', 'white', 'green', 'red', 'blue', 'yellow', 'silver'].map((c, i) => ({ shape: 'rect', x: 0, z: (i - 3) * p.band * 1.6, w: p.w, d: p.band, color: COLORS[c] })) }));

// Walls and structures
def('wall', 'walls', 'remove', L('Straight wall', 'Parede reta', 'Pared recta'), { len: 0.6, h: 0.1, t: 0.015, color: '#7d8590' },
  [['len', 'cm'], ['h', 'cm'], ['t', 'cm'], ['color', 'color']], (p) => ({ walls: [wall(0, p.h / 2, 0, p.t, p.h, p.len, p.color)] }));
def('wall_corner', 'walls', 'turn_right', L('Corner wall (L)', 'Parede em L', 'Pared en L'), { len: 0.4, h: 0.1, t: 0.015, color: '#7d8590' },
  [['len', 'cm'], ['h', 'cm'], ['color', 'color']], (p) => ({ walls: [wall(0, p.h / 2, p.len / 2, p.t, p.h, p.len, p.color), wall(p.len / 2, p.h / 2, 0, p.len + p.t, p.h, p.t, p.color)] }));
def('wall_u', 'walls', 'crop_free', L('U-shaped wall', 'Parede em U', 'Pared en U'), { w: 0.4, d: 0.4, h: 0.1, color: '#7d8590' },
  [['w', 'cm'], ['d', 'cm'], ['h', 'cm'], ['color', 'color']], (p) => ({ walls: [
    wall(-p.w / 2, p.h / 2, 0, 0.015, p.h, p.d, p.color), wall(p.w / 2, p.h / 2, 0, 0.015, p.h, p.d, p.color), wall(0, p.h / 2, -p.d / 2, p.w + 0.015, p.h, 0.015, p.color)] }));
def('wall_round', 'walls', 'trip_origin', L('Round wall', 'Parede redonda', 'Pared redonda'), { r: 0.5, h: 0.1, arc: 360, color: '#7d8590' },
  [['r', 'cm'], ['h', 'cm'], ['arc', 'deg'], ['color', 'color']], (p) => {
    const n = Math.max(6, Math.round(p.arc / 15)), seg = 2 * Math.PI * p.r * (p.arc / 360) / n, ws = [];
    for (let i = 0; i < n; i++) { const a = (-p.arc / 2 + (i + 0.5) * p.arc / n); ws.push(wall(p.r * Math.sin(a * DEG), p.h / 2, p.r * Math.cos(a * DEG), seg * 1.05, p.h, 0.015, p.color, { rotY: a })); }
    return { walls: ws };
  });
def('curb', 'walls', 'minimize', L('Low curb', 'Meio-fio baixo', 'Bordillo bajo'), { len: 0.6, h: 0.02, color: '#c9ced6' },
  [['len', 'cm'], ['h', 'cm'], ['color', 'color']], (p) => ({ walls: [wall(0, p.h / 2, 0, 0.03, p.h, p.len, p.color)] }));
def('border', 'walls', 'border_outer', L('Border walls (box)', 'Cerca em volta', 'Borde perimetral'), { w: 1.2, d: 0.9, h: 0.1, color: '#9aa4b2' },
  [['w', 'cm'], ['d', 'cm'], ['h', 'cm'], ['color', 'color']], (p) => ({ walls: borderWalls(p.w, p.d, p.h, p.color).map(w => ({ ...w })) }));
def('ramp', 'walls', 'signal_cellular_4_bar', L('Ramp', 'Rampa', 'Rampa'), { len: 0.5, w: 0.3, angle: 15, color: ARENA_COLORS.wood },
  [['len', 'cm'], ['w', 'cm'], ['angle', 'deg'], ['color', 'color']], (p) => {
    const h = Math.sin(p.angle * DEG) * p.len / 2;
    return { walls: [wall(0, h - 0.004, 0, p.w, 0.012, p.len, p.color, { rotX: -p.angle })] };
  });
def('bridge', 'walls', 'landscape', L('Bridge (up, flat, down)', 'Ponte (sobe, reto, desce)', 'Puente'), { len: 0.3, w: 0.3, h: 0.06, color: ARENA_COLORS.wood },
  [['len', 'cm'], ['w', 'cm'], ['h', 'cm'], ['color', 'color']], (p) => {
    const ramp = Math.max(0.12, p.h / Math.tan(18 * DEG)), ang = Math.atan2(p.h, ramp) / DEG, hyp = Math.hypot(ramp, p.h);
    return { walls: [
      wall(0, p.h / 2 - 0.004, -(p.len / 2 + ramp / 2), p.w, 0.012, hyp, p.color, { rotX: -ang }),
      wall(0, p.h - 0.006, 0, p.w, 0.012, p.len, p.color),
      wall(0, p.h / 2 - 0.004, p.len / 2 + ramp / 2, p.w, 0.012, hyp, p.color, { rotX: ang })] };
  });
def('bump', 'walls', 'speed', L('Speed bump', 'Lombada', 'Reductor'), { w: 0.3, h: 0.012, color: COLORS.yellow },
  [['w', 'cm'], ['h', 'cm'], ['color', 'color']], (p) => ({ walls: [wall(0, p.h / 2, 0, p.w, p.h, 0.04, p.color)] }));
def('stairs', 'walls', 'stairs', L('Steps', 'Degraus', 'Escalones'), { w: 0.3, steps: 3, step: 0.012, color: '#8a8f98' },
  [['w', 'cm'], ['steps', 'int'], ['step', 'cm'], ['color', 'color']], (p) => {
    const n = Math.max(1, Math.min(8, p.steps | 0)), ws = [];
    for (let i = 0; i < n; i++) ws.push(wall(0, (i + 1) * p.step / 2, i * 0.08, p.w, (i + 1) * p.step, 0.08, p.color));
    return { walls: ws };
  });
def('gate', 'walls', 'door_front', L('Gate', 'Portal', 'Portal'), { w: 0.3, h: 0.2, color: COLORS.red },
  [['w', 'cm'], ['h', 'cm'], ['color', 'color']], (p) => ({ walls: [
    wall(-p.w / 2, p.h / 2, 0, 0.03, p.h, 0.03, p.color), wall(p.w / 2, p.h / 2, 0, 0.03, p.h, 0.03, p.color), wall(0, p.h - 0.015, 0, p.w + 0.03, 0.03, 0.03, p.color)] }));
def('tunnel', 'walls', 'subway', L('Tunnel', 'Túnel', 'Túnel'), { len: 0.4, w: 0.3, h: 0.2, color: '#5b6270' },
  [['len', 'cm'], ['w', 'cm'], ['h', 'cm'], ['color', 'color']], (p) => ({ walls: [
    wall(-p.w / 2, p.h / 2, 0, 0.015, p.h, p.len, p.color), wall(p.w / 2, p.h / 2, 0, 0.015, p.h, p.len, p.color), wall(0, p.h, 0, p.w + 0.015, 0.012, p.len, p.color)] }));
def('pillar', 'walls', 'view_column', L('Pillar', 'Pilar', 'Pilar'), { s: 0.06, h: 0.25, color: '#9aa4b2' },
  [['s', 'cm'], ['h', 'cm'], ['color', 'color']], (p) => ({ walls: [wall(0, p.h / 2, 0, p.s, p.h, p.s, p.color)] }));
def('fixed_block', 'walls', 'square', L('Fixed block', 'Bloco fixo', 'Bloque fijo'), { w: 0.1, h: 0.1, d: 0.1, color: '#c08a4a' },
  [['w', 'cm'], ['h', 'cm'], ['d', 'cm'], ['color', 'color']], (p) => ({ walls: [wall(0, p.h / 2, 0, p.w, p.h, p.d, p.color)] }));

// Objects (move when pushed)
def('box', 'props', 'package_2', L('Box (movable)', 'Caixa (móvel)', 'Caja (móvil)'), { s: 0.1, mass: 0.1, color: '#c08a4a' },
  [['s', 'cm'], ['mass', 'num'], ['color', 'color']], (p) => ({ objects: [{ type: 'box', size: [p.s, p.s, p.s], mass: p.mass, color: p.color, pos: [0, p.s / 2, 0] }] }));
def('crate', 'props', 'inventory_2', L('Long crate', 'Caixote', 'Cajón'), { w: 0.2, h: 0.08, d: 0.1, mass: 0.25, color: ARENA_COLORS.mdf },
  [['w', 'cm'], ['h', 'cm'], ['d', 'cm'], ['mass', 'num'], ['color', 'color']], (p) => ({ objects: [{ type: 'box', size: [p.w, p.h, p.d], mass: p.mass, color: p.color, pos: [0, p.h / 2, 0] }] }));
def('can', 'props', 'local_drink', L('Can', 'Lata', 'Lata'), { r: 0.033, h: 0.12, mass: 0.08, color: COLORS.red },
  [['r', 'cm'], ['h', 'cm'], ['mass', 'num'], ['color', 'color']], (p) => ({ objects: [{ type: 'can', r: p.r, h: p.h, mass: p.mass, color: p.color, pos: [0, p.h / 2, 0] }] }));
def('cone', 'props', 'traffic', L('Traffic cone', 'Cone', 'Cono'), { h: 0.12, mass: 0.05, color: COLORS.orange },
  [['h', 'cm'], ['color', 'color']], (p) => ({ objects: [{ type: 'can', r: 0.025, h: p.h, mass: p.mass, color: p.color, pos: [0, p.h / 2, 0] }] }));
def('ball', 'props', 'sports_soccer', L('Ball', 'Bola', 'Pelota'), { r: 0.03, mass: 0.03, color: COLORS.blue },
  [['r', 'cm'], ['mass', 'num'], ['color', 'color']], (p) => ({ objects: [{ type: 'ball', r: p.r, mass: p.mass, color: p.color, pos: [0, p.r + 0.001, 0] }] }));
def('cube_row', 'props', 'view_week', L('Row of cubes', 'Fileira de cubos', 'Fila de cubos'), { n: 4, s: 0.05, gap: 0.08, color: COLORS.yellow },
  [['n', 'int'], ['s', 'cm'], ['gap', 'cm'], ['color', 'color']], (p) => {
    const n = Math.max(1, Math.min(12, p.n | 0));
    return { objects: Array.from({ length: n }, (_, i) => ({ type: 'box', size: [p.s, p.s, p.s], mass: 0.04, color: p.color, pos: [(i - (n - 1) / 2) * p.gap, p.s / 2, 0] })) };
  });
def('cans_row', 'props', 'liquor', L('Row of cans', 'Fileira de latas', 'Fila de latas'), { n: 4, gap: 0.15 },
  [['n', 'int'], ['gap', 'cm']], (p) => {
    const n = Math.max(1, Math.min(12, p.n | 0)), cols = [COLORS.red, COLORS.blue, COLORS.yellow, COLORS.green];
    return { objects: Array.from({ length: n }, (_, i) => ({ type: 'can', r: 0.033, h: 0.12, mass: 0.08, color: cols[i % 4], pos: [(i - (n - 1) / 2) * p.gap, 0.06, 0] })) };
  });

// Sumo
def('dohyo', 'sumo', 'sports_mma', L('Sumo ring (dohyo)', 'Ringue de sumô (dohyo)', 'Ring de sumo (dohyo)'), { r: 0.77, edge: 0.05, h: 0.05 },
  [['r', 'cm'], ['edge', 'cm'], ['h', 'cm']], (p) => ({
    platforms: [{ shape: 'cylinder', x: 0, z: 0, r: p.r, top: 0, height: p.h, color: COLORS.black }],
    floor: [{ shape: 'circle', x: 0, z: 0, r: p.r, color: COLORS.white }, { shape: 'circle', x: 0, z: 0, r: p.r - p.edge, color: COLORS.black },
      { shape: 'rect', x: p.r * 0.13, z: 0, w: 0.02, d: p.r * 0.26, color: '#7a5230' }, { shape: 'rect', x: -p.r * 0.13, z: 0, w: 0.02, d: p.r * 0.26, color: '#7a5230' }],
    ring: { x: 0, z: 0, r: p.r },
    spawns: [{ pos: [p.r * 0.45, 0], heading: -90 }, { pos: [-p.r * 0.45, 0], heading: 90 }],
    ground: { y: -p.h - 0.07, color: '#5b6270' }
  }));
def('dohyo_mini', 'sumo', 'sports_kabaddi', L('Mini sumo ring (77 cm)', 'Ringue de mini sumô (77 cm)', 'Ring de minisumo (77 cm)'), { r: 0.385, edge: 0.025, h: 0.025 },
  [['r', 'cm'], ['edge', 'cm']], (p) => P.find(x => x.kind === 'dohyo').build(p));
def('shikiri', 'sumo', 'pause', L('Start lines (shikiri)', 'Linhas de largada (shikiri)', 'Líneas de salida'), { gap: 0.2, len: 0.2 },
  [['gap', 'cm'], ['len', 'cm']], (p) => ({ floor: [{ shape: 'rect', x: p.gap / 2, z: 0, w: 0.02, d: p.len, color: '#7a5230' }, { shape: 'rect', x: -p.gap / 2, z: 0, w: 0.02, d: p.len, color: '#7a5230' }] }));

// Robot combat
def('pit', 'combat', 'crop_square', L('Pit (hole)', 'Buraco', 'Pozo'), { w: 0.5, d: 0.35, stripe: 0.05 },
  [['w', 'cm'], ['d', 'cm'], ['stripe', 'cm']], (p) => ({
    floor: [{ shape: 'rect', x: 0, z: 0, w: p.w + 2 * p.stripe, d: p.d + 2 * p.stripe, color: COLORS.yellow }, { shape: 'rect', x: 0, z: 0, w: p.w, d: p.d, color: null }],
    holes: [{ x: 0, z: 0, w: p.w, d: p.d }], ground: { y: -0.25, color: '#1d2027' }
  }));
def('hazard', 'combat', 'warning', L('Hazard stripes', 'Faixa de perigo', 'Franja de peligro'), { len: 0.6, w: 0.08 },
  [['len', 'cm'], ['w', 'cm']], (p) => {
    const n = Math.max(2, Math.round(p.len / 0.06)), fl = [{ shape: 'rect', x: 0, z: 0, w: p.w, d: p.len, color: COLORS.black }];
    for (let i = 0; i < n; i += 2) fl.push({ shape: 'rect', x: 0, z: -p.len / 2 + (i + 0.5) * p.len / n, w: p.w, d: p.len / n, color: COLORS.yellow });
    return { floor: fl };
  });
def('wedge', 'combat', 'change_history', L('Wedge ramp', 'Cunha', 'Cuña'), { w: 0.25, len: 0.2, angle: 12, color: '#9aa4b2' },
  [['w', 'cm'], ['len', 'cm'], ['angle', 'deg'], ['color', 'color']], (p) => ({ walls: [wall(0, Math.sin(p.angle * DEG) * p.len / 2 - 0.004, 0, p.w, 0.012, p.len, p.color, { rotX: p.angle })] }));
def('heavy_block', 'combat', 'weight', L('Heavy push block', 'Bloco pesado', 'Bloque pesado'), { s: 0.12, mass: 0.6, color: COLORS.orange },
  [['s', 'cm'], ['mass', 'num'], ['color', 'color']], (p) => ({ objects: [{ type: 'box', size: [p.s, p.s, p.s], mass: p.mass, color: p.color, pos: [0, p.s / 2, 0] }] }));
def('bumper', 'combat', 'shield', L('Bumper wall', 'Para-choque', 'Defensa'), { len: 0.5, h: 0.06, color: COLORS.red },
  [['len', 'cm'], ['h', 'cm'], ['color', 'color']], (p) => ({ walls: [wall(0, p.h / 2, 0, 0.05, p.h, p.len, p.color)] }));
def('arena_plate', 'combat', 'square_foot', L('Steel plate', 'Chapa de aço', 'Placa de acero'), { w: 0.6, d: 0.6, color: '#4c5360' },
  [['w', 'cm'], ['d', 'cm'], ['color', 'color']], (p) => rect(0, 0, p.w, p.d, p.color));

// Line following (free shapes)
def('line_straight', 'line', 'straight', L('Straight line', 'Linha reta', 'Línea recta'), { len: 0.5, width: 0.02 },
  [['len', 'cm'], ['width', 'cm']], (p) => lineTape([[0, -p.len / 2], [0, p.len / 2]], p.width));
def('line_curve', 'line', 'turn_slight_right', L('Curved line', 'Linha curva', 'Línea curva'), { r: 0.3, angle: 90, width: 0.02 },
  [['r', 'cm'], ['angle', 'deg'], ['width', 'cm']], (p) => lineTape(arcLocal(p.r, p.angle), p.width));
def('line_s', 'line', 'line_curve', L('S curve', 'Curva em S', 'Curva en S'), { len: 0.5, amp: 0.12, width: 0.02 },
  [['len', 'cm'], ['amp', 'cm'], ['width', 'cm']], (p) => lineTape(Array.from({ length: 33 }, (_, i) => { const t = i / 32; return [Math.sin(t * Math.PI * 2) * p.amp, -p.len / 2 + t * p.len]; }), p.width));
def('line_zigzag', 'line', 'timeline', L('Zigzag', 'Zigue-zague', 'Zigzag'), { len: 0.6, amp: 0.1, teeth: 4, width: 0.02 },
  [['len', 'cm'], ['amp', 'cm'], ['teeth', 'int'], ['width', 'cm']], (p) => {
    const n = Math.max(1, Math.min(12, p.teeth | 0)) * 2, pts = [];
    for (let i = 0; i <= n; i++) pts.push([i === 0 || i === n ? 0 : (i % 2 ? p.amp : -p.amp), -p.len / 2 + i * p.len / n]);
    return lineTape(pts, p.width);
  });
def('line_loop', 'line', 'circle', L('Closed loop (oval)', 'Circuito fechado (oval)', 'Circuito cerrado'), { w: 1.4, d: 0.8, width: 0.02 },
  [['w', 'cm'], ['d', 'cm'], ['width', 'cm']], (p) => {
    const pts = []; for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2; pts.push([Math.cos(a) * p.w / 2, Math.sin(a) * p.d / 2]); }
    return { floor: [{ shape: 'path', points: pts, width: p.width, closed: true, color: COLORS.black }], loop: pts };
  });
def('line_dashed', 'line', 'more_horiz', L('Dashed line', 'Linha tracejada', 'Línea discontinua'), { len: 0.6, dash: 0.05, gap: 0.04, width: 0.02 },
  [['len', 'cm'], ['dash', 'cm'], ['gap', 'cm'], ['width', 'cm']], (p) => {
    const fl = []; for (let z = -p.len / 2; z < p.len / 2; z += p.dash + p.gap) fl.push({ shape: 'rect', x: 0, z: Math.min(z + p.dash / 2, p.len / 2), w: p.width, d: Math.min(p.dash, p.len / 2 - z), color: COLORS.black });
    return { floor: fl };
  });
def('line_cross', 'line', 'add', L('Crossing', 'Cruzamento', 'Cruce'), { len: 0.3, width: 0.02 },
  [['len', 'cm'], ['width', 'cm']], (p) => merge(lineTape([[0, -p.len / 2], [0, p.len / 2]], p.width), lineTape([[-p.len / 2, 0], [p.len / 2, 0]], p.width)));
def('line_t', 'line', 'call_split', L('T junction', 'Junção em T', 'Unión en T'), { len: 0.3, width: 0.02 },
  [['len', 'cm'], ['width', 'cm']], (p) => merge(lineTape([[0, -p.len / 2], [0, 0]], p.width), lineTape([[-p.len / 2, 0], [p.len / 2, 0]], p.width)));
def('line_gap', 'line', 'space_bar', L('Line with gap', 'Linha com falha', 'Línea con hueco'), { len: 0.5, gap: 0.12, width: 0.02 },
  [['len', 'cm'], ['gap', 'cm'], ['width', 'cm']], (p) => merge(lineTape([[0, -p.len / 2], [0, -p.gap / 2]], p.width), lineTape([[0, p.gap / 2], [0, p.len / 2]], p.width)));
def('line_white', 'line', 'contrast', L('White line on black', 'Linha branca no preto', 'Línea blanca sobre negro'), { len: 0.6, w: 0.25, width: 0.02 },
  [['len', 'cm'], ['w', 'cm'], ['width', 'cm']], (p) => merge(rect(0, 0, p.w, p.len, COLORS.black), lineTape([[0, -p.len / 2], [0, p.len / 2]], p.width, COLORS.white)));

// RoboCup Junior / OBR 30 cm tiles
def('tile_blank', 'tiles', 'check_box_outline_blank', L('Blank tile', 'Ladrilho liso', 'Baldosa lisa'), { tile: COLORS.white },
  [['tile', 'color']], (p) => merge(tileBase(p), tileEdges()));
def('tile_straight', 'tiles', 'straight', L('Tile: straight', 'Ladrilho: reto', 'Baldosa: recta'), { tile: COLORS.white },
  [['tile', 'color']], (p) => merge(tileBase(p), tileEdges(), lineTape([[0, -T / 2], [0, T / 2]], 0.02)));
def('tile_curve', 'tiles', 'turn_right', L('Tile: curve', 'Ladrilho: curva', 'Baldosa: curva'), { tile: COLORS.white },
  [['tile', 'color']], (p) => merge(tileBase(p), tileEdges(), lineTape(Array.from({ length: 17 }, (_, i) => { const a = i / 16 * Math.PI / 2; return [T / 2 - Math.cos(a) * T / 2, -T / 2 + Math.sin(a) * T / 2]; }).map(([x, z]) => [x - T / 2 + T / 2, z]), 0.02)));
def('tile_zigzag', 'tiles', 'timeline', L('Tile: zigzag', 'Ladrilho: zigue-zague', 'Baldosa: zigzag'), { tile: COLORS.white },
  [['tile', 'color']], (p) => merge(tileBase(p), tileEdges(), lineTape([[0, -T / 2], [0, -0.09], [0.07, -0.04], [-0.07, 0.04], [0, 0.09], [0, T / 2]], 0.02)));
def('tile_cross_green', 'tiles', 'add_box', L('Tile: crossing with green markers', 'Ladrilho: cruzamento com verdes', 'Baldosa: cruce con verdes'), { left: true, right: false, tile: COLORS.white },
  [['left', 'bool'], ['right', 'bool'], ['tile', 'color']], (p) => merge(tileBase(p), tileEdges(), lineTape([[0, -T / 2], [0, T / 2]], 0.02), lineTape([[-T / 2, 0], [T / 2, 0]], 0.02),
    p.left ? greenMark(0.03, -0.03) : null, p.right ? greenMark(-0.03, -0.03) : null));
def('tile_t_green', 'tiles', 'call_split', L('Tile: T with green marker', 'Ladrilho: T com verde', 'Baldosa: T con verde'), { side: 'left', tile: COLORS.white },
  [['side', 'select:left,right,both'], ['tile', 'color']], (p) => merge(tileBase(p), tileEdges(), lineTape([[0, -T / 2], [0, 0]], 0.02), lineTape([[-T / 2, 0], [T / 2, 0]], 0.02),
    p.side !== 'right' ? greenMark(0.03, -0.03) : null, p.side !== 'left' ? greenMark(-0.03, -0.03) : null));
def('tile_gap', 'tiles', 'space_bar', L('Tile: gap', 'Ladrilho: falha', 'Baldosa: hueco'), { gap: 0.1, tile: COLORS.white },
  [['gap', 'cm'], ['tile', 'color']], (p) => merge(tileBase(p), tileEdges(), lineTape([[0, -T / 2], [0, -p.gap / 2]], 0.02), lineTape([[0, p.gap / 2], [0, T / 2]], 0.02)));
def('tile_obstacle', 'tiles', 'block', L('Tile: obstacle', 'Ladrilho: obstáculo', 'Baldosa: obstáculo'), { tile: COLORS.white, color: '#c0392b' },
  [['tile', 'color'], ['color', 'color']], (p) => merge(tileBase(p), tileEdges(), lineTape([[0, -T / 2], [0, T / 2]], 0.02), { walls: [wall(0, 0.05, 0, 0.1, 0.1, 0.06, p.color)] }));
def('tile_speedbump', 'tiles', 'speed', L('Tile: speed bump', 'Ladrilho: lombada', 'Baldosa: reductor'), { tile: COLORS.white },
  [['tile', 'color']], (p) => merge(tileBase(p), tileEdges(), lineTape([[0, -T / 2], [0, T / 2]], 0.02), { walls: [wall(0, 0.005, 0, T * 0.9, 0.01, 0.025, '#d0d0cc')] }));
def('tile_ramp', 'tiles', 'signal_cellular_4_bar', L('Tile: ramp', 'Ladrilho: rampa', 'Baldosa: rampa'), { angle: 15 },
  [['angle', 'deg']], (p) => ({ walls: [wall(0, Math.sin(p.angle * DEG) * T / 2 - 0.004, 0, T, 0.012, T / Math.cos(p.angle * DEG), '#f5f5f0', { rotX: -p.angle })], floor: lineTape([[0, -T / 2], [0, -T / 2 + 0.03]], 0.02).floor }));
def('tile_silver', 'tiles', 'texture', L('Tile: silver entrance', 'Ladrilho: entrada prateada', 'Baldosa: entrada plateada'), { tile: COLORS.white },
  [['tile', 'color']], (p) => merge(tileBase(p), tileEdges(), lineTape([[0, -T / 2], [0, T / 2 - 0.03]], 0.02), rect(0, T / 2 - 0.0125, T, 0.025, COLORS.silver)));
def('tile_start', 'tiles', 'sports_score', L('Tile: start', 'Ladrilho: largada', 'Baldosa: salida'), { tile: COLORS.white },
  [['tile', 'color']], (p) => merge(tileBase(p), tileEdges(), lineTape([[0, -T / 2 + 0.04], [0, T / 2]], 0.02), rect(0, -T / 2 + 0.03, T * 0.7, 0.02, COLORS.green),
    { spawns: [{ pos: [0, -T / 2 + 0.08], heading: 0 }] }));
def('tile_dead_end', 'tiles', 'block', L('Tile: dead end (U turn)', 'Ladrilho: beco (meia-volta)', 'Baldosa: callejón'), { tile: COLORS.white },
  [['tile', 'color']], (p) => merge(tileBase(p), tileEdges(), lineTape([[0, -T / 2], [0, 0.04]], 0.02), greenMark(0.03, -0.03), greenMark(-0.03, -0.03)));

def('tile_sharp', 'tiles', 'turn_sharp_right', L('Tile: sharp 90° corner', 'Ladrilho: curva fechada 90°', 'Baldosa: esquina 90°'), { tile: COLORS.white },
  [['tile', 'color']], (p) => merge(tileBase(p), tileEdges(), lineTape([[0, -T / 2], [0, 0], [T / 2, 0]], 0.02)));
def('tile_cross_plain', 'tiles', 'add', L('Tile: crossing without marker (go straight)', 'Ladrilho: cruzamento sem marcador (siga reto)', 'Baldosa: cruce sin marcador'), { tile: COLORS.white },
  [['tile', 'color']], (p) => merge(tileBase(p), tileEdges(), lineTape([[0, -T / 2], [0, T / 2]], 0.02), lineTape([[-T / 2, 0], [T / 2, 0]], 0.02)));
def('tile_double_green', 'tiles', 'u_turn_left', L('Tile: crossing with two greens (turn around)', 'Ladrilho: cruzamento com dois verdes (meia-volta)', 'Baldosa: cruce con dos verdes'), { tile: COLORS.white },
  [['tile', 'color']], (p) => merge(tileBase(p), tileEdges(), lineTape([[0, -T / 2], [0, T / 2]], 0.02), lineTape([[-T / 2, 0], [T / 2, 0]], 0.02), greenMark(0.03, -0.03), greenMark(-0.03, -0.03)));
def('tile_gap_curve', 'tiles', 'line_curve', L('Tile: curve with gap', 'Ladrilho: curva com falha', 'Baldosa: curva con hueco'), { gap: 0.1, tile: COLORS.white },
  [['gap', 'cm'], ['tile', 'color']], (p) => merge(tileBase(p), tileEdges(), lineTape([[0, -T / 2], [0, -T / 2 + 0.05]], 0.02), lineTape([[0, -T / 2 + 0.05 + p.gap], [0, 0.02], [T / 2, 0.02]], 0.02)));
def('tile_obstacle_round', 'tiles', 'circle', L('Tile: round obstacle (15 cm)', 'Ladrilho: obstáculo redondo (15 cm)', 'Baldosa: obstáculo redondo'), { tile: COLORS.white, h: 0.15 },
  [['h', 'cm'], ['tile', 'color']], (p) => merge(tileBase(p), tileEdges(), lineTape([[0, -T / 2], [0, T / 2]], 0.02), { objects: [{ type: 'can', r: 0.04, h: p.h, mass: 2, color: '#8a5a2b', pos: [0, p.h / 2, 0] }] }));
def('tile_debris', 'tiles', 'grain', L('Tile: debris (toothpicks)', 'Ladrilho: detritos (palitos)', 'Baldosa: escombros'), { n: 6, tile: COLORS.white },
  [['n', 'int'], ['tile', 'color']], (p) => {
    const objs = [], n = Math.max(1, Math.min(14, p.n | 0));
    for (let i = 0; i < n; i++) { const z = -T / 2 + 0.03 + i * (T - 0.06) / Math.max(1, n - 1); objs.push({ type: 'box', size: [0.07, 0.003, 0.003], mass: 0.002, color: '#d9b77a', pos: [((i * 37) % 5 - 2) * 0.01, 0.002, z] }); }
    return merge(tileBase(p), tileEdges(), lineTape([[0, -T / 2], [0, T / 2]], 0.02), { objects: objs });
  });
def('tile_seesaw', 'tiles', 'balance', L('Tile: seesaw', 'Ladrilho: gangorra', 'Baldosa: balancín'), { len: 0.6, angle: 18, tile: COLORS.white },
  [['len', 'cm'], ['angle', 'deg'], ['tile', 'color']], (p) => merge(tileBase(p), tileEdges(), lineTape([[0, -T / 2], [0, T / 2]], 0.02), {
    walls: [wall(0, 0.03, 0, 0.12, 0.06, 0.03, '#6b5b45')],
    objects: [{ type: 'box', size: [0.25, 0.012, p.len], mass: 0.4, color: '#f2efe6', pos: [0, 0.066, 0], hinge: { at: [0, 0.066, 0], axis: [1, 0, 0], limit: p.angle } }]
  }));
def('tile_bridge', 'tiles', 'architecture', L('Tile: bridge / passage (25 cm under)', 'Ladrilho: ponte / passagem (25 cm por baixo)', 'Baldosa: puente / paso'), { tile: COLORS.white },
  [['tile', 'color']], (p) => merge(tileBase(p), tileEdges(), lineTape([[0, -T / 2], [0, T / 2]], 0.02), { walls: [
    wall(-T / 2 + 0.0125, 0.13, -T / 2 + 0.0125, 0.025, 0.26, 0.025, '#e07b39'), wall(T / 2 - 0.0125, 0.13, -T / 2 + 0.0125, 0.025, 0.26, 0.025, '#e07b39'),
    wall(-T / 2 + 0.0125, 0.13, T / 2 - 0.0125, 0.025, 0.26, 0.025, '#e07b39'), wall(T / 2 - 0.0125, 0.13, T / 2 - 0.0125, 0.025, 0.26, 0.025, '#e07b39'),
    wall(0, 0.265, 0, T, 0.012, T, '#e07b39')] }));
def('tile_exit', 'tiles', 'logout', L('Tile: room exit (black strip)', 'Ladrilho: saída da sala (fita preta)', 'Baldosa: salida de la sala'), { tile: COLORS.white },
  [['tile', 'color']], (p) => merge(tileBase(p), tileEdges(), rect(0, -T / 2 + 0.0125, 0.25, 0.025, COLORS.black), lineTape([[0, -T / 2 + 0.03], [0, T / 2]], 0.02)));
def('tile_goal', 'tiles', 'sports_score', L('Tile: goal (red strip)', 'Ladrilho: chegada (faixa vermelha)', 'Baldosa: meta (franja roja)'), { tile: COLORS.white },
  [['tile', 'color']], (p) => merge(tileBase(p), tileEdges(), lineTape([[0, -T / 2], [0, 0]], 0.02), rect(0, 0, T, 0.025, COLORS.red), { goalTile: { x: 0, z: 0, w: T, d: T } }));

// Course scoring markers (2026 rules). They mark the course for the score and are not painted
// on the floor (except the checkpoint disc), so sensors see the field as it is.
def('course_tile', 'course', 'select_all', L('Course tile (scores 5/3/1)', 'Ladrilho do percurso (vale 5/3/1)', 'Baldosa del recorrido (5/3/1)'), { hazard: 'none', hazard2: 'none' },
  [['hazard', 'select:none,' + 'intersection,deadend,gap,speedbump,debris,ramp,obstacle,seesaw'], ['hazard2', 'select:none,intersection,deadend,gap,speedbump,debris,ramp,obstacle,seesaw']],
  (p) => ({ courseTile: { hazards: [p.hazard, p.hazard2].filter(h => h && h !== 'none') }, marker: 'course' }));
def('course_checkpoint', 'course', 'adjust', L('Checkpoint (orange disc)', 'Checkpoint (disco laranja)', 'Checkpoint (disco naranja)'), { order: 1 },
  [['order', 'int']], (p) => ({ floor: [{ shape: 'circle', x: 0.1, z: 0.1, r: 0.015, color: '#f08c00' }], courseCp: { order: p.order | 0 }, marker: 'cp' }));
def('course_goal', 'course', 'sports_score', L('Goal area (exit bonus)', 'Área de chegada (bônus)', 'Área de meta (bono)'), { w: T, d: T },
  [['w', 'cm'], ['d', 'cm']], (p) => ({ goalTile: { x: 0, z: 0, w: p.w, d: p.d }, marker: 'goal' }));
def('course_room', 'course', 'meeting_room', L('Evacuation zone area', 'Área da sala de resgate', 'Área de la zona de evacuación'), { w: 1.2, d: 0.9 },
  [['w', 'cm'], ['d', 'cm']], (p) => ({ room: { x: 0, z: 0, w: p.w, d: p.d }, marker: 'room' }));

// Rescue
def('rescue_zone', 'rescue', 'check_box', L('Rescue zone (scores)', 'Área de resgate (pontua)', 'Zona de rescate (puntúa)'), { w: 0.4, d: 0.4, color: COLORS.green },
  [['w', 'cm'], ['d', 'cm'], ['color', 'color']], (p) => merge(rect(0, 0, p.w, p.d, p.color), { zone: { x: 0, z: 0, w: p.w, d: p.d } }));
def('evac_triangle_green', 'rescue', 'change_history', L('Green corner (alive)', 'Canto verde (vivas)', 'Esquina verde (vivas)'), { s: 0.3 },
  [['s', 'cm']], (p) => ({ zoneAlive: [[-p.s / 2, -p.s / 2], [p.s / 2, -p.s / 2], [-p.s / 2, p.s / 2]], floor: [{ shape: 'poly', points: [[-p.s / 2, -p.s / 2], [p.s / 2, -p.s / 2], [-p.s / 2, p.s / 2]], color: COLORS.green }],
    walls: [wall(-p.s / 2 + 0.004, 0.003, 0, 0.008, 0.006, p.s, '#16803a'), wall(0, 0.003, -p.s / 2 + 0.004, p.s, 0.006, 0.008, '#16803a')] }));
def('evac_triangle_red', 'rescue', 'change_history', L('Red corner (dead)', 'Canto vermelho (mortas)', 'Esquina roja (muertas)'), { s: 0.3 },
  [['s', 'cm']], (p) => ({ zoneDead: [[-p.s / 2, -p.s / 2], [p.s / 2, -p.s / 2], [-p.s / 2, p.s / 2]], floor: [{ shape: 'poly', points: [[-p.s / 2, -p.s / 2], [p.s / 2, -p.s / 2], [-p.s / 2, p.s / 2]], color: COLORS.red }],
    walls: [wall(-p.s / 2 + 0.004, 0.003, 0, 0.008, 0.006, p.s, '#9b1c1c'), wall(0, 0.003, -p.s / 2 + 0.004, p.s, 0.006, 0.008, '#9b1c1c')] }));
def('evac_room', 'rescue', 'meeting_room', L('Evacuation room (2026: 120 x 90)', 'Sala de evacuação (2026: 120 x 90)', 'Sala de evacuación (2026)'), { w: 0.9, d: 1.2, h: 0.1, exit: true },
  [['w', 'cm'], ['d', 'cm'], ['h', 'cm'], ['exit', 'bool']], (p) => {
    const c = '#7d8590', hw = p.w / 2, hd = p.d / 2, door = 0.28;
    const green = [[hw, hd], [hw - 0.3, hd], [hw, hd - 0.3]], red = [[-hw, hd], [-hw + 0.3, hd], [-hw, hd - 0.3]];
    const walls = [wall(-hw, p.h / 2, 0, 0.015, p.h, p.d, c), wall(0, p.h / 2, hd, p.w, p.h, 0.015, c),
      wall(-hw / 2 - door / 4, p.h / 2, -hd, hw - door / 2, p.h, 0.015, c), wall(hw / 2 + door / 4, p.h / 2, -hd, hw - door / 2, p.h, 0.015, c)];
    const floor = [{ shape: 'rect', x: 0, z: 0, w: p.w, d: p.d, color: COLORS.white }, { shape: 'rect', x: 0, z: -hd + 0.0125, w: 0.25, d: 0.025, color: COLORS.silver },
      { shape: 'poly', points: green, color: COLORS.green }, { shape: 'poly', points: red, color: COLORS.red }];
    if (p.exit) {
      // exit door on the right wall, near the entrance side, with the black strip
      const ez = -hd + 0.15 + door / 2, a = -hd, b = ez - door / 2, c2 = ez + door / 2;
      walls.push(wall(hw, p.h / 2, (a + b) / 2, 0.015, p.h, b - a, c), wall(hw, p.h / 2, (c2 + hd) / 2, 0.015, p.h, hd - c2, c));
      floor.push({ shape: 'rect', x: hw - 0.0125, z: ez, w: 0.025, d: 0.25, color: COLORS.black });
    } else walls.push(wall(hw, p.h / 2, 0, 0.015, p.h, p.d, c));
    return { floor, walls, room: { x: 0, z: 0, w: p.w, d: p.d }, zoneAlive: green, zoneDead: red };
  });
def('victim_alive', 'rescue', 'radio_button_checked', L('Victim alive (silver ball)', 'Vítima viva (bola prateada)', 'Víctima viva (plateada)'), { r: 0.024 },
  [['r', 'cm']], (p) => ({ objects: [{ type: 'ball', r: p.r, mass: 0.03, color: COLORS.silver, alive: true, pos: [0, p.r + 0.001, 0] }] }));
def('victim_dead', 'rescue', 'radio_button_unchecked', L('Victim dead (black ball)', 'Vítima morta (bola preta)', 'Víctima muerta (negra)'), { r: 0.024 },
  [['r', 'cm']], (p) => ({ objects: [{ type: 'ball', r: p.r, mass: 0.03, color: COLORS.black, alive: false, pos: [0, p.r + 0.001, 0] }] }));
def('victim_group', 'rescue', 'scatter_plot', L('Group of victims', 'Grupo de vítimas', 'Grupo de víctimas'), { alive: 2, dead: 1, spread: 0.2 },
  [['alive', 'int'], ['dead', 'int'], ['spread', 'cm']], (p) => {
    const a = Math.max(0, Math.min(8, p.alive | 0)), d = Math.max(0, Math.min(8, p.dead | 0)), n = a + d, objs = [];
    for (let i = 0; i < n; i++) { const ang = i / Math.max(1, n) * Math.PI * 2; objs.push({ type: 'ball', r: 0.024, mass: 0.03, color: i < a ? COLORS.silver : COLORS.black, alive: i < a, pos: [Math.cos(ang) * p.spread / 2, 0.025, Math.sin(ang) * p.spread / 2] }); }
    return { objects: objs };
  });
def('silver_tape', 'rescue', 'texture', L('Silver tape', 'Fita prateada', 'Cinta plateada'), { len: 0.25 },
  [['len', 'cm']], (p) => rect(0, 0, p.len, 0.025, COLORS.silver));

// Maze
def('maze_wall', 'maze', 'remove', L('Maze wall (one tile)', 'Parede do labirinto (1 ladrilho)', 'Pared de laberinto'), { tiles: 1, h: 0.15, color: '#f1efe9' },
  [['tiles', 'int'], ['h', 'cm'], ['color', 'color']], (p) => ({ walls: [wall(0, p.h / 2, 0, 0.012, p.h, T * Math.max(1, p.tiles | 0) + 0.012, p.color)] }));
def('maze_cell', 'maze', 'check_box_outline_blank', L('Closed cell', 'Célula fechada', 'Celda cerrada'), { open: 'front', h: 0.15, color: '#f1efe9' },
  [['open', 'select:front,back,left,right,none'], ['h', 'cm'], ['color', 'color']], (p) => {
    const ws = [];
    if (p.open !== 'front') ws.push(wall(0, p.h / 2, T / 2, T + 0.012, p.h, 0.012, p.color));
    if (p.open !== 'back') ws.push(wall(0, p.h / 2, -T / 2, T + 0.012, p.h, 0.012, p.color));
    if (p.open !== 'left') ws.push(wall(T / 2, p.h / 2, 0, 0.012, p.h, T, p.color));
    if (p.open !== 'right') ws.push(wall(-T / 2, p.h / 2, 0, 0.012, p.h, T, p.color));
    return { walls: ws };
  });
def('maze_grid', 'maze', 'grid_4x4', L('Maze floor (tiles)', 'Piso do labirinto', 'Piso del laberinto'), { cols: 4, rows: 4, h: 0.15, color: '#f1efe9' },
  [['cols', 'int'], ['rows', 'int'], ['h', 'cm'], ['color', 'color']], (p) => {
    const c = Math.max(1, Math.min(12, p.cols | 0)), r = Math.max(1, Math.min(12, p.rows | 0)), W = c * T, D = r * T;
    return merge(rect(0, 0, W, D, '#fbfaf6'), P.find(x => x.kind === 'grid_paint').build({ w: W, d: D, step: T, color: '#dcdcd6' }), { walls: borderWalls(W, D, p.h, p.color) });
  });
def('maze_black', 'maze', 'square', L('Black tile (avoid)', 'Ladrilho preto (evitar)', 'Baldosa negra'), {},
  [], () => rect(0, 0, T - 0.01, T - 0.01, COLORS.black));
def('maze_blue', 'maze', 'water', L('Blue tile (swamp)', 'Ladrilho azul (pântano)', 'Baldosa azul'), {},
  [], () => rect(0, 0, T - 0.01, T - 0.01, COLORS.blue));
def('maze_silver', 'maze', 'texture', L('Silver tile (checkpoint)', 'Ladrilho prateado (checkpoint)', 'Baldosa plateada'), {},
  [], () => rect(0, 0, T - 0.01, T - 0.01, COLORS.silver));
def('maze_victim', 'maze', 'person_alert', L('Wall victim sign', 'Placa de vítima na parede', 'Señal de víctima'), { color: COLORS.red },
  [['color', 'select:red,yellow,green']], (p) => ({ walls: [wall(0, 0.06, 0, 0.003, 0.04, 0.04, COLORS[p.color] || p.color, { victim: true })] }));
def('maze_ramp', 'maze', 'signal_cellular_4_bar', L('Maze ramp', 'Rampa do labirinto', 'Rampa del laberinto'), { angle: 20 },
  [['angle', 'deg']], (p) => ({ walls: [wall(0, Math.sin(p.angle * DEG) * T / 2 - 0.004, 0, T - 0.02, 0.012, T / Math.cos(p.angle * DEG), '#e9e6dd', { rotX: -p.angle })] }));

// Start and scoring
def('spawn', 'markers', 'navigation', L('Start position (robot 1)', 'Largada (robô 1)', 'Salida (robot 1)'), { robot: 1 },
  [['robot', 'select:1,2']], (p) => ({ spawns: [{ pos: [0, 0], heading: 0, robot: Number(p.robot) || 1 }], marker: 'spawn' }));
def('checkpoint', 'markers', 'where_to_vote', L('Checkpoint (line race)', 'Ponto de controle (corrida)', 'Punto de control'), { order: 1 },
  [['order', 'int']], (p) => ({ checkpoints: [{ at: [0, 0], order: p.order | 0 }], marker: 'checkpoint' }));
def('goal', 'markers', 'flag', L('Goal (maze finish)', 'Chegada (labirinto)', 'Meta (laberinto)'), { w: 0.25, d: 0.25, color: COLORS.red },
  [['w', 'cm'], ['d', 'cm'], ['color', 'color']], (p) => merge(rect(0, 0, p.w, p.d, p.color), { goalRect: { x: 0, z: 0, w: p.w, d: p.d } }));

// helper for line_curve: arc starting at the origin heading +Z and bending right
function arcLocal(r, angle) {
  const pts = [], n = Math.max(6, Math.round(Math.abs(angle) / 5));
  for (let i = 0; i <= n; i++) { const a = angle * i / n * DEG; pts.push([r - r * Math.cos(a), r * Math.sin(a)]); }
  // centre the piece on its origin
  const cx = pts.reduce((s, q) => s + q[0], 0) / pts.length, cz = pts.reduce((s, q) => s + q[1], 0) / pts.length;
  return pts.map(([x, z]) => [x - cx, z - cz]);
}

// Scoring elements each tile carries in the Rescue Line / OBR course (2026 rules).
const TILE_HAZARDS = {
  tile_blank: [], tile_straight: [], tile_curve: [], tile_zigzag: [], tile_start: [], tile_silver: [], tile_sharp: [], tile_goal: [], tile_exit: [], tile_bridge: [],
  tile_cross_green: ['intersection'], tile_t_green: ['intersection'], tile_cross_plain: ['intersection'], tile_dead_end: ['deadend'], tile_double_green: ['deadend'],
  tile_gap: ['gap'], tile_gap_curve: ['gap'], tile_obstacle: ['obstacle'], tile_obstacle_round: ['obstacle'], tile_speedbump: ['speedbump'], tile_debris: ['debris'], tile_ramp: ['ramp'], tile_seesaw: ['seesaw']
};

// Raw parts, used when a competition arena is copied into the editor: every wall, painted shape
// and object becomes its own piece, so it can be moved, recoloured or deleted.
def('raw_wall', 'walls', 'view_agenda', L('Wall block', 'Bloco de parede', 'Bloque de pared'), { w: 0.3, h: 0.1, d: 0.015, y: 0.05, tilt: 0, color: '#7d8590' },
  [['w', 'cm'], ['h', 'cm'], ['d', 'cm'], ['y', 'cm'], ['tilt', 'deg'], ['color', 'color']], (p) => ({ walls: [wall(0, p.y, 0, p.w, p.h, p.d, p.color, p.tilt ? { rotX: p.tilt } : {})] }));
def('raw_floor', 'floor', 'format_shapes', L('Painted shape', 'Forma pintada', 'Forma pintada'), { shape: null, color: COLORS.black, zone: 'none' },
  [['color', 'color'], ['zone', 'select:none,alive,dead']], (p) => {
    const sh = p.shape;
    if (!sh) return {};
    const f = { ...sh, color: sh.color === null ? null : p.color };
    const out = { floor: [f] };
    if (p.zone === 'alive' && sh.shape === 'poly') out.zoneAlive = sh.points;
    if (p.zone === 'dead' && sh.shape === 'poly') out.zoneDead = sh.points;
    return out;
  });
def('raw_object', 'props', 'category', L('Loose object', 'Objeto solto', 'Objeto suelto'), { obj: null, color: '#c08a4a' },
  [['color', 'color']], (p) => (p.obj ? { objects: [{ ...p.obj, color: p.color, pos: [0, p.obj.pos?.[1] ?? 0.03, 0] }] } : {}));

export const PIECES = P;
export const PIECE = Object.fromEntries(P.map(d => [d.kind, d]));

// ---------- compiler ----------
// Walls take XYZ Euler angles; a tilted piece is tilted first and then turned.
const AX = new Vector3(1, 0, 0), AY = new Vector3(0, 1, 0);
function wallRot(yaw, tilt) {
  if (!tilt) return [0, yaw, 0];
  const q = new Quaternion().setFromAxisAngle(AY, yaw * DEG).multiply(new Quaternion().setFromAxisAngle(AX, tilt * DEG));
  const e = new Euler().setFromQuaternion(q, 'XYZ');
  return [e.x / DEG, e.y / DEG, e.z / DEG].map(v => Math.round(v * 1000) / 1000);
}
const rotPt = (x, z, deg) => { const c = Math.cos(deg * DEG), s = Math.sin(deg * DEG); return [x * c + z * s, -x * s + z * c]; };

export function pieceParams(piece) { return { ...(PIECE[piece.kind]?.params || {}), ...(piece.p || {}) }; }

/** Local parts of a piece, already moved and turned into arena coordinates. */
export function placePiece(piece) {
  const d = PIECE[piece.kind];
  if (!d) return {};
  const parts = d.build(pieceParams(piece)) || {};
  const rot = Number(piece.rot) || 0, X = Number(piece.x) || 0, Z = Number(piece.z) || 0;
  const tp = (x, z) => { const [a, b] = rotPt(x, z, rot); return [a + X, b + Z]; };
  const out = {};
  out.floor = (parts.floor || []).map((s) => {
    if (s.shape === 'rect') {
      const hw = s.w / 2, hd = s.d / 2;
      if (Math.abs(rot % 90) < 1e-6) {
        const [cx, cz] = tp(s.x, s.z); const q = Math.round(rot / 90) % 2 !== 0;
        return { type: 'rect', x: cx, z: cz, w: q ? s.d : s.w, d: q ? s.w : s.d, color: s.color };
      }
      return { type: 'poly', points: [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([a, b]) => tp(s.x + a, s.z + b)), color: s.color };
    }
    if (s.shape === 'circle') { const [cx, cz] = tp(s.x, s.z); return { type: 'circle', x: cx, z: cz, r: s.r, color: s.color }; }
    if (s.shape === 'ring') { const [cx, cz] = tp(s.x, s.z); return { type: 'ring', x: cx, z: cz, r1: s.r1, r2: s.r2, color: s.color }; }
    if (s.shape === 'poly') return { type: 'poly', points: s.points.map(([a, b]) => tp(a, b)), color: s.color };
    if (s.shape === 'path') return { type: 'path', points: s.points.map(([a, b]) => tp(a, b)), width: s.width, closed: !!s.closed, color: s.color };
    return null;
  }).filter(Boolean);
  out.walls = (parts.walls || []).map((w) => {
    const [x, z] = tp(w.pos[0], w.pos[2]);
    const o = { pos: [x, w.pos[1], z], size: w.size, color: w.color };
    const yaw = rot + (w.rotY || 0), tilt = w.rotX || 0;
    if (tilt || yaw) o.rot = wallRot(yaw, tilt);
    if (w.victim) o.victim = true;
    return o;
  });
  out.objects = (parts.objects || []).map((o) => {
    const [x, z] = tp(o.pos[0], o.pos[2]);
    const r = { ...o, pos: [x, o.pos[1], z] };
    if (rot) r.rot = [0, rot, 0];
    if (o.hinge) { const [hx, hz] = tp(o.hinge.at[0], o.hinge.at[2]); const [ax, az] = rotPt(o.hinge.axis[0], o.hinge.axis[2], rot); r.hinge = { ...o.hinge, at: [hx, o.hinge.at[1], hz], axis: [ax, o.hinge.axis[1], az] }; }
    return r;
  });
  out.holes = (parts.holes || []).map((h) => { const [x, z] = tp(h.x, h.z); const q = Math.round(rot / 90) % 2 !== 0; return { x, z, w: q ? h.d : h.w, d: q ? h.w : h.d }; });
  out.platforms = (parts.platforms || []).map((p) => { const [x, z] = tp(p.x, p.z); return { ...p, x, z }; });
  out.spawns = (parts.spawns || []).map((s) => { const [x, z] = tp(s.pos[0], s.pos[1]); return { pos: [x, z], heading: (s.heading || 0) + rot, robot: s.robot }; });
  out.checkpoints = (parts.checkpoints || []).map((c) => ({ at: tp(c.at[0], c.at[1]), order: c.order }));
  if (parts.ring) { const [x, z] = tp(parts.ring.x, parts.ring.z); out.ring = { x, z, r: parts.ring.r }; }
  if (parts.zone) { const [x, z] = tp(parts.zone.x, parts.zone.z); const q = Math.round(rot / 90) % 2 !== 0; out.zone = { x, z, w: q ? parts.zone.d : parts.zone.w, d: q ? parts.zone.w : parts.zone.d }; }
  if (parts.goalRect) { const [x, z] = tp(parts.goalRect.x, parts.goalRect.z); const q = Math.round(rot / 90) % 2 !== 0; out.goalRect = { x, z, w: q ? parts.goalRect.d : parts.goalRect.w, d: q ? parts.goalRect.w : parts.goalRect.d }; }
  if (parts.loop) out.loop = parts.loop.map(([a, b]) => tp(a, b));
  const q90 = Math.round(rot / 90) % 2 !== 0;
  const rectT = (r) => { const [x, z] = tp(r.x, r.z); return { x, z, w: q90 ? r.d : r.w, d: q90 ? r.w : r.d }; };
  const kindHaz = TILE_HAZARDS[piece.kind];
  if (kindHaz) out.courseTile = { x: X, z: Z, hazards: kindHaz.slice() };
  if (parts.courseTile) out.courseTile = { x: X, z: Z, hazards: parts.courseTile.hazards };
  if (parts.courseCp) out.courseCp = { x: X, z: Z, heading: rot, order: parts.courseCp.order };
  if (parts.goalTile) out.goalTile = rectT(parts.goalTile);
  if (parts.room) out.room = rectT(parts.room);
  if (parts.zoneAlive) out.zoneAlive = parts.zoneAlive.map(([a, b]) => tp(a, b));
  if (parts.zoneDead) out.zoneDead = parts.zoneDead.map(([a, b]) => tp(a, b));
  if (piece.kind === 'tile_start') out.courseStart = { x: X, z: Z, heading: rot };
  if (parts.ground) out.ground = parts.ground;
  return out;
}

export const MAX_SIZE = 30; // metres

/** A new, empty arena document. */
export function newArenaDoc(name = 'My arena') {
  return { v: 1, id: Math.random().toString(36).slice(2, 10), name, rules: 'free', size: [2.4, 1.8], base: '#e6e9ee', border: { on: true, h: 0.1, color: '#9aa4b2' }, duration: 180, robots: 1, pieces: [] };
}

/** Problems that keep the chosen rules from working (keys for the interface text). */
export function arenaIssues(doc, arena = compileArena(doc)) {
  const out = [];
  if (doc.rules === 'sumo' && !arena.ring) out.push('need_ring');
  if (doc.rules === 'line' && !(arena.track?.checkpoints?.length > 1)) out.push('need_checkpoints');
  if (doc.rules === 'rescue' && !arena.zone) out.push('need_zone');
  if (doc.rules === 'rescue' && !(arena.objects || []).length) out.push('need_victims');
  if (doc.rules === 'maze' && !arena.goalRect) out.push('need_goal');
  if (doc.rules === 'combat' && !(arena.holes || []).length && !arena.ring) out.push('need_pit');
  if (doc.rules === 'rescue_line') {
    const c = arena.course || {};
    if ((c.tiles || []).length < 2) out.push('need_tiles');
    if (!c.goal) out.push('need_goal_tile');
    if ((c.tiles || []).length && !(c.checkpoints || []).length) out.push('need_start');
    if (c.zones && (!c.zones.alive || !c.zones.dead)) out.push('need_corners');
  }
  if ((doc.pieces || []).length > 1500) out.push('too_many');
  return out;
}

/** Turns an arena document into arena data for the simulator, renderer and rules. */
export function compileArena(doc) {
  const W = Math.max(0.3, Math.min(MAX_SIZE, Number(doc.size?.[0]) || 2)), D = Math.max(0.3, Math.min(MAX_SIZE, Number(doc.size?.[1]) || 2));
  const a = {
    id: 'custom:' + (doc.id || 'x'), custom: true, rules: RULE_TYPES.includes(doc.rules) ? doc.rules : 'free',
    name: { en: doc.name || 'Arena', pt: doc.name || 'Arena', es: doc.name || 'Arena' },
    goal: { en: doc.description || '', pt: doc.description || '', es: doc.description || '' },
    maxRobots: ['sumo', 'combat'].includes(doc.rules) ? 2 : Math.max(1, Math.min(2, doc.robots || 1)),
    duration: Number(doc.duration) || 0,
    size: [W, D], base: doc.base || '#e6e9ee', floor: [], walls: [], objects: [], spawns: []
  };
  if (doc.border?.on) a.walls.push(...borderWalls(W, D, Number(doc.border.h) || 0.1, doc.border.color || '#9aa4b2'));
  const spawns = [], cps = [], holes = [], platforms = [];
  const cTiles = [], cCps = [], cStarts = [];
  let loop = null, goalTile = null, room = null, zAlive = null, zDead = null;
  for (const piece of doc.pieces || []) {
    const o = placePiece(piece);
    a.floor.push(...(o.floor || []));
    a.walls.push(...(o.walls || []));
    a.objects.push(...(o.objects || []));
    holes.push(...(o.holes || []));
    platforms.push(...(o.platforms || []));
    spawns.push(...(o.spawns || []));
    cps.push(...(o.checkpoints || []));
    if (o.ring && !a.ring) a.ring = o.ring;
    if (o.zone && !a.zone) a.zone = o.zone;
    if (o.goalRect && !a.goalRect) a.goalRect = o.goalRect;
    if (o.loop && !loop) loop = o.loop;
    if (o.courseTile) cTiles.push(o.courseTile);
    if (o.courseCp) cCps.push(o.courseCp);
    if (o.courseStart) cStarts.push(o.courseStart);
    if (o.goalTile && !goalTile) goalTile = o.goalTile;
    if (o.room && !room) room = o.room;
    if (o.zoneAlive && !zAlive) zAlive = o.zoneAlive;
    if (o.zoneDead && !zDead) zDead = o.zoneDead;
    if (o.ground && (!a.ground || o.ground.y < a.ground.y)) a.ground = o.ground;
  }
  if (holes.length) a.holes = holes;
  if (platforms.length) { a.platforms = platforms; a.base = null; }
  // start positions: explicit markers first (by robot number), then those that came with pieces
  const marked = spawns.filter(s => s.robot), auto = spawns.filter(s => !s.robot);
  const ordered = [1, 2].map(n => marked.find(s => s.robot === n)).filter(Boolean);
  for (const s of auto) if (ordered.length < 2) ordered.push(s);
  if (!ordered.length) ordered.push({ pos: [0, 0], heading: 0 });
  if (ordered.length < 2) ordered.push({ pos: [ordered[0].pos[0] + 0.3, ordered[0].pos[1]], heading: ordered[0].heading });
  a.spawns = ordered.map(s => ({ pos: s.pos, heading: s.heading }));
  // Rescue Line / OBR course: tiles (several pieces on one tile merge), checkpoints, goal and room
  if (a.rules === 'rescue_line') {
    const tiles = [];
    for (const tl of cTiles) {
      const same = tiles.find(q => Math.abs(q.x - tl.x) < T / 2 && Math.abs(q.z - tl.z) < T / 2);
      if (same) { for (const h of tl.hazards) if (!same.hazards.includes(h)) same.hazards.push(h); } else tiles.push({ x: tl.x, z: tl.z, hazards: tl.hazards.slice() });
    }
    const onTile = (x, z) => tiles.find(q => Math.abs(q.x - x) <= T / 2 && Math.abs(q.z - z) <= T / 2);
    const start = cStarts[0] || (a.spawns[0] && { x: a.spawns[0].pos[0], z: a.spawns[0].pos[1], heading: a.spawns[0].heading });
    const checkpoints = [];
    if (start) { const t0 = onTile(start.x, start.z); checkpoints.push({ x: t0 ? t0.x : start.x, z: t0 ? t0.z : start.z, heading: start.heading }); }
    for (const cp of cCps.sort((p, q) => p.order - q.order)) { const tl = onTile(cp.x, cp.z); if (tl) checkpoints.push({ x: tl.x, z: tl.z, heading: cp.heading }); }
    a.course = { tiles, checkpoints, goal: goalTile, room, zones: zAlive || zDead ? { alive: zAlive, dead: zDead } : null };
    a.scoring = doc.scoring || null;
    a.profile = doc.profile === 'rcj' ? 'rcj' : 'obr';
  }
  // line race: checkpoints in order, or points along a closed loop
  if (cps.length > 1) {
    const pts = cps.slice().sort((p, q) => p.order - q.order).map(c => c.at);
    a.track = { points: pts, checkpoints: pts, length: pathLength(pts, true) };
  } else if (loop) {
    const start = a.spawns[0].pos;
    let k = 0, best = Infinity;
    loop.forEach((q, i) => { const d = Math.hypot(q[0] - start[0], q[1] - start[1]); if (d < best) { best = d; k = i; } });
    const pts = loop.slice(k).concat(loop.slice(0, k));
    a.track = { points: pts, checkpoints: checkpointsAlong(pts, 0.35), length: pathLength(pts, true) };
  }
  return a;
}

// ---------- ready-made starting points ----------
const pc = (kind, x, z, rot = 0, p = {}) => ({ id: Math.random().toString(36).slice(2, 9), kind, x, z, rot, p });
export const ARENA_TEMPLATES = [
  { id: 'blank', name: L('Empty floor', 'Piso vazio', 'Piso vacío'), doc: () => ({ ...newArenaDoc(), pieces: [pc('spawn', 0, 0)] }) },
  { id: 'sumo', name: L('Sumo ring', 'Ringue de sumô', 'Ring de sumo'), doc: () => ({ ...newArenaDoc(), rules: 'sumo', size: [2.4, 2.4], border: { on: false }, robots: 2, pieces: [pc('dohyo', 0, 0)] }) },
  { id: 'combat', name: L('Combat arena with pits', 'Arena de combate com buracos', 'Arena de combate'), doc: () => ({ ...newArenaDoc(), rules: 'combat', size: [2.4, 2.4], base: '#3d434d', robots: 2, duration: 120,
    pieces: [pc('pit', 0, 0.75), pc('pit', 0, -0.75), pc('heavy_block', 0.6, 0.6), pc('heavy_block', -0.6, -0.6), pc('spawn', 0.8, 0, -90, { robot: 1 }), pc('spawn', -0.8, 0, 90, { robot: 2 })] }) },
  { id: 'line', name: L('Line race (oval)', 'Corrida de linha (oval)', 'Carrera de línea'), doc: () => ({ ...newArenaDoc(), rules: 'line', size: [2.0, 1.4], base: '#f5f5f0', pieces: [pc('line_loop', 0, 0, 0, { w: 1.6, d: 1.0 }), pc('spawn', 0, 0.5, 90, { robot: 1 })] }) },
  { id: 'obr', name: L('OBR / RoboCup tiles (2 x 3)', 'Ladrilhos OBR / RoboCup (2 x 3)', 'Baldosas OBR / RoboCup'), doc: () => ({ ...newArenaDoc(), rules: 'line', size: [1.2, 1.2], base: '#f5f5f0',
    pieces: [pc('tile_start', -0.15, -0.45, 0), pc('tile_straight', -0.15, -0.15, 0), pc('tile_cross_green', -0.15, 0.15, 0, { left: true }), pc('tile_curve', -0.15, 0.45, 0),
      pc('tile_gap', 0.15, 0.45, 90), pc('tile_obstacle', 0.15, 0.15, 0), pc('tile_straight', 0.15, -0.15, 0), pc('tile_silver', 0.15, -0.45, 180),
      pc('checkpoint', -0.15, -0.15, 0, { order: 1 }), pc('checkpoint', -0.15, 0.3, 0, { order: 2 }), pc('checkpoint', 0.15, 0.2, 0, { order: 3 }), pc('checkpoint', 0.15, -0.4, 0, { order: 4 })] }) },
  { id: 'rescue', name: L('Rescue room', 'Sala de resgate', 'Sala de rescate'), doc: () => ({ ...newArenaDoc(), rules: 'rescue', size: [1.6, 1.6], pieces: [pc('evac_room', 0, 0, 0, { w: 1.2, d: 1.2 }), pc('rescue_zone', 0.4, 0.4, 0, { w: 0.3, d: 0.3 }), pc('victim_group', -0.1, 0.1, 0, { alive: 3, dead: 0, spread: 0.4 }), pc('spawn', 0, -0.45, 0, { robot: 1 })] }) },
  { id: 'maze', name: L('Maze 4 x 4', 'Labirinto 4 x 4', 'Laberinto 4 x 4'), doc: () => ({ ...newArenaDoc(), rules: 'maze', size: [1.4, 1.4], border: { on: false }, duration: 300,
    pieces: [pc('maze_grid', 0, 0, 0, { cols: 4, rows: 4 }), pc('maze_wall', -0.3, -0.15, 0, { tiles: 2 }), pc('maze_wall', 0, 0.15, 0, { tiles: 2 }), pc('maze_wall', 0.3, -0.15, 0, { tiles: 2 }), pc('maze_black', 0.15, -0.15), pc('maze_victim', -0.296, 0.45, 0),
      pc('goal', 0.45, 0.45, 0, { w: 0.24, d: 0.24 }), pc('spawn', -0.45, -0.45, 0, { robot: 1 })] }) }
];


// ---------- competition arena -> editable document ----------
const RULES_TO_EDITOR = { rescue_line: 'rescue_line', maze_rcj: 'free', sumo: 'sumo', combat: 'combat', line: 'line', rescue: 'rescue', maze: 'maze', free: 'free' };
/** Turns a built-in arena into an editor document made of pieces (each wall its own piece). */
export function arenaToDoc(arena, name) {
  const doc = newArenaDoc(name || arena.name?.en || 'Arena');
  doc.rules = RULES_TO_EDITOR[arena.rules] || 'free';
  doc.size = [arena.size[0] + (arena.ring ? 0 : 0), arena.size[1]];
  doc.base = arena.base || '#e6e9ee';
  doc.border = { on: false, h: 0.1, color: '#9aa4b2' };
  doc.duration = arena.duration || 0;
  doc.robots = arena.maxRobots || 1;
  doc.goal = arena.goal || null;
  if (arena.rules === 'rescue_line') doc.profile = String(arena.id).startsWith('rcj') ? 'rcj' : 'obr';
  const uid = () => Math.random().toString(36).slice(2, 9);
  const add = (kind, x, z, rot, p) => doc.pieces.push({ id: uid(), kind, x: Math.round(x * 10000) / 10000, z: Math.round(z * 10000) / 10000, rot: rot || 0, p });
  const same = (a, b) => a && b && a.length === b.length && a.every((q, i) => Math.abs(q[0] - b[i][0]) < 1e-6 && Math.abs(q[1] - b[i][1]) < 1e-6);
  const holeRect = (f) => (arena.holes || []).some(h => f.type === 'rect' && f.color == null && Math.abs(f.x - h.x) < 1e-6 && Math.abs(f.z - h.z) < 1e-6);
  if (arena.ring) add('dohyo', arena.ring.x, arena.ring.z, 0, { r: arena.ring.r, edge: arena.ring.r < 0.5 ? 0.025 : 0.05, h: arena.ring.r < 0.5 ? 0.025 : 0.05 });
  for (const h of arena.holes || []) add('pit', h.x, h.z, 0, { w: h.w, d: h.d, stripe: 0.05 });
  if (!arena.ring) for (const f of arena.floor || []) {
    if (holeRect(f)) continue;
    if ((arena.holes || []).some(h => f.type === 'rect' && Math.abs(f.x - h.x) < 1e-6 && Math.abs(f.z - h.z) < 1e-6)) continue;
    let cx, cz, shape;
    if (f.type === 'rect' || f.type === 'circle' || f.type === 'ring') { cx = f.x; cz = f.z; shape = f.type === 'rect' ? { shape: 'rect', x: 0, z: 0, w: f.w, d: f.d } : f.type === 'circle' ? { shape: 'circle', x: 0, z: 0, r: f.r } : { shape: 'ring', x: 0, z: 0, r1: f.r1, r2: f.r2 }; }
    else {
      const pts = f.points; cx = pts.reduce((a, q) => a + q[0], 0) / pts.length; cz = pts.reduce((a, q) => a + q[1], 0) / pts.length;
      shape = { shape: f.type, points: pts.map(([x, z]) => [x - cx, z - cz]), width: f.width, closed: f.closed };
    }
    const zone = arena.zones && f.type === 'poly' ? (same(f.points, arena.zones.alive) ? 'alive' : same(f.points, arena.zones.dead) ? 'dead' : 'none') : 'none';
    add('raw_floor', cx, cz, 0, { shape: { ...shape, color: f.color === null ? null : undefined }, color: f.color || '#000000', zone });
  }
  for (const w of arena.walls || []) {
    if (w.victim) { add('raw_wall', w.pos[0], w.pos[2], 0, { w: w.size[0], h: w.size[1], d: w.size[2], y: w.pos[1], color: w.color }); continue; }
    const yaw = w.rot ? w.rot[1] : 0, tilt = w.rot ? w.rot[0] : 0;
    add('raw_wall', w.pos[0], w.pos[2], yaw, { w: w.size[0], h: w.size[1], d: w.size[2], y: w.pos[1], tilt, color: w.color });
  }
  for (const o of arena.objects || []) { const { pos, color, ...rest } = o; add('raw_object', pos[0], pos[2], 0, { obj: { ...rest, pos: [0, pos[1], 0] }, color }); }
  arena.spawns.slice(0, arena.maxRobots || 1).forEach((sp, i) => add('spawn', sp.pos[0], sp.pos[1], sp.heading || 0, { robot: i + 1 }));
  if (arena.rules === 'line' && arena.track?.checkpoints) arena.track.checkpoints.forEach((q, i) => add('checkpoint', q[0], q[1], 0, { order: i + 1 }));
  if (arena.zone) add('rescue_zone', arena.zone.x, arena.zone.z, 0, { w: arena.zone.w, d: arena.zone.d, color: COLORS.green });
  if (arena.goalRect) add('goal', arena.goalRect.x, arena.goalRect.z, 0, { w: arena.goalRect.w, d: arena.goalRect.d, color: COLORS.red });
  const c = arena.course;
  if (c) {
    for (const tl of c.tiles) add('course_tile', tl.x, tl.z, 0, { hazard: tl.hazards[0] || 'none', hazard2: tl.hazards[1] || 'none' });
    c.checkpoints.slice(1).forEach((q, i) => add('course_checkpoint', q.x, q.z, q.heading || 0, { order: i + 1 }));
    if (c.goal) add('course_goal', c.goal.x, c.goal.z, 0, { w: c.goal.w, d: c.goal.d });
    if (c.room) add('course_room', c.room.x, c.room.z, 0, { w: c.room.w, d: c.room.d });
  }
  return doc;
}
