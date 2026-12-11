# Design

The interface follows the "Redesign Malaysian Invoice Generator" Figma Make prototype. The prototype is the visual reference. This repository stays the functional source of truth: calculations, storage keys, saved records and backup files are unchanged.

## Interface and printed invoice

The app interface and the printed invoice are styled separately.

- **Interface:** blue primary actions, slate text and light surfaces.
- **Printed invoice:** prints cleanly in black and white. The only colour is the small blue "Invoice" label, which stays legible in greyscale.

## Tokens

Tokens live at the top of `client/src/index.css`.

| Token | Value | Use |
|---|---|---|
| `--ink` | `#0f172a` | Body text, headings |
| `--muted` | `#64748b` | Secondary text (4.8:1 on white) |
| `--line` | `#e2e8f0` | Dividers and card borders (decorative only) |
| `--field-border` | `#8291a6` | Input and secondary-button borders (3.2:1 on white) |
| `--canvas` / `--canvas-deep` | `#f8fafc` / `#f1f5f9` | Page and preview backgrounds |
| `--primary` / `--primary-hover` | `#2563eb` / `#1d4ed8` | Primary actions; white text is 5.2:1 |
| Status pills | Paid `#15803d` on `#f0fdf4`, Unpaid `#92400e` on `#fef3c7`, Draft slate | All pass 4.5:1 |
| `--danger` | `#b91c1c` | Delete and Remove actions, error notices |

Other tokens:
- **Radii:** 7px for inputs, 8px for buttons and 12px for cards.
- **Controls:** 40px tall.
- **Icons:** inline SVGs in `client/src/components/icons.tsx`, with no icon package.

## Layout

- **Desktop (1024px and wider):**
  - A left sidebar holds New invoice, the navigation (Create invoice, Invoice history, Settings), the app language and the business name.
  - Create invoice is a two-column workspace. A sticky top bar shows the invoice number, status and actions, and the live A4 preview stays beside the form.
- **Tablet and phone (below 1024px):**
  - The sidebar becomes a top bar with New invoice and the language.
  - The navigation moves to a fixed bottom bar.
  - The editor and preview stack in one column.
  - Invoice history rows become cards.
- **Editor sections:** 01 Business details, 02 Customer details, 03 Invoice details, 04 Items, 05 Notes.
  - Business details is a read-only summary with "Edit in Settings", because the profile is still saved separately from invoices.
  - Each item shows its calculated amount, and the editor shows the running total.

## Deviations from the prototype

| Prototype | This app | Reason |
|---|---|---|
| Registration number, customer email, due date, tax % | Not added | They would need new saved fields. Phase 2 will design them with the data format. |
| "Sent" status | Draft / Unpaid / Paid | The saved status values are unchanged. |
| Separate Print and PDF buttons | One "Print / Save PDF" button | The browser print dialog does both. |
| Business details editable in the invoice form | Summary with "Edit in Settings" | Profile changes still need their own save, so an invoice can't change the profile by accident. |
| Field border `#cbd5e1` | `#8291a6` | The prototype border is 1.5:1 against white. WCAG asks for 3:1. |
| Inter web font | Inter if installed, else Segoe UI / system fonts, with Microsoft JhengHei / PingFang TC / Noto Sans CJK TC for Chinese | No web-font dependency, and Chinese prints reliably. |
| Phone history as a horizontally scrolling table | Stacked cards | The table hid totals, status and actions off-screen. |
| Footer with business details on each A4 page | Page number and invoice number on continuation pages, plus Chop & Sign | Malaysian customers expect a company chop, and continuation pages must stay identifiable. |
| Not in the prototype | Reference field, print-language choice, app language, Delete, older-record totals | Existing features are kept. |

## Printed invoice (A4)

- **Page:** A4 with 15mm margins. Table headers repeat on every page.
- **Page numbers:** continuation pages show "INV-001 · Page 2 of 2" at the bottom right. Browsers without page margin boxes show the invoice number in the repeated table header instead.
- **Closing block:** the total, notes and Chop & Sign stay together, so the signature can never print alone on a page. When the notes run over a page, the last note stays with the signature.
- **Layout:** the heading shows the business name, the uppercase "Invoice" label and the number. Below it are three columns: From, Bill to and Issue date. Money and quantities use tabular figures and are right-aligned.

## Accessibility

- **Keyboard:**
  - Every control is reachable by keyboard, with a 2px blue focus outline.
  - Changing view moves focus to that view's heading.
  - The navigation marks the current view with `aria-current="page"`.
- **Labels:**
  - Item rows are fieldsets with "Item n" legends.
  - Remove buttons name their item.
  - Open buttons name their invoice number.
- **Notices:** they use a polite live region.
- **Field errors:** a failed save marks each field it rejected, explains the problem under the field and moves focus to the first one.
  - The checks come from `detailProblems` and `itemProblems` in `invoice-book.ts`, the same functions Save uses, so the form and Save can never disagree.
  - Fields use `aria-invalid` and `aria-describedby`, and a red border that does not rely on colour alone, because the message text is always shown.
- **Item rows:** adding a row moves focus to its description. Removing a row moves focus to the row that took its place, or the one before.
- **Phones and tablets:** an Edit / Preview switch (Details / Preview for a saved invoice) shows the form or the A4 preview, so neither is three screens away. Printing always shows the invoice, whichever is selected.
- **Layout:** there is no horizontal overflow at 1440, 1280, 768, 390, 375 or 320px.
