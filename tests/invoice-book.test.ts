import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculate, detailProblems, emptyBook, historicalLineTotal, issuerFor, itemProblems, makeBackup, mergeBooks, mergeProfile, nextNumber, readBackup, readBook, requireInvoice, saveInvoice,
  type InvoiceBook, type InvoiceDetails, type InvoiceItem,
} from '../client/src/lib/invoice-book.ts';
import { InvoiceMessage } from '../client/src/lib/language.ts';

const details: InvoiceDetails = {
  to: 'Sample Customer', toAddress: '', date: '2026-12-11', invoiceNo: 'INV-018', notes: '',
};
const item: InvoiceItem = { item: '1', description: 'Printing', quantity: '0.5', unitPrice: '2.01' };
const saved = () => saveInvoice(emptyBook(), details, [item], undefined, 'record-1', '2026-12-11T00:00:00Z');

test('rounds each line to sen before adding it to the total', () => {
  assert.deepEqual(calculate([item, item]), { lines: [101, 101], total: 202 });
  assert.equal(calculate([{ ...item, quantity: '3', unitPrice: '0.10' }]).total, 30);
});

test('rejects malformed, negative, or oversized numbers and incomplete lines', () => {
  for (const unitPrice of ['1e4', '0.335', '-1', '99999999999999999999']) {
    assert.throws(() => saveInvoice(emptyBook(), details, [{ ...item, unitPrice }], undefined, 'test', '2026-12-11'));
  }
  assert.throws(() => saveInvoice(emptyBook(), details, [{ ...item, description: '' }], undefined, 'test', '2026-12-11'));
  assert.throws(() => saveInvoice(emptyBook(), { ...details, date: '2026-02-29' }, [item], undefined, 'test', '2026-12-11'));
});

test('names the fields that stop a save, using the same rules as saving', () => {
  assert.deepEqual(detailProblems(details), []);
  assert.deepEqual(detailProblems({ ...details, to: ' ', invoiceNo: '', date: '2026-02-29' }), ['to', 'invoiceNo', 'date']);
  assert.deepEqual(itemProblems(item), []);
  assert.deepEqual(itemProblems({ ...item, description: '' }), ['description']);
  assert.deepEqual(itemProblems({ ...item, quantity: '0' }), ['quantity']);
  assert.deepEqual(itemProblems({ ...item, quantity: 'two', unitPrice: '1,50' }), ['quantity', 'unitPrice']);
  assert.deepEqual(itemProblems({ ...item, quantity: '99999999', unitPrice: '99999999.99' }), ['unitPrice']);
  const cases: InvoiceItem[] = ['', '0', '1', '1.5', '0.335', '1e4', '-1', '2.01', '99999999'].flatMap((quantity) =>
    ['', '0', '2.01', '0.335', '1,50', '99999999.99'].flatMap((unitPrice) =>
      ['', 'Printing'].map((description) => ({ item: '', description, quantity, unitPrice }))));
  for (const row of cases) {
    const accepted = (() => { try { saveInvoice(emptyBook(), details, [row], undefined, 'id', '2026-12-11'); return true; } catch { return false; } })();
    assert.equal(itemProblems(row).length === 0, accepted, JSON.stringify(row));
  }
});

test('allocates after the stored number and remembers the sequence after deletion', () => {
  const book = saved();
  assert.equal(nextNumber(book), 'INV-019');
  assert.equal(nextNumber({ ...book, invoices: [] }), 'INV-019');
  assert.throws(() => saveInvoice(book, { ...details, invoiceNo: ' inv-018 ' }, [item], undefined, 'another', '2026-12-11'));
});

test('editing updates the same record and preserves its payment status and issuer', () => {
  const book = saved();
  book.invoices[0].status = 'Paid';
  book.profile.name = 'New Company';
  const updated = saveInvoice(book, { ...details, notes: 'Edited' }, [item], 'record-1', 'unused', '2026-12-12');
  assert.equal(updated.invoices.length, 1);
  assert.equal(updated.invoices[0].id, 'record-1');
  assert.equal(updated.invoices[0].status, 'Paid');
  assert.equal(updated.invoices[0].issuer?.name, '');
  assert.equal(updated.invoices[0].invoiceData.notes, 'Edited');
});

