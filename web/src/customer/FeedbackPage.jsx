import { useEffect, useState } from 'react';
import FeedbackFormView from './FeedbackFormView';
import { composeReview } from './reviewText';
import { googleReviewUrl } from '../lib/format';
import { supabase } from '../lib/supabase';
import { EMPTY_DRAFT } from '../lib/types';

export default function FeedbackPage({ slug }) {
  const [load, setLoad] = useState({ s: 'loading' });
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(false);
  const [google, setGoogle] = useState(null); // { id, review } once saved, for the paste step
  const [copyFailed, setCopyFailed] = useState(false);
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

  // AI draft of the review; the fixed template stands in when AI is off, slow or failing.
  async function writeReview() {
    const { company_name: company, keywords = [], ai_enabled } = load.form;
    const labels = draft.keywordIds.map((id) => keywords.find((k) => k.id === id)?.label).filter(Boolean);
    const fallback = composeReview({ company, rating: draft.rating, labels });
    if (ai_enabled !== true) return fallback;
    let timer;
    try {
      const call = supabase.functions.invoke('generate-review', { body: { slug, rating: draft.rating, keyword_ids: draft.keywordIds } });
      const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), 18000); });
      const { data, error: e } = await Promise.race([call, timeout]);
      const review = typeof data?.review === 'string' ? data.review.trim().slice(0, 2000) : '';
      if (!e && review) return review;
      console.warn('generate-review failed:', e?.context?.status ?? 'empty');
    } catch (e) {
      console.warn('generate-review failed:', e?.message === 'timeout' ? 'timeout' : 'network');
    } finally {
      clearTimeout(timer);
    }
    return fallback;
  }

  async function submit() {
    setSubmitting(true);
    setError(null);
    const toGoogle = draft.rating >= 4;
    const review = toGoogle ? writeReview() : Promise.resolve('');
    const comment = await review;
    const { data, error: e } = await supabase.rpc('submit_feedback', {
      p_slug: slug,
      p_rating: draft.rating,
      p_keyword_ids: draft.keywordIds,
      p_comment: comment,
      p_contact: draft.contact,
    });
    setSubmitting(false);
    if (e?.code === '55000') setLoad({ s: 'unavailable' });
    else if (e) {
      setError(e.code === '22023'
        ? 'Please check your selection and try again'
        : 'We could not send your feedback. Please check your connection and try again.');
    } else if (toGoogle && load.form.google_place_id) setGoogle({ id: data, review: comment });
    else setSent(true);
  }

  // Copy inside the tap (Safari requires it). If copying fails, stay once so the text can be copied by hand.
  async function openGoogle() {
    try {
      await navigator.clipboard.writeText(google.review);
    } catch {
      if (!copyFailed) { setCopyFailed(true); return; }
    }
    void supabase.rpc('mark_google_click', { p_id: google.id });
    window.location.assign(googleReviewUrl(load.form.google_place_id));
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
  if (google) {
    return (
      <div className="cust stack">
        <h1>Last step: post it on Google</h1>
        <p>Tap the button. On Google, press and hold the review box, then tap <strong>Paste</strong>.</p>
        <p className="qblock" style={{ userSelect: 'all' }}>{google.review}</p>
        {copyFailed && <p className="alert" role="alert">We couldn't copy it. Press and hold the text above to copy it, then tap the button again.</p>}
        <button type="button" className="btn primary block" onClick={() => void openGoogle()}>Copy and open Google</button>
      </div>
    );
  }
  if (sent) {
    return <div className="center"><div><h1>Thank you</h1><p className="muted" style={{ marginTop: 8 }}>Your feedback for {load.form.branch_name} was sent privately to the team.</p></div></div>;
  }

  return <FeedbackFormView form={load.form} draft={draft} onDraft={setDraft} onSubmit={() => void submit()} submitting={submitting} error={error} />;
}
