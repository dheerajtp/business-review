import { useEffect, useState } from 'react';
import Field from '../ui/Field';
import PageHead from '../ui/PageHead';
import { supabase } from '../lib/db';
import { errorMessage } from '../lib/format';
import { useCurrency } from '../lib/currency';

export default function SettingsPage() {
  const { code: curCode, symbol: curSymbol, reload } = useCurrency();
  const [code, setCode] = useState(curCode);
  const [symbol, setSymbol] = useState(curSymbol);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => { setCode(curCode); setSymbol(curSymbol); }, [curCode, curSymbol]);

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(false);
    const { error: err } = await supabase.rpc('set_currency', { p_code: code, p_symbol: symbol.trim() });
    setBusy(false);
    if (err) { setError(errorMessage(err)); return; }
    await reload();
    setSaved(true);
  }

  return (
    <>
      <PageHead title="Settings" subtitle="App-wide options." />
      <form className="stack" onSubmit={save} style={{ maxWidth: 420 }}>
        <h2>Payment currency</h2>
        <Field label="Currency code"><input className="input" maxLength={3} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} /></Field>
        <Field label="Symbol"><input className="input" maxLength={6} value={symbol} onChange={(e) => setSymbol(e.target.value)} /></Field>
        <p className="muted small">Applies to new payments. Payments already recorded keep their currency.</p>
        {error && <p className="alert" role="alert">{error}</p>}
        {saved && <p className="small" role="status">Saved</p>}
        <div className="actions">
          <button className="btn primary" disabled={busy || !/^[A-Z]{3}$/.test(code) || !symbol.trim()}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </>
  );
}
