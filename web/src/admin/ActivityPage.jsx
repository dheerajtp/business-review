import { useEffect, useState } from 'react';
import ActivityList from './ActivityList';
import ListSkeleton from '../ui/ListSkeleton';
import PageHead from '../ui/PageHead';
import { must, supabase } from '../lib/db';
import { errorMessage } from '../lib/format';

const PAGE = 50;
const TYPES = [['', 'All'], ['payment', 'Payments'], ['company', 'Companies'], ['branch', 'Branches'], ['login', 'Logins'], ['setting', 'Settings']];

export default function ActivityPage() {
  const [entity, setEntity] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);

  const fetchRows = async (before) => {
    const next = await must(supabase.rpc('list_activity', { p_entity: entity || null, p_limit: PAGE, p_before: before ?? null }));
    setDone(next.length < PAGE);
    return next;
  };

  useEffect(() => {
    let live = true;
    setLoading(true); setError(null); setRows([]); setDone(false);
    fetchRows().then((r) => live && setRows(r), (e) => live && setError(errorMessage(e))).finally(() => live && setLoading(false));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entity]);

  const loadMore = async () => {
    setMore(true);
    try { const r = await fetchRows(rows[rows.length - 1].at); const seen = new Set(rows.map((x) => x.id)); setRows((p) => [...p, ...r.filter((x) => !seen.has(x.id))]); }
    catch (e) { setError(errorMessage(e)); }
    finally { setMore(false); }
  };

  return (
    <>
      <PageHead title="Activity" subtitle="Everything done in the admin: payments, companies, branches and logins." />
      <div className="kwl-bar">
        <select className="select" aria-label="Filter activity" value={entity} onChange={(e) => setEntity(e.target.value)}>
          {TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>
      {loading ? <ListSkeleton /> : <ActivityList rows={rows} error={error} showCompany />}
      {!loading && !error && rows.length > 0 && !done && (
        <button type="button" className="btn" onClick={loadMore} disabled={more}>{more ? 'Loading…' : 'Load more'}</button>
      )}
    </>
  );
}
