import * as React from 'react';
import {
  blankItem, bookKey, emptyBook, makeBackup, mergeBooks, nextNumber, readBackup, readBook,
  saveInvoice,
  type CompanyProfile, type InvoiceBook, type InvoiceDetails, type InvoiceItem, type SavedInvoice,
} from '../lib/invoice-book';
import { InvoicePreview, displayDate, invoiceTotal } from './InvoicePreview';

import {
  InvoiceMessage, languageKey, printLanguageFor, translate, type Language, type Message, type PrintLanguage,
} from '../lib/language';

const services = ['nameCards', 'flyers', 'banners', 'stickers', 'booklets', 'photocopy', 'lamination', 'binding', 'design'] as const;
const printOptions = { en: 'english', 'zh-Hant': 'traditional', bilingual: 'bilingual' } as const;
type Mode = 'new' | 'view' | 'edit';
type Notice = { message: string; error?: boolean };

function localDate() {
  const date = new Date();
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
}

function newDetails(book: InvoiceBook): InvoiceDetails {
  return { to: '', toAddress: '', date: localDate(), invoiceNo: nextNumber(book), notes: '' };
}

function loadLocalBook() {
  try {
    return { book: readBook(localStorage), notice: null };
  } catch {
    return { book: emptyBook(), notice: { key: 'readError', error: true } };
  }
}

const profileFields: { field: keyof CompanyProfile; label: Message; type?: string }[] = [
  { field: 'name', label: 'name' }, { field: 'address', label: 'address' },
  { field: 'phone', label: 'phone', type: 'tel' }, { field: 'email', label: 'email', type: 'email' },
];