test('reads the original browser keys without changing original invoice totals', () => {
  const legacy = { ...saved().invoices[0], issuer: undefined, grandTotal: 1.005 };
  const source = new Map([['seamay_invoices', JSON.stringify([legacy])]]);
  const book = readBook({ getItem: (key) => source.get(key) ?? null });
  assert.equal(book.invoices[0].grandTotal, 1.005);
  assert.equal(nextNumber(book), 'INV-019');
  source.set('seamay_invoices', 'broken JSON');
  assert.throws(() => readBook({ getItem: (key) => source.get(key) ?? null }));
});

test('backup round-trips, merges idempotently, and rejects conflicts or malformed data', () => {
  const book = saved();
  const backup = (data: unknown) => JSON.stringify({ format: 'invoice-generator', version: 1, book: data });
  assert.deepEqual(readBackup(backup(book)), book);
  assert.deepEqual(mergeBooks(emptyBook(), book), book);
  assert.deepEqual(mergeBooks(book, book), book);
  const conflicted: InvoiceBook = structuredClone(book);
  conflicted.invoices[0].status = 'Paid';
  assert.throws(() => mergeBooks(book, conflicted), /conflict/i);
  conflicted.invoices[0].id = 'another-id';
  assert.throws(() => mergeBooks(book, conflicted), /conflict/i);
  assert.throws(() => readBackup(backup({ ...book, invoices: [{ ...book.invoices[0], grandTotal: null }] })));
  assert.throws(() => readBackup(backup({ ...book, invoices: [{ ...book.invoices[0], grandTotal: 12 }] })), /total/i);
});

test('blocks duplicate imported numbers for current invoices and retains legacy history', () => {
  const book = saved();
  const first = book.invoices[0];
  const second = { ...first, id: 'other-record', invoiceData: { ...first.invoiceData, invoiceNo: ' inv-018 ' } };
  const duplicate = { ...book, invoices: [first, second] };
  assert.throws(() => mergeBooks(emptyBook(), duplicate), /conflict/i);

  const old = { ...book, invoices: duplicate.invoices.map((invoice) => ({ ...invoice, issuer: undefined })) };
  assert.equal(mergeBooks(emptyBook(), old).invoices.length, 2);
  assert.throws(() => saveInvoice(old, details, [item], first.id, 'unused', '2026-12-12'), /already in use/);
});

test('keeps legacy paid amounts on notes-only edits, then reprices changed items', () => {
  const original = { ...saved().invoices[0], issuer: undefined, grandTotal: 2.01, items: [item, item], status: 'Paid' as const };
  const book = { ...saved(), invoices: [original] };
  const edited = saveInvoice(book, { ...details, notes: 'New note' }, original.items, original.id, 'unused', '2026-12-12');
  assert.equal(edited.invoices[0].grandTotal, 2.01);
  assert.equal(edited.invoices[0].legacyPricing, true);
  assert.equal(edited.invoices[0].status, 'Paid');
  assert.deepEqual(readBackup(JSON.stringify({ format: 'invoice-generator', version: 1, book: edited })), edited);
  const repriced = saveInvoice(edited, details, [item], original.id, 'unused', '2026-12-12');
  assert.equal(repriced.invoices[0].grandTotal, 1.01);
  assert.equal(repriced.invoices[0].legacyPricing, undefined);
});

test('increments invoice numbers beyond the JavaScript safe integer range without reuse', () => {
  const high = { ...details, invoiceNo: 'INV-9007199254740991' };
  const book = saveInvoice(emptyBook(), high, [item], undefined, 'high', '2026-12-11');
  assert.equal(nextNumber(book), 'INV-9007199254740992');
  const next = saveInvoice(book, { ...high, invoiceNo: nextNumber(book) }, [item], undefined, 'higher', '2026-12-11');
  assert.equal(nextNumber(next), 'INV-9007199254740993');
});

