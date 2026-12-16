import { useState } from 'react';
import BranchQr from '../admin/BranchQr';
import EmptyState from '../ui/EmptyState';
import ErrorState from '../ui/ErrorState';
import Field from '../ui/Field';
import ListSkeleton from '../ui/ListSkeleton';
import PageHead from '../ui/PageHead';
import { must, supabase } from '../lib/db';
import { errorMessage } from '../lib/format';
import { useAsync } from '../lib/useAsync';

function BranchEditor({ branch, onSaved }) {
  const [name, setName] = useState(branch.name);
  const [placeId, setPlaceId] = useState(branch.google_place_id);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState(false);

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(false);
    const { error: err } = await supabase.rpc('update_my_branch', { p_name: name.trim(), p_google_place_id: placeId.trim() });
    setBusy(false);
    if (err) { setError(errorMessage(err)); return; }
    setSaved(true);
    onSaved();
  }

  if (!branch.is_active) return <p className="muted">This branch is archived</p>;

  return (
    <>
      <form className="stack" onSubmit={save}>
        <Field label="Branch name"><input className="input" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Google Place ID" hint="Customers are sent to this branch's Google review page. A wrong ID sends them to the wrong listing, so double-check it.">
          <input className="input mono" required maxLength={300} placeholder="ChIJ…" value={placeId} onChange={(e) => setPlaceId(e.target.value)} />
        </Field>
        {error && <p className="alert" role="alert">{error}</p>}
        {saved && <p className="alert ok" role="status">Saved.</p>}
        <div className="actions">
          <button type="button" className="btn" onClick={() => setQr(true)}>NFC &amp; QR</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
      {qr && <BranchQr branch={branch} onClose={() => setQr(false)} />}
    </>
  );
}

export default function BranchPage() {
  const { data, error, loading, reload } = useAsync(
    () => must(supabase.from('branches').select('id,company_id,name,slug,google_place_id,is_active').limit(2)),
    [],
  );

  if (loading && !data) return <ListSkeleton />;
  if (error || !data) return <ErrorState message={error ?? 'Could not load your branch'} onRetry={reload} />;
  // Company-wide logins see several branches: only a single row means a branch login.
  if (data.length !== 1) return <EmptyState title="No branch is linked to this login" />;

  return (
    <>
      <PageHead title="My branch" subtitle="Update how your branch appears and get its NFC tag and QR code." />
      <BranchEditor key={data[0].id} branch={data[0]} onSaved={reload} />
    </>
  );
}
