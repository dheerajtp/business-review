import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth/AuthContext';

const PREFIX = 'sub-banner:';
const wasDismissed = (k) => { try { return sessionStorage.getItem(PREFIX + k) === '1'; } catch { return false; } };

export default function SubscriptionBanner() {
  const auth = useAuth();
  const [rows, setRows] = useState([]);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    let live = true;
    // Any failure (e.g. RPC not deployed yet) just shows nothing.
    supabase.rpc('subscription_status').then(({ data, error }) => { if (live && !error && Array.isArray(data)) setRows(data); }, () => {});
    return () => { live = false; };
  }, []);

  const inactive = rows.filter((r) => r.state === 'inactive');
  const soon = rows.filter((r) => r.state === 'due_soon').sort((a, b) => a.days_left - b.days_left);
  if (!inactive.length && !soon.length) return null;

  const names = (list) => list.map((r) => r.branch_name).join(', ');
  const lines = []; // { text, to?, tone }
  if (auth.profile?.role === 'super_admin') {
    lines.push({ text: `${soon.length} subscription(s) ending within 7 days, ${inactive.length} inactive.`, tone: 'bad' });
    const all = [...inactive, ...soon];
    all.slice(0, 5).forEach((r) => lines.push({
      text: `${r.company_name} — ${r.branch_name}: ${r.state === 'inactive' ? 'inactive' : `ends ${r.paid_through}`}`,
      to: `/admin/companies/${r.company_id}`,
    }));
    if (all.length > 5) lines.push({ text: `and ${all.length - 5} more` });
  } else {
    if (inactive.length) {
      const dates = inactive.map((r) => r.paid_through);
      const why = dates.every(Boolean) ? `Subscription ended on ${[...dates].sort().pop()}.` : 'No subscription is recorded.';
      lines.push({ text: `Feedback collection is paused for ${names(inactive)}. ${why} Please contact us to renew.`, tone: 'bad' });
    }
    if (soon.length) {
      const n = soon[0].days_left;
      lines.push({ text: `Your subscription for ${names(soon)} ends on ${soon[0].paid_through} (${n} ${n === 1 ? 'day' : 'days'} left). Please renew to keep collecting feedback.`, tone: 'warn' });
    }
  }

  const key = lines.map((l) => l.text).join('|');
  if (hidden || wasDismissed(key)) return null;
  const dismiss = () => {
    setHidden(true);
    try { sessionStorage.setItem(PREFIX + key, '1'); } catch { /* private mode: hides until reload */ }
  };

  return (
    <div className={`alert sub-banner${inactive.length ? '' : ' warn'}`} role="status">
      <div>
        {lines.map((l) => <p key={l.text}>{l.to ? <Link to={l.to}>{l.text}</Link> : l.text}</p>)}
      </div>
      <button type="button" className="btn sm" onClick={dismiss}>Dismiss</button>
    </div>
  );
}
