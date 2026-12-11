import { InvoiceMessage, isPrintLanguage, printLanguageFor, type PrintLanguage } from './language.ts';

export type InvoiceItem = { item: string; description: string; quantity: string; unitPrice: string };
export type CompanyProfile = { name: string; address: string; phone: string; email: string };
export type InvoiceDetails = { to: string; toAddress: string; date: string; invoiceNo: string; notes: string };
export type SavedInvoice = {
  id: string; invoiceData: InvoiceDetails; items: InvoiceItem[]; grandTotal: number;
  status: 'Draft' | 'Unpaid' | 'Paid'; savedAt: string; issuer?: CompanyProfile; legacyPricing?: true; printLanguage?: PrintLanguage;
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
    const { id, grandTotal, status, savedAt } = row;
    if (typeof id !== 'string' || !id || ids.has(id) || typeof grandTotal !== 'number' ||
        !Number.isFinite(grandTotal) || grandTotal < 0 || typeof savedAt !== 'string' ||
        !Number.isFinite(Date.parse(savedAt)) || !Array.isArray(row.items) ||
        (status !== 'Draft' && status !== 'Unpaid' && status !== 'Paid')) {
      throw new Error('Invalid or duplicate invoice record.');
    }
    ids.add(id);
    const invoiceData = strings(row.invoiceData, detailFields);
    const items = row.items.map((item) => strings(item, itemFields));
    const issuer = row.issuer === undefined ? undefined : strings(row.issuer, profileFields);
    const { legacyPricing, printLanguage } = row;
    if (printLanguage !== undefined && !isPrintLanguage(printLanguage)) throw new Error('Invalid print language.');
    if (legacyPricing !== undefined && legacyPricing !== true) throw new Error('Invalid pricing mode.');
    if (issuer && !legacyPricing) {
      validateDetails(invoiceData);
      validateItems(items);
      if (grandTotal !== calculate(items).total / 100) throw new Error('Invalid stored invoice total.');
    }
    return {
      id, invoiceData, items, grandTotal, status, savedAt,
      ...(issuer ? { issuer } : {}), ...(legacyPricing === true ? { legacyPricing } : {}), ...(isPrintLanguage(printLanguage) ? { printLanguage } : {}),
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

export function readBook(storage: Pick<Storage, 'getItem'>): InvoiceBook {
  const current = storage.getItem(bookKey);
  if (current !== null) return parseBook(JSON.parse(current));
  const oldInvoices = storage.getItem('seamay_invoices');
  const oldProfile = storage.getItem('seamay_company_profile');
  const invoices = oldInvoices === null ? [] : parseInvoices(JSON.parse(oldInvoices));
  const profile = oldProfile === null ? emptyBook().profile : strings(JSON.parse(oldProfile), profileFields);
  return { profile, invoices, lastNumber: String(highestNumber(invoices)) };
}

export function makeBackup(book: InvoiceBook) {
  return JSON.stringify({ format: 'invoice-generator', version: 1, book }, null, 2);
}

export function readBackup(text: string) {
  const backup = asObject(JSON.parse(text.replace(/^\uFEFF/, '')));
  if (backup.format !== 'invoice-generator' || backup.version !== 1) throw new Error('Unsupported invoice backup format.');
  return parseBook(backup.book);
}

const numberKey = (value: string) => value.trim().toUpperCase();

export function mergeBooks(current: InvoiceBook, incoming: InvoiceBook): InvoiceBook {
  const invoices = [...current.invoices];
  const byId = new Map(invoices.map((invoice) => [invoice.id, invoice]));
  const existingNumbers = new Set(invoices.map((invoice) => numberKey(invoice.invoiceData.invoiceNo)));
  const addedNumbers = new Map<string, SavedInvoice>();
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
    if (existingNumbers.has(number) || (added && (added.issuer || invoice.issuer))) {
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
  const invoice: SavedInvoice = {
    id: existing?.id ?? id,
    invoiceData: { ...details, to: details.to.trim(), invoiceNo: details.invoiceNo.trim() },
    items: preservePricing ? existing.items : items,
    grandTotal: preservePricing ? existing.grandTotal : calculate(items).total / 100,
    status: existing?.status ?? 'Unpaid', savedAt: existing?.savedAt ?? timestamp,
    issuer: { ...(existing?.issuer ?? book.profile) }, ...(preservePricing ? { legacyPricing: true } : {}),
    ...(savedLanguage ? { printLanguage: savedLanguage } : {}),
  };
  return {
    ...book,
    invoices: existing ? book.invoices.map((row) => row.id === existing.id ? invoice : row) : [...book.invoices, invoice],
    lastNumber: String(higherNumber(BigInt(book.lastNumber), numberSuffix(invoice.invoiceData.invoiceNo))),
  };
}
