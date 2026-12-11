import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculate, detailProblems, emptyBook, itemProblems, mergeBooks, nextNumber, readBackup, readBook, saveInvoice,
  type InvoiceBook, type InvoiceDetails, type InvoiceItem,
} from '../client/src/lib/invoice-book.ts';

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
