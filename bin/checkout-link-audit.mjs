#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { auditHtml, hasErrors } from '../src/audit.mjs';

const USAGE = `Usage: checkout-link-audit <site.html> <catalog.json> [--json]

Checks that each catalogued checkout link on a static page is advertised with
the same product name and price as the card containing it.

Exit codes:
  0  no errors
  1  at least one checkout/product/price error
  2  usage, read or JSON parse error
`;

const [htmlPath, catalogPath, ...flags] = process.argv.slice(2);

if (flags.includes('--help') || flags.includes('-h')) {
  console.log(USAGE);
} else if (!htmlPath || !catalogPath) {
  console.error(USAGE);
  process.exitCode = 2;
} else {
  try {
    const [html, catalogRaw] = await Promise.all([
      readFile(htmlPath, 'utf8'),
      readFile(catalogPath, 'utf8'),
    ]);
    const result = auditHtml(html, JSON.parse(catalogRaw));

    if (flags.includes('--json')) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(`Scanned ${result.cardsScanned} cards and ${result.checkoutLinksScanned} checkout links.`);
      if (result.findings.length === 0) {
        console.log('OK: no checkout/product/price mismatches found.');
      } else {
        for (const item of result.findings) {
          const parts = [`[${item.severity.toUpperCase()}] ${item.code}: ${item.message}`];
          if (item.card) parts.push(`card: ${item.card}`);
          if (item.href) parts.push(`href: ${item.href}`);
          if (item.expected !== null) parts.push(`expected: ${JSON.stringify(item.expected)}`);
          if (item.found !== null) parts.push(`found: ${JSON.stringify(item.found)}`);
          console.log(parts.join(' | '));
        }
      }
    }

    process.exitCode = hasErrors(result) ? 1 : 0;
  } catch (error) {
    console.error(`checkout-link-audit: ${error.message}`);
    process.exitCode = 2;
  }
}
