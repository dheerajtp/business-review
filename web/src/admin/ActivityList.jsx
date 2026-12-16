import { formatDateTime } from '../lib/format';
import { formatMoney } from './PaymentList';

const FIELDS = ['amount', 'currency', 'start_date', 'end_date', 'method', 'reference', 'note', 'branch_ids'];
const norm = (k, v) => (k === 'branch_ids' ? JSON.stringify([...(v ?? [])].sort()) : JSON.stringify(v ?? null));
const label = (f) => f.replace(/_/g, ' ');
const VERBS = { created: 'Created', archived: 'Archived', restored: 'Restored', deleted: 'Deleted' };
const n = (c, word) => `${c} ${word}${c === 1 ? '' : 's'}`;

function describe(r) {
  const d = r.details ?? {};
  const name = r.entity_name ?? d.name ?? '';
  if (r.entity === 'payment') {
    const snap = d.after ?? d.before ?? {};
    const money = snap.amount != null ? ` ${formatMoney(snap.amount, snap.currency)}` : '';
    if (r.action === 'created') return `Recorded payment${money}`;
    if (r.action === 'deleted') return `Deleted payment${money}`;
    if (r.action === 'edited') {
      const changed = FIELDS.filter((f) => norm(f, d.before?.[f]) !== norm(f, d.after?.[f]));
      return `Edited payment${money}${changed.length ? ` (changed: ${changed.map(label).join(', ')})` : ''}`;
    }
  }
  if (r.entity === 'company' || r.entity === 'branch') {
    if (r.action === 'edited') {
      const fields = Object.keys(d.changes ?? {});
      return `Edited ${r.entity} ${name}${fields.length ? ` (changed: ${fields.map(label).join(', ')})` : ''}`;
    }
    if (VERBS[r.action]) {
      let s = `${VERBS[r.action]} ${r.entity} ${name}`;
      const c = d.counts;
      if (r.entity === 'company' && r.action === 'deleted' && c) {
        s += ` (${n(c.branches ?? 0, 'branch').replace('branchs', 'branches')}, ${n(c.logins ?? 0, 'login')}, ${c.feedback ?? 0} feedback, ${n(c.payments ?? 0, 'payment')})`;
      }
      return s;
    }
  }
  if (r.entity === 'login' && r.action === 'created') {
    return `Created login ${d.email ?? ''} (${d.branch_name ?? 'whole company'})`;
  }
  return `${r.action} ${r.entity}`;
}

export default function ActivityList({ rows, error, showCompany }) {
  if (error) return <p className="alert" role="alert">Couldn't load activity: {error}</p>;
  if (!rows || rows.length === 0) return <p className="muted small">No activity yet.</p>;
  return (
    <ul className="list" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
      {rows.map((r) => (
        <li key={r.id} className="item">
          <div>
            <div className="small">
              {describe(r)}
              {showCompany && r.company_name && <span className="muted"> · {r.company_name}</span>}
            </div>
            <div className="muted small">{formatDateTime(r.at)} · {r.actor_email ?? 'System'}</div>
          </div>
        </li>
      ))}
    </ul>
  );
}
