import { useEffect, useState } from 'react';
import FeedbackFormView from './FeedbackFormView';
import { googleReviewUrl } from '../lib/format';
import { supabase } from '../lib/supabase';
import { EMPTY_DRAFT } from '../lib/types';

export default function FeedbackPage({ slug }) {
  const [load, setLoad] = useState({ s: 'loading' });
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setLoad({ s: 'loading' });
    supabase.rpc('get_feedback_form', { p_slug: slug }).then(({ data, error: e }) => {
      if (!live) return;
      if (e) setLoad({ s: 'error' });
      else setLoad(data ? { s: 'ready', form: data  } : { s: 'missing' });
    });
    return () => { live = false; };
  }, [slug, attempt]);

  async function submit() {
    setSubmitting(true);
    setError(null);
    const toGoogle = draft.rating >= 4;
    // Copy first, in the click turn: Safari rejects clipboard writes after an await.
    if (toGoogle && draft.comment.trim()) {
      try { await navigator.clipboard.writeText(draft.comment.trim()); } catch { /* never block submit */ }
    }
    const { data, error: e } = await supabase.rpc('submit_feedback', {
      p_slug: slug,
      p_rating: draft.rating,
      p_keyword_ids: draft.keywordIds,
      p_comment: draft.comment,
      p_contact: draft.contact,
    });
    setSubmitting(false);
    if (e?.code === '55000') setLoad({ s: 'unavailable' });
    else if (e) {
      setError(e.code === '22023'
        ? 'Please check your selection and try again'
        : 'We could not send your feedback. Please check your connection and try again.');
    } else if (toGoogle && load.form.google_place_id) {
      void supabase.rpc('mark_google_click', { p_id: data });
      window.location.assign(googleReviewUrl(load.form.google_place_id));
    } else setSent(true);
  }

  if (load.s === 'loading') {
    return (
      <div className="cust" aria-busy="true" aria-label="Loading">
        <div className="skeleton" style={{ height: 56, marginBottom: 24 }} />
        <div className="skeleton" style={{ height: 64 }} />
      </div>
    );
  }
  if (load.s === 'missing') {
    return <div className="center"><div><h1>This feedback link isn't active</h1><p className="muted" style={{ marginTop: 8 }}>Please ask the staff for help.</p></div></div>;
  }
  if (load.s === 'error') {
    return <div className="center"><div><h1>Couldn't load the form</h1><button type="button" className="btn primary" style={{ marginTop: 16 }} onClick={() => setAttempt((a) => a + 1)}>Try again</button></div></div>;
  }
  if (load.s === 'unavailable' || load.form.accepting === false) {
    return <div className="center"><div><h1>Feedback is not available right now</h1><p className="muted" style={{ marginTop: 8 }}>This branch isn't accepting feedback at the moment. Please ask the staff for help.</p></div></div>;
  }
  if (sent) {
    return <div className="center"><div><h1>Thank you</h1><p className="muted" style={{ marginTop: 8 }}>Your feedback for {load.form.branch_name} was sent privately to the team.</p></div></div>;
  }

  return <FeedbackFormView slug={slug} form={load.form} draft={draft} onDraft={setDraft} onSubmit={() => void submit()} submitting={submitting} error={error} />;
}
