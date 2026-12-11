import { pickLocale } from '@/lib/locale';

// restos.uz/ opens in Uzbek unless the visitor chose otherwise or their
// device is set to Russian, Uzbek or Karakalpak.
describe('language for an address without a prefix', () => {
  it('is Uzbek for an English device, a bot, or no header at all', () => {
    expect(pickLocale(undefined, 'en-US,en;q=0.9')).toBe('uz');
    expect(pickLocale(undefined, 'en-GB,en;q=0.9,de;q=0.8')).toBe('uz');
    expect(pickLocale(undefined, '')).toBe('uz');
    expect(pickLocale(undefined, null)).toBe('uz');
  });
  it('follows a Russian, Uzbek or Karakalpak device', () => {
    expect(pickLocale(undefined, 'ru-RU,ru;q=0.9,en;q=0.8')).toBe('ru');
    expect(pickLocale(undefined, 'en-US,en;q=0.9,ru;q=0.8')).toBe('ru');
    expect(pickLocale(undefined, 'uz-UZ')).toBe('uz');
    expect(pickLocale(undefined, 'uz-Cyrl-UZ')).toBe('uz-cyr');
    expect(pickLocale(undefined, 'kaa')).toBe('kaa');
  });
  it('keeps a language the visitor chose, English included', () => {
    expect(pickLocale('en', 'ru-RU')).toBe('en');
    expect(pickLocale('ru', 'en-US')).toBe('ru');
    expect(pickLocale('xx', 'en-US')).toBe('uz');
  });
});
