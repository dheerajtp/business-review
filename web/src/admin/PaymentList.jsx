import EmptyState from '../ui/EmptyState';

export const METHOD_LABELS = { bank_transfer: 'Bank transfer', cash: 'Cash', cheque: 'Cheque', card: 'Card', upi: 'UPI', other: 'Other' };
export const todayIST = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
export const formatDate = (d) => new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
export const formatMoney = (amount, currency) => new Intl.NumberFormat('en', { style: 'currency', currency }).format(amount);

function status(p, today) {
  if (p.start_date > today) return ['Upcoming', 'pill'];
  if (p.end_date < today) return ['Expired', 'pill off'];
  return ['Active', 'pill ok'];
}

export default function PaymentList({ payments, branches, error, onEdit, onDelete, onAdd }) {
  if (error) return <p className="alert" role="alert">Couldn't load payments: {error}</p>;
  if (payments.length === 0) {
    return (
      <EmptyState title="No payments recorded" hint="Record a payment to track what this company has paid for.">
        <button type="button" className="btn primary" onClick={onAdd}>Record payment</button>
      </EmptyState>
    );
  }
  const today = todayIST();
  const names = new Map(branches.map((b) => [b.id, b.name]));
  return (
    <ul className="list" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
      {payments.map((p) => {
        const [label, cls] = status(p, today);
        const covered = p.payment_branches.map((r) => names.get(r.branch_id)).filter(Boolean).join(', ');
        return (
          <li key={p.id} className="item">
            <div>
              <div className="title">{formatMoney(p.amount, p.currency)} <span className={cls}>{label}</span></div>
              <div className="small">{formatDate(p.start_date)} – {formatDate(p.end_date)} · {covered || 'No branches'}</div>
              <div className="small muted">{METHOD_LABELS[p.method] ?? p.method}{p.reference ? ` · ${p.reference}` : ''}</div>
              {p.note && <div className="small muted" title={p.note} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 480 }}>{p.note}</div>}
            </div>
            <div className="actions">
              <button type="button" className="btn sm" onClick={() => onEdit(p)}>Edit</button>
              <button type="button" className="btn sm" onClick={() => onDelete(p)}>Delete</button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
