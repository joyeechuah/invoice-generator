import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { extractText } from 'unpdf';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const artifacts = join(root, 'test-results', process.env.INVOICE_TEST_BROWSER ?? 'chromium');
await mkdir(artifacts, { recursive: true });
const quality = (name) => join(artifacts, name);
const prefix = '/invoice-generator/';
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml',
  '.png':'image/png', '.ico':'image/x-icon', '.webmanifest':'application/manifest+json' };
const host = createServer(async (request, response) => {
  try {
    assert.ok(request.url.startsWith(prefix));
    const file = request.url.slice(prefix.length) || 'index.html';
    assert.ok(!file.includes('..'));
    const content = await readFile(join(root, 'dist/public', file));
    response.writeHead(200, { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream' });
    response.end(content);
  } catch {
    response.writeHead(404).end();
  }
});

await new Promise((resolve) => host.listen(0, '127.0.0.1', resolve));
const url = 'http://127.0.0.1:' + host.address().port + prefix;
let browser;
const failures = [];
const key = 'seamay_invoice_book_v1';

async function screen(width, height) {
  const context = await browser.newContext({ viewport: { width, height }, acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  page.on('pageerror', (error) => failures.push(error.message));
  page.on('response', (response) => { if (response.status() >= 400) failures.push(response.url()); });
  return page;
}

async function heading(page, name) {
  await page.getByRole('heading', { name, exact: true }).waitFor();
}
async function notice(page, message) {
  await page.getByRole('status').filter({ hasText: message }).waitFor();
}
async function item(page, index, description, quantity, price) {
  const row = page.getByRole('group', { name: 'Item ' + index, exact: true });
  await row.getByLabel('Description').fill(description);
  await row.getByLabel('Quantity').fill(quantity);
  await row.getByLabel('Unit price (RM)').fill(price);
}
async function go(page, name) {
  await page.getByRole('navigation').getByRole('button', { name, exact: true }).click();
}
async function archive(page, count) {
  await go(page, 'Invoice history');
  assert.equal(await page.locator('.archive-list li').count(), count);
}
async function acceptNextDialog(page) {
  page.once('dialog', (dialog) => dialog.accept());
}
async function readLocal(page) {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
}
async function focused(locator) {
  return locator.evaluate((element) => element === document.activeElement);
}
async function fits(page) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
}

try {
  const channel = process.env.INVOICE_TEST_BROWSER;
  browser = await chromium.launch({ channel, headless: true });
  const desktop = await screen(1366, 900);
  await desktop.goto(url);
  await heading(desktop, 'Create invoice');
  assert.equal(await desktop.getByLabel('Invoice number').inputValue(), 'INV-001');
  await desktop.getByLabel('Customer or company').fill('Test without business profile');
  await item(desktop, 1, 'Printing', '1', '2.00');
  // Regression: the message region must already be on the page, empty, so a new message is announced.
  assert.equal(await desktop.getByRole('status').count(), 1);
  assert.equal((await desktop.getByRole('status').innerText()).trim(), '');
  await desktop.getByRole('button', { name: 'Save invoice', exact: true }).click();
  await notice(desktop, 'Save your business profile');
  assert.equal(await desktop.getByRole('button', { name: 'Print / Save PDF' }).count(), 0);
  await go(desktop, 'Settings');
  await heading(desktop, 'Settings');
  await desktop.getByLabel('Business name').fill('Example Print Studio');
  await desktop.getByLabel('Business address').fill('12 Sample Lane\nSample Town');
  await desktop.getByLabel('Phone').fill('03-0000 0000');
  await desktop.getByLabel('Email', { exact: true }).fill('studio@example.com');
  await desktop.getByRole('button', { name: 'Save business profile' }).click();
  await notice(desktop, 'Business profile saved.');
  await go(desktop, 'Create invoice');
  await desktop.getByLabel('Customer or company').fill('');
  await desktop.getByRole('button', { name: 'Save invoice', exact: true }).click();
  await notice(desktop, 'Enter a customer name');
  const customer = desktop.getByLabel('Customer or company');
  assert.equal(await customer.getAttribute('aria-invalid'), 'true');
  assert.equal(await focused(customer), true);
  assert.equal(await desktop.locator('#field-to-error').innerText(), 'Enter the customer or company name.');
  await desktop.getByLabel('Customer or company').fill('Example Customer');
  await desktop.getByLabel('Billing address').fill('16 Sample Street');
  await desktop.getByLabel('Issue date').fill('2026-12-11');
  await item(desktop, 1, 'Sticker printing', '0.5', '0.335');
  await desktop.getByRole('button', { name: 'Save invoice', exact: true }).click();
  await notice(desktop, 'Check item 1.');
  const price = desktop.getByRole('group', { name: 'Item 1', exact: true }).getByLabel('Unit price (RM)');
  assert.equal(await price.getAttribute('aria-invalid'), 'true');
  assert.equal(await focused(price), true);
  assert.match(await desktop.locator('#item-0-unitPrice-error').innerText(), /up to 2 decimal places/);
  assert.equal(await desktop.getByLabel('Customer or company').getAttribute('aria-invalid'), null);
  // Regression: an unreadable row must not leave a partial running total that looks final.
  assert.equal(await desktop.locator('.editor-total strong').innerText(), '—');
  // Regression: the preview must not round a price that Save rejects (0.335 showed as RM 0.34).
  assert.equal(await desktop.locator('.paper-table tbody tr').first().locator('td').nth(2).innerText(), '—');
  // Regression: the same error twice is a new message, so screen readers announce it again.
  await desktop.getByRole('status').locator('.notice').evaluate((element) => { element.dataset.seen = 'yes'; });
  await desktop.getByRole('button', { name: 'Save invoice', exact: true }).click();
  // Wait for the new element: the old one, with the same text, can still be on screen for a moment.
  await desktop.getByRole('status').locator('.notice:not([data-seen])').filter({ hasText: 'Check item 1.' }).waitFor({ timeout: 5000 });
  assert.equal(await desktop.getByRole('status').locator('.notice[data-seen]').count(), 0);
  await item(desktop, 1, 'Sticker printing', '0.5', '2.01');
  assert.equal(await price.getAttribute('aria-invalid'), null);
  assert.equal(await desktop.locator('#item-0-unitPrice-error').count(), 0);
  await desktop.getByRole('button', { name: 'Add line item' }).click();
  assert.equal(await focused(desktop.locator('#item-1-description')), true);
  await item(desktop, 2, 'Design fee', '0.5', '2.01');
  await desktop.getByRole('button', { name: 'Add line item' }).click();
  assert.equal(await focused(desktop.locator('#item-2-description')), true);
  await desktop.getByRole('button', { name: 'Remove item 3' }).click();
  assert.equal(await desktop.getByRole('group', { name: /^Item \d$/ }).count(), 2);
  assert.equal(await focused(desktop.locator('#item-1-description')), true);
  await desktop.getByLabel('Payment terms and notes (optional)').fill('Thank you for your order.');
  assert.match(await desktop.locator('.paper-total').innerText(), /2\.02/);
  assert.match(await desktop.locator('.editor-total strong').innerText(), /2\.02/);
  await fits(desktop);
  await desktop.screenshot({ path: quality('invoice-desktop.png'), fullPage: true });

  await desktop.getByRole('button', { name: 'Save invoice', exact: true }).click();
  await heading(desktop, 'INV-001');
  await archive(desktop, 1);
  const original = (await readLocal(desktop)).invoices[0];
  await desktop.getByRole('button', { name: 'Mark as paid' }).click();
  await notice(desktop, 'marked as paid');
  // Regression: a mis-tapped Mark as paid can be reversed.
  await desktop.getByRole('button', { name: 'Mark as unpaid' }).click();
  await notice(desktop, 'INV-001 marked as unpaid.');
  assert.equal((await readLocal(desktop)).invoices[0].status, 'Unpaid');
  assert.equal(await desktop.getByRole('button', { name: 'Mark as unpaid' }).count(), 0);
  await desktop.getByRole('button', { name: 'Mark as paid' }).click();
  await notice(desktop, 'INV-001 marked as paid.');
  await go(desktop, 'Create invoice');
  await desktop.getByRole('button', { name: 'Edit invoice' }).click();
  await heading(desktop, 'Edit invoice');
  await desktop.getByLabel('Payment terms and notes (optional)').fill('Edited payment note.');
  await desktop.getByRole('button', { name: 'Save changes' }).click();
  await notice(desktop, 'Invoice changes saved.');
  assert.equal((await readLocal(desktop)).invoices[0].id, original.id);
  // Regression: the Edit button must not turn into the Save button mid-click and submit the unchanged form.
  assert.equal((await readLocal(desktop)).invoices[0].invoiceData.notes, 'Edited payment note.');
  assert.equal((await readLocal(desktop)).invoices[0].status, 'Paid');
  await archive(desktop, 1);
  // Regression: printing from Invoice history must still print the open invoice, not a blank page.
  await desktop.emulateMedia({ media: 'print' });
  assert.equal(await desktop.locator('.invoice-paper').count(), 1);
  assert.match(await desktop.locator('.invoice-paper').innerText(), /Edited payment note/);
  await desktop.emulateMedia({ media: 'screen' });
  assert.equal(await desktop.locator('.invoice-paper').isVisible(), false);
  await go(desktop, 'Create invoice');

  await desktop.evaluate(() => { window.print = () => { document.documentElement.dataset.printed = 'true'; }; });
  await desktop.getByRole('button', { name: 'Print / Save PDF' }).click();
  assert.equal(await desktop.locator('html').getAttribute('data-printed'), 'true');
  await desktop.emulateMedia({ media: 'print' });
  assert.equal(await desktop.locator('.archive').isVisible(), false);
  await desktop.pdf({ path: quality('invoice-qa.pdf'), preferCSSPageSize: true, printBackground: true });
  await desktop.emulateMedia({ media: 'screen' });

  await desktop.getByRole('button', { name: 'Duplicate' }).click();
  assert.equal(await desktop.getByLabel('Invoice number').inputValue(), 'INV-002');
  await desktop.getByLabel('Invoice number').fill(' inv-001 ');
  await desktop.getByRole('button', { name: 'Save invoice', exact: true }).click();
  await notice(desktop, 'already in use');
  assert.equal(await desktop.getByLabel('Invoice number').getAttribute('aria-invalid'), 'true');
  assert.match(await desktop.locator('#field-invoiceNo-error').innerText(), /already in use/);
  await desktop.getByLabel('Invoice number').fill('INV-002');
  await desktop.getByRole('button', { name: 'Save invoice', exact: true }).click();
  await heading(desktop, 'INV-002');
  await go(desktop, 'Invoice history');
  const second = desktop.locator('.archive-list li').filter({ hasText: 'INV-002' });
  await acceptNextDialog(desktop);
  await second.getByRole('button', { name: 'Delete' }).click();
  await notice(desktop, 'Invoice deleted.');
  await archive(desktop, 1);
  await desktop.reload();
  assert.equal(await desktop.getByLabel('Invoice number').inputValue(), 'INV-003');
  await go(desktop, 'Invoice history');
  await desktop.getByRole('searchbox').fill('unmatched');
  assert.equal(await desktop.getByText('No invoices match your search.').isVisible(), true);
  await desktop.getByRole('searchbox').fill('example customer');
  await archive(desktop, 1);
  // Backup reminder: invoices exist and this browser has never downloaded a backup.
  const reminder = desktop.locator('.backup-reminder');
  assert.match(await reminder.innerText(), /haven't downloaded a backup yet/);

  await go(desktop, 'Settings');
  assert.equal(await desktop.locator('.backup-last').innerText(), 'No backup downloaded from this browser yet.');
  const download = desktop.waitForEvent('download');
  await desktop.getByRole('button', { name: 'Download backup' }).click();
  const file = await download;
  assert.match(file.suggestedFilename(), /^invoice-backup-.+\.json$/);
  await file.saveAs(quality('fixture-backup.json'));
  const backup = JSON.parse(await readFile(quality('fixture-backup.json'), 'utf8'));
  assert.equal(backup.book.invoices.length, 1);
  assert.equal(await desktop.locator('.backup-last').innerText(), 'Last backup from this browser: today.');
  const backedUpAt = Date.parse(await desktop.evaluate(() => localStorage.getItem('seamay_last_backup_v1')));
  assert.ok(Math.abs(Date.now() - backedUpAt) < 120_000);
  await archive(desktop, 1);
  assert.equal(await reminder.count(), 0);
  // Three weeks later the reminder returns, and its own button downloads a backup.
  await desktop.evaluate((time) => localStorage.setItem('seamay_last_backup_v1', new Date(time).toISOString()), Date.now() - 21 * 86_400_000);
  await desktop.reload();
  await archive(desktop, 1);
  assert.equal(await reminder.innerText().then((text) => text.includes('Your last backup was 3 weeks ago.')), true);
  const reminderDownload = desktop.waitForEvent('download');
  await reminder.getByRole('button', { name: 'Download backup' }).click();
  assert.match((await reminderDownload).suggestedFilename(), /^invoice-backup-.+\.json$/);
  await reminder.waitFor({ state: 'detached' });
  await go(desktop, 'Settings');

  const mobile = await screen(390, 844);
  await mobile.goto(url);
  await archive(mobile, 0);
  await fits(mobile);
  await go(mobile, 'Settings');
  const input = mobile.getByLabel('Choose backup file');
  await input.setInputFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await notice(mobile, 'could not be read as an Invoice Generator backup');
  await input.setInputFiles(quality('fixture-backup.json'));
  await mobile.getByRole('button', { name: 'Restore backup', exact: true }).click();
  await notice(mobile, 'Backup restored.');
  await archive(mobile, 1);
  assert.equal((await readLocal(mobile)).profile.name, 'Example Print Studio');
  await go(mobile, 'Create invoice');
  assert.equal(await mobile.getByLabel('Invoice number').inputValue(), 'INV-003');
  await go(mobile, 'Settings');
  await input.setInputFiles(quality('fixture-backup.json'));
  await mobile.getByRole('button', { name: 'Restore backup', exact: true }).click();
  await notice(mobile, 'Backup restored.');
  await archive(mobile, 1);
  await go(mobile, 'Settings');

  const conflict = structuredClone(backup);
  conflict.book.invoices[0].status = 'Draft';
  await input.setInputFiles({ name: 'conflict.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(conflict)) });
  await mobile.getByRole('button', { name: 'Restore backup', exact: true }).click();
  await notice(mobile, 'Backup conflict');
  assert.equal((await readLocal(mobile)).invoices[0].status, 'Paid');
  await mobile.getByRole('button', { name: 'Cancel restore' }).click();
  await go(mobile, 'Invoice history');
  await mobile.getByRole('button', { name: 'Open INV-001' }).click();
  await heading(mobile, 'INV-001');
  const panes = mobile.getByRole('group', { name: 'Show the form or the preview' });
  assert.equal(await panes.getByRole('button', { name: 'Details' }).getAttribute('aria-pressed'), 'true');
  assert.equal(await mobile.getByRole('article', { name: 'Invoice preview' }).count(), 0);
  await panes.getByRole('button', { name: 'Preview' }).click();
  assert.equal(await mobile.locator('#editor-heading').isVisible(), false);
  assert.match(await mobile.getByRole('article', { name: 'Invoice preview' }).innerText(), /Edited payment note/);
  await fits(mobile);
  await mobile.screenshot({ path: quality('invoice-mobile.png'), fullPage: true });

  const legacy = await screen(320, 760);
  await legacy.addInitScript(() => {
    const invoice = {
      id: 'legacy', invoiceData: { to:'Legacy Client', date:'2026-06-01', invoiceNo:'INV-018', notes:'' },
      items: [{ description:'Printing', quantity:'1', unitPrice:'4.50' }],
      grandTotal: 4.50, status:'Unpaid', savedAt:'2026-06-01T00:00:00.000Z',
    };
    localStorage.setItem('seamay_invoices', JSON.stringify([invoice, {
      ...invoice, id: 'old-form', status: undefined,
      invoiceData: undefined,
      formData: {
        ...invoice.invoiceData, invoiceNo: 'INV-015', companyAddress: 'Original form address', paymentStatus: 'Partial',
      },
    }]));
    localStorage.setItem('seamay_company_profile', JSON.stringify({ address:'Old studio address', phone:'', email:'' }));
    localStorage.setItem('sea-may-invoices', JSON.stringify([{
      id: '1720000000000', invoiceNo: 'INV-016', to: 'Oldest Client', date: '2026-05-01', notes: '',
      items: [{ id: 'original-row', description: 'Printing', quantity: 2, unitPrice: 2 }],
      companyAddress: 'Historic printed address', companyPhone: '', companyEmail: '', paymentStatus: 'Unpaid',
    }]));
  });
  await legacy.goto(url);
  assert.equal(await legacy.getByLabel('Invoice number').inputValue(), 'INV-019');
  await archive(legacy, 3);
  assert.ok(await legacy.locator('.archive-list li').filter({ hasText: 'INV-015' }).getByText('Partially paid').isVisible());
  await fits(legacy);
  await legacy.getByRole('button', { name: 'Open INV-018' }).click();
  await heading(legacy, 'INV-018');
  assert.match(await legacy.locator('.paper-total').innerText(), /4\.50/);
  assert.equal(await readLocal(legacy), null);
  await go(legacy, 'Invoice history');
  await legacy.getByRole('button', { name: 'Open INV-016' }).click();
  await heading(legacy, 'INV-016');
  assert.match(await legacy.locator('.paper-address').innerText(), /Historic printed address/);
  // The old profile had no name, so the placeholder shows until one is saved in Settings.
  assert.equal(await legacy.locator('.paper-heading h2').innerText(), 'Your business');
  assert.match(await legacy.locator('.paper-total').innerText(), /4\.00/);
  await go(legacy, 'Settings');
  const legacyBackup = legacy.waitForEvent('download');
  await legacy.getByRole('button', { name: 'Download backup' }).click();
  const legacyFile = await legacyBackup;
  await legacyFile.saveAs(quality('historic-fixture.json'));

  const clean = await screen(390, 780);
  await clean.goto(url);
  await go(clean, 'Settings');
  // A record that claims older pricing to carry a total its items do not add up to is refused.
  const forgedBook = JSON.parse(await readFile(quality('historic-fixture.json'), 'utf8'));
  forgedBook.book.invoices[0] = { ...forgedBook.book.invoices[0], legacyPricing: true, grandTotal: 999 };
  await clean.getByLabel('Choose backup file').setInputFiles({ name: 'forged.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(forgedBook)) });
  await notice(clean, 'does not match its items');
  assert.equal(await clean.getByRole('button', { name: 'Restore backup', exact: true }).count(), 0);
  assert.equal(await readLocal(clean), null);
  await clean.getByLabel('Choose backup file').setInputFiles(quality('historic-fixture.json'));
  await clean.getByRole('button', { name: 'Restore backup', exact: true }).click();
  await notice(clean, 'Backup restored.');
  await archive(clean, 3);
  await go(clean, 'Create invoice');
  assert.equal(await clean.getByLabel('Invoice number').inputValue(), 'INV-019');

  const damaged = await screen(390, 780);
  await damaged.addInitScript(() => {
    localStorage.setItem('seamay_invoice_book_v1', '{damaged');
    localStorage.setItem('seamay_invoices', '[]');
  });
  await damaged.goto(url);
  await notice(damaged, 'Saved records could not be read.');
  await damaged.getByRole('button', { name: 'New invoice', exact: true }).click();
  await damaged.getByRole('status').waitFor({ state: 'hidden' });
  await go(damaged, 'Settings');
  await damaged.getByLabel('Business name').fill('Sample Studio');
  await damaged.getByRole('button', { name: 'Save business profile' }).click();
  await notice(damaged, 'Saved records could not be read.');
  assert.equal(await damaged.evaluate((storageKey) => localStorage.getItem(storageKey), key), '{damaged');

  const concurrent = await desktop.context().newPage();
  await concurrent.goto(url);
  await go(desktop, 'Invoice history');
  await desktop.getByRole('button', { name: 'Open INV-001' }).click();
  await desktop.getByRole('button', { name: 'Edit invoice' }).click();
  await desktop.getByLabel('Payment terms and notes (optional)').fill('Stale change');
  await go(concurrent, 'Invoice history');
  await concurrent.getByRole('button', { name: 'Open INV-001' }).click();
  await concurrent.getByRole('button', { name: 'Edit invoice' }).click();
  await item(concurrent, 1, 'Sticker printing', '1', '4.00');
  await concurrent.getByRole('button', { name: 'Save changes' }).click();
  await notice(concurrent, 'Invoice changes saved.');
  await go(desktop, 'Settings');

  await desktop.getByLabel('Phone').fill('03-2222 0000');
  await desktop.getByLabel('Business name').fill('Updated Print Studio');
  await desktop.getByRole('button', { name: 'Save business profile' }).click();
  await notice(desktop, 'Business profile saved.');
  await go(desktop, 'Create invoice');
  await desktop.getByRole('button', { name: 'Save changes' }).click();
  await notice(desktop, 'changed in another tab');
  assert.equal((await readLocal(desktop)).invoices[0].grandTotal, 5.01);
  await acceptNextDialog(desktop);
  await go(desktop, 'Invoice history');
  await desktop.getByRole('button', { name: 'Open INV-001' }).click();
  await heading(desktop, 'INV-001');
  assert.match(await desktop.locator('.paper-total').innerText(), /5\.01/);
  assert.equal((await readLocal(desktop)).invoices[0].issuer.phone, '03-0000 0000');
  assert.equal(await desktop.locator('.paper-signature-issuer').innerText(), 'Example Print Studio');

  // Two tabs on one browser profile: a stale tab must not erase or misreport the other tab's work.
  const tabA = await screen(1280, 800);
  await tabA.goto(url);
  await tabA.evaluate((storageKey) => {
    const profile = { name: 'Sample Studio', address: '1 Sample Road', phone: '07-111 1111', email: 'old@example.com' };
    const invoice = (id, number, to) => ({
      id, invoiceData: { to, toAddress: '', date: '2026-12-01', invoiceNo: number, notes: '' },
      items: [{ item: '', description: 'Flyers', quantity: '1', unitPrice: '10.00' }],
      grandTotal: 10, status: 'Unpaid', savedAt: '2026-12-01T00:00:00.000Z', issuer: profile,
    });
    localStorage.setItem(storageKey, JSON.stringify({
      profile, lastNumber: '2', invoices: [invoice('tab-1', 'INV-001', 'Client One'), invoice('tab-2', 'INV-002', 'Client Two')],
    }));
  }, key);
  await tabA.reload();
  const tabB = await tabA.context().newPage();
  tabB.setDefaultTimeout(6000);
  tabB.on('pageerror', (error) => failures.push(error.message));
  await tabB.goto(url);
  const stored = async () => (await readLocal(tabA)).profile;

  // Different fields: both changes are kept.
  await go(tabA, 'Settings');
  await tabA.getByLabel('Phone').fill('07-222 2222');
  await tabA.getByRole('button', { name: 'Save business profile' }).click();
  await notice(tabA, 'Business profile saved.');
  await go(tabB, 'Settings');
  await tabB.getByLabel('Email').fill('new@example.com');
  await tabB.getByRole('button', { name: 'Save business profile' }).click();
  await notice(tabB, 'Business profile saved.');
  assert.deepEqual(await stored(), { name: 'Sample Studio', address: '1 Sample Road', phone: '07-222 2222', email: 'new@example.com' });
  assert.equal(await tabB.getByLabel('Phone').inputValue(), '07-222 2222');

  // Same field changed differently: nothing is overwritten until the user saves again.
  await tabA.getByLabel('Phone').fill('07-333 3333');
  await tabA.getByRole('button', { name: 'Save business profile' }).click();
  // Tab A still shows the message from its first save, so wait for the stored value instead.
  await tabA.waitForFunction((storageKey) => JSON.parse(localStorage.getItem(storageKey)).profile.phone === '07-333 3333', key);
  await tabB.getByLabel('Phone').fill('07-444 4444');
  await tabB.getByRole('button', { name: 'Save business profile' }).click();
  await notice(tabB, 'changed in another tab');
  assert.equal((await stored()).phone, '07-333 3333');
  assert.equal(await tabB.getByLabel('Phone').inputValue(), '07-444 4444');
  await tabB.getByRole('button', { name: 'Save business profile' }).click();
  await notice(tabB, 'Business profile saved.');
  assert.equal((await stored()).phone, '07-444 4444');
  assert.equal((await stored()).email, 'new@example.com');

  // Delete, then a stale "Mark as paid" and "Delete" in the other tab report the real result.
  await go(tabA, 'Invoice history');
  await go(tabB, 'Invoice history');
  await acceptNextDialog(tabB);
  await tabB.locator('.archive-list li').filter({ hasText: 'INV-002' }).getByRole('button', { name: 'Delete' }).click();
  await notice(tabB, 'Invoice deleted.');
  await tabA.locator('.archive-list li').filter({ hasText: 'INV-002' }).getByRole('button', { name: 'Mark as paid' }).click();
  await notice(tabA, 'no longer in your records');
  assert.equal(await tabA.getByRole('status').filter({ hasText: 'marked as paid' }).count(), 0);
  assert.equal(await tabA.locator('.archive-list li').count(), 1);
  assert.deepEqual((await readLocal(tabA)).invoices.map((invoice) => invoice.invoiceData.invoiceNo), ['INV-001']);
  await acceptNextDialog(tabB);
  await tabB.locator('.archive-list li').filter({ hasText: 'INV-001' }).getByRole('button', { name: 'Delete' }).click();
  await notice(tabB, 'Invoice deleted.');
  await acceptNextDialog(tabA);
  await tabA.locator('.archive-list li').filter({ hasText: 'INV-001' }).getByRole('button', { name: 'Delete' }).click();
  // The same message is still showing from the step above, so wait for the list to empty first.
  await tabA.locator('.archive-list').waitFor({ state: 'detached' });
  await notice(tabA, 'no longer in your records');
  assert.equal(await tabA.getByRole('status').filter({ hasText: 'Invoice deleted.' }).count(), 0);
  await tabA.context().close();

  const long = await screen(1024, 768);
  const longRecord = structuredClone(backup.book);
  longRecord.invoices[0].items = Array.from({ length: 45 }, (_, index) =>
    ({ item: '', quantity: '1', description: 'Line item ' + (index + 1), unitPrice: '1.00' }));
  longRecord.invoices[0].grandTotal = 45;
  await long.goto(url);
  await long.evaluate(({ key, book }) => localStorage.setItem(key, JSON.stringify(book)), { key, book: longRecord });
  await long.reload();
  await go(long, 'Invoice history');
  await long.getByRole('button', { name: 'Open INV-001' }).click();
  await heading(long, 'INV-001');
  await long.pdf({ path: quality('invoice-qa-long.pdf'), preferCSSPageSize: true, printBackground: true });


  const boundaryBook = structuredClone(longRecord);
  const boundaryInvoice = boundaryBook.invoices[0];
  boundaryInvoice.items = Array.from({ length: 16 }, (_, index) => ({
    item: '', quantity: '1000', unitPrice: '0.18',
    description: index % 2 ? 'Double-sided full-colour flyers, folded and packed for local delivery' : 'Flyer printing',
  }));
  boundaryInvoice.grandTotal = 2880;
  boundaryInvoice.invoiceData.notes = 'Payment within 30 days.\nQuote the invoice number when paying.';
  await long.evaluate(({ key, book }) => localStorage.setItem(key, JSON.stringify(book)), { key, book: boundaryBook });
  await long.reload();
  await go(long, 'Invoice history');
  await long.getByRole('button', { name: 'Open INV-001' }).click();
  await heading(long, 'INV-001');
  const boundaryPDF = await long.pdf({
    path: quality('invoice-closing-boundary.pdf'), preferCSSPageSize: true, printBackground: true,
  });
  const { text: boundaryPages } = await extractText(new Uint8Array(boundaryPDF), { mergePages: false });
  // The printed date reads DD/MM/YYYY; the stored YYYY-MM-DD never reaches the page.
  const issued = boundaryInvoice.invoiceData.date;
  assert.match(issued, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(boundaryPages[0].includes(issued.split('-').reverse().join('/')), 'printed date missing from page 1');
  assert.ok(!boundaryPages.join('\n').includes(issued), 'stored date format printed');
  const signaturePage = boundaryPages.findIndex((text) => text.includes('Authorised Signature'));
  assert.notEqual(signaturePage, -1);
  assert.equal(signaturePage, boundaryPages.length - 1);
  for (const expected of ['RM 2,880.00', 'Payment within 30 days.', 'Quote the invoice number when paying.']) {
    assert.ok(boundaryPages[signaturePage].includes(expected), expected + ' missing from the signature page');
  }

  for (const count of [85, 96]) {
    const notes = Array.from({ length: count }, (_, index) => 'Payment instruction line ' + (index + 1));
    const closingNote = 'Quote the invoice number when paying.';
    boundaryInvoice.invoiceData.notes = notes.concat(closingNote).join('\n');
    await long.evaluate(({ key, book }) => localStorage.setItem(key, JSON.stringify(book)), { key, book: boundaryBook });
    await long.reload();
    await go(long, 'Invoice history');
    await long.getByRole('button', { name: 'Open INV-001' }).click();
    await heading(long, 'INV-001');
    const oversizedPDF = await long.pdf({ preferCSSPageSize: true, printBackground: true });
    const { text: oversizedPages } = await extractText(new Uint8Array(oversizedPDF), { mergePages: false });
    const noteLines = [...oversizedPages.join('\n').matchAll(/Payment instruction line (\d+)/g)];
    assert.deepEqual(noteLines.map((line) => Number(line[1])), Array.from({ length: count }, (_, index) => index + 1));
    const oversizedFinalPage = oversizedPages.at(-1);
    assert.ok(oversizedFinalPage.includes(closingNote), count + ' note lines: final note missing from signature page');
    assert.ok(oversizedFinalPage.includes('Authorised Signature'));
  }

  const traditional = await screen(1440, 1000);
  await traditional.goto(url);
  await traditional.getByLabel('App language').selectOption('zh-Hant');
  await heading(traditional, '建立發票');
  assert.equal(await traditional.title(), '發票產生器');
  // Item descriptions print for customers, so the suggestions stay in English in the Chinese interface.
  const suggestions = await traditional.locator('#printing-services option').evaluateAll((options) => options.map((option) => option.value));
  assert.equal(suggestions.length, 9);
  assert.ok(suggestions.includes('Flyer printing'), suggestions.join(', '));
  assert.ok(suggestions.every((value) => !/[\u3400-\u9fff]/.test(value)), suggestions.join(', '));
  assert.equal(await traditional.locator('html').getAttribute('lang'), 'zh-Hant');
  assert.equal(await traditional.getByLabel('發票列印語言').inputValue(), 'en');

  const cdp = await traditional.context().newCDPSession(traditional);
  async function compose(locator, partial, final, attemptSubmit = false) {
    await locator.focus();
    await cdp.send('Input.imeSetComposition', { text: partial, selectionStart: partial.length, selectionEnd: partial.length });
    if (attemptSubmit) {
      await locator.evaluate((element) => element.form.requestSubmit());
      await notice(traditional, '請先完成選字，再儲存。');
    }
    await cdp.send('Input.insertText', { text: final });
    assert.equal(await locator.inputValue(), final);
  }

  await go(traditional, '設定');
  await compose(traditional.getByLabel('商家名稱'), '印', '示範印務', true);
  assert.equal(await readLocal(traditional), null);
  await compose(traditional.getByLabel('商家地址'), '吉', '吉隆坡');
  await traditional.getByRole('button', { name: '儲存商家資料' }).click();
  await notice(traditional, '商家資料已儲存。');
  await go(traditional, '建立發票');
  await compose(traditional.getByLabel('客戶名稱'), '客', '測試客戶');
  await compose(traditional.getByLabel('客戶地址'), '雪', '雪蘭莪州');
  await compose(traditional.getByLabel('項目說明'), '傳', '傳單印刷');
  await compose(traditional.getByLabel('備註'), '謝', '謝謝惠顧');
  await traditional.getByLabel('數量').fill('1');
  await traditional.getByLabel('單價 (RM)').fill('1234.50');
  await traditional.getByLabel('發票日期', { exact: true }).fill('2026-12-11');

  for (const [printLanguage, title, notes, chop, signer] of [
    ['en', 'INVOICE', 'NOTES', 'Chop & Sign', 'Authorised Signature'],
    ['zh-Hant', '發票', '備註', '蓋章及簽名', '授權簽名'],
    ['bilingual', 'INVOICE 發票', 'NOTES 備註', 'Chop & Sign 蓋章及簽名', 'Authorised Signature 授權簽名'],
  ]) {
    await traditional.getByLabel('發票日期', { exact: true }).fill('2026-12-11');
    await traditional.getByLabel('發票列印語言').selectOption(printLanguage);
    await traditional.getByRole('button', { name: '儲存發票', exact: true }).click();
    await notice(traditional, '發票已儲存。');
    const paper = traditional.locator('.invoice-paper');
    assert.equal(await paper.locator('.paper-title').innerText(), title);
    assert.equal(await paper.locator('.paper-notes h3').innerText(), notes);
    assert.equal(await paper.locator('.paper-signature h3').innerText(), chop);
    assert.equal(await paper.locator('.paper-signature p').last().innerText(), signer);
    assert.equal(await paper.locator('.paper-signature-issuer').innerText(), '示範印務');
    assert.match(await paper.innerText(), /11\/12\/2026/);
    assert.match(await paper.innerText(), /RM 1,234\.50/);
    await traditional.pdf({ path: quality('localized-' + printLanguage + '.pdf'), preferCSSPageSize: true, printBackground: true });
    const saved = (await readLocal(traditional)).invoices.at(-1);
    assert.equal(saved.printLanguage, printLanguage);
    const invoiceText = await paper.innerText();
    await traditional.getByLabel('介面語言').selectOption('en');
    assert.equal(await paper.innerText(), invoiceText);
    await traditional.getByLabel('App language').selectOption('zh-Hant');
    if (printLanguage !== 'bilingual') await traditional.getByRole('button', { name: '複製發票' }).click();
  }
  await traditional.evaluate(() => { document.activeElement.blur(); window.scrollTo(0, 0); });
  await traditional.screenshot({ path: quality('localized-main.png'), fullPage: true });
  await traditional.reload();
  await heading(traditional, '建立發票');
  await go(traditional, '設定');
  const exportEvent = traditional.waitForEvent('download');
  await traditional.getByRole('button', { name: '下載備份' }).click();
  const exportFile = await exportEvent;
  await exportFile.saveAs(quality('localized-backup.json'));
  const phone = await screen(375, 820);
  await phone.goto(url);
  await phone.getByLabel('App language').selectOption('zh-Hant');
  await go(phone, '設定');
  await phone.getByLabel('選擇備份檔案').setInputFiles(quality('localized-backup.json'));
  await phone.getByRole('button', { name: '還原備份', exact: true }).click();
  await notice(phone, '備份已還原。');
  await fits(phone);
  const restored = await readLocal(phone);
  assert.equal(restored.profile.name, '示範印務');
  assert.equal(restored.profile.address, '吉隆坡');
  assert.deepEqual(restored.invoices.map((record) => record.printLanguage), ['en', 'zh-Hant', 'bilingual']);
  for (const record of restored.invoices) {
    assert.equal(record.invoiceData.to, '測試客戶');
    assert.equal(record.invoiceData.toAddress, '雪蘭莪州');
    assert.equal(record.invoiceData.notes, '謝謝惠顧');
    assert.equal(record.items[0].description, '傳單印刷');
  }

  await go(phone, '發票記錄');
  await phone.getByRole('button', { name: '開啟發票 INV-003' }).click();
  await phone.evaluate(() => { document.activeElement.blur(); window.scrollTo(0, 0); });
  await phone.screenshot({ path: quality('localized-phone.png'), fullPage: true });

  const translatedLong = structuredClone(restored);
  translatedLong.invoices = [translatedLong.invoices[1]];
  const longInvoice = translatedLong.invoices[0];
  longInvoice.items = Array.from({ length: 45 }, (_, index) =>
    ({ item: '', quantity: '1', description: '傳單印刷 ' + (index + 1), unitPrice: '1.00' }));
  longInvoice.items[0].quantity = '1000';
  longInvoice.grandTotal = 1044;
  await traditional.evaluate(({ key, book }) => localStorage.setItem(key, JSON.stringify(book)), { key, book: translatedLong });
  await traditional.reload();
  await go(traditional, '發票記錄');
  await traditional.getByRole('button', { name: '開啟發票 INV-002' }).click();
  await heading(traditional, 'INV-002');
  assert.equal(await traditional.locator('.paper-table tbody tr').first().locator('td').nth(1).innerText(), '1,000');
  const longPDF = await traditional.pdf({ path: quality('localized-long.pdf'), preferCSSPageSize: true, printBackground: true });
  assert.equal(longPDF.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length, 2);
  console.log('PASS: localized interface, Chromium composition, independent print layouts, old English defaults and Chinese backup/restore.');

  assert.deepEqual(failures, []);
  console.log('PASS: built site at a project subpath; desktop and 390px/320px mobile; create, validate, round, mark paid, edit, print, duplicate, delete, reload, search, backup, restore, conflict prevention and legacy migration.');
} finally {
  await browser?.close();
  await new Promise((resolve) => host.close(resolve));
}
