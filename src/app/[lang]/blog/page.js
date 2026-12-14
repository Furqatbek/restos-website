import Nav from '@/components/Nav';
import BlogContent from '@/components/BlogContent';
import Footer from '@/components/Footer';
import db from '@/lib/db';
import { pageMetadata } from '@/lib/seo';
import { pageMeta } from '@/lib/page-meta';
import { I18N } from '@/lib/i18n';
import { isLocale, DEFAULT_LOCALE } from '@/lib/locale';

const BASE = 'https://restos.uz';

// Read from SQLite, which lives on a runtime volume (sqlite_data:/app/data).
// `npm run build` runs inside `docker build`, where that volume is not mounted,
// so a statically prerendered version of this route is baked against an EMPTY
// database and then served for the whole revalidate window. That is how a
// rebuild emptied the blog listing, the feed and the sitemap while every post
// was still in the database. Render per request instead; nginx caches HTML for
// 60s, which absorbs any burst.
export const dynamic = 'force-dynamic';

export function generateMetadata({ params }) {
  const lang = isLocale(params.lang) ? params.lang : DEFAULT_LOCALE;
  const t = I18N[lang] || I18N.en;
  return pageMetadata({
    lang,
    path: '/blog',
    title: t.nav.blog,
    description: pageMeta(lang, 'blog'),
  });
}

// Read the listing on the server so every post link ships in the HTML.
function listingPosts(lang) {
  try {
    return db
      .prepare(
        `SELECT id, title, slug, excerpt, category, glyph, color, read_time, cover_image,
                featured, published_at, created_at
         FROM posts
         WHERE status = 'published' AND lang = ? AND slug IS NOT NULL
         ORDER BY COALESCE(published_at, created_at) DESC LIMIT 50`
      )
      .all(lang);
  } catch (_) {
    return [];
  }
}

export default function Blog({ params }) {
  const lang = isLocale(params.lang) ? params.lang : DEFAULT_LOCALE;
  const posts = listingPosts(lang);
  const featured = posts.find((p) => p.featured) || null;
  const rest = posts.filter((p) => !p.featured);

  const blogLd = {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    '@id': `${BASE}/${lang}/blog#blog`,
    name: 'RestOS Blog',
    url: `${BASE}/${lang}/blog`,
    inLanguage: lang,
    publisher: { '@id': `${BASE}/#organization` },
    blogPost: posts.map((p) => ({
      '@type': 'BlogPosting',
      headline: p.title,
      url: `${BASE}/${lang}/blog/${p.slug}`,
      datePublished: p.published_at || p.created_at || undefined,
    })),
  };

  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${BASE}/${lang}` },
      { '@type': 'ListItem', position: 2, name: 'Blog', item: `${BASE}/${lang}/blog` },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(blogLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
      <Nav activePage="blog"/>
      <BlogContent initialPosts={rest} initialFeatured={featured} initialLang={lang} />
      <Footer/>
    </>
  );
}
