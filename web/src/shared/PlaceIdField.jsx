import Field from '../ui/Field';
import { googleReviewUrl } from '../lib/format';

const FINDER_URL = 'https://developers.google.com/maps/documentation/places/web-service/place-id';

export default function PlaceIdField({ value, onChange }) {
  const id = value.trim();
  return (
    <div>
      <Field label="Google Place ID" hint="Customers are sent to this branch's Google review page. A wrong ID sends them to the wrong listing, so double-check it.">
        <input className="input mono" required maxLength={300} placeholder="ChIJ…" value={value} onChange={(e) => onChange(e.target.value)} />
      </Field>
      <p className="muted small" style={{ margin: '12px 0 8px' }}>
        To find it, open <a href={FINDER_URL} target="_blank" rel="noopener noreferrer">Google's Place ID Finder</a>, scroll to the map, search for your business, click it and copy the Place ID. Then test it: a review box with your business name should open.
      </p>
      {id
        ? <a className="btn sm" href={googleReviewUrl(id)} target="_blank" rel="noopener noreferrer">Test this link</a>
        : <button type="button" className="btn sm" disabled>Test this link</button>}
    </div>
  );
}
