import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import AdminLoginForm from './AdminLoginForm';
import BranchForm from './BranchForm';
import BranchQr from './BranchQr';
import LoginList from './LoginList';
import ActivityList from './ActivityList';
import PaymentForm from './PaymentForm';
import PaymentList, { todayIST } from './PaymentList';
import ConfirmDialog from '../ui/ConfirmDialog';
import EmptyState from '../ui/EmptyState';
import ErrorState from '../ui/ErrorState';
import ListSkeleton from '../ui/ListSkeleton';
import PageHead from '../ui/PageHead';
import { must, supabase } from '../lib/db';
import { useAsync } from '../lib/useAsync';

export default function CompanyDetailPage() {
  const { id = '' } = useParams();
  const { data, error, loading, reload } = useAsync(async () => {
    const [company, branches, logins, payments, activity] = await Promise.all([
      must(supabase.from('companies').select('id,name,subcategory_id,is_active,subcategories(name,category_id,categories(name))').eq('id', id).single()) ,
      must(supabase.from('branches').select('id,company_id,name,slug,google_place_id,is_active').eq('company_id', id).order('name')),
      // The logins list must not take the whole page down if it fails (e.g. a migration not applied yet).
      must(supabase.rpc('list_business_admins', { p_company_id: id })).then((rows) => ({ rows }), (e) => ({ error: e.message })),
      // Same fallback: payments tables may not exist yet.
      must(supabase.from('payments').select('id,amount,currency,start_date,end_date,method,reference,note,created_at,updated_at,payment_branches(branch_id)').eq('company_id', id).order('start_date', { ascending: false })).then((rows) => ({ rows }), (e) => ({ error: e.message })),
      must(supabase.rpc('list_activity', { p_company_id: id, p_limit: 50 })).then((rows) => ({ rows }), (e) => ({ error: e.message })),
    ]);
    return { company, branches, logins, payments, activity };
  }, [id]);
  const [editing, setEditing] = useState(null);
  const [qr, setQr] = useState(null);
  const [toggling, setToggling] = useState(null);
  const [login, setLogin] = useState(false); // false | { branchId?, branchName?, branch? }
  const [paying, setPaying] = useState(false); // false | { payment? }
  const [deleting, setDeleting] = useState(null);
  const [params, setParams] = useSearchParams();
  const nfcParam = params.get('nfc');

  // Deep link from the NFC hand-off QR: open that branch's dialog once, then drop the parameter.
  useEffect(() => {
    if (!nfcParam || !data) return;
    const match = data.branches.find((b) => b.id === nfcParam && b.is_active);
    if (match) setQr(match);
    const next = new URLSearchParams(params);
    next.delete('nfc');
    setParams(next, { replace: true });
  }, [nfcParam, data]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading && !data) return <ListSkeleton />;
  if (error || !data) return <ErrorState message={error ?? 'Company not found'} onRetry={reload} />;
  const { company, branches, logins, payments, activity } = data;
  const today = todayIST();

  return (
    <>
      <p className="small" style={{ marginBottom: 8 }}><Link to="/admin/companies">← Companies</Link></p>
      <PageHead title={company.name} subtitle={`${company.subcategories ? `${company.subcategories.categories?.name ?? '—'} › ${company.subcategories.name} · ` : ''}Branches each get their own NFC tag, QR code and Google listing.`}>
        <div className="row">
          <button type="button" className="btn" onClick={() => setLogin({})}>Add business login</button>
          <button type="button" className="btn" onClick={() => setPaying({})}>Record payment</button>
          <button type="button" className="btn primary" onClick={() => setEditing('new')}>New branch</button>
        </div>
      </PageHead>

      {branches.length === 0 && <EmptyState title="No branches yet" hint="Add a branch to get its NFC link and QR code." />}
      <div className="list">
        {branches.map((b) => (
          <div key={b.id} className={`item${b.is_active ? '' : ' dim'}`}>
            <div>
              <div className="title">{b.name} {!b.is_active && <span className="pill off">Archived</span>}
                {b.is_active && !payments.error && !payments.rows.some((p) => p.start_date <= today && p.end_date >= today && p.payment_branches.some((r) => r.branch_id === b.id)) && <span className="pill off">No active payment</span>}</div>
              <div className="muted small mono">/f/{b.slug}</div>
            </div>
            <div className="actions">
              <button type="button" className="btn sm primary" onClick={() => setQr(b)}>NFC &amp; QR</button>
              <button type="button" className="btn sm" onClick={() => setEditing(b)}>Edit</button>
              <button type="button" className="btn sm" onClick={() => setToggling(b)}>{b.is_active ? 'Archive' : 'Restore'}</button>
            </div>
          </div>
        ))}
      </div>

      <h2 style={{ margin: '32px 0 12px' }}>Business logins</h2>
      <LoginList logins={logins.rows} error={logins.error} onAdd={() => setLogin({})} />

      <h2 style={{ margin: '32px 0 12px' }}>Payments</h2>
      <PaymentList payments={payments.rows} branches={branches} error={payments.error} onAdd={() => setPaying({})} onEdit={(payment) => setPaying({ payment })} onDelete={setDeleting} />

      <h2 style={{ margin: '32px 0 12px' }}>Activity</h2>
      <ActivityList rows={activity.rows} error={activity.error} />

      {editing && <BranchForm companyId={company.id} categoryId={company.subcategories?.category_id ?? null} branch={editing === 'new' ? null : editing} onSaved={(row) => { reload(); if (row) setLogin({ branchId: row.id, branchName: row.name, branch: row }); }} onClose={() => setEditing(null)} />}
      {qr && <BranchQr branch={qr} onClose={() => setQr(null)} />}
      {login && <AdminLoginForm companyId={company.id} companyName={company.name}
        branches={[...branches, ...(login.branch && !branches.some((b) => b.id === login.branch.id) ? [login.branch] : [])].filter((b) => b.is_active)}
        initialBranchId={login.branchId ?? ''}
        intro={login.branchName ? `Create a login for ${login.branchName}? You can skip this.` : undefined}
        onCreated={reload} onClose={() => setLogin(false)} />}
      {paying && <PaymentForm company={company} branches={branches.filter((b) => b.is_active)} payment={paying.payment} onSaved={reload} onClose={() => setPaying(false)} />}
      {deleting && (
        <ConfirmDialog
          title="Delete this payment?"
          message="The payment is removed from the list. The deletion is kept in the payment activity log."
          confirmLabel="Delete"
          onClose={() => setDeleting(null)}
          onConfirm={async () => { await must(supabase.rpc('delete_payment', { p_id: deleting.id })); reload(); }}
        />
      )}
      {toggling && (
        <ConfirmDialog
          title={toggling.is_active ? `Archive ${toggling.name}?` : `Restore ${toggling.name}?`}
          message={toggling.is_active
            ? 'The NFC tag and QR code for this branch stop working until it is restored. Existing feedback is kept.'
            : 'The NFC tag and QR code for this branch will work again.'}
          confirmLabel={toggling.is_active ? 'Archive' : 'Restore'}
          onClose={() => setToggling(null)}
          onConfirm={async () => { await must(supabase.from('branches').update({ is_active: !toggling.is_active }).eq('id', toggling.id).select()); reload(); }}
        />
      )}
    </>
  );
}
