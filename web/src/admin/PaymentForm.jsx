import { useState } from 'react';
import Modal from '../ui/Modal';
import Field from '../ui/Field';
import { supabase } from '../lib/db';
import { errorMessage } from '../lib/format';

const CURRENCIES = ['AED', 'INR', 'USD', 'EUR', 'GBP', 'SAR', 'QAR'];
const METHODS = [['bank_transfer', 'Bank transfer'], ['cash', 'Cash'], ['cheque', 'Cheque'], ['card', 'Card'], ['upi', 'UPI'], ['other', 'Other']];

export default function PaymentForm({ company, branches, payment, onSaved, onClose }) {
  const [amount, setAmount] = useState(payment ? String(payment.amount) : '');
  const [currency, setCurrency] = useState(payment?.currency ?? 'INR');
  const [start, setStart] = useState(payment?.start_date ?? '');
  const [end, setEnd] = useState(payment?.end_date ?? '');
  const [method, setMethod] = useState(payment?.method ?? 'bank_transfer');
  const [reference, setReference] = useState(payment?.reference ?? '');
  const [note, setNote] = useState(payment?.note ?? '');
  const [ids, setIds] = useState(() => new Set(payment ? payment.payment_branches.map((r) => r.branch_id) : branches.map((b) => b.id)));
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const toggle = (id) => setIds((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allChecked = branches.length > 0 && branches.every((b) => ids.has(b.id));

  async function save(e) {
    e.preventDefault();
    if (ids.size === 0) { setError('Choose at least one branch.'); return; }
    setBusy(true);
    setError(null);
    const args = {
      p_amount: Number(amount), p_currency: currency, p_start: start, p_end: end, p_method: method,
      p_reference: reference.trim() || null, p_note: note.trim() || null, p_branch_ids: [...ids],
    };
    const { error: err } = await supabase.rpc(payment ? 'update_payment' : 'record_payment', payment ? { p_id: payment.id, ...args } : { p_company_id: company.id, ...args });
    setBusy(false);
    if (err) { setError(errorMessage(err)); return; }
    onSaved();
    onClose();
  }

  return (
    <Modal title={payment ? 'Edit payment' : `Record payment for ${company.name}`} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <Field label="Amount"><input className="input" type="number" required min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label="Currency">
          <select className="select" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Start date"><input className="input" type="date" required value={start} onChange={(e) => setStart(e.target.value)} /></Field>
        <Field label="End date"><input className="input" type="date" required min={start || undefined} value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
        <Field label="Method">
          <select className="select" value={method} onChange={(e) => setMethod(e.target.value)}>
            {METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label="Reference (optional)"><input className="input" maxLength={100} value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
        <Field label="Note (optional)"><textarea className="input" maxLength={1000} rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label">Branches covered</legend>
          <label className="row" style={{ gap: 8 }}>
            <input type="checkbox" checked={allChecked} onChange={() => setIds(allChecked ? new Set() : new Set(branches.map((b) => b.id)))} /> Select all
          </label>
          {branches.map((b) => (
            <label key={b.id} className="row" style={{ gap: 8 }}>
              <input type="checkbox" checked={ids.has(b.id)} onChange={() => toggle(b.id)} /> {b.name}
            </label>
          ))}
        </fieldset>
        {error && <p className="alert" role="alert">{error}</p>}
        <div className="actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save payment'}</button>
        </div>
      </form>
    </Modal>
  );
}
