import { useState } from 'react';
import { Link } from 'react-router-dom';
import CompanyForm from './CompanyForm';
import DeleteCompanyDialog from './DeleteCompanyDialog';
import PaymentForm from './PaymentForm';
import ConfirmDialog from '../ui/ConfirmDialog';
import EmptyState from '../ui/EmptyState';
import ErrorState from '../ui/ErrorState';
import ListSkeleton from '../ui/ListSkeleton';
import PageHead from '../ui/PageHead';
import { must, supabase } from '../lib/db';
import { useAsync } from '../lib/useAsync';
import { pillClass, rollUp } from '../lib/subscription';
import { formatDate } from './PaymentList';

export default function CompaniesPage() {
  const { data, error, loading, reload } = useAsync(async () => {
    const [companies, categories, subcategories, branches, subs] = await Promise.all([
      must(supabase.from('companies').select('id,name,subcategory_id,is_active,subcategories(name,category_id,categories(name))').order('name')),
      must(supabase.from('categories').select('id,name,is_active').order('name')),
      must(supabase.from('subcategories').select('id,name,category_id,is_active').order('name')),
      must(supabase.from('branches').select('id,name,company_id,is_active')),
      supabase.rpc('subscription_status').then(({ data, error }) => (error ? [] : data ?? []), () => []),
    ]);
    return { companies, categories, subcategories, branches, subs };
  }, []);
  const [editing, setEditing] = useState(null);
  const [toggling, setToggling] = useState(null);
  const [paying, setPaying] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const hasBranch = (c) => data.branches.some((b) => b.company_id === c.id && b.is_active);
  const plans = rollUp(data?.subs ?? []);
  const note = (r) => (r.state === 'inactive' ? (r.paid_through ? `expired ${formatDate(r.paid_through)}` : 'no plan recorded') : `ending ${formatDate(r.paid_through)}`);
  const where = (c) => (c.subcategories ? `${c.subcategories.categories?.name ?? '—'} › ${c.subcategories.name}` : '—');

  return (
    <>
      <PageHead title="Companies" subtitle="Each company is a separate tenant with its own branches and login.">
        <button type="button" className="btn primary" disabled={!data?.categories.length} onClick={() => setEditing('new')}>New company</button>
      </PageHead>

      {loading && <ListSkeleton />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && !data.categories.length && <EmptyState title="Create a category first" hint="Every company belongs to a category and subcategory." />}
      {data && data.categories.length > 0 && data.companies.length === 0 && <EmptyState title="No companies yet" />}
      <div className="list">
        {data?.companies.map((c) => (
          <div key={c.id} className={`item${c.is_active ? '' : ' dim'}`}>
            <div>
              <div className="title"><Link to={`/admin/companies/${c.id}`}>{c.name}</Link> {!c.is_active && <span className="pill off">Archived</span>}</div>
              <div className="muted small">{where(c)}</div>
              {c.is_active && plans[c.id] && (() => {
                const { worst, counts, problem } = plans[c.id];
                const total = problem.length + counts.active;
                return (
                  <>
                    <span className={pillClass(worst)}>{worst === 'Active' ? `All ${total} branches` : `${worst} · ${problem.length} of ${total} branches`}</span>
                    {problem.slice(0, 3).map((r) => <div key={r.branch_id} className="muted small plan-note">{r.branch_name}: {note(r)}</div>)}
                    {problem.length > 3 && <div className="muted small plan-note">and {problem.length - 3} more</div>}
                  </>
                );
              })()}
            </div>
            <div className="actions">
              <Link className="btn sm primary" to={`/admin/companies/${c.id}`}>Branches &amp; logins</Link>
              {c.is_active && <button type="button" className="btn sm" disabled={!hasBranch(c)} title={hasBranch(c) ? undefined : 'Add a branch first'} onClick={() => setPaying(c)}>Record payment</button>}
              <button type="button" className="btn sm" onClick={() => setEditing(c)}>Edit</button>
              <button type="button" className="btn sm" onClick={() => setToggling(c)}>{c.is_active ? 'Archive' : 'Restore'}</button>
              {!c.is_active && <button type="button" className="btn sm danger" onClick={() => setDeleting(c)}>Delete</button>}
            </div>
          </div>
        ))}
      </div>

      {editing && data && <CompanyForm company={editing === 'new' ? null : editing} categories={data.categories} subcategories={data.subcategories} onSaved={reload} onClose={() => setEditing(null)} />}
      {paying && data && <PaymentForm company={paying} branches={data.branches.filter((b) => b.company_id === paying.id && b.is_active)} onSaved={reload} onClose={() => setPaying(null)} />}
      {deleting && <DeleteCompanyDialog company={deleting} onDeleted={reload} onClose={() => setDeleting(null)} />}
      {toggling && (
        <ConfirmDialog
          title={toggling.is_active ? `Archive ${toggling.name}?` : `Restore ${toggling.name}?`}
          message={toggling.is_active
            ? 'All feedback links for this company stop working until it is restored. Existing feedback is kept.'
            : 'Feedback links for this company will work again.'}
          confirmLabel={toggling.is_active ? 'Archive' : 'Restore'}
          onClose={() => setToggling(null)}
          onConfirm={async () => { await must(supabase.from('companies').update({ is_active: !toggling.is_active }).eq('id', toggling.id).select()); reload(); }}
        />
      )}
    </>
  );
}
