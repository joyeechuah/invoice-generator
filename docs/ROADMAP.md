# Roadmap

## Phase 1 · Printing business in Malaysia

- Implemented in this change: English and Traditional Chinese (繁體中文) for the interface, per-invoice print language, and a [Traditional Chinese guide](GUIDE-zh-Hant.md).
- Keep MYR and the built-in printing suggestions. Preserve existing saved records and storage keys while fixing any older record shapes.
- Finish the remaining Phase 1 maintenance and review before the owner's acceptance and the v1.0.0 tag.

## Phase 2 · Public version

Develop on a separate branch in the same repository. Start with Malaysia, keeping MYR as the default.

- Bahasa Malaysia and Simplified Chinese will reuse the Phase 1 translation dictionaries and key-parity tests.
- Support SST or tax and discounts, business logos, and each business's reusable items.
- Add quotations and receipts alongside invoices.
- Design Google sign-in and Firebase cloud saving with per-user security, offline support, cross-device invoice numbering and import of existing browser records. Consider continued use without signing in.
- Review the data model and privacy requirements before enabling cloud storage.
