import { useEffect, useState } from 'react';
import { formatDate } from '../admin/PaymentList';
import { supabase } from '../lib/supabase';
import { pillClass, statusWord } from '../lib/subscription';

const ORDER = ['Expired', 'No plan', 'Ending soon', 'Active'];

function sentence(r, word) {
  const d = r.paid_through && formatDate(r.paid_through);
  if (word === 'Active') return `Valid until ${d}`;
  if (word === 'Ending soon') return `Ends ${d} (${r.days_left === 1 ? '1 day' : `${r.days_left} days`} left). Please renew to keep collecting feedback.`;
  if (word === 'Expired') return `Expired on ${d}. Feedback collection is paused. Please contact us to renew.`;
  return 'No plan recorded yet. Feedback collection is paused. Please contact us.';
}

export default function SubscriptionCard() {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    let live = true;
    // Fail-soft: any error shows nothing.
    supabase.rpc('subscription_status').then(({ data, error }) => { if (live && !error && Array.isArray(data)) setRows(data); }, () => {});
    return () => { live = false; };
  }, []);
  if (!rows.length) return null;
  const items = rows.map((r) => ({ r, word: statusWord(r) })).sort((a, b) => ORDER.indexOf(a.word) - ORDER.indexOf(b.word));
  return (
    <section className="plan-card">
      <h2>Your plan</h2>
      {items.map(({ r, word }) => (
        <div key={r.branch_id} className="plan-line">
          {rows.length > 1 && <strong>{r.branch_name}</strong>}
          <span className={pillClass(word)}>{word}</span>
          <span>{sentence(r, word)}</span>
        </div>
      ))}
    </section>
  );
}
