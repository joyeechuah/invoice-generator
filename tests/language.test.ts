import test from 'node:test';
import assert from 'node:assert/strict';
import { dictionaries, languageKey, formatMoney, formatPrintedDate, formatQuantity, printLanguageFor, translate } from '../client/src/lib/language.ts';
import { bookKey, emptyBook, makeBackup, mergeBooks, readBackup, readBook, saveInvoice } from '../client/src/lib/invoice-book.ts';

test('English and Traditional Chinese have the same non-empty messages and interpolation variables', () => {
  const keys = Object.keys(dictionaries.en).sort();
  assert.deepEqual(Object.keys(dictionaries['zh-Hant']).sort(), keys);
  for (const key of keys as (keyof typeof dictionaries.en)[]) {
    const expected = dictionaries.en[key];
    const translated = dictionaries['zh-Hant'][key];
    assert.ok(translated.trim());
    assert.deepEqual(translated.match(/\{\w+\}/g)?.sort(), expected.match(/\{\w+\}/g)?.sort(), key);
  }
  assert.equal(translate('zh-Hant')('openInvoice', { number: 'INV-001' }), '開啟發票 INV-001');
});

test('localization uses its own key and keeps Malaysian print formats', () => {
  assert.notEqual(languageKey, bookKey);
  assert.equal(formatMoney(1234.5), 'RM 1,234.50');
  assert.equal(formatPrintedDate('2026-12-11'), '11/12/2026');
});

test('old invoices load and restore as English; all saved print options preserve Chinese text', () => {
  const details = { to: '測試客戶', toAddress: '吉隆坡', date: '2026-12-11', invoiceNo: 'INV-001', notes: '謝謝惠顧' };
  const items = [{ item: '', description: '傳單印刷', quantity: '1', unitPrice: '12.50' }];
  const original = saveInvoice(emptyBook(), details, items, undefined, 'sample', details.date);
  const book = readBook({ getItem: (key) => key === bookKey ? JSON.stringify(original) : null });
  assert.equal(printLanguageFor(book.invoices[0]), 'en');
  assert.equal(printLanguageFor(readBackup(makeBackup(book)).invoices[0]), 'en');
  const explicitEnglish = { ...book, invoices: [{ ...book.invoices[0], printLanguage: 'en' as const }] };
  assert.deepEqual(mergeBooks(book, explicitEnglish), book);
  for (const language of ['en', 'zh-Hant', 'bilingual'] as const) {
    const saved = saveInvoice(emptyBook(), details, items, undefined, 'sample', details.date, language);
    const restored = readBackup(makeBackup(saved));
    assert.equal(restored.invoices[0].printLanguage, language);
    assert.deepEqual(restored.invoices[0].invoiceData, details);
    assert.deepEqual(restored.invoices[0].items, items);
  }
});

test('printed quantity groups digits without changing legacy precision or text', () => {
  assert.equal(formatQuantity('1000'), '1,000');
  assert.equal(formatQuantity('1234.56789'), '1,234.56789');
  assert.equal(formatQuantity('1e3'), '1e3');
  assert.equal(formatQuantity('.5'), '.5');
});
