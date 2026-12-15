import { useEffect, useState } from 'react';
import KeywordForm from './KeywordForm';
import ConfirmDialog from '../ui/ConfirmDialog';
import EmptyState from '../ui/EmptyState';
import ErrorState from '../ui/ErrorState';
import ListSkeleton from '../ui/ListSkeleton';
import PageHead from '../ui/PageHead';
import { must, supabase } from '../lib/db';
import { useAsync } from '../lib/useAsync';

const PAGE_SIZE = 10;

export default function KeywordsPage() {
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [filter, setFilter] = useState('all'); // all | general | archived | <category id>
  const [page, setPage] = useState(0);
  const kws = useAsync(async () => {
    let q = supabase.from('keywords').select('id,label,category_id,is_active,sort_order,categories(name)', { count: 'exact' });
    if (debounced) q = q.ilike('label', `%${debounced.replace(/[\\%_]/g, '\\$&')}%`);
    if (filter === 'archived') q = q.eq('is_active', false);
    else if (filter === 'general') q = q.eq('is_active', true).is('category_id', null);
    else if (filter !== 'all') q = q.eq('is_active', true).eq('category_id', filter);
    const { data, error, count } = await q
      .order('is_active', { ascending: false }).order('sort_order').order('label')
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    return { rows: data, total: count };
  }, [debounced, filter, page]);
  const maxOrder = useAsync(() => must(supabase.from('keywords').select('sort_order').order('sort_order', { ascending: false }).limit(1)), []);
  const cats = useAsync(() => must(supabase.from('categories').select('id,name,is_active,sort_order')), []);
  const [editing, setEditing] = useState(null); // { row: object|null }
  const [toggling, setToggling] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(search.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const rows = kws.data?.rows ?? [];
  const total = kws.data?.total ?? 0;
  useEffect(() => {
    if (kws.data && kws.data.rows.length === 0 && page > 0) setPage((p) => p - 1);
  }, [kws.data, page]);

  const reloadAll = () => { kws.reload(); maxOrder.reload(); };
  const nextOrder = (maxOrder.data?.[0]?.sort_order ?? 0) + 1;
  const from = page * PAGE_SIZE + 1;
  const to = Math.min(total, from + PAGE_SIZE - 1);
  const catList = [...(cats.data ?? [])].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <>
      <PageHead title="Keywords" subtitle="The shared library of tags customers can pick. Companies choose which ones to show.">
        <button type="button" className="btn primary" onClick={() => setEditing({ row: null })}>New keyword</button>
      </PageHead>
      <div className="kwl-bar">
        <input className="input" type="search" aria-label="Search keywords" placeholder="Search keywords" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="select" aria-label="Filter keywords" value={filter} onChange={(e) => { setFilter(e.target.value); setPage(0); }}>
          <option value="all">All</option>
          <option value="general">General</option>
          {catList.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          <option value="archived">Archived</option>
        </select>
      </div>
      {kws.loading && !kws.data && <ListSkeleton />}
      {kws.error && <ErrorState message={kws.error} onRetry={kws.reload} />}
      {kws.data && rows.length === 0 && (
        <EmptyState title={total === 0 && !debounced && filter === 'all' ? 'No keywords yet' : 'No matching keywords'} hint={total === 0 && !debounced && filter === 'all' ? 'Add short tags customers can tap, such as Friendly staff.' : 'Try a different search or filter.'} />
      )}
      <div className="list">
        {rows.map((r) => (
          <div key={r.id} className={`item${r.is_active ? '' : ' dim'}`}>
            <div className="kwl-main">
              <span className="title">{r.label}</span>
              <span className="muted small">{r.categories?.name ?? 'General'}</span>
            </div>
            {!r.is_active && <span className="pill off">Archived</span>}
            <div className="actions">
              <button type="button" className="btn sm" onClick={() => setEditing({ row: r })}>Edit</button>
              <button type="button" className="btn sm" onClick={() => setToggling(r)}>{r.is_active ? 'Archive' : 'Restore'}</button>
            </div>
          </div>
        ))}
      </div>
      {total > PAGE_SIZE && (
        <div className="kwl-pager">
          <button type="button" className="btn sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</button>
          <span className="muted small">{`Showing ${from}–${to} of ${total}`}</span>
          <button type="button" className="btn sm" disabled={to >= total} onClick={() => setPage((p) => p + 1)}>Next</button>
        </div>
      )}
      {total > 0 && total <= PAGE_SIZE && <p className="muted small">{total} {total === 1 ? 'keyword' : 'keywords'}</p>}

      {editing && <KeywordForm keyword={editing.row} categories={cats.data ?? []} nextOrder={nextOrder} onSaved={reloadAll} onClose={() => setEditing(null)} />}
      {toggling && (
        <ConfirmDialog
          title={toggling.is_active ? `Archive ${toggling.label}?` : `Restore ${toggling.label}?`}
          message={toggling.is_active ? 'Customers will no longer see this keyword. Existing feedback is kept.' : 'It will be available again.'}
          confirmLabel={toggling.is_active ? 'Archive' : 'Restore'}
          onClose={() => setToggling(null)}
          onConfirm={async () => {
            await must(supabase.from('keywords').update({ is_active: !toggling.is_active }).eq('id', toggling.id).select());
            reloadAll();
          }}
        />
      )}
    </>
  );
}
