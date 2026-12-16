import { useCallback, useEffect, useState } from 'react';
import { supabase } from './db';

const FALLBACK = { code: 'KWD', symbol: 'KD' };

export function useCurrency() {
  const [cur, setCur] = useState(FALLBACK);
  const reload = useCallback(async () => {
    try {
      const { data, error } = await supabase.from('app_settings').select('currency_code,currency_symbol').maybeSingle();
      if (!error && data) setCur({ code: data.currency_code, symbol: data.currency_symbol });
    } catch { /* keep fallback */ }
  }, []);
  useEffect(() => { reload(); }, [reload]);

  const { code, symbol } = cur;
  const format = (amount, currency) => {
    if (currency == null || currency === code) {
      let d = 2;
      try { d = new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits; } catch { /* default 2 */ }
      return `${symbol} ${new Intl.NumberFormat('en', { minimumFractionDigits: d, maximumFractionDigits: d }).format(amount)}`;
    }
    try { return new Intl.NumberFormat('en', { style: 'currency', currency }).format(amount); } catch { return `${currency} ${amount}`; }
  };
  return { code, symbol, format, reload };
}
