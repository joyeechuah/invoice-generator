import * as React from 'react';
import {
  blankItem, bookKey, calculate, detailProblems, emptyBook, isBlank, issuerFor, itemProblems, mergeProfile, requireInvoice, makeBackup, mergeBooks, nextNumber, readBackup, readBook,
  saveInvoice,
  type CompanyProfile, type DetailField, type InvoiceBook, type ItemField, type InvoiceDetails, type InvoiceItem, type SavedInvoice,
} from '../lib/invoice-book';
import { InvoicePreview, displayDate, invoiceTotal } from './InvoicePreview';
import { Icon } from './icons';
import { backupAge, backupDue, readLastBackup, recordBackup } from '../lib/backup-reminder';

import {
  InvoiceMessage, formatMoney, languageKey, printLanguageFor, translate, type Language, type Message, type PrintLanguage,
} from '../lib/language';

const english = translate('en');
const services = ['nameCards', 'flyers', 'banners', 'stickers', 'booklets', 'photocopy', 'lamination', 'binding', 'design'] as const;
const printOptions = { en: 'english', 'zh-Hant': 'traditional', bilingual: 'bilingual' } as const;
type Mode = 'new' | 'view' | 'edit';
type View = 'create' | 'history' | 'settings';
const views: { view: View; label: Message; icon: 'file' | 'history' | 'settings'; heading: string }[] = [
  { view: 'create', label: 'navCreate', icon: 'file', heading: 'editor-heading' },
  { view: 'history', label: 'navHistory', icon: 'history', heading: 'history-heading' },
  { view: 'settings', label: 'navSettings', icon: 'settings', heading: 'settings-heading' },
];
type Notice = { message: string; error?: boolean };
type Checks = { details: boolean; items: boolean; takenNumber?: string };
const noChecks: Checks = { details: false, items: false };
const detailMessages: Record<DetailField, Message> = { to: 'errTo', invoiceNo: 'errInvoiceNo', date: 'errDate' };
const itemMessages: Record<ItemField, Message> = { description: 'errDescription', quantity: 'errQuantity', unitPrice: 'errPrice' };

