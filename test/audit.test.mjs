import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { auditHtml, urlKey } from '../src/audit.mjs';

const catalog = JSON.parse(
  readFileSync(new URL('./fixtures/catalog.json', import.meta.url), 'utf8'),
);

function fixture(name) {
  return readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
}

test('flags the historical InvoiceFlow product and price mismatch', () => {
  const result = auditHtml(fixture('broken-invoiceflow.html'), catalog);
  const codes = result.findings.map((item) => item.code);
  assert.ok(codes.includes('PRODUCT_MISMATCH'), codes.join(','));
  assert.ok(codes.includes('PRICE_MISMATCH'), codes.join(','));
  assert.equal(result.checkoutLinksScanned, 1);
});

test('accepts the repaired inquiry-link card', () => {
  const result = auditHtml(fixture('fixed-invoiceflow.html'), catalog);
  assert.deepEqual(result.findings, []);
  assert.equal(result.checkoutLinksScanned, 0);
});

test('accepts a card whose product and price match the catalog', () => {
  const result = auditHtml(fixture('valid-kit.html'), catalog);
  assert.deepEqual(result.findings, []);
  assert.equal(result.checkoutLinksScanned, 1);
});

test('flags a checkout host that is not in the catalog', () => {
  const result = auditHtml(fixture('uncatalogued-checkout.html'), catalog);
  assert.deepEqual(
    result.findings.map((item) => item.code),
    ['UNCATALOGUED_CHECKOUT'],
  );
});

test('flags a checkout link on a card with no advertised price', () => {
  const result = auditHtml(fixture('missing-price.html'), catalog);
  assert.deepEqual(
    result.findings.map((item) => item.code),
    ['MISSING_PRICE_FOR_CHECKOUT'],
  );
});

test('normalizes catalog URLs consistently', () => {
  assert.equal(
    urlKey('https://buy.polar.sh/polar_cl_example/'),
    'buy.polar.sh/polar_cl_example',
  );
  assert.equal(
    urlKey('https://buy.polar.sh/polar_cl_example?utm_source=test'),
    'buy.polar.sh/polar_cl_example?utm_source=test',
  );
  assert.equal(urlKey('mailto:someone@example.com'), 'mailto:someone@example.com');
});
