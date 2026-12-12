import { calculate, historicalLineTotal, isBlank, priceSen, validDate, type CompanyProfile, type InvoiceDetails, type InvoiceItem, type SavedInvoice } from '../lib/invoice-book';
import { formatMoney as money, formatPrintedDate, formatQuantity, translate, type Language, type Message, type PrintLanguage } from '../lib/language';

import { printPagination, printsMarginBox } from '../lib/print-pagination';

const legacyAmountText = (amount: number) => money(Number(amount.toFixed(2)));
export const invoiceTotal = (record: SavedInvoice) =>
  record.issuer && !record.legacyPricing ? money(record.grandTotal) : legacyAmountText(record.grandTotal);

export function displayDate(value: string, language: Language) {
  return validDate(value)
    ? new Intl.DateTimeFormat(language === 'en' ? 'en-MY' : 'zh-Hant-MY', {
      day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
    }).format(new Date(value + 'T00:00:00Z'))
    : value;
}

function printLabel(language: PrintLanguage, key: Message) {
  return language === 'bilingual'
    ? <>{translate('en')(key)} <span lang="zh-Hant">{translate('zh-Hant')(key)}</span></>
    : translate(language)(key);
}

function splitNotes(notes: string) {
  const text = notes.trimEnd();
  const lineStart = text.lastIndexOf('\n') + 1;
  const fullLine = text.slice(lineStart);
  const characters = Array.from(fullLine);
  // A very long final line must be able to flow with the rest of the notes.
  if (characters.length > 800) {
    const tailOffset = characters.length - 160;
    return [text.slice(0, lineStart) + characters.slice(0, tailOffset).join(''), characters.slice(tailOffset).join('')];
  }
  const earlier = lineStart ? text.slice(0, lineStart - 1).replace(/\r$/, '') : '';
  return [earlier, fullLine];
}

export function InvoicePreview({ issuer, details, items, record, language }: {
  issuer: CompanyProfile; details: InvoiceDetails; items: InvoiceItem[]; record?: SavedInvoice; language: PrintLanguage;
}) {
  const [earlierNotes, finalNote] = splitNotes(details.notes);
  const rows = items.filter((row) => !isBlank(row));
  const totals = calculate(rows);
  const isLegacy = record && (!record.issuer || record.legacyPricing);
  const docLanguage = language === 'bilingual' ? 'en' : language;
  const label = (key: Message) => printLabel(language, key);
  const invoiceNumber = details.invoiceNo.trim();
  const printReference = invoiceNumber && !printsMarginBox ? invoiceNumber : undefined;
  return (
    <article className="invoice-paper" lang={docLanguage} aria-label={translate(docLanguage)('preview')}>
      {invoiceNumber && printsMarginBox && <style>{printPagination(invoiceNumber, language)}</style>}
      <div className="paper-heading">
        <h2>{issuer.name || label('yourBusiness')}</h2>
        <div><strong className="paper-title">{label('paperInvoice')}</strong><p className='paper-number'>{invoiceNumber || '—'}</p></div>
      </div>
      <dl className="paper-address">
        <div><dt>{label('paperFrom')}</dt><dd className="paper-party">{issuer.name || label('yourBusiness')}</dd>
          {issuer.address && <dd>{issuer.address}</dd>}
          {issuer.phone && <dd>{issuer.phone}</dd>}
          {issuer.email && <dd>{issuer.email}</dd>}
        </div>
        <div><dt>{label('billTo')}</dt><dd className="paper-party">{details.to || label('clientName')}</dd>{details.toAddress && <dd>{details.toAddress}</dd>}</div>
        <div><dt>{label('date')}</dt><dd className="paper-party">{validDate(details.date) ? formatPrintedDate(details.date) : details.date || '—'}</dd></div>
      </dl>
      <table className="paper-table">
        <thead>{printReference && <tr className="paper-print-reference"><td colSpan={4}>{printReference}</td></tr>}<tr><th scope="col">{label('description')}</th><th scope="col">{label('paperQty')}</th><th scope="col">{label('paperPrice')}</th><th scope="col">{label('paperAmount')}</th></tr></thead>
        <tbody>
          {rows.map((row, index) => {
            const line = totals.lines[index];
            const legacyAmount = historicalLineTotal(row, record?.legacyPricing);
            const sen = priceSen(row.unitPrice);
            return (
              <tr key={index}>
                <td>{row.item && <span className="paper-reference">{row.item} · </span>}{row.description || '—'}</td>
                <td>{formatQuantity(row.quantity) || '—'}</td>
                <td>{isLegacy
                  ? (row.unitPrice && Number.isFinite(Number(row.unitPrice)) && (record?.legacyPricing === 'unclamped' || Number(row.unitPrice) >= 0) ? money(Number(row.unitPrice)) : '—')
                  // Show a current price only as Save reads it, so a rejected price never looks rounded and valid.
                  : sen === null ? '—' : money(sen / 100)}</td>
                <td>{isLegacy ? legacyAmountText(legacyAmount) : line === null ? '—' : money(line / 100)}</td>
              </tr>
            );
          })}
          {!rows.length && <tr><td colSpan={4} className="paper-empty">{label('paperEmpty')}</td></tr>}
        </tbody>
      </table>
      <div className="paper-closing">
        <div className="paper-total"><span>{label('paperTotal')}</span><strong>{record ? invoiceTotal(record) : money(totals.total / 100)}</strong></div>
        {earlierNotes && <div className="paper-notes"><h3>{label('notes')}</h3><p>{earlierNotes}</p></div>}
        <div className="paper-signoff">
          {finalNote && (earlierNotes
            ? <p className="paper-notes-tail">{finalNote}</p>
            : <div className="paper-notes"><h3>{label('notes')}</h3><p>{finalNote}</p></div>)}
          <section className="paper-signature">
            {printReference && <p className="paper-print-reference">{printReference}</p>}
            <h3>{label('paperChop')}</h3>
            <div className="paper-signature-space" aria-hidden="true" />
            {issuer.name && <p className="paper-signature-issuer">{issuer.name}</p>}
            <p>{label('paperSignature')}</p>
          </section>
        </div>
      </div>
    </article>
  );
}
