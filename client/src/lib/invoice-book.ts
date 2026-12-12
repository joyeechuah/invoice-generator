import { InvoiceMessage, isPrintLanguage, printLanguageFor, type PrintLanguage } from './language.ts';

export type InvoiceItem = { item: string; description: string; quantity: string; unitPrice: string };
export type CompanyProfile = { name: string; address: string; phone: string; email: string };
export type InvoiceDetails = { to: string; toAddress: string; date: string; invoiceNo: string; notes: string };
export type SavedInvoice = {
  id: string; invoiceData: InvoiceDetails; items: InvoiceItem[]; grandTotal: number;
  status: 'Draft' | 'Unpaid' | 'Partial' | 'Paid'; savedAt: string; issuer?: CompanyProfile; legacyPricing?: true | 'unclamped'; printLanguage?: PrintLanguage;
};
export type InvoiceBook = { profile: CompanyProfile; invoices: SavedInvoice[]; lastNumber: string };

export const bookKey = 'seamay_invoice_book_v1';
export const blankItem = (): InvoiceItem => ({ item: '', description: '', quantity: '', unitPrice: '' });
export const emptyBook = (): InvoiceBook => ({
  profile: { name: '', address: '', phone: '', email: '' }, invoices: [], lastNumber: '0',
});
const profileFields = ['name', 'address', 'phone', 'email'] as const;
const detailFields = ['to', 'toAddress', 'date', 'invoiceNo', 'notes'] as const;
const itemFields = ['item', 'description', 'quantity', 'unitPrice'] as const;

function asObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid invoice data.');
  return value as Record<string, unknown>;
}

function strings<K extends string>(value: unknown, fields: readonly K[]): Record<K, string> {
  const source = asObject(value);
  const result = {} as Record<K, string>;
  for (const field of fields) {
    const text = source[field];
    if (typeof text !== 'string') throw new Error('Invalid invoice fields.');
    result[field] = text;
  }
  return result;
}

function numberSuffix(value: string) {
  return BigInt(value.trim().match(/[0-9]+$/)?.[0] ?? '0');
}

function higherNumber(left: bigint, right: bigint) {
  return left > right ? left : right;
}

function highestNumber(invoices: SavedInvoice[]) {
  return invoices.reduce((highest, invoice) => higherNumber(highest, numberSuffix(invoice.invoiceData.invoiceNo)), 0n);
}

export function nextNumber(book: InvoiceBook) {
  return 'INV-' + String(BigInt(book.lastNumber) + 1n).padStart(3, '0');
}

function parseInvoices(value: unknown): SavedInvoice[] {
  if (!Array.isArray(value)) throw new Error('Invalid invoice list.');
  const ids = new Set<string>();
  return value.map((input) => {
    const row = asObject(input);
    const { id, grandTotal, status, savedAt, legacyPricing, printLanguage } = row;
    if (typeof id !== 'string' || !id || ids.has(id) || typeof grandTotal !== 'number' ||
        !Number.isFinite(grandTotal) || (grandTotal < 0 && legacyPricing !== 'unclamped') || typeof savedAt !== 'string' ||
        !Number.isFinite(Date.parse(savedAt)) || !Array.isArray(row.items) ||
        (status !== 'Draft' && status !== 'Unpaid' && status !== 'Partial' && status !== 'Paid')) {
      throw new Error('Invalid or duplicate invoice record.');
    }
    ids.add(id);
    const invoiceData = strings(row.invoiceData, detailFields);
    const items = row.items.map((item) => strings(item, itemFields));
    const issuer = row.issuer === undefined ? undefined : strings(row.issuer, profileFields);
    if (printLanguage !== undefined && !isPrintLanguage(printLanguage)) throw new Error('Invalid print language.');
    if (legacyPricing !== undefined && legacyPricing !== true && legacyPricing !== 'unclamped') throw new Error('Invalid pricing mode.');
    if (issuer && !legacyPricing) {
      validateDetails(invoiceData);
      validateItems(items);
      if (grandTotal !== calculate(items).total / 100) throw new Error('Invalid stored invoice total.');
    }
    return {
      id, invoiceData, items, grandTotal, status, savedAt,
      ...(issuer ? { issuer } : {}), ...(legacyPricing === true || legacyPricing === 'unclamped' ? { legacyPricing } : {}), ...(isPrintLanguage(printLanguage) ? { printLanguage } : {}),
    };
  });
}

