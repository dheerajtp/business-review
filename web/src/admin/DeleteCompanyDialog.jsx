import { useEffect, useState } from 'react';
import Modal from '../ui/Modal';
import Field from '../ui/Field';
import { supabase } from '../lib/db';
import { errorMessage } from '../lib/format';

const count = async (table, id) => {
  const { count: n, error } = await supabase.from(table).select('id', { count: 'exact', head: true }).eq('company_id', id);
  if (error) throw error;
  return n ?? 0;
};

export default function DeleteCompanyDialog({ company, onDeleted, onClose }) {
  const [counts, setCounts] = useState(null);
  const [value, setValue] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    Promise.all(['branches', 'profiles', 'feedback_submissions', 'payments'].map((t) => count(t, company.id)))
      .then(([b, l, f, p]) => live && setCounts({ b, l, f, p }))
      .catch((e) => live && setError(errorMessage(e)));
    return () => { live = false; };
  }, [company.id]);

  async function run() {
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.rpc('delete_company', { p_company_id: company.id, p_confirm_name: value.trim() });
    if (err) { setError(errorMessage(err)); setBusy(false); return; }
    onDeleted();
    onClose();
  }

  return (
    <Modal title={`Delete ${company.name}?`} onClose={onClose}>
      {!counts && !error && <p className="muted">Loading…</p>}
      {counts && (
        <p>This permanently deletes {company.name}: {counts.b} branches, {counts.l} logins, {counts.f} feedback entries, {counts.p} payments. This cannot be undone.</p>
      )}
      <Field label="Type the company name to confirm">
        <input className="input" value={value} onChange={(e) => setValue(e.target.value)} autoComplete="off" />
      </Field>
      {error && <p className="alert" role="alert" style={{ marginTop: 12 }}>{error}</p>}
      <div className="actions">
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button type="button" className="btn danger" disabled={busy || !counts || value.trim() !== company.name} onClick={run}>{busy ? 'Deleting…' : 'Delete'}</button>
      </div>
    </Modal>
  );
}