const legacyId = '1720000000000';
const legacyDate = new Date(Number(legacyId)).toISOString();
const oldItems = [{ description: 'Flyers', quantity: '1.5', unitPrice: '2.01' }];
const oldDetails = { to: 'Sample client', date: '2026-05-01', invoiceNo: 'INV-017', notes: '' };
const oldRecord = { id: legacyId, items: oldItems, grandTotal: 3.015, savedAt: legacyDate };
const stored = (entries: Record<string, unknown>) => ({
  getItem: (key: string) => Object.hasOwn(entries, key) ? JSON.stringify(entries[key]) : null,
});

test('reads older profile, client and item fields without changing stored totals or numbers', () => {
  const book = readBook(stored({
    seamay_invoices: [{ ...oldRecord, invoiceData: oldDetails, status: 'Paid' }],
    seamay_company_profile: { address: 'Sample address', phone: '', email: '', unknown: 'ignored' },
  }));
  assert.deepEqual(book.profile, { name: '', address: 'Sample address', phone: '', email: '' });
  assert.deepEqual(book.invoices[0].invoiceData, { ...oldDetails, toAddress: '' });
  assert.equal(book.invoices[0].items[0].item, '');
  assert.equal(book.invoices[0].grandTotal, 3.015);
  assert.equal(book.invoices[0].status, 'Paid');
  assert.equal(nextNumber(book), 'INV-018');
});

test('preserves embedded issuer and partial payment and defaults only historical records without status to Draft', () => {
  const book = readBook(stored({ seamay_invoices: [
    { ...oldRecord, formData: { ...oldDetails, companyAddress: 'Printed issuer address', phone: '03-0000 0000', email: 'office@example.com', paymentStatus: 'Partial' } },
    { ...oldRecord, id: 'other', invoiceData: { ...oldDetails, companyAddress: 'Another issuer address' } },
  ] }));
  assert.equal(book.invoices[0].status, 'Partial');
  assert.equal(book.invoices[0].issuer?.address, 'Printed issuer address');
  assert.equal(book.invoices[0].issuer?.email, 'office@example.com');
  assert.equal(book.invoices[0].invoiceData.toAddress, '');
  assert.equal(book.invoices[1].status, 'Draft');
  assert.equal(book.invoices[1].issuer?.address, 'Another issuer address');
  assert.deepEqual(mergeBooks(emptyBook(), readBackup(makeBackup(book))), book);
});

test('keeps another tab\'s profile changes and stops when both tabs changed the same field', () => {
  const base = { name: 'Sample Studio', address: '1 Road', phone: '07-111', email: 'a@example.com' };
  const latest = { ...base, phone: '07-222' };
  assert.deepEqual(mergeProfile(base, { ...base, email: 'b@example.com' }, latest), { ...base, phone: '07-222', email: 'b@example.com' });
  assert.deepEqual(mergeProfile(base, { ...base, phone: '07-222' }, latest), latest);
  assert.deepEqual(mergeProfile(base, base, latest), latest);
  assert.throws(() => mergeProfile(base, { ...base, phone: '07-333' }, latest), (error) => error instanceof InvoiceMessage && error.key === 'profileConflict');
  // After a conflict the tab reloads storage, so saving again is a deliberate overwrite.
  assert.equal(mergeProfile(latest, { ...base, phone: '07-333' }, latest).phone, '07-333');
});

test('refuses to act on an invoice another tab removed', () => {
  const book = saved();
  assert.doesNotThrow(() => requireInvoice(book, book.invoices[0].id));
  assert.throws(() => requireInvoice(book, 'removed'), (error) => error instanceof InvoiceMessage && error.key === 'missingInvoice');
});

