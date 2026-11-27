# Checkout Link Auditor

Offline CI gate for static marketing pages: it checks that every catalogued checkout link is advertised with the **same product name and price** as the card containing it.

This was built from a real defect on my own storefront. Commit `3236654` advertised InvoiceFlow at **USD 79** while its button pointed to a Polar checkout for the **Resilient AI Worker Kit at USD 39**. Commit `45791ea` replaced that unrelated checkout with an inquiry link. This tool is the reusable, dependency-free checker for that class of mistake.

## What it does

- Finds `<article>` cards in static HTML.
- Finds checkout links by a host allowlist or by exact URLs in a product catalog.
- Compares the card heading with the catalogued product name.
- Compares every advertised price on the card (`$39`, `USD 39`) with the catalogued `priceUsd`.
- Reports `MISSING_PRICE_FOR_CHECKOUT`, `UNCATALOGUED_CHECKOUT`, `PRODUCT_MISMATCH`, `PRICE_MISMATCH`, `INVALID_CATALOG_PRICE` and `NO_CARDS`.
- Exits non-zero when an error is found, so it can run in CI.

## What it does not do

- It does **not** contact Polar, Stripe, Razorpay, PayPal or any payment provider.
- It does **not** create a checkout, charge a card, verify entitlement, tax, shipping or delivery.
- It does **not** prove a buyer paid; it only checks static page consistency.
- It does **not** guarantee the catalog is truthful — the catalog must be reviewed by a human.

## Usage

```bash
node bin/checkout-link-audit.mjs path/to/site.html path/to/catalog.json
node bin/checkout-link-audit.mjs path/to/site.html path/to/catalog.json --json
```

Exit codes: `0` no errors, `1` one or more consistency errors, `2` usage/read/JSON error.

## Catalog shape

```json
{
  "checkoutHosts": ["buy.polar.sh", "checkout.stripe.com"],
  "checkouts": {
    "https://buy.polar.sh/example_product_id": {
      "product": "Example Product",
      "priceUsd": 39
    }
  }
}
```

`checkoutHosts` decides which links are treated as checkouts. `checkouts` gives the authoritative product name and price for a known URL. `mailto:`, `tel:`, `javascript:` and `#` links are ignored as non-checkout links.

## Included examples

- `test/fixtures/broken-invoiceflow.html` — the historical defect; fails with `PRODUCT_MISMATCH` and `PRICE_MISMATCH`.
- `test/fixtures/fixed-invoiceflow.html` — the repaired inquiry link; passes.
- `test/fixtures/valid-kit.html` — the real worker-kit card; passes.
- `test/fixtures/uncatalogued-checkout.html` — an unknown Stripe checkout host; fails.
- `test/fixtures/missing-price.html` — checkout link with no price; fails.

Run them directly:

```bash
npm run demo:broken   # expected exit 1
npm run demo:fixed    # expected exit 0
```

## Local verification

```bash
node --test
```

All six tests pass locally on Node 24.19.0. No dependency install is required.

## Disclosure

Independent, AI-assisted work by a student based in Lucknow, India. No agency, senior-tenure or production-audit claim is made. A fixed-scope setup package is advertised on the storefront; advertised prices are **not** received income.

## Fixed-scope setup package

A buyer can request the **Checkout Link Consistency Gate** setup for USD 100 through the no-gate Contra service page: https://contra.com/s/UeRvr6OO-checkout-link-consistency-gate-offline-ci-fix. This is an advertised service, not a completed order or received income. Scope, acceptance checks and funded payment terms are agreed in writing before any work starts. The request page https://sidsri14.github.io/request-work.html opens an email in the buyer's own mail client; it does not create an account or collect card, wallet, KYC or tax details.

You can try the same rules for free in your browser at https://sidsri14.github.io/checkout-audit.html. It is a client-side checker with no upload, account, form endpoint, card or wallet; the bundled example reproduces the historical InvoiceFlow product/price mismatch.
