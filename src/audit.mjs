const CARD_SOURCE = '<article\\b[^>]*>[\\s\\S]*?<\\/article>';
const HEADING_SOURCE = '<h[1-6]\\b[^>]*>([\\s\\S]*?)<\\/h[1-6]>';
const HREF_SOURCE = '\\shref\\s*=\\s*(["\'])(.*?)\\1';
const PRICE_SOURCE = '(?:\\$\\s*|USD\\s*)(\\d+(?:\\.\\d{1,2})?)';

const NON_NAVIGATION = /^(mailto:|tel:|javascript:|#)/i;

function decodeEntities(value) {
  return String(value ?? '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ');
}

function textContent(value) {
  return decodeEntities(String(value ?? '').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeText(value) {
  return textContent(value).toLocaleLowerCase('en-US');
}

export function urlKey(value) {
  const raw = decodeEntities(value).trim();
  if (!raw || NON_NAVIGATION.test(raw)) return raw;
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const path = parsed.pathname.replace(/\/+$/, '');
    return `${host}${path}${parsed.search}`;
  } catch {
    return raw.replace(/\/+$/, '');
  }
}

function normalizeCatalog(catalog) {
  if (!catalog || typeof catalog !== 'object' || Array.isArray(catalog)) {
    throw new Error('catalog must be a JSON object');
  }

  const checkouts = new Map();
  const entries = catalog.checkouts ?? {};
  if (!entries || typeof entries !== 'object' || Array.isArray(entries)) {
    throw new Error('catalog.checkouts must be an object');
  }

  for (const [href, entry] of Object.entries(entries)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`catalog entry for ${href} must be an object`);
    }
    checkouts.set(urlKey(href), {
      product: String(entry.product ?? ''),
      priceUsd: Number(entry.priceUsd ?? entry.price),
    });
  }

  const hosts = new Set(
    (Array.isArray(catalog.checkoutHosts) ? catalog.checkoutHosts : [])
      .map((host) => String(host).toLowerCase().replace(/^www\./, '')),
  );

  return { checkouts, hosts };
}

function isCheckoutLike(href, checkouts, hosts) {
  const key = urlKey(href);
  if (!key || NON_NAVIGATION.test(key)) return false;
  if (checkouts.has(key)) return true;
  try {
    const parsed = new URL(href);
    return hosts.has(parsed.hostname.toLowerCase().replace(/^www\./, ''));
  } catch {
    return false;
  }
}

function extractTitle(card) {
  const match = card.match(new RegExp(HEADING_SOURCE, 'i'));
  return match ? textContent(match[1]) : '';
}

function extractPrices(card) {
  const prices = new Set();
  for (const match of card.matchAll(new RegExp(PRICE_SOURCE, 'gi'))) {
    const amount = Number(match[1].replace(',', '.'));
    if (Number.isFinite(amount)) prices.add(amount);
  }
  return [...prices].sort((a, b) => a - b);
}

function finding(severity, code, message, details = {}) {
  return {
    severity,
    code,
    message,
    card: details.card ?? null,
    href: details.href ?? null,
    expected: details.expected ?? null,
    found: details.found ?? null,
  };
}

export function auditHtml(html, catalog) {
  const { checkouts, hosts } = normalizeCatalog(catalog);
  const source = String(html ?? '');
  const cards = source.match(new RegExp(CARD_SOURCE, 'gi')) ?? [];
  const findings = [];
  let checkoutLinksScanned = 0;

  if (cards.length === 0) {
    findings.push(finding('error', 'NO_CARDS', 'No <article> cards were found in the HTML.'));
  }

  cards.forEach((card, index) => {
    const cardName = extractTitle(card) || `card #${index + 1}`;
    const title = normalizeText(cardName);
    const prices = extractPrices(card);
    const hrefs = [...card.matchAll(new RegExp(HREF_SOURCE, 'gi'))].map((match) =>
      decodeEntities(match[2]).trim(),
    );
    const checkoutHrefs = hrefs.filter((href) => isCheckoutLike(href, checkouts, hosts));
    if (checkoutHrefs.length === 0) return;

    checkoutLinksScanned += checkoutHrefs.length;

    if (prices.length === 0) {
      findings.push(
        finding('error', 'MISSING_PRICE_FOR_CHECKOUT', 'A checkout link was found but the card has no advertised price.', {
          card: cardName,
          href: checkoutHrefs[0],
        }),
      );
      return;
    }

    for (const href of checkoutHrefs) {
      const entry = checkouts.get(urlKey(href));
      if (!entry) {
        findings.push(
          finding('error', 'UNCATALOGUED_CHECKOUT', 'The checkout host is not present in the product catalog.', {
            card: cardName,
            href,
            expected: 'catalog entry',
          }),
        );
        continue;
      }

      const product = normalizeText(entry.product);
      if (product && !(title.includes(product) || product.includes(title))) {
        findings.push(
          finding('error', 'PRODUCT_MISMATCH', 'The checkout link belongs to a different product than the card title.', {
            card: cardName,
            href,
            expected: entry.product,
            found: cardName,
          }),
        );
      }

      if (!Number.isFinite(entry.priceUsd)) {
        findings.push(
          finding('error', 'INVALID_CATALOG_PRICE', 'The catalog entry has no numeric priceUsd.', {
            card: cardName,
            href,
            expected: 'numeric priceUsd',
            found: entry.priceUsd,
          }),
        );
      } else if (!prices.some((price) => Math.abs(price - entry.priceUsd) < 0.005)) {
        findings.push(
          finding('error', 'PRICE_MISMATCH', 'The advertised card price does not match the catalog price for this checkout link.', {
            card: cardName,
            href,
            expected: entry.priceUsd,
            found: prices,
          }),
        );
      }
    }
  });

  return { findings, cardsScanned: cards.length, checkoutLinksScanned };
}

export function hasErrors(result) {
  return result.findings.some((item) => item.severity === 'error');
}