/** Field id -> message, in form order, using the same checks as saving. */
function collectErrors(details: InvoiceDetails, items: InvoiceItem[], checks: Checks) {
  const errors = new Map<string, Message>();
  // detailProblems returns fields in form order: customer, invoice number, issue date.
  if (checks.details) for (const field of detailProblems(details)) errors.set('field-' + field, detailMessages[field]);
  if (!errors.has('field-invoiceNo') && checks.takenNumber !== undefined && details.invoiceNo === checks.takenNumber) {
    errors.set('field-invoiceNo', 'errNumberTaken');
  }
  if (checks.items) {
    if (items.every(isBlank)) errors.set('item-0-description', itemMessages.description);
    items.forEach((row, index) => {
      if (isBlank(row)) return;
      for (const field of itemProblems(row)) errors.set('item-' + index + '-' + field, itemMessages[field]);
    });
  }
  return errors;
}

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
  // Each message gets a new element, so a repeated message is announced again.
  const noticeCount = React.useRef(0);
  const noticeKey = React.useMemo(() => ++noticeCount.current, [notice]);
  const [dirty, setDirty] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [importFile, setImportFile] = React.useState<{ book: InvoiceBook; name: string }>();
  const running = React.useRef(false);
  const [view, setView] = React.useState<View>('create');
  const [lastBackup, setLastBackup] = React.useState(() => { try { return readLastBackup(localStorage); } catch { return null; } });
  // Pick up a backup downloaded in another tab whenever the screen changes.
  React.useEffect(() => { try { setLastBackup(readLastBackup(localStorage)); } catch { /* Keep what this tab knows. */ } }, [view]);
  const [checks, setChecks] = React.useState<Checks>(noChecks);
  const [pane, setPane] = React.useState<'edit' | 'preview'>('edit');
  const pendingFocus = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!pendingFocus.current) return;
    document.getElementById(pendingFocus.current)?.focus();
    pendingFocus.current = null;
  });
  const historical = book.invoices.find((invoice) => invoice.id === selectedId);
  const viewed = mode === 'view' ? historical : undefined;
  const currentIssuer = issuerFor(viewed ?? editBase, book.profile);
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

  function clearChecks() {
    setChecks(noChecks);
    setPane('edit');
  }

  function reset(source = book) {
    setDetails(newDetails(source));
    setPrintLanguage('en');
    setItems([blankItem()]);
    setMode('new');
    setSelectedId(undefined);
    setEditBase(undefined);
    setDirty(false);
    clearChecks();
  }

  function focusEditor() {
    setView('create');
    pendingFocus.current = 'editor-heading';
    document.getElementById('editor-heading')?.focus();
  }

  function goTo(next: View) {
    composing.current = false; // The form may unmount before compositionend reaches it.
    setView(next);
    pendingFocus.current = views.find((entry) => entry.view === next)!.heading;
    window.scrollTo({ top: 0 });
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
    clearChecks();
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
    let failed: string | undefined;
    const updated = await commit((latest) => {
      try {
        return saveChecked(latest);
      } catch (error) {
        if (error instanceof InvoiceMessage) failed = error.key;
        throw error;
      }
    }, t(mode === 'edit' ? 'changesSaved' : 'saved'));
    if (!updated) {
      // Mark the fields that stopped the save and move focus to the first one.
      const next = {
        details: checks.details || ['badDetails', 'badItem', 'noItems'].includes(failed ?? ''),
        items: checks.items || failed === 'badItem' || failed === 'noItems',
        takenNumber: failed === 'duplicateNumber' ? details.invoiceNo : checks.takenNumber,
      };
      const first = collectErrors(details, items, next).keys().next().value;
      if (first) {
        setChecks(next);
        setPane('edit');
        pendingFocus.current = first;
      }
      return;
    }
    const saved = updated.invoices.find((invoice) => invoice.id === selectedId) ?? updated.invoices.at(-1);
    if (saved) {
      setSelectedId(saved.id);
      setDetails(saved.invoiceData);
      setItems(saved.items);
      setMode('view');
      setEditBase(undefined);
      setDirty(false);
      clearChecks();
      focusEditor();
    }
  }

  function saveChecked(latest: InvoiceBook) {
    if (!selectedId && !latest.profile.name.trim()) throw new InvoiceMessage('needProfile');
    if (editBase && !latest.invoices.some((invoice) =>
      invoice.id === editBase.id && JSON.stringify(invoice.invoiceData) === JSON.stringify(editBase.invoiceData) &&
      JSON.stringify(invoice.items) === JSON.stringify(editBase.items) &&
      printLanguageFor(invoice) === printLanguageFor(editBase))) {
      throw new InvoiceMessage('stale');
    }
    return saveInvoice(latest, details, items, selectedId, crypto.randomUUID(), new Date().toISOString(), printLanguage);
  }

  /** After another tab removed the open invoice, leave it rather than show an invoice that no longer exists. */
  function leaveIfGone(invoice: SavedInvoice, latest: InvoiceBook | undefined) {
    // Unsaved edits stay in the form; saving them then reports that the invoice is gone.
    if (latest && !dirty && selectedId === invoice.id && !latest.invoices.some((entry) => entry.id === invoice.id)) reset(latest);
  }

  async function setPaid(invoice: SavedInvoice, status: 'Paid' | 'Unpaid') {
    let latestSeen: InvoiceBook | undefined;
    await commit((latest) => {
      latestSeen = latest;
      requireInvoice(latest, invoice.id);
      return { ...latest, invoices: latest.invoices.map((entry) => entry.id === invoice.id ? { ...entry, status } : entry) };
    }, t(status === 'Paid' ? 'paidNotice' : 'unpaidNotice', { number: invoice.invoiceData.invoiceNo }));
    leaveIfGone(invoice, latestSeen);
  }

  async function removeInvoice(invoice: SavedInvoice) {
    if (!window.confirm(t('deleteConfirm', { number: invoice.invoiceData.invoiceNo }))) return;
    let latestSeen: InvoiceBook | undefined;
    const updated = await commit((latest) => {
      latestSeen = latest;
      requireInvoice(latest, invoice.id);
      return { ...latest, invoices: latest.invoices.filter((entry) => entry.id !== invoice.id) };
    }, t('deleted'));
    if (!updated) leaveIfGone(invoice, latestSeen);
    else if (selectedId === invoice.id) reset(updated);
    else if (!dirty && mode === 'new') reset(updated);
  }

  function downloadBackup() {
    try {
      const current = readBook(localStorage);
      const url = URL.createObjectURL(new Blob([makeBackup(current)], { type: 'application/json' }));
      const link = Object.assign(document.createElement('a'), { href: url, download: 'invoice-backup-' + localDate() + '.json' });
      document.body.append(link);
      link.click();
      link.remove();
      const time = Date.now();
      try { recordBackup(localStorage, time); } catch { /* The reminder still resets in this tab. */ }
      setLastBackup(time);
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
    } catch (error) {
      report(error, t('invalidBackup'));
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

  const filled = calculate(items.filter((row) => !isBlank(row)));
  // Show no total while any filled row cannot be read, so a partial sum never looks final.
  const total = filled.lines.includes(null) ? null : filled.total;
  const docStatus = historical?.status ?? 'Draft';
  const printable = mode !== 'view' || viewed;
  const words = book.profile.name.trim().split(/\s+/).filter(Boolean);
  const initials = (words.length > 1 ? words.slice(0, 2).map((word) => Array.from(word)[0]) : Array.from(words[0] ?? '').slice(0, 2)).join('').toUpperCase();
  const errors = collectErrors(details, items, checks);
  const field = (id: string, className: string | undefined, label: string, control: React.ReactElement<React.InputHTMLAttributes<HTMLInputElement>>) => {
    const error = errors.get(id);
    return (
      <div className={className ? 'field ' + className : 'field'}>
        <label>{label}{React.cloneElement(control, { id, 'aria-invalid': error ? true : undefined, 'aria-describedby': error ? id + '-error' : undefined })}</label>
        {error && <p className="field-error" id={id + '-error'}>{t(error)}</p>}
      </div>
    );
  };
  const sectionTitle = (step: string, key: Message, id: string) => (
    <h2 className="section-title" id={id}><span className="step" aria-hidden="true">{step}</span>{t(key)}</h2>
  );

  return (
    <div className="app-shell">
      <header className="sidebar no-print">
        <div className="brand"><span className="brand-mark" aria-hidden="true"><Icon name="file" /></span><span className="brand-name">{t('app')}</span></div>
        <button type="button" className="button primary new-button" onClick={startNew} disabled={busy}><Icon name="plus" />{t('newInvoice')}</button>
        <nav className="main-nav" aria-label={t('workspace')}>
          {views.map(({ view: target, label, icon }) => (
            <button key={target} type="button" className="nav-item" aria-current={view === target ? 'page' : undefined} onClick={() => goTo(target)}>
              <Icon name={icon} />{t(label)}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <label className="language-setting"><span className="language-label">{t('language')}</span>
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
          <div className="workspace-id">
            <span className="avatar" aria-hidden="true">{initials || <Icon name="building" />}</span>
            <div><strong>{book.profile.name || t('yourBusiness')}</strong><span>{t('localWorkspace')}</span></div>
          </div>
        </div>
      </header>

      <div className="app-main">
        {view === 'create' && (
          <div className="topbar no-print">
            <div className="doc-chip">
              <span className={'dot ' + docStatus.toLowerCase()} aria-hidden="true" />
              <strong>{(viewed?.invoiceData ?? details).invoiceNo || t('newInvoice')}</strong>
              <span>{historical ? t(docStatus) : t('notSaved')}</span>
            </div>
            <div className="toolbar">
              {mode === 'view' ? viewed && <React.Fragment key="view-actions">
                <button type="button" className="button secondary" onClick={() => openInvoice(viewed, 'duplicate')} disabled={busy}><Icon name="copy" />{t('duplicate')}</button>
                <button type="button" className="button secondary" onClick={() => openInvoice(viewed, 'edit')} disabled={busy}><Icon name="edit" />{t('edit')}</button>
                <button type="button" className="button primary" onClick={() => window.print()}><Icon name="print" />{t('print')}</button>
              </React.Fragment> : <React.Fragment key="edit-actions">
                {historical && <button type="button" className="button secondary" onClick={() => openInvoice(historical, 'view')}>{t('cancel')}</button>}
                <button type="submit" form="invoice-form" className="button primary" disabled={busy}><Icon name="save" />{t(mode === 'edit' ? 'saveChanges' : 'save')}</button>
              </React.Fragment>}
            </div>
          </div>
        )}
        <div className="notice-region no-print" role="status" aria-live="polite">
          {notice && <p key={noticeKey} className={'notice' + (notice.error ? ' error' : '')}>{notice.message}</p>}
        </div>

        {view === 'create' && (
          <main className="workspace" data-pane={pane}>
            <div className="pane-switch no-print" role="group" aria-label={t('paneSwitch')}>
              {(['edit', 'preview'] as const).map((target) => (
                <button key={target} type="button" aria-pressed={pane === target} onClick={() => {
                  setPane(target);
                  window.scrollTo({ top: 0 });
                }}>{t(target === 'preview' ? 'panePreview' : mode === 'view' ? 'paneDetails' : 'paneEdit')}</button>
              ))}
            </div>
            <section className="editor-panel no-print" aria-labelledby="editor-heading">
              <div className="editor-head">
                <p className="eyebrow">{t('invoiceBuilder')}</p>
                <h1 id="editor-heading" tabIndex={-1}>{mode === 'new' ? t('createInvoice') : mode === 'edit' ? t('edit') : viewed?.invoiceData.invoiceNo ?? t('unavailable')}</h1>
                <p>{t(mode === 'view' ? 'viewIntro' : 'createIntro')}</p>
              </div>
              {mode === 'view' ? viewed ? (
                <div className="form-section read-only">
                  <div><span>{t('client')}</span><strong>{viewed.invoiceData.to}</strong></div>
                  <div><span>{t('issued')}</span><strong>{displayDate(viewed.invoiceData.date, language)}</strong></div>
                  <div><span>{t('paperTotal')}</span><strong>{invoiceTotal(viewed)}</strong></div>
                  <div><span>{t('statusLabel')}</span><span><span className={'status ' + viewed.status.toLowerCase()}>{t(viewed.status)}</span></span></div>
                </div>
              ) : <p className="empty">{t('removed')}</p> : (
                <form id="invoice-form" {...compositionEvents} noValidate onSubmit={submitInvoice}>
                  <section className="form-section">
                    {sectionTitle('01', 'sectionBusiness', 'business-title')}
                    {currentIssuer.name ? (
                      <div className="business-summary">
                        <strong>{currentIssuer.name}</strong>
                        {currentIssuer.address && <p>{currentIssuer.address}</p>}
                        {(currentIssuer.phone || currentIssuer.email) && <p>{[currentIssuer.phone, currentIssuer.email].filter(Boolean).join(' · ')}</p>}
                        {mode === 'new' && <button type="button" className="button text" onClick={() => goTo('settings')}>{t('editProfile')}</button>}
                      </div>
                    ) : (
                      <div className="callout">
                        <p>{t('noProfileHint')}</p>
                        <button type="button" className="button secondary" onClick={() => goTo('settings')}>{t('setup')}</button>
                      </div>
                    )}
                  </section>

                  <section className="form-section">
                    {sectionTitle('02', 'sectionCustomer', 'customer-title')}
                    <div className="field-grid">
                      {field('field-to', 'field-wide', t('clientName'), <input required autoComplete="organization" value={details.to} onChange={(event) => updateDetails('to', event.target.value)} />)}
                      <label className="field-wide">{t('clientAddress')}<textarea rows={3} value={details.toAddress} onChange={(event) => updateDetails('toAddress', event.target.value)} /></label>
                    </div>
                  </section>

                  <section className="form-section">
                    {sectionTitle('03', 'sectionInvoice', 'details-title')}
                    <div className="field-grid">
                      {field('field-invoiceNo', undefined, t('number'), <input required value={details.invoiceNo} onChange={(event) => updateDetails('invoiceNo', event.target.value)} />)}
                      {field('field-date', undefined, t('date'), <input required type="date" value={details.date} onChange={(event) => updateDetails('date', event.target.value)} />)}
                    </div>
                    <label className="print-language">{t('printLanguage')}
                      <select value={printLanguage} onChange={(event) => {
                        setPrintLanguage(event.target.value as PrintLanguage);
                        setDirty(true);
                      }}>
                        {Object.entries(printOptions).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
                      </select>
                    </label>
                  </section>

                  <section className="form-section">
                    {sectionTitle('04', 'lines', 'items-title')}
                    {/* Descriptions print for customers, so the suggestions are always in English. */}
                    <datalist id="printing-services">{services.map((service) => <option key={service} value={english(service)} />)}</datalist>
                    <div className="item-list">
                      {items.map((row, index) => {
                        function change(field: keyof InvoiceItem, value: string) {
                          updateItems(items.map((entry, itemIndex) => itemIndex === index ? { ...entry, [field]: value } : entry));
                        }
                        const amount = isBlank(row) ? null : calculate([row]).lines[0];
                        return (
                          <fieldset key={index} className="item">
                            <legend>{t('item', { n: index + 1 })}</legend>
                            <div className="item-fields">
                              {field('item-' + index + '-description', 'item-description', t('description'), <input list="printing-services" value={row.description} onChange={(event) => change('description', event.target.value)} />)}
                              {field('item-' + index + '-quantity', undefined, t('quantity'), <input inputMode="decimal" value={row.quantity} onChange={(event) => change('quantity', event.target.value)} />)}
                              {field('item-' + index + '-unitPrice', undefined, t('price'), <input inputMode="decimal" value={row.unitPrice} onChange={(event) => change('unitPrice', event.target.value)} />)}
                              <p className="item-amount">{t('paperAmount')}<strong>{amount === null ? '—' : formatMoney(amount / 100)}</strong></p>
                              <label className="item-reference">{t('reference')}{' '}<span>{t('optional')}</span><input value={row.item} onChange={(event) => change('item', event.target.value)} /></label>
                              <button type="button" className="button text remove" aria-label={t('removeItem', { n: index + 1 })} onClick={() => {
                                const remaining = items.filter((_, itemIndex) => itemIndex !== index);
                                updateItems(remaining);
                                // Keep keyboard focus in the list: the row that moved up, else the one before.
                                pendingFocus.current = 'item-' + Math.max(0, Math.min(index, remaining.length - 1)) + '-description';
                              }}><Icon name="trash" />{t('remove')}</button>
                            </div>
                          </fieldset>
                        );
                      })}
                    </div>
                    <button type="button" className="button text add-item" onClick={() => {
                      updateItems([...items, blankItem()]);
                      pendingFocus.current = 'item-' + items.length + '-description';
                    }}><Icon name="plus" />{t('addItem')}</button>
                    <div className="editor-total"><span>{t('paperTotal')}</span><strong>{total === null ? '—' : formatMoney(total / 100)}</strong></div>
                  </section>

                  <section className="form-section">
                    {sectionTitle('05', 'notes', 'notes-title')}
                    <label>{t('notesField')}{' '}<span>{t('optional')}</span><textarea rows={3} value={details.notes} onChange={(event) => updateDetails('notes', event.target.value)} /></label>
                  </section>
                </form>
              )}
            </section>
            <section className="preview-panel" aria-labelledby="preview-heading">
              <div className="preview-heading no-print"><h2 id="preview-heading">{t('preview')}</h2><span>A4</span></div>
              {mode !== 'view' || viewed ? <InvoicePreview issuer={currentIssuer} details={viewed?.invoiceData ?? details} items={viewed?.items ?? items} record={viewed} language={viewed ? printLanguageFor(viewed) : printLanguage} /> : null}
            </section>
          </main>
        )}

        {view !== 'create' && printable && (
          <div className="print-only" aria-hidden="true">
            <InvoicePreview issuer={currentIssuer} details={viewed?.invoiceData ?? details} items={viewed?.items ?? items} record={viewed} language={viewed ? printLanguageFor(viewed) : printLanguage} />
          </div>
        )}

        {view === 'history' && (
          <main className="page no-print" aria-labelledby="history-heading">
            <div className="page-heading">
              <div><p className="eyebrow">{t('workspace')}</p><h1 id="history-heading" tabIndex={-1}>{t('navHistory')}</h1><p>{t('historyIntro')}</p></div>
              <button type="button" className="button primary page-action" onClick={startNew} disabled={busy}><Icon name="plus" />{t('newInvoice')}</button>
            </div>
            {backupDue(lastBackup, book.invoices.length, Date.now()) && <div className="backup-reminder">
              <span className="card-icon" aria-hidden="true"><Icon name="download" /></span>
              <p>{lastBackup === null ? t('backupReminderNever') : t('backupReminderOld', { when: backupAge(lastBackup, Date.now(), language) })}</p>
              <button type="button" className="button secondary" onClick={downloadBackup} disabled={busy}>{t('downloadBackup')}</button>
            </div>}
            <section id="saved" className="card archive" aria-label={t('archive')}>
              <div className="archive-toolbar">
                {book.invoices.length > 0 && <label className="search"><span className="visually-hidden">{t('search')}</span><input type="search" placeholder={t('searchHint')} value={search} onChange={(event) => setSearch(event.target.value)} /></label>}
                <p>{t(book.invoices.length === 1 ? 'countOne' : 'countMany', { n: book.invoices.length })}</p>
              </div>
              {visibleInvoices.length ? <ul className="archive-list">
                {visibleInvoices.map((invoice) => <li key={invoice.id}>
                  <div className="archive-name"><strong>{invoice.invoiceData.invoiceNo}</strong><span>{invoice.invoiceData.to}</span></div>
                  <span className="archive-date">{displayDate(invoice.invoiceData.date, language)}</span>
                  <strong className="archive-total">{invoiceTotal(invoice)}</strong>
                  <span className={'status ' + invoice.status.toLowerCase()}>{t(invoice.status)}</span>
                  <div className="record-actions">
                    <button type="button" className="button secondary" aria-label={t('openInvoice', { number: invoice.invoiceData.invoiceNo })} onClick={() => openInvoice(invoice, 'view')}>{t('open')}</button>
                    {invoice.status === 'Paid'
                      ? <button type="button" className="button text" onClick={() => setPaid(invoice, 'Unpaid')} disabled={busy}>{t('markUnpaid')}</button>
                      : <button type="button" className="button text" onClick={() => setPaid(invoice, 'Paid')} disabled={busy}>{t('markPaid')}</button>}
                    <button type="button" className="button text remove" onClick={() => removeInvoice(invoice)} disabled={busy}>{t('delete')}</button>
                  </div>
                </li>)}
              </ul> : <p className="empty">{t(book.invoices.length ? 'noMatch' : 'archiveEmpty')}</p>}
            </section>
          </main>
        )}

        {view === 'settings' && (
          <main className="page narrow no-print" aria-labelledby="settings-heading">
            <div className="page-heading">
              <div><p className="eyebrow">{t('workspace')}</p><h1 id="settings-heading" tabIndex={-1}>{t('navSettings')}</h1><p>{t('settingsIntro')}</p></div>
            </div>
            <section className="card settings-card profile-panel" aria-labelledby="profile-heading">
              <div className="card-head"><span className="card-icon" aria-hidden="true"><Icon name="building" /></span><div><h2 id="profile-heading">{t('profile')}</h2><p>{t('profileHint')}</p></div></div>
              <form className="card-body" {...compositionEvents} noValidate onSubmit={async (event) => {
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
                const base = book.profile;
                const updated = await commit((latest) => ({ ...latest, profile: mergeProfile(base, { ...profile, name }, latest.profile) }), t('profileSaved'));
                if (updated) setProfile(updated.profile);
              }}>
                <div className="field-grid">
                  {profileFields.map(({ field, label, type }) => <label key={field} className={field === 'name' || field === 'address' ? 'field-wide' : undefined}>{t(label)}
                    {field === 'address'
                      ? <textarea rows={3} value={profile[field]} onChange={(event) => setProfile({ ...profile, [field]: event.target.value })} />
                      : <input name={field === 'email' ? 'business-email' : undefined} type={type ?? 'text'} required={field === 'name'} autoComplete={field === 'name' ? 'organization' : field === 'phone' ? 'tel' : field === 'email' ? 'email' : undefined} value={profile[field]} onChange={(event) => setProfile({ ...profile, [field]: event.target.value })} />}
                  </label>)}
                </div>
                <div className="card-actions"><button className="button primary" disabled={busy}><Icon name="save" />{t('saveProfile')}</button></div>
              </form>
            </section>

            <section id="backup" className="card settings-card" aria-labelledby="backup-heading">
              <div className="card-head"><span className="card-icon" aria-hidden="true"><Icon name="download" /></span><div><h2 id="backup-heading">{t('backupRestore')}</h2><p>{t('backupHint')}</p></div></div>
              <div className="backup-row">
                <div><h3>{t('backupTitle')}</h3><p>{t('backupDescription')}</p>
                  <p className="backup-last">{lastBackup === null ? t('backupNever') : t('backupLast', { when: backupAge(lastBackup, Date.now(), language) })}</p></div>
                <button type="button" className="button secondary" onClick={downloadBackup} disabled={busy}><Icon name="download" />{t('downloadBackup')}</button>
              </div>
              <div className="backup-row">
                <div><h3>{t('restoreTitle')}</h3><p>{t('restoreDescription')}</p></div>
                <label className="button secondary file-button"><Icon name="upload" />{t('chooseBackup')}<input type="file" accept=".json,application/json" onChange={selectBackup} disabled={busy} /></label>
              </div>
              {importFile && <div className="restore-panel">
                <strong>{importFile.name}</strong>
                <p>{t('mergeHint', { n: importFile.book.invoices.length })}</p>
                <div className="editor-actions">
                  <button type="button" className="button primary" onClick={applyBackup} disabled={busy}>{t('restore')}</button>
                  <button type="button" className="button text" onClick={() => setImportFile(undefined)}>{t('cancelRestore')}</button>
                </div>
              </div>}
            </section>
          </main>
        )}
      </div>
    </div>
  );
}
