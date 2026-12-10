import { calculate, isBlank, validDate, type CompanyProfile, type InvoiceDetails, type InvoiceItem, type SavedInvoice } from '../lib/invoice-book';

const currency = new Intl.NumberFormat('en-MY', { style: 'currency', currency: 'MYR', currencyDisplay: 'narrowSymbol' });
export const money = (amount: number) => currency.format(amount);

const legacyAmountText = (amount: number) => money(Number(amount.toFixed(2)));
export const invoiceTotal = (record: SavedInvoice) =>
  record.issuer && !record.legacyPricing ? money(record.grandTotal) : legacyAmountText(record.grandTotal);

export function displayDate(value: string) {
  return validDate(value)
    ? new Intl.DateTimeFormat('en-MY', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(value + 'T00:00:00Z'))
    : value;
}

export function InvoicePreview({ issuer, details, items, record }: {
  issuer: CompanyProfile; details: InvoiceDetails; items: InvoiceItem[]; record?: SavedInvoice;
}) {
  const rows = items.filter((row) => !isBlank(row));
  const totals = calculate(rows);
  const isLegacy = record && (!record.issuer || record.legacyPricing);
  return (
    <article className="invoice-paper" aria-label="Invoice preview">
      <div className="paper-heading">
        <div><h2>{issuer.name || 'Your business'}</h2>
          <p>{issuer.address}</p>
          {(issuer.phone || issuer.email) && <p>{[issuer.phone, issuer.email].filter(Boolean).join(' · ')}</p>}
        </div>
        <div><strong className="paper-title">Invoice</strong><p>{details.invoiceNo || '—'}</p></div>
      </div>
      <dl className="paper-address">
        <div><dt>Bill to</dt><dd>{details.to || 'Client name'}</dd>{details.toAddress && <dd>{details.toAddress}</dd>}</div>
        <div><dt>Invoice date</dt><dd>{displayDate(details.date) || '—'}</dd></div>
      </dl>
      <table className="paper-table">
        <thead><tr><th scope="col">Description</th><th scope="col">Qty</th><th scope="col">Unit price</th><th scope="col">Amount</th></tr></thead>
        <tbody>
          {rows.map((row, index) => {
            const line = totals.lines[index];
            const legacyAmount = Math.max(0, parseFloat(row.quantity) || 0) * Math.max(0, parseFloat(row.unitPrice) || 0);
            return (
              <tr key={index}>
                <td>{row.item && <span className="paper-reference">{row.item} · </span>}{row.description || '—'}</td>
                <td>{row.quantity || '—'}</td>
                <td>{row.unitPrice && Number.isFinite(Number(row.unitPrice)) && Number(row.unitPrice) >= 0 ? money(Number(row.unitPrice)) : '—'}</td>
                <td>{isLegacy ? legacyAmountText(legacyAmount) : line === null ? '—' : money(line / 100)}</td>
              </tr>
            );
          })}
          {!rows.length && <tr><td colSpan={4} className="paper-empty">Your line items will appear here.</td></tr>}
        </tbody>
      </table>
      <div className="paper-total"><span>Total</span><strong>{record ? invoiceTotal(record) : money(totals.total / 100)}</strong></div>
      {details.notes.trim() && <div className="paper-notes"><h3>Notes</h3><p>{details.notes}</p></div>}
    </article>
  );
}
