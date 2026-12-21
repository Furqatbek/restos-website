'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useLang } from '@/context/AppContext';
import { track, attribution } from '@/lib/track';

// Records how far each visitor gets on each page, so /api/funnel can say where
// people leave without leaving a phone number:
//   page_view     — every page, with where the visit came from
//   section_view  — each homepage section that scrolled into view
//   scroll_depth  — 25 / 50 / 75 / 100 % of the page
//   contact_click — the phone number or the Telegram contact
//   social_click  — Instagram or the Telegram channel
//   page_leave    — on leaving the page: deepest scroll, seconds spent,
//                   last section seen
export default function FunnelTracker() {
  const pathname = usePathname();
  const lang = useLang();

  useEffect(() => {
    const started = Date.now();
    let depth = 0;
    let lastSection = '';
    let left = false;

    const a = attribution();
    track('page_view', { path: pathname, source: a.source, medium: a.medium, campaign: a.campaign || undefined }, lang);

    // Sections: every <section id> on the page, plus the footer.
    const seen = new Set();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const name = e.target.id || (e.target.tagName === 'FOOTER' ? 'footer' : '');
        if (!name || seen.has(name)) continue;
        seen.add(name);
        lastSection = name;
        track('section_view', { section: name, path: pathname }, lang);
      }
    }, { threshold: 0.35 });
    // Let the page render before looking for sections.
    const t = setTimeout(() => {
      document.querySelectorAll('section[id], footer').forEach((el) => io.observe(el));
    }, 300);

    const onScroll = () => {
      const h = document.documentElement;
      const max = h.scrollHeight - window.innerHeight;
      // A page that fits the window cannot be scrolled; that used to count as
      // 100% and made crawlers with a very tall window look like readers.
      if (max <= 0) return;
      const pct = Math.round((window.scrollY / max) * 100);
      for (const mark of [25, 50, 75, 100]) {
        if (pct >= mark && depth < mark) {
          depth = mark;
          track('scroll_depth', { percent: mark, path: pathname }, lang);
        }
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });

    // Proof of a person: the first real touch, mouse move, wheel or key press
    // of the visit. A crawler scrolls by script and produces none of these.
    const HUMAN = ['pointerdown', 'touchstart', 'mousemove', 'wheel', 'keydown'];
    const onHuman = (e) => {
      if (!e.isTrusted) return;
      HUMAN.forEach((type) => window.removeEventListener(type, onHuman));
      try {
        if (sessionStorage.getItem('restos-human')) return;
        sessionStorage.setItem('restos-human', '1');
      } catch (_) { /* private mode: report once per page instead */ }
      track('human', { via: e.type, path: pathname }, lang);
    };
    HUMAN.forEach((type) => window.addEventListener(type, onHuman, { passive: true }));

    const onClick = (e) => {
      const link = e.target.closest?.('a[href]');
      if (!link) return;
      const href = link.getAttribute('href') || '';
      const place = link.closest('section[id]')?.id
        || (link.closest('footer') ? 'footer' : link.closest('nav, header') ? 'nav' : 'page');
      if (href.startsWith('tel:')) track('contact_click', { method: 'phone', place, path: pathname }, lang);
      else if (/t\.me\/furqaty/i.test(href)) track('contact_click', { method: 'telegram', place, path: pathname }, lang);
      else if (/instagram\.com/i.test(href)) track('social_click', { network: 'instagram', place, path: pathname }, lang);
      else if (/t\.me\//i.test(href)) track('social_click', { network: 'telegram_channel', place, path: pathname }, lang);
    };
    document.addEventListener('click', onClick);

    const leave = () => {
      if (left) return;
      left = true;
      track('page_leave', {
        path: pathname,
        percent: depth,
        seconds: Math.round((Date.now() - started) / 1000),
        last_section: lastSection || undefined,
      }, lang, { beacon: true });
    };
    // Switching to another app and back is not the end of the visit: report
    // again at the next hide, so the last report carries the real time and
    // depth. (It used to stop at the first one, which made a visitor who
    // glanced at a message look like a one-second bounce.)
    const onHide = () => {
      if (document.visibilityState === 'hidden') leave();
      else left = false;
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', leave);

    return () => {
      // Navigating to another page of the site also ends this page's visit.
      leave();
      clearTimeout(t);
      io.disconnect();
      window.removeEventListener('scroll', onScroll);
      HUMAN.forEach((type) => window.removeEventListener(type, onHuman));
      document.removeEventListener('click', onClick);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', leave);
    };
  }, [pathname, lang]);

  return null;
}
