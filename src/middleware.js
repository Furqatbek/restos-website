import { NextResponse } from 'next/server';
import { LOCALES, pickLocale } from '@/lib/locale';
import { landingRedirect } from '@/lib/landing-pages';

function detectLocale(request) {
  return pickLocale(request.cookies.get('restos-lang')?.value, request.headers.get('accept-language'));
}

export function middleware(request) {
  const { pathname } = request.nextUrl;

  // Already locale-prefixed? Let it through.
  const hasLocale = LOCALES.some(
    (l) => pathname === `/${l}` || pathname.startsWith(`/${l}/`),
  );
  if (hasLocale) {
    // A landing page under the wrong language prefix: send it, permanently,
    // to where it lives instead of a 404.
    const [, lang, slug, ...more] = pathname.split('/');
    if (slug && !more.length) {
      const to = landingRedirect(lang, slug);
      if (to) {
        const url = request.nextUrl.clone();
        url.pathname = to;
        return NextResponse.redirect(url, 308);
      }
    }
    return NextResponse.next();
  }

  // Redirect locale-less page paths to the detected locale.
  const locale = detectLocale(request);
  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${pathname === '/' ? '' : pathname}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Run on everything except API routes, Next internals, metadata files,
  // and anything with a file extension (assets).
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|opengraph-image|.*\\..*).*)'],
};
