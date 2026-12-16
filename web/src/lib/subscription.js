const ORDER = ['Expired', 'No plan', 'Ending soon', 'Active'];

export function statusWord(row) {
  if (row.state === 'inactive') return row.paid_through ? 'Expired' : 'No plan';
  return row.state === 'due_soon' ? 'Ending soon' : 'Active';
}

export const pillClass = (word) => ({ Expired: 'pill bad', 'No plan': 'pill off', 'Ending soon': 'pill warn' })[word] ?? 'pill ok';

const sev = (r) => ORDER.indexOf(statusWord(r));

/** Per company_id: { worst, counts, problem }. */
export function rollUp(rows) {
  const out = {};
  for (const r of rows) {
    const e = (out[r.company_id] ??= { worst: 'Active', counts: { none: 0, expired: 0, soon: 0, active: 0 }, problem: [] });
    const w = statusWord(r);
    e.counts[{ Expired: 'expired', 'No plan': 'none', 'Ending soon': 'soon', Active: 'active' }[w]]++;
    if (w !== 'Active') e.problem.push(r);
    if (ORDER.indexOf(w) < ORDER.indexOf(e.worst)) e.worst = w;
  }
  for (const e of Object.values(out)) e.problem.sort((a, b) => sev(a) - sev(b) || a.branch_name.localeCompare(b.branch_name));
  return out;
}