test('reads the first numeric format alongside newer records and derives only its missing total and save date', () => {
  const book = readBook(stored({
    'sea-may-invoices': [{
      ...oldDetails, id: legacyId, items: [{ id: 'line', description: 'Flyers', quantity: 1.5, unitPrice: 2.01 }],
      paymentStatus: 'Unpaid', companyAddress: 'Original address', companyPhone: '', companyEmail: '',
    }],
    seamay_invoices: [{ ...oldRecord, invoiceData: oldDetails, status: 'Paid' }],
  }));
  assert.equal(book.invoices.length, 2);
  assert.notEqual(book.invoices[0].id, book.invoices[1].id);
  assert.equal(book.invoices[0].savedAt, legacyDate);
  assert.equal(book.invoices[0].grandTotal, 1.5 * 2.01);
  assert.equal(book.invoices[0].items[0].quantity, '1.5');
  assert.equal(book.invoices[0].items[0].item, '');
  assert.equal(book.invoices[0].issuer?.address, 'Original address');
  // No business name is stored or hard-coded; the current profile name is used when it is shown.
  assert.equal(book.invoices[0].issuer?.name, '');
  const profile = { name: 'Sample Studio', address: 'Current address', phone: '07-000 0000', email: 'now@example.com' };
  assert.deepEqual(issuerFor(book.invoices[0], profile), { name: 'Sample Studio', address: 'Original address', phone: '', email: '' });
  assert.equal(issuerFor(undefined, profile), profile);
  const named = { ...book.invoices[0], issuer: { ...book.invoices[0].issuer!, name: 'Earlier Name' } };
  assert.equal(issuerFor(named, profile).name, 'Earlier Name');
  assert.equal(nextNumber(book), 'INV-018');
  assert.deepEqual(readBackup(makeBackup(book)), book);
});

test('rejects damaged old values and never falls back from a damaged current book', () => {
  const record = { ...oldRecord, invoiceData: oldDetails, status: 'Paid' };
  assert.throws(() => readBook(stored({ seamay_invoices: [{ ...record, grandTotal: null }] })));
  assert.throws(() => readBook(stored({ seamay_invoices: [{ ...record, status: 'Invalid' }] })));
  assert.throws(() => readBook(stored({ seamay_invoices: [{ ...record, items: [{ ...oldItems[0], unitPrice: null }] }] })));
  assert.throws(() => readBook(stored({ seamay_company_profile: {} })));
  assert.throws(() => readBook(stored({ seamay_invoices: [record], seamay_invoice_book_v1: {} })));
  assert.throws(() => readBook(stored({ 'sea-may-invoices': {}, seamay_invoices: [record] })));
});

test('keeps signed historical amounts and historical Number-based line arithmetic', () => {
  const book = readBook(stored({ seamay_invoices: [{
    ...oldRecord, invoiceData: { ...oldDetails, toAddress: '' }, status: 'Unpaid',
    items: [{ item: '', description: 'Credit adjustment', quantity: '-2', unitPrice: '1.25' }],
    grandTotal: -2.5,
  }] }));
  const original = book.invoices[0];
  assert.equal(original.legacyPricing, 'unclamped');
  assert.equal(historicalLineTotal(original.items[0], original.legacyPricing), -2.5);
  const updated = saveInvoice(book, { ...original.invoiceData, notes: 'Original amount retained' }, original.items, original.id, 'unused', legacyDate);
  assert.equal(updated.invoices[0].grandTotal, -2.5);
  assert.deepEqual(readBackup(makeBackup(updated)), updated);
});