function parseBook(value: unknown): InvoiceBook {
  const source = asObject(value);
  const invoices = parseInvoices(source.invoices);
  const { lastNumber } = source;
  if (typeof lastNumber !== 'string' || !/^(0|[1-9][0-9]*)$/.test(lastNumber) || BigInt(lastNumber) < highestNumber(invoices)) {
    throw new Error('Invalid invoice sequence.');
  }
  return { profile: strings(source.profile, profileFields), invoices, lastNumber };
}

const originalInvoiceKey = 'sea-may-invoices';
const legacyInvoiceKey = 'seamay_invoices';
const legacyProfileKey = 'seamay_company_profile';

export function historicalLineTotal(item: InvoiceItem, pricing?: SavedInvoice['legacyPricing']) {
  if (pricing === 'unclamped') return (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
  return Math.max(0, parseFloat(item.quantity) || 0) * Math.max(0, parseFloat(item.unitPrice) || 0);
}

function legacyItems(value: unknown, numeric: boolean) {
  if (!Array.isArray(value)) throw new Error('Invalid invoice items.');
  return value.map((entry) => {
    const row = asObject(entry);
    if (numeric && (typeof row.quantity !== 'number' || !Number.isFinite(row.quantity) ||
        typeof row.unitPrice !== 'number' || !Number.isFinite(row.unitPrice))) {
      throw new Error('Invalid original item numbers.');
    }
    return strings({
      ...row,
      item: row.item === undefined ? '' : row.item,
      quantity: numeric ? String(row.quantity) : row.quantity,
      unitPrice: numeric ? String(row.unitPrice) : row.unitPrice,
    }, itemFields);
  });
}

function readLegacyInvoices(serialized: string | null, numeric: boolean): unknown[] {
  if (serialized === null) return [];
  const list: unknown = JSON.parse(serialized);
  if (!Array.isArray(list)) throw new Error('Invalid invoice list.');
  return list.map((value) => {
    const row = asObject(value);
    const items = legacyItems(row.items, numeric);
    const details = numeric ? row : asObject(row.formData === undefined ? row.invoiceData : row.formData);
    const invoiceData = { ...details, toAddress: details.toAddress === undefined ? '' : details.toAddress };
    const embeddedIssuer = numeric || details.companyAddress !== undefined;
    const phone = numeric ? details.companyPhone : details.phone;
    const email = numeric ? details.companyEmail : details.email;
    const issuer = embeddedIssuer ? {
      // These formats stored the issuer's address but not its name; issuerFor() supplies it when shown.
      name: '',
      address: details.companyAddress,
      phone: phone === undefined ? '' : phone,
      email: email === undefined ? '' : email,
    } : row.issuer;
    const unclampedTotal = items.reduce((total, item) => total + historicalLineTotal(item, 'unclamped'), 0);
    const laterTotal = items.reduce((total, item) => total + historicalLineTotal(item), 0);
    const oldPricing = numeric || details.toAddress === undefined ||
      (row.grandTotal === unclampedTotal && unclampedTotal !== laterTotal);

    if (numeric) {
      if (typeof row.id !== 'string' || !/^[0-9]+$/.test(row.id)) throw new Error('Invalid original invoice ID.');
      return {
        id: originalInvoiceKey + ':' + row.id,
        invoiceData, issuer, items,
        grandTotal: unclampedTotal,
        savedAt: new Date(Number(row.id)).toISOString(),
        status: row.paymentStatus,
        legacyPricing: 'unclamped',
      };
    }

    // Some versions had no payment status; one stored it inside the form data.
    const paymentStatus = details.paymentStatus === '' || details.paymentStatus === undefined ? 'Draft' : details.paymentStatus;
    const status = row.status === undefined && (row.formData !== undefined || embeddedIssuer) ? paymentStatus : row.status;
    return { ...row, invoiceData, issuer, items, status, ...(oldPricing ? { legacyPricing: 'unclamped' } : {}) };
  });
}

/** The issuer to show and print: the invoice's own snapshot, with the current profile name if it saved none. */
export function issuerFor(invoice: SavedInvoice | undefined, profile: CompanyProfile): CompanyProfile {
  const saved = invoice?.issuer;
  if (!saved) return profile;
  return saved.name.trim() ? saved : { ...saved, name: profile.name };
}

export function readBook(storage: Pick<Storage, 'getItem'>): InvoiceBook {
  const current = storage.getItem(bookKey);
  if (current !== null) return parseBook(JSON.parse(current));
  const invoices = parseInvoices([
    ...readLegacyInvoices(storage.getItem(originalInvoiceKey), true),
    ...readLegacyInvoices(storage.getItem(legacyInvoiceKey), false),
  ]);
  const oldProfile = storage.getItem(legacyProfileKey);
  const source = oldProfile === null ? emptyBook().profile : asObject(JSON.parse(oldProfile));
  const profile = strings({ ...source, name: source.name === undefined ? '' : source.name }, profileFields);
  return { profile, invoices, lastNumber: String(highestNumber(invoices)) };
}

export function makeBackup(book: InvoiceBook) {
  return JSON.stringify({ format: 'invoice-generator', version: 1, book }, null, 2);
}

export function readBackup(text: string) {
  const backup = asObject(JSON.parse(text.replace(/^\uFEFF/, '')));
  if (backup.format !== 'invoice-generator' || backup.version !== 1) throw new Error('Unsupported invoice backup format.');
  const book = parseBook(backup.book);
  for (const invoice of book.invoices) checkHistoricalTotal(invoice);
  return book;
}

/**
 * A backup record that is not fully current (no issuer, or older pricing) skips the exact
 * sen check, so it must still add up under one of the original app's two rules: later
 * versions counted negative numbers as 0, earlier ones did not. Half a sen allows for
 * floating-point sums. Only imports are checked: records already in the browser stay readable.
 */
function checkHistoricalTotal(invoice: SavedInvoice) {
  if (invoice.issuer && !invoice.legacyPricing) return;
  const totals = [undefined, 'unclamped' as const].map((pricing) =>
    invoice.items.reduce((sum, item) => sum + historicalLineTotal(item, pricing), 0));
  if (!totals.some((total) => Math.abs(total - invoice.grandTotal) < 0.005)) {
    throw new InvoiceMessage('backupTotal', { number: invoice.invoiceData.invoiceNo });
  }
}

const numberKey = (value: string) => value.trim().toUpperCase();

export function mergeBooks(current: InvoiceBook, incoming: InvoiceBook): InvoiceBook {
  const invoices = [...current.invoices];
  const byId = new Map(invoices.map((invoice) => [invoice.id, invoice]));
  const existingNumbers = new Set(invoices.map((invoice) => numberKey(invoice.invoiceData.invoiceNo)));
  const addedNumbers = new Map<string, SavedInvoice>();
  const isCurrent = (invoice: SavedInvoice) => invoice.issuer && !invoice.legacyPricing;
  const comparison = (invoice: SavedInvoice) => JSON.stringify({ ...invoice, printLanguage: printLanguageFor(invoice) });
  for (const invoice of incoming.invoices) {
    const existing = byId.get(invoice.id);
    if (existing) {
      if (comparison(existing) !== comparison(invoice)) {
        throw new InvoiceMessage('conflict', { number: invoice.invoiceData.invoiceNo });
      }
      continue;
    }
    const number = numberKey(invoice.invoiceData.invoiceNo);
    const added = addedNumbers.get(number);
    // Older versions could save duplicate numbers. Keep that original history together.
    if (existingNumbers.has(number) || (added && (isCurrent(added) || isCurrent(invoice)))) {
      throw new InvoiceMessage('conflict', { number: invoice.invoiceData.invoiceNo });
    }
    invoices.push(invoice);
    addedNumbers.set(number, invoice);
  }
  return {
    invoices,
    profile: Object.values(current.profile).some((value) => value.trim()) ? current.profile : incoming.profile,
    lastNumber: String(higherNumber(BigInt(current.lastNumber), BigInt(incoming.lastNumber))),
  };
}

function scaled(value: string, places: number) {
  const matches = value.trim().match(/^(?:([0-9]{1,8})(?:\.([0-9]*))?|\.([0-9]+))$/);
  if (!matches) return null;
  const fraction = matches[2] ?? matches[3] ?? '';
  if (fraction.length > places) return null;
  return Number((matches[1] ?? '0') + fraction.padEnd(places, '0'));
}

function lineAmount(item: InvoiceItem) {
  const quantity = scaled(item.quantity, 3);
  const sen = scaled(item.unitPrice, 2);
  if (quantity === null || sen === null) return null;
  const amount = (BigInt(quantity) * BigInt(sen) + 500n) / 1000n;
  return amount <= 99999999999n ? Number(amount) : null;
}

/** A unit price in sen as Save reads it, or null when Save would reject it. */
export const priceSen = (value: string) => scaled(value, 2);

export const isBlank = (item: InvoiceItem) => Object.values(item).every((value) => !value.trim());

export function calculate(items: InvoiceItem[]) {
  const lines = items.map(lineAmount);
  return { lines, total: lines.reduce<number>((sum, amount) => sum + (amount ?? 0), 0) };
}

export function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
  const date = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export type DetailField = 'to' | 'invoiceNo' | 'date';
export type ItemField = 'description' | 'quantity' | 'unitPrice';

/** Invoice fields that would stop a save, in form order. Saving uses the same checks. */
export function detailProblems(details: InvoiceDetails): DetailField[] {
  const problems: DetailField[] = [];
  if (!details.to.trim()) problems.push('to');
  if (!details.invoiceNo.trim()) problems.push('invoiceNo');
  if (!validDate(details.date)) problems.push('date');
  return problems;
}

/** Item fields that would stop a save. Blank rows are skipped by saveInvoice, so check only filled rows. */
export function itemProblems(item: InvoiceItem): ItemField[] {
  const problems: ItemField[] = [];
  if (!item.description.trim()) problems.push('description');
  const quantity = scaled(item.quantity, 3);
  const sen = scaled(item.unitPrice, 2);
  if (quantity === null || quantity === 0) problems.push('quantity');
  // An unreadable price, or a line amount above the supported maximum.
  if (sen === null || (quantity !== null && lineAmount(item) === null)) problems.push('unitPrice');
  return problems;
}

function validateDetails(details: InvoiceDetails) {
  if (detailProblems(details).length) throw new InvoiceMessage('badDetails');
}

function validateItems(items: InvoiceItem[]) {
  if (!items.length) throw new InvoiceMessage('noItems');
  items.forEach((item, index) => {
    if (itemProblems(item).length) throw new InvoiceMessage('badItem', { n: index + 1 });
  });
  if (calculate(items).total > 99999999999) throw new InvoiceMessage('largeTotal');
}

/**
 * Combine a profile edit with whatever another tab saved meanwhile.
 * base: the profile this tab loaded; mine: this tab's form; latest: what storage holds now.
 * Fields this tab did not change take the latest value. A field both tabs changed to
 * different values stops the save, so neither change is silently lost.
 */
export function mergeProfile(base: CompanyProfile, mine: CompanyProfile, latest: CompanyProfile): CompanyProfile {
  const merged = { ...latest };
  for (const field of profileFields) {
    if (mine[field] === base[field]) continue;
    if (latest[field] !== base[field] && latest[field] !== mine[field]) throw new InvoiceMessage('profileConflict');
    merged[field] = mine[field];
  }
  return merged;
}

/** Fail, rather than report success, when another tab has already removed the invoice. */
export function requireInvoice(book: InvoiceBook, id: string) {
  if (!book.invoices.some((invoice) => invoice.id === id)) throw new InvoiceMessage('missingInvoice');
}

export function saveInvoice(book: InvoiceBook, details: InvoiceDetails, rows: InvoiceItem[],
  editingId: string | undefined, id: string, timestamp: string, printLanguage?: PrintLanguage): InvoiceBook {
  const items = rows.filter((row) => !isBlank(row));
  validateDetails(details);
  const existing = book.invoices.find((invoice) => invoice.id === editingId);
  if (editingId && !existing) throw new InvoiceMessage('missingInvoice');
  const normalized = numberKey(details.invoiceNo);
  if (book.invoices.some((invoice) => invoice.id !== editingId && numberKey(invoice.invoiceData.invoiceNo) === normalized)) {
    throw new InvoiceMessage('duplicateNumber');
  }
  const preservePricing = existing && (!existing.issuer || existing.legacyPricing) &&
    JSON.stringify(existing.items.filter((item) => !isBlank(item))) === JSON.stringify(items);
  if (!preservePricing) validateItems(items);
  const savedLanguage = printLanguage ?? existing?.printLanguage;
  // Tidy what the user typed, but keep an unchanged historical value exactly as it was saved.
  const tidy = (field: 'to' | 'invoiceNo') => details[field] === existing?.invoiceData[field] ? details[field] : details[field].trim();
  const invoice: SavedInvoice = {
    id: existing?.id ?? id,
    invoiceData: { ...details, to: tidy('to'), invoiceNo: tidy('invoiceNo') },
    items: preservePricing ? existing.items : items,
    grandTotal: preservePricing ? existing.grandTotal : calculate(items).total / 100,
    status: existing?.status ?? 'Unpaid', savedAt: existing?.savedAt ?? timestamp,
    issuer: { ...(existing?.issuer ?? book.profile) }, ...(preservePricing ? { legacyPricing: existing.legacyPricing ?? true } : {}),
    ...(savedLanguage ? { printLanguage: savedLanguage } : {}),
  };
  return {
    ...book,
    invoices: existing ? book.invoices.map((row) => row.id === existing.id ? invoice : row) : [...book.invoices, invoice],
    lastNumber: String(higherNumber(BigInt(book.lastNumber), numberSuffix(invoice.invoiceData.invoiceNo))),
  };
}