export function InvoiceGenerator() {
  const [language, setLanguage] = React.useState<Language>(() => {
    try { return localStorage.getItem(languageKey) === 'zh-Hant' ? 'zh-Hant' : 'en'; }
    catch { return 'en'; }
  });
  const t = translate(language);
  const [printLanguage, setPrintLanguage] = React.useState<PrintLanguage>('en');
  const composing = React.useRef(false);
  const compositionEvents = {
    onCompositionStart: () => { composing.current = true; },
    onCompositionEnd: () => { composing.current = false; },
  };
  function finishComposition() {
    if (!composing.current) return true;
    setNotice({ message: t('finishTyping'), error: true });
    return false;
  }

  React.useEffect(() => {
    document.documentElement.lang = language;
    document.title = translate(language)('app');
  }, [language]);

  const [initial] = React.useState(loadLocalBook);
  const [book, setBook] = React.useState(initial.book);
  const [profile, setProfile] = React.useState(initial.book.profile);
  const [details, setDetails] = React.useState(() => newDetails(initial.book));
  const [items, setItems] = React.useState<InvoiceItem[]>([blankItem()]);
  const [mode, setMode] = React.useState<Mode>('new');
  const [selectedId, setSelectedId] = React.useState<string>();
  const [editBase, setEditBase] = React.useState<SavedInvoice>();
  const [notice, setNotice] = React.useState<Notice | null>(() => initial.notice ? { message: t('readError'), error: true } : null);
  const [dirty, setDirty] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [importFile, setImportFile] = React.useState<{ book: InvoiceBook; name: string }>();
  const running = React.useRef(false);
  const historical = book.invoices.find((invoice) => invoice.id === selectedId);
  const viewed = mode === 'view' ? historical : undefined;
  const currentIssuer = (viewed ?? editBase)?.issuer ?? book.profile;
  const profileDirty = profileFields.some(({ field }) => profile[field] !== book.profile[field]);
  const visibleInvoices = [...book.invoices].reverse().filter(({ invoiceData }) =>
    (invoiceData.invoiceNo + ' ' + invoiceData.to).toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));

  React.useEffect(() => {
    if (!dirty && !profileDirty) return;
    function protect(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener('beforeunload', protect);
    return () => window.removeEventListener('beforeunload', protect);
  }, [dirty, profileDirty]);

  function report(error: unknown, fallback: string) {
    setNotice({ message: error instanceof InvoiceMessage ? t(error.key, error.values) : fallback, error: true });
  }

  async function commit(change: (latest: InvoiceBook) => InvoiceBook, message: string) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      const write = () => {
        let latest: InvoiceBook;
        try {
          latest = readBook(localStorage);
        } catch {
          throw new InvoiceMessage('readError');
        }
        let updated: InvoiceBook;
        try {
          updated = change(latest);
        } catch (error) {
          setBook(latest);
          throw error;
        }
        try {
          localStorage.setItem(bookKey, JSON.stringify(updated));
        } catch {
          throw new InvoiceMessage('storageError');
        }
        return updated;
      };
      const updated = navigator.locks ? await navigator.locks.request(bookKey, write) : write();
      setBook(updated);
      setNotice({ message });
      return updated;
    } catch (error) {
      report(error, t('saveError'));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  function reset(source = book) {
    setDetails(newDetails(source));
    setPrintLanguage('en');
    setItems([blankItem()]);
    setMode('new');
    setSelectedId(undefined);
    setEditBase(undefined);
    setDirty(false);
  }

  function focusEditor() {
    document.getElementById('editor-heading')?.focus();
  }

  function startNew() {
    if (dirty && !window.confirm(t('discard'))) return;
    reset();
    setNotice(null);
    focusEditor();
  }

  function openInvoice(invoice: SavedInvoice, nextMode: Mode | 'duplicate') {
    if (dirty && !window.confirm(t('discard'))) return;
    setPrintLanguage(printLanguageFor(invoice));
    setEditBase(nextMode === 'edit' ? invoice : undefined);
    if (nextMode === 'duplicate') {
      setMode('new');
      setSelectedId(undefined);
      setDetails({ ...invoice.invoiceData, invoiceNo: nextNumber(book), date: localDate() });
      setDirty(true);
    } else {
      setMode(nextMode);
      setSelectedId(invoice.id);
      setDetails(invoice.invoiceData);
      setDirty(false);
    }
    setItems(invoice.items.length ? invoice.items : [blankItem()]);
    setNotice(null);
    focusEditor();
  }

  function updateDetails(field: keyof InvoiceDetails, value: string) {
    if (notice?.error) setNotice(null);
    setDetails((previous) => ({ ...previous, [field]: value }));
    setDirty(true);
  }

  function updateItems(rows: InvoiceItem[]) {
    if (notice?.error) setNotice(null);
    setItems(rows.length ? rows : [blankItem()]);
    setDirty(true);
  }

  async function submitInvoice(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode === 'view' || !finishComposition()) return;
    const updated = await commit((latest) => {
      if (!selectedId && !latest.profile.name.trim()) throw new InvoiceMessage('needProfile');
      if (editBase && !latest.invoices.some((invoice) =>
        invoice.id === editBase.id && JSON.stringify(invoice.invoiceData) === JSON.stringify(editBase.invoiceData) &&
        JSON.stringify(invoice.items) === JSON.stringify(editBase.items) &&
        printLanguageFor(invoice) === printLanguageFor(editBase))) {
        throw new InvoiceMessage('stale');
      }
      return saveInvoice(latest, details, items, selectedId, crypto.randomUUID(), new Date().toISOString(), printLanguage);
    }, t(mode === 'edit' ? 'changesSaved' : 'saved'));
    if (!updated) return;
    const saved = updated.invoices.find((invoice) => invoice.id === selectedId) ?? updated.invoices.at(-1);
    if (saved) {
      setSelectedId(saved.id);
      setDetails(saved.invoiceData);
      setItems(saved.items);
      setMode('view');
      setEditBase(undefined);
      setDirty(false);
      focusEditor();
    }
  }

  async function setPaid(invoice: SavedInvoice) {
    await commit((latest) => ({
      ...latest, invoices: latest.invoices.map((entry) => entry.id === invoice.id ? { ...entry, status: 'Paid' } : entry),
    }), t('paidNotice', { number: invoice.invoiceData.invoiceNo }));
  }

  async function removeInvoice(invoice: SavedInvoice) {
    if (!window.confirm(t('deleteConfirm', { number: invoice.invoiceData.invoiceNo }))) return;
    const updated = await commit((latest) => ({
      ...latest, invoices: latest.invoices.filter((entry) => entry.id !== invoice.id),
    }), t('deleted'));
    if (updated && selectedId === invoice.id) reset(updated);
    else if (updated && !dirty && mode === 'new') reset(updated);
  }

  function downloadBackup() {
    try {
      const current = readBook(localStorage);
      const url = URL.createObjectURL(new Blob([makeBackup(current)], { type: 'application/json' }));
      const link = Object.assign(document.createElement('a'), { href: url, download: 'invoice-backup-' + localDate() + '.json' });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice({ message: t('backupDownloaded') });
    } catch {
      setNotice({ message: t('backupReadError'), error: true });
    }
  }

  async function selectBackup(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    setImportFile(undefined);
    try {
      if (file.size > 16 * 1024 * 1024) throw new Error();
      setImportFile({ book: readBackup(await file.text()), name: file.name });
    } catch {
      setNotice({ message: t('invalidBackup'), error: true });
    }
  }

  async function applyBackup() {
    if (!importFile) return;
    const updated = await commit((latest) => mergeBooks(latest, importFile.book), t('restored'));
    if (updated) {
      setImportFile(undefined);
      if (!profileDirty) setProfile(updated.profile);
      if (!dirty && mode === 'new') reset(updated);
    }
  }

  return (
    <div className="invoice-app">
      <header className="app-header no-print">
        <div className="shell header-inner">
          <div className="wordmark"><span className="brand-icon" aria-hidden="true">≡</span> {t('app')}</div>
          <nav aria-label={t('workspace')}><a href="#editor-heading">{t('editor')}</a><a href="#saved">{t('archive')}</a><a href="#backup">{t('backup')}</a></nav>
          <label className="language-setting">{t('language')}
            <select value={language} disabled={busy} onChange={(event) => {
              const selected = event.target.value as Language;
              setLanguage(selected);
              setNotice(initial.notice ? { message: translate(selected)('readError'), error: true } : null);
              try { localStorage.setItem(languageKey, selected); } catch { /* The setting can still be used in this tab. */ }
            }}>
              <option value="en" lang="en">{t('english')}</option>
              <option value="zh-Hant" lang="zh-Hant">{t('traditional')}</option>
            </select>
          </label>
        </div>
      </header>
      <main className="shell workspace">
        <div className="page-heading no-print">
          <div><h1>{t('invoices')}</h1><p>{t('intro')}</p></div>
          <button className="button primary" onClick={startNew} disabled={busy}>{t('addInvoice')}</button>
        </div>
        <div className={'notice no-print' + (notice?.error ? ' error' : '')} role="status" aria-live="polite" hidden={!notice}>{notice?.message}</div>
        <div className="workspace-grid">
          <div className="editor-column no-print">
            <details className="panel profile-panel" open={!book.profile.name || undefined}>
              <summary>{t('profile')}{' '}<span>{book.profile.name || t('setup')}</span></summary>
              <form {...compositionEvents} noValidate onSubmit={async (event) => {
                event.preventDefault();
                if (!finishComposition()) return;
                const name = profile.name.trim();
                if (!name) {
                  setNotice({ message: t('requireName'), error: true });
                  return;
                }
                const email = event.currentTarget.elements.namedItem('business-email');
                if (email instanceof HTMLInputElement && !email.validity.valid) {
                  setNotice({ message: t('invalidEmail'), error: true });
                  return;
                }
                const updated = await commit((latest) => ({ ...latest, profile: { ...profile, name } }), t('profileSaved'));
                if (updated) setProfile(updated.profile);
              }}>
                <div className="field-grid">
                  {profileFields.map(({ field, label, type }) => <label key={field}>{t(label)}
                    {field === 'address'
                      ? <textarea rows={2} value={profile[field]} onChange={(event) => setProfile({ ...profile, [field]: event.target.value })} />
                      : <input name={field === 'email' ? 'business-email' : undefined} type={type ?? 'text'} required={field === 'name'} value={profile[field]} onChange={(event) => setProfile({ ...profile, [field]: event.target.value })} />}
                  </label>)}
                </div>
                <button className="button secondary" disabled={busy}>{t('saveProfile')}</button>
              </form>
            </details>

            <section className="panel editor" aria-labelledby="editor-heading">
              <div className="section-heading">
                <h2 id="editor-heading" tabIndex={-1}>{mode === 'new' ? t('newInvoice') : mode === 'edit' ? t('edit') : viewed?.invoiceData.invoiceNo ?? t('unavailable')}</h2>
                {historical && <span className={'status ' + historical.status.toLowerCase()}>{t(historical.status)}</span>}
              </div>
              {mode === 'view' ? viewed ? (
                <div className="read-only">
                  <div><span>{t('client')}</span><strong>{viewed.invoiceData.to}</strong></div>
                  <div><span>{t('issued')}</span><strong>{displayDate(viewed.invoiceData.date, language)}</strong></div>
                  <div className="editor-actions">
                    <button className="button primary" onClick={() => window.print()}>{t('print')}</button>
                    <button className="button secondary" onClick={() => openInvoice(viewed, 'edit')} disabled={busy}>{t('edit')}</button>
                    <button className="button text" onClick={() => openInvoice(viewed, 'duplicate')} disabled={busy}>{t('duplicate')}</button>
                  </div>
                </div>
              ) : <p className='empty'>{t('removed')}</p> : (
                <form {...compositionEvents} noValidate onSubmit={submitInvoice}>
                  <div className="field-grid">
                    <label>{t('clientName')}<input required value={details.to} onChange={(event) => updateDetails('to', event.target.value)} /></label>
                    <label>{t('clientAddress')}<textarea rows={2} value={details.toAddress} onChange={(event) => updateDetails('toAddress', event.target.value)} /></label>
                    <label>{t('number')}<input required value={details.invoiceNo} onChange={(event) => updateDetails('invoiceNo', event.target.value)} /></label>
                    <label>{t('date')}<input required type="date" value={details.date} onChange={(event) => updateDetails('date', event.target.value)} /></label>
                  </div>


                  <label className="print-language">{t('printLanguage')}
                    <select value={printLanguage} onChange={(event) => {
                      setPrintLanguage(event.target.value as PrintLanguage);
                      setDirty(true);
                    }}>
                      {Object.entries(printOptions).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
                    </select>
                  </label>
                  <h3>{t('lines')}</h3>
                  <datalist id="printing-services">{services.map((service) => <option key={service} value={t(service)} />)}</datalist>
                  <div className="item-list">
                    {items.map((row, index) => {
                      function change(field: keyof InvoiceItem, value: string) {
                        updateItems(items.map((entry, itemIndex) => itemIndex === index ? { ...entry, [field]: value } : entry));
                      }
                      return (
                        <fieldset key={index} className="item">
                          <legend>{t('item', { n: index + 1 })}</legend>
                          <div className="item-fields">
                            <label className="item-description">{t('description')}<input list="printing-services" value={row.description} onChange={(event) => change('description', event.target.value)} /></label>
                            <label>{t('quantity')}<input inputMode="decimal" value={row.quantity} onChange={(event) => change('quantity', event.target.value)} /></label>
                            <label>{t('price')}<input inputMode="decimal" value={row.unitPrice} onChange={(event) => change('unitPrice', event.target.value)} /></label>
                            <label className="item-reference">{t('reference')}{' '}<span>{t('optional')}</span><input value={row.item} onChange={(event) => change('item', event.target.value)} /></label>
                            <button type="button" className="button text remove" aria-label={t('removeItem', { n: index + 1 })} onClick={() => updateItems(items.filter((_, itemIndex) => itemIndex !== index))}>{t('remove')}</button>
                          </div>
                        </fieldset>
                      );
                    })}
                  </div>
                  <button type="button" className="button text add-item" onClick={() => updateItems([...items, blankItem()])}>{t('addItem')}</button>
                  <label className="notes">{t('notes')}{' '}<span>{t('optional')}</span><textarea rows={2} value={details.notes} onChange={(event) => updateDetails('notes', event.target.value)} /></label>
                  <div className="editor-actions">
                    <button className="button primary" disabled={busy}>{t(mode === 'edit' ? 'saveChanges' : 'save')}</button>
                    {historical && <button type="button" className="button text" onClick={() => openInvoice(historical, 'view')}>{t('cancel')}</button>}
                  </div>
                </form>
              )}
            </section>
          </div>
          <section className="preview-column" aria-labelledby="preview-heading">
            <div className="preview-heading no-print"><h2 id="preview-heading">{t('preview')}</h2><span>A4</span></div>
            {mode !== 'view' || viewed ? <InvoicePreview issuer={currentIssuer} details={viewed?.invoiceData ?? details} items={viewed?.items ?? items} record={viewed} language={viewed ? printLanguageFor(viewed) : printLanguage} /> : null}
          </section>
        </div>

        <section id="saved" className="panel archive no-print" aria-labelledby="saved-heading">
          <div className="section-heading"><div><h2 id="saved-heading">{t('archive')}</h2><p>{t(book.invoices.length === 1 ? 'countOne' : 'countMany', { n: book.invoices.length })}</p></div>
            {book.invoices.length > 0 && <label className="search">{t('search')}<input type="search" placeholder={t('searchHint')} value={search} onChange={(event) => setSearch(event.target.value)} /></label>}
          </div>
          {visibleInvoices.length ? <ul className="archive-list">
            {visibleInvoices.map((invoice) => <li key={invoice.id}>
              <div className="archive-name"><strong>{invoice.invoiceData.invoiceNo}</strong><span>{invoice.invoiceData.to}</span></div>
              <span className="archive-date">{displayDate(invoice.invoiceData.date, language)}</span>
              <div className="archive-total"><strong>{invoiceTotal(invoice)}</strong><span className={'status ' + invoice.status.toLowerCase()}>{t(invoice.status)}</span></div>
              <div className="record-actions">
                <button className="button secondary" aria-label={t('openInvoice', { number: invoice.invoiceData.invoiceNo })} onClick={() => openInvoice(invoice, 'view')}>{t('open')}</button>
                {invoice.status !== 'Paid' && <button className="button text" onClick={() => setPaid(invoice)} disabled={busy}>{t('markPaid')}</button>}
                <button className="button text remove" onClick={() => removeInvoice(invoice)} disabled={busy}>{t('delete')}</button>
              </div>
            </li>)}
          </ul> : <p className="empty">{t(book.invoices.length ? 'noMatch' : 'archiveEmpty')}</p>}
        </section>

        <section id="backup" className="panel backup no-print" aria-labelledby="backup-heading">
          <div><h2 id="backup-heading">{t('backupRestore')}</h2><p>{t('backupHint')}</p></div>
          <div className="editor-actions">
            <button className="button secondary" onClick={downloadBackup} disabled={busy}>{t('downloadBackup')}</button>
            <label className="button secondary file-button">{t('chooseBackup')}<input type="file" accept=".json,application/json" onChange={selectBackup} disabled={busy} /></label>
          </div>
          {importFile && <div className="restore-panel">
            <strong>{importFile.name}</strong>
            <p>{t('mergeHint', { n: importFile.book.invoices.length })}</p>
            <button className="button primary" onClick={applyBackup} disabled={busy}>{t('restore')}</button>
            <button className="button text" onClick={() => setImportFile(undefined)}>{t('cancelRestore')}</button>
          </div>}
        </section>
      </main>
    </div>
  );
}
