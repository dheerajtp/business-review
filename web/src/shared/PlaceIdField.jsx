import Field from '../ui/Field';
import { PLACE_PATTERN, googleReviewUrl } from '../lib/format';

const FINDER_URL = 'https://developers.google.com/maps/documentation/places/web-service/place-id';

export default function PlaceIdField({ value, onChange }) {
  const id = value.trim();
  return (
    <div>
      <Field label="Google review link or Place ID" hint="Customers are sent to this branch's Google review page. A wrong one sends them to the wrong listing, so double-check it.">
        <input className="input mono" required maxLength={300} pattern={PLACE_PATTERN} title="Paste the review link copied from Google (it starts with https://g.page/) or a Place ID. A Google Maps link will not work." placeholder="https://g.page/r/… or ChIJ…" value={value} onChange={(e) => onChange(e.target.value.trim())} />
      </Field>
      <div className="muted small" style={{ margin: '12px 0 8px' }}>
        <strong>On a phone or computer:</strong>
        <ol style={{ margin: '4px 0 8px', paddingLeft: 20 }}>
          <li>Sign in to Google with the account that manages the business.</li>
          <li>Search Google for the business name.</li>
          <li>Tap <b>Read reviews</b>, then <b>Get more reviews</b>.</li>
          <li>Tap <b>Copy</b> and paste the link above.</li>
        </ol>
        Don't manage the business? Ask the owner to send you this link, or open <a href={FINDER_URL} target="_blank" rel="noopener noreferrer">Google's Place ID Finder</a> on a computer, search for the business on the map and copy its Place ID.
        <p style={{ margin: '8px 0 0' }}>Then test it: a review box with the business name should open.</p>
      </div>
      {id
        ? <a className="btn sm" href={googleReviewUrl(id)} target="_blank" rel="noopener noreferrer">Test this link</a>
        : <button type="button" className="btn sm" disabled>Test this link</button>}
    </div>
  );
}
