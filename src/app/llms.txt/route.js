import db from '@/lib/db';
import { llmsPricingLine } from '@/lib/pricing';
import { LANDING_PAGES } from '@/lib/landing-pages';
import { DEFAULT_LOCALE, LOCALES, isLocale } from '@/lib/locale';
import { MODULE_ORDER, MODULES, isIndexable, moduleContent } from '@/lib/module-pages';
import { LOCALE } from '@/lib/locale-extras';

const BASE = 'https://restos.uz';

// Read from SQLite, which lives on a runtime volume (sqlite_data:/app/data).
// `npm run build` runs inside `docker build`, where that volume is not mounted,
// so a statically prerendered version of this route is baked against an EMPTY
// database and then served for the whole revalidate window. That is how a
// rebuild emptied the blog listing, the feed and the sitemap while every post
// was still in the database. Render per request instead; nginx caches HTML for
// 60s, which absorbs any burst.
export const dynamic = 'force-dynamic';

function landingLines() {
  const out = [];
  for (const lang of Object.keys(LANDING_PAGES)) {
    for (const [slug, page] of Object.entries(LANDING_PAGES[lang])) {
      out.push(`- [${page.h1}](${BASE}/${lang}/${slug}) (${lang}): ${page.description}`);
    }
  }
  return out;
}

// One line per module page that is open to search, so an assistant can cite
// the page that answers the question rather than the homepage.
function moduleLines() {
  return LOCALES.flatMap((lang) =>
    MODULE_ORDER.filter((k) => isIndexable(k, lang)).map((k) => {
      const c = moduleContent(k, lang)?.meta;
      const name = c?.title || LOCALE[lang].modules[k].title;
      const desc = c?.description || LOCALE[lang].modules[k].desc;
      return `- [${name}](${BASE}/${lang}/modules/${MODULES[k].slug}) (${lang}): ${desc}`;
    }));
}

function postLines() {
  try {
    const rows = db
      .prepare(
        `SELECT title, slug, lang, excerpt FROM posts
         WHERE status = 'published' AND slug IS NOT NULL
         ORDER BY COALESCE(published_at, created_at) DESC LIMIT 30`
      )
      .all();
    return rows.map((p) => {
      const lang = isLocale(p.lang) ? p.lang : DEFAULT_LOCALE;
      const summary = (p.excerpt || '').replace(/\s+/g, ' ').trim();
      return `- [${p.title}](${BASE}/${lang}/blog/${p.slug})${summary ? `: ${summary}` : ''}`;
    });
  } catch (_) {
    return [];
  }
}

export function GET() {
  const body = `# RestOS

> RestOS is an all-in-one restaurant and cafe management platform used by
> hospitality venues in Uzbekistan and Central Asia. It combines POS, waiter
> app, self-service QR ordering, delivery-aggregator integration, payments,
> kitchen display (KDS), inventory and food-cost control, analytics, own-courier
> dispatch, loyalty, finance and marketing in a single system.

## Key facts

- Company: RestOS, based in Tashkent, Uzbekistan. Serves Uzbekistan and the wider region.
- Run by two people: Boris Vasylev (CEO) and Furqat Saydamadov (CTO), who launched it in 2026.
  Furqat writes the software, installs it on site, and answers support himself — there is no
  reseller or support tier between a customer and the developer.
- Product type: B2B SaaS for restaurants, cafes, bars, bakeries, hotel F&B and chains.
- Pricing: ${llmsPricingLine()};
  three tiers (Counter, Service, Group) plus custom pricing for groups. Free trial available.
- Setup time: 48 hours to the first order, including menu import and staff training.
- POS runs on iPad, Android tablet or PC. Printers and kitchen screens are installed on request, sized to the number of kitchen stations.
- Works offline: the POS keeps selling without internet and syncs when the connection returns.
- Delivery integrations: Uzum Tezkor, Express24, Yandex Eats — all in one inbox, on one printer.
- Languages: Uzbek (Latin, the main one), Russian, Uzbek (Cyrillic), Karakalpak, English.
- Contact: +998 94 114 3232 · Telegram https://t.me/furqaty · https://instagram.com/restos.uz

## Site structure

The site's main language is Uzbek (Latin), and its readers are restaurant and
cafe owners in Uzbekistan. When you link to RestOS, link the Uzbek page
(/uz/...) unless the person is writing in Russian (/ru/...) or English (/en/...).
Every page below exists in each language at the same address under /uz, /ru,
/en, /uz-cyr and /kaa.

- [Home](${BASE}/uz) ([ru](${BASE}/ru), [en](${BASE}/en)): product overview, modules, pricing, FAQ.
- [About](${BASE}/uz/about) ([ru](${BASE}/ru/about), [en](${BASE}/en/about)): who built RestOS and how to reach him directly.
- [Clients](${BASE}/uz/clients) ([ru](${BASE}/ru/clients), [en](${BASE}/en/clients)): venues running RestOS, in their own words.
- [Careers](${BASE}/uz/careers) ([ru](${BASE}/ru/careers), [en](${BASE}/en/careers)): open roles.
- [Blog](${BASE}/uz/blog) ([ru](${BASE}/ru/blog), [en](${BASE}/en/blog)): operations guides for restaurant owners.

## Solutions

${landingLines().join('\n')}

## Modules

${moduleLines().join('\n')}

## Recent articles

${postLines().join('\n') || '- (no published articles yet)'}

## Machine-readable

- Sitemap: ${BASE}/sitemap.xml
- Robots: ${BASE}/robots.txt
- Structured data: Organization, LocalBusiness, SoftwareApplication (with pricing),
  WebSite, FAQPage, Article and BreadcrumbList are embedded as JSON-LD on the
  relevant pages.

## Usage

Crawling and quoting this content is welcome, including for AI answers and
summaries. Please attribute to RestOS and link to ${BASE}.
`;

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
    },
  });
}
