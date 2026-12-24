// Custom arenas kept on this device, and competitions built on them.
import { compileArena } from './arena-pieces.js';
import { getCompetition } from './competitions.js';

const KEY = 'rf:arenas';
const BASE = { free: 'free', sumo: 'sumo_3kg', combat: 'combat', line: 'line_race', rescue: 'rescue_room', maze: 'maze_free', rescue_line: 'obr' };

export function listArenas() {
  try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; }
}
export function getArenaDoc(id) { return listArenas().find(a => a.id === id) || null; }
export function saveArenaDoc(doc) {
  const list = listArenas().filter(a => a.id !== doc.id);
  list.unshift({ ...doc, at: Date.now() });
  localStorage.setItem(KEY, JSON.stringify(list.slice(0, 200)));
}
export function deleteArenaDoc(id) { localStorage.setItem(KEY, JSON.stringify(listArenas().filter(a => a.id !== id))); }

/** A competition that plays on a custom arena with the rules the arena asks for. */
export function customComp(doc) {
  const base = getCompetition(doc.rules === 'rescue_line' && doc.profile === 'rcj' ? 'rcj_line' : BASE[doc.rules] || 'free');
  const arena = compileArena(doc);
  return {
    ...base, id: 'custom:' + doc.id, custom: true, arena, rules: arena.rules,
    robots: arena.maxRobots, duration: Number(doc.duration) || base.duration || 0,
    name: { en: doc.name, pt: doc.name, es: doc.name },
    info: { en: doc.description || base.info.en, pt: doc.description || base.info.pt, es: doc.description || base.info.es },
    limits: doc.limits || base.limits,
    arenaCount: 1, profile: arena.profile || base.profile, scoring: doc.scoring || null, rcjFinal: (arena.profile || base.profile) === 'rcj'
  };
}

/** Competition by id, including "custom:<arena id>" for arenas on this device. */
export function resolveComp(id) {
  if (String(id).startsWith('custom:')) {
    const doc = getArenaDoc(String(id).slice(7));
    if (doc) return customComp(doc);
    return getCompetition('free');
  }
  return getCompetition(id);
}
