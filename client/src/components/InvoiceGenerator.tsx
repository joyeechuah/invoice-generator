import * as React from 'react';
import {
  blankItem, bookKey, emptyBook, makeBackup, mergeBooks, nextNumber, readBackup, readBook,
  saveInvoice,
  type CompanyProfile, type InvoiceBook, type InvoiceDetails, type InvoiceItem, type SavedInvoice,
} from '../lib/invoice-book';
import { InvoicePreview, displayDate, invoiceTotal } from './InvoicePreview';

const services = [
  'Name card printing', 'Flyer printing', 'Banner printing', 'Sticker printing', 'Booklet printing',
  'Photocopy', 'Lamination', 'Binding', 'Design fee',
];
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
    return { book: emptyBook(), notice: { message: 'Saved records could not be read. Your existing browser data is still in place.', error: true } };
  }
}

const profileFields: { field: keyof CompanyProfile; label: string; type?: string }[] = [
  { field: 'name', label: 'Business name' }, { field: 'address', label: 'Business address' },
  { field: 'phone', label: 'Phone', type: 'tel' }, { field: 'email', label: 'Email', type: 'email' },
];

export function InvoiceGenerator() {
  const [initial] = React.useState(loadLocalBook);
  const [book, setBook] = React.useState(initial.book);
  const [profile, setProfile] = React.useState(initial.book.profile);
  const [details, setDetails] = React.useState(() => newDetails(initial.book));
  const [items, setItems] = React.useState<InvoiceItem[]>([blankItem()]);
  const [mode, setMode] = React.useState<Mode>('new');
  const [selectedId, setSelectedId] = React.useState<string>();
  const [editBase, setEditBase] = React.useState<SavedInvoice>();
  const [notice, setNotice] = React.useState<Notice | null>(initial.notice);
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
    setNotice({ message: error instanceof Error ? error.message : fallback, error: true });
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
          throw new Error('Saved records could not be read. Your existing browser data is still in place.');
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
          throw new Error('The browser could not save your changes. Check available storage or download a backup.');
        }
        return updated;
      };
      const updated = navigator.locks ? await navigator.locks.request(bookKey, write) : write();
      setBook(updated);
      setNotice({ message });
      return updated;
    } catch (error) {
      report(error, 'Could not save changes.');
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  function reset(source = book) {
    setDetails(newDetails(source));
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
    if (dirty && !window.confirm('Discard the unsaved invoice changes?')) return;
    reset();
    setNotice(null);
    focusEditor();
  }

  function openInvoice(invoice: SavedInvoice, nextMode: Mode | 'duplicate') {
    if (dirty && !window.confirm('Discard the unsaved invoice changes?')) return;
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
    if (mode === 'view') return;
    const updated = await commit((latest) => {
      if (!selectedId && !latest.profile.name.trim()) throw new Error('Save your business profile before issuing an invoice.');
      if (editBase && !latest.invoices.some((invoice) =>
        invoice.id === editBase.id && JSON.stringify(invoice.invoiceData) === JSON.stringify(editBase.invoiceData) &&
        JSON.stringify(invoice.items) === JSON.stringify(editBase.items))) {
        throw new Error('This invoice changed in another tab. Open it from Saved invoices to continue.');
      }
      return saveInvoice(latest, details, items, selectedId, crypto.randomUUID(), new Date().toISOString());
    }, mode === 'edit' ? 'Invoice changes saved.' : 'Invoice saved.');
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
    }), invoice.invoiceData.invoiceNo + ' marked as paid.');
  }

  async function removeInvoice(invoice: SavedInvoice) {
    if (!window.confirm('Delete ' + invoice.invoiceData.invoiceNo + ' from this browser?')) return;
    const updated = await commit((latest) => ({
      ...latest, invoices: latest.invoices.filter((entry) => entry.id !== invoice.id),
    }), 'Invoice deleted.');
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
      setNotice({ message: 'Backup file downloaded.' });
    } catch {
      setNotice({ message: 'Saved records could not be read to create a backup.', error: true });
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
      setNotice({ message: 'This file could not be read as an Invoice Generator backup.', error: true });
    }
  }

  async function applyBackup() {
    if (!importFile) return;
    const updated = await commit((latest) => mergeBooks(latest, importFile.book), 'Backup restored.');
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
          <div className="wordmark"><span className="brand-icon" aria-hidden="true">≡</span> Invoice Generator</div>
          <nav aria-label="Workspace"><a href="#editor-heading">Editor</a><a href="#saved">Saved invoices</a><a href="#backup">Backup</a></nav>
        </div>
      </header>
      <main className="shell workspace">
        <div className="page-heading no-print">
          <div><h1>Invoices</h1><p>Create, print and keep track of your invoices in MYR.</p></div>
          <button className="button primary" onClick={startNew} disabled={busy}>+ New invoice</button>
        </div>
        <div className={'notice no-print' + (notice?.error ? ' error' : '')} role="status" aria-live="polite" hidden={!notice}>{notice?.message}</div>
        <div className="workspace-grid">
          <div className="editor-column no-print">
            <details className="panel profile-panel" open={!book.profile.name || undefined}>
              <summary>Business profile <span>{book.profile.name || 'Set up your details'}</span></summary>
              <form onSubmit={async (event) => {
                event.preventDefault();
                const name = profile.name.trim();
                if (!name) {
                  setNotice({ message: 'Enter a business name before saving your profile.', error: true });
                  return;
                }
                const updated = await commit((latest) => ({ ...latest, profile: { ...profile, name } }), 'Business profile saved.');
                if (updated) setProfile(updated.profile);
              }}>
                <div className="field-grid">
                  {profileFields.map(({ field, label, type }) => <label key={field}>{label}
                    {field === 'address'
                      ? <textarea rows={2} value={profile[field]} onChange={(event) => setProfile({ ...profile, [field]: event.target.value })} />
                      : <input type={type ?? 'text'} required={field === 'name'} value={profile[field]} onChange={(event) => setProfile({ ...profile, [field]: event.target.value })} />}
                  </label>)}
                </div>
                <button className="button secondary" disabled={busy}>Save business profile</button>
              </form>
            </details>

            <section className="panel editor" aria-labelledby="editor-heading">
              <div className="section-heading">
                <h2 id="editor-heading" tabIndex={-1}>{mode === 'new' ? 'New invoice' : mode === 'edit' ? 'Edit invoice' : viewed?.invoiceData.invoiceNo ?? 'Invoice unavailable'}</h2>
                {historical && <span className={'status ' + historical.status.toLowerCase()}>{historical.status}</span>}
              </div>
              {mode === 'view' ? viewed ? (
                <div className="read-only">
                  <div><span>Client</span><strong>{viewed.invoiceData.to}</strong></div>
                  <div><span>Date issued</span><strong>{displayDate(viewed.invoiceData.date)}</strong></div>
                  <div className="editor-actions">
                    <button className="button primary" onClick={() => window.print()}>Print / Save PDF</button>
                    <button className="button secondary" onClick={() => openInvoice(viewed, 'edit')} disabled={busy}>Edit invoice</button>
                    <button className="button text" onClick={() => openInvoice(viewed, 'duplicate')} disabled={busy}>Duplicate</button>
                  </div>
                </div>
              ) : <p className='empty'>This invoice has been removed from your records.</p> : (
                <form onSubmit={submitInvoice}>
                  <div className="field-grid">
                    <label>Client name<input required value={details.to} onChange={(event) => updateDetails('to', event.target.value)} /></label>
                    <label>Client address<textarea rows={2} value={details.toAddress} onChange={(event) => updateDetails('toAddress', event.target.value)} /></label>
                    <label>Invoice number<input required value={details.invoiceNo} onChange={(event) => updateDetails('invoiceNo', event.target.value)} /></label>
                    <label>Invoice date<input required type="date" value={details.date} onChange={(event) => updateDetails('date', event.target.value)} /></label>
                  </div>

                  <h3>Line items</h3>
                  <datalist id="printing-services">{services.map((service) => <option key={service} value={service} />)}</datalist>
                  <div className="item-list">
                    {items.map((row, index) => {
                      function change(field: keyof InvoiceItem, value: string) {
                        updateItems(items.map((entry, itemIndex) => itemIndex === index ? { ...entry, [field]: value } : entry));
                      }
                      return (
                        <fieldset key={index} className="item">
                          <legend>Item {index + 1}</legend>
                          <div className="item-fields">
                            <label className="item-description">Description<input list="printing-services" value={row.description} onChange={(event) => change('description', event.target.value)} /></label>
                            <label>Quantity<input inputMode="decimal" value={row.quantity} onChange={(event) => change('quantity', event.target.value)} /></label>
                            <label>Unit price (RM)<input inputMode="decimal" value={row.unitPrice} onChange={(event) => change('unitPrice', event.target.value)} /></label>
                            <label className="item-reference">Reference <span>(optional)</span><input value={row.item} onChange={(event) => change('item', event.target.value)} /></label>
                            <button type="button" className="button text remove" aria-label={'Remove item ' + (index + 1)} onClick={() => updateItems(items.filter((_, itemIndex) => itemIndex !== index))}>Remove</button>
                          </div>
                        </fieldset>
                      );
                    })}
                  </div>
                  <button type="button" className="button text add-item" onClick={() => updateItems([...items, blankItem()])}>+ Add item</button>
                  <label className="notes">Notes <span>(optional)</span><textarea rows={2} value={details.notes} onChange={(event) => updateDetails('notes', event.target.value)} /></label>
                  <div className="editor-actions">
                    <button className="button primary" disabled={busy}>{mode === 'edit' ? 'Save changes' : 'Save invoice'}</button>
                    {historical && <button type="button" className="button text" onClick={() => openInvoice(historical, 'view')}>Cancel</button>}
                  </div>
                </form>
              )}
            </section>
          </div>
          <section className="preview-column" aria-labelledby="preview-heading">
            <div className="preview-heading no-print"><h2 id="preview-heading">Invoice preview</h2><span>A4</span></div>
            {mode !== 'view' || viewed ? <InvoicePreview issuer={currentIssuer} details={viewed?.invoiceData ?? details} items={viewed?.items ?? items} record={viewed} /> : null}
          </section>
        </div>

        <section id="saved" className="panel archive no-print" aria-labelledby="saved-heading">
          <div className="section-heading"><div><h2 id="saved-heading">Saved invoices</h2><p>{book.invoices.length} {book.invoices.length === 1 ? 'invoice' : 'invoices'} in this browser</p></div>
            {book.invoices.length > 0 && <label className="search">Search invoices<input type="search" placeholder="Client or number" value={search} onChange={(event) => setSearch(event.target.value)} /></label>}
          </div>
          {visibleInvoices.length ? <ul className="archive-list">
            {visibleInvoices.map((invoice) => <li key={invoice.id}>
              <div className="archive-name"><strong>{invoice.invoiceData.invoiceNo}</strong><span>{invoice.invoiceData.to}</span></div>
              <span className="archive-date">{displayDate(invoice.invoiceData.date)}</span>
              <div className="archive-total"><strong>{invoiceTotal(invoice)}</strong><span className={'status ' + invoice.status.toLowerCase()}>{invoice.status}</span></div>
              <div className="record-actions">
                <button className="button secondary" aria-label={'Open ' + invoice.invoiceData.invoiceNo} onClick={() => openInvoice(invoice, 'view')}>Open</button>
                {invoice.status !== 'Paid' && <button className="button text" onClick={() => setPaid(invoice)} disabled={busy}>Mark as paid</button>}
                <button className="button text remove" onClick={() => removeInvoice(invoice)} disabled={busy}>Delete</button>
              </div>
            </li>)}
          </ul> : <p className="empty">{book.invoices.length ? 'No invoices match your search.' : 'Saved invoices will appear here.'}</p>}
        </section>

        <section id="backup" className="panel backup no-print" aria-labelledby="backup-heading">
          <div><h2 id="backup-heading">Backup and restore</h2><p>Invoices are stored in this browser. Keep a backup file somewhere private.</p></div>
          <div className="editor-actions">
            <button className="button secondary" onClick={downloadBackup} disabled={busy}>Download backup</button>
            <label className="button secondary file-button">Choose backup file<input type="file" accept=".json,application/json" onChange={selectBackup} disabled={busy} /></label>
          </div>
          {importFile && <div className="restore-panel">
            <strong>{importFile.name}</strong>
            <p>Merge {importFile.book.invoices.length} saved invoices. Existing records and your saved business profile take priority. Conflicts stop the restore.</p>
            <button className="button primary" onClick={applyBackup} disabled={busy}>Restore backup</button>
            <button className="button text" onClick={() => setImportFile(undefined)}>Cancel restore</button>
          </div>}
        </section>
      </main>
    </div>
  );
}
