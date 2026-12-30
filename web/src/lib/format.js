const dateTime = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export const formatDateTime = (iso) => dateTime.format(new Date(iso));

// A branch stores either a pasted Google review link or a Place ID. Only these two Google addresses are ever opened as-is.
const REVIEW_LINK = String.raw`https://(g\.page/|search\.google\.com/local/writereview\?)`;
export const PLACE_PATTERN = String.raw`${REVIEW_LINK}.+|[A-Za-z0-9_\-]+`;
export const googleReviewUrl = (place) =>
  new RegExp(`^${REVIEW_LINK}`).test(place)
    ? place
    : `https://search.google.com/local/writereview?placeid=${encodeURIComponent(place)}`;

export const feedbackUrl = (slug) => `${window.location.origin}/f/${slug}`;

export const errorMessage = (e) =>
  (typeof e === 'object' && e && e.message ? String(e.message) : '') || 'Something went wrong';

const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto', style: 'short' });
export function timeAgo(iso) {
  const mins = Math.round((new Date(iso).getTime() - Date.now()) / 60000);
  if (Math.abs(mins) < 60) return rtf.format(mins, 'minute');
  if (Math.abs(mins) < 1440) return rtf.format(Math.round(mins / 60), 'hour');
  return rtf.format(Math.round(mins / 1440), 'day');
}
