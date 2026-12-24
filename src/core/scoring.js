// Final ranking of RoboCup Junior Rescue (2026 rules):
//   Normalised field score of a round = team's field score / best field score of that round
//   Field part = mean of the normalised rounds, worst round left out (when there are 3 or more)
//   Rubrics = 0.6 x TDP/best TDP + 0.2 x video/best video + 0.2 x poster/best poster
//   Total = 0.6 x field part + 0.2 x rubrics / best rubrics + 0.2 x technical challenge / best
// Ties are broken by the field part. With no judge scores entered, the total is the field part.
// Values are shown on a 0-100 scale.

const best = (list) => Math.max(0, ...list.filter(Number.isFinite));
const ratio = (v, b) => (b > 0 && Number.isFinite(v) ? v / b : 0);

/**
 * teams: [{ id, rounds: [field score per round] }]
 * judged: { [teamId]: { tdp, video, poster, tc } } (any may be missing)
 */
export function rcjRanking(teams, judged = {}) {
  const n = Math.max(0, ...teams.map(t => t.rounds.length));
  const bestRound = Array.from({ length: n }, (_, r) => best(teams.map(t => Number(t.rounds[r]))));
  const J = (id, k) => Number(judged?.[id]?.[k]);
  const hasJudges = teams.some(t => ['tdp', 'video', 'poster', 'tc'].some(k => Number.isFinite(J(t.id, k))));
  const bTdp = best(teams.map(t => J(t.id, 'tdp'))), bVid = best(teams.map(t => J(t.id, 'video'))), bPos = best(teams.map(t => J(t.id, 'poster'))), bTc = best(teams.map(t => J(t.id, 'tc')));
  const rubricRaw = (id) => 0.6 * ratio(J(id, 'tdp'), bTdp) + 0.2 * ratio(J(id, 'video'), bVid) + 0.2 * ratio(J(id, 'poster'), bPos);
  const bRub = best(teams.map(t => rubricRaw(t.id)));
  const rows = teams.map((t) => {
    const norm = Array.from({ length: n }, (_, r) => ratio(Number(t.rounds[r]) || 0, bestRound[r]));
    const kept = norm.slice();
    if (kept.length >= 3) kept.splice(kept.indexOf(Math.min(...kept)), 1);
    const field = kept.length ? kept.reduce((a, b) => a + b, 0) / kept.length : 0;
    const rubrics = ratio(rubricRaw(t.id), bRub), tc = ratio(J(t.id, 'tc'), bTc);
    const total = hasJudges ? 0.6 * field + 0.2 * rubrics + 0.2 * tc : field;
    const r1 = (v) => Math.round(v * 1000) / 10;
    return { id: t.id, norm: norm.map(r1), field: r1(field), rubrics: r1(rubrics), tc: r1(tc), total: r1(total) };
  });
  rows.sort((a, b) => (b.total - a.total) || (b.field - a.field));
  return { rows, hasJudges, bestRound };
}
