# Invoice Generator

A browser-based MYR invoice tool for a small business. Set up your business profile, add a customer and line items, and save the invoice. Open a saved invoice to print or save an A4 PDF, edit it, duplicate it or mark it as paid.

## Use it on one computer

Use the same browser profile and site address each time. Invoices and the business profile are kept in that browser. Download a backup before changing browser, site address or computer.

- In **Settings → Backup and restore**, choose **Download backup** and save the JSON file somewhere private. It contains client and business details.
- To restore, choose the JSON file and select **Restore backup**. Identical records are skipped. A conflict stops the entire restore. If a saved business profile is already present, it is kept.
- At the same site address, the app can read the original Mimo invoice and profile formats, including the earliest invoice list. It uses those formats when there is no current invoice book. Loading or downloading a backup leaves the original browser data in place. Old invoices keep their stored totals and original numbers. If two legacy records share a number, give the invoice a unique number when editing it. The original app did not retain the issuer on each invoice, so those invoices show the current business profile until edited and saved. A GitHub Pages deployment starts with its own browser storage. If the original Mimo address already has records, keep it accessible until those records have been exported from that address.

[繁體中文使用指南](docs/GUIDE-zh-Hant.md) · [Project roadmap](docs/ROADMAP.md)

## Develop and verify

Use Node.js 22 or later.

```sh
npm ci
npm start
npm test
npm run typecheck
npm run build
```

Open the loopback address printed by the development server. The unit tests cover RM rounding, validation, invoice numbers, editing, original browser storage, and backup merging. After building, run `npx playwright install chromium` and `npm run test:browser` to exercise the invoice workflow in Chromium.

## Publish from GitHub

GitHub Actions runs checks on Ubuntu and Windows. Enable GitHub Actions as the Pages source, then manually run **Invoice checks and Pages** on `main`. It deploys only after the checks pass.

The static site builds to `dist/public`. The build supports a GitHub Pages project path or another static host. Publish only the source or build output and use fictional business details in screenshots. Keep invoice backup files and real customer details out of the repository.

The GitHub repository and the running site can be linked from a Rakyat Builders project. The hub is a showcase. The invoice site is hosted separately, for example on GitHub Pages.

## Rights

You may use the website to make, print and back up your own invoices. The code is published so that people can see how it works. It is not open source: copying, changing or hosting it needs written permission. See [LICENSE](LICENSE).