test('restores genuine historical totals but rejects backup records whose total does not match their items', () => {
  const backup = (book: unknown) => JSON.stringify({ format: 'invoice-generator', version: 1, book });
  const current = saved();
  const record = current.invoices[0];
  // Declaring older pricing, or dropping the issuer, no longer skips the total check.
  for (const disguise of [{ legacyPricing: true }, { legacyPricing: 'unclamped' }, { issuer: undefined }]) {
    const forged = { ...record, ...disguise, grandTotal: 12 };
    assert.throws(() => readBackup(backup({ ...current, invoices: [forged] })),
      (error) => error instanceof InvoiceMessage && error.key === 'backupTotal' && error.values?.number === 'INV-018');
  }
  // Both arithmetic rules the original app used are accepted, including floating-point sums.
  const clamped = readBook(stored({ seamay_invoices: [{ ...oldRecord, invoiceData: { ...oldDetails, toAddress: '' }, status: 'Unpaid' }] }));
  assert.deepEqual(readBackup(makeBackup(clamped)), clamped);
  const signed = readBook(stored({ seamay_invoices: [{
    ...oldRecord, invoiceData: { ...oldDetails, toAddress: '' }, status: 'Unpaid', grandTotal: -2.5,
    items: [{ item: '', description: 'Credit adjustment', quantity: '-2', unitPrice: '1.25' }],
  }] }));
  assert.deepEqual(readBackup(makeBackup(signed)), signed);
  const numeric = readBook(stored({ 'sea-may-invoices': [{
    ...oldDetails, id: legacyId, items: [{ id: 'a', description: 'Flyers', quantity: 0.1, unitPrice: 0.2 }, { id: 'b', description: 'Cards', quantity: 3, unitPrice: 0.7 }],
    paymentStatus: 'Unpaid', companyAddress: 'Original address',
  }] }));
  assert.deepEqual(readBackup(makeBackup(numeric)), numeric);
  // Records already in this browser are never locked out by the import check.
  const local = readBook(stored({ seamay_invoices: [{ ...oldRecord, invoiceData: { ...oldDetails, toAddress: '' }, status: 'Unpaid', grandTotal: 99 }] }));
  assert.equal(local.invoices[0].grandTotal, 99);
});

test('keeps an unchanged historical invoice number verbatim when saving other fields', () => {
  const originalNumber = '  inv-017  ';
  const book = readBook(stored({ seamay_invoices: [{
    ...oldRecord,
    formData: { ...oldDetails, invoiceNo: originalNumber, companyAddress: 'Original issuer address', paymentStatus: 'Paid' },
  }] }));
  const original = book.invoices[0];
  const details = { ...original.invoiceData, notes: '已確認' };
  const edited = saveInvoice(book, details, original.items, original.id, 'unused', legacyDate);
  const reloaded = readBook(stored({ seamay_invoice_book_v1: edited }));
  assert.deepEqual(reloaded.invoices[0], { ...original, invoiceData: details });
  assert.deepEqual(readBackup(makeBackup(reloaded)), reloaded);
  assert.equal(nextNumber(reloaded), 'INV-018');

  const renumbered = saveInvoice(edited, { ...details, invoiceNo: '  INV-021  ' }, original.items, original.id, 'unused', legacyDate);
  assert.equal(renumbered.invoices[0].invoiceData.invoiceNo, 'INV-021');
  assert.equal(nextNumber(renumbered), 'INV-022');
});

test('keeps an unchanged historical client name verbatim and tidies one the user edits', () => {
  const originalName = '  Sample Client  ';
  const book = readBook(stored({ seamay_invoices: [{ ...oldRecord, invoiceData: { ...oldDetails, to: originalName, toAddress: '' }, status: 'Unpaid' }] }));
  const original = book.invoices[0];
  const details = { ...original.invoiceData, notes: 'Checked' };
  const edited = saveInvoice(book, details, original.items, original.id, 'unused', legacyDate);
  // Only the notes changed, so the saved client details differ only in the notes.
  assert.deepEqual(edited.invoices[0].invoiceData, details);
  assert.equal(edited.invoices[0].invoiceData.to, originalName);
  const renamed = saveInvoice(edited, { ...details, to: '  Renamed Client  ' }, original.items, original.id, 'unused', legacyDate);
  assert.equal(renamed.invoices[0].invoiceData.to, 'Renamed Client');
  // New invoices are still tidied.
  const fresh = saveInvoice(emptyBook(), { ...details, to: '  New Client  ', invoiceNo: ' INV-030 ' }, [item], undefined, 'new-id', legacyDate);
  assert.equal(fresh.invoices[0].invoiceData.to, 'New Client');
  assert.equal(fresh.invoices[0].invoiceData.invoiceNo, 'INV-030');
});
