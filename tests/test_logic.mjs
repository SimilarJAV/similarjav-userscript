import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  cleanSiteName,
  extractJavDatabaseExtraNames,
  buildSearchCandidates,
  pickBestMatch,
  toJapaneseFallbackUrl,
  resolveTargetUrl,
} = require('../similarjav-quick-lookup.user.js');

// 1. Site heading cleanup
assert.equal(cleanSiteName('Yua Mikami - JAV Profile', 'javdatabase'), 'Yua Mikami');
assert.equal(cleanSiteName('Videos Starring Mikami Yua', 'javlibrary'), 'Mikami Yua');
assert.equal(cleanSiteName('三上悠亜のビデオ', 'javlibrary'), '三上悠亜');
assert.equal(cleanSiteName('三上悠亞的影片', 'javlibrary'), '三上悠亞');
assert.equal(cleanSiteName('三上悠亜 - 作品', 'javbus'), '三上悠亜');

// 1b. JavDatabase JP + Alt extraction (must not swallow following lines)
assert.deepEqual(
  extractJavDatabaseExtraNames(
    'Tags: Twenties - Slim\nJP: 新ありな - Alt: Iwatani Shiki, Arina Hashimoto\nMovies Link #1 Movies Link #2',
  ),
  ['新ありな', 'Iwatani Shiki, Arina Hashimoto'],
);

// 2. Candidate generation (aliases + 2-word English swap)
assert.deepEqual(buildSearchCandidates(['Mikami Yua']), ['Mikami Yua', 'Yua Mikami']);
assert.deepEqual(
  buildSearchCandidates(['三上悠亜 (Mikami Yua)']),
  ['三上悠亜', 'Mikami Yua', 'Yua Mikami'],
);
assert.deepEqual(
  buildSearchCandidates(['三上悠亜, 鬼頭桃菜']),
  ['三上悠亜', '鬼頭桃菜'],
);

// 3. Japanese fallback URL rewriting for translated JavBus / JavLibrary pages
assert.equal(
  toJapaneseFallbackUrl('https://www.javbus.com/en/star/reg', 'javbus'),
  'https://www.javbus.com/ja/star/reg',
);
assert.equal(
  toJapaneseFallbackUrl('https://www.javbus.com/ko/uncensored/star/abc', 'javbus'),
  'https://www.javbus.com/ja/uncensored/star/abc',
);
assert.equal(
  toJapaneseFallbackUrl('https://www.javbus.com/ja/star/reg', 'javbus'),
  null,
);
assert.equal(
  toJapaneseFallbackUrl('https://www.javlibrary.com/en/vl_star.php?s=ayaa', 'javlibrary'),
  'https://www.javlibrary.com/ja/vl_star.php?s=ayaa',
);
assert.equal(
  toJapaneseFallbackUrl('https://www.javlibrary.com/ja/vl_star.php?s=ayaa', 'javlibrary'),
  null,
);

// 4. Best-match resolution
const exactEn = pickBestMatch(['Mikami Yua', 'Yua Mikami'], [
  { id: 1, name_en: 'Yua Mikami', name_jp: '三上悠亜', slug: 'yua-mikami', movie_count: 100 },
  { id: 2, name_en: 'Yua Mikami Clone', name_jp: '', slug: 'yua-mikami-clone', movie_count: 10 },
]);
assert.equal(exactEn.slug, 'yua-mikami');

const exactJp = pickBestMatch(['三上悠亜'], [
  { id: 1, name_en: 'Yua Mikami', name_jp: '三上悠亜', slug: 'yua-mikami', movie_count: 100 },
]);
assert.equal(exactJp.slug, 'yua-mikami');

const singleHit = pickBestMatch(['Mikami'], [
  { id: 1, name_en: 'Yua Mikami', name_jp: '三上悠亜', slug: 'yua-mikami', movie_count: 100 },
]);
assert.equal(singleHit.slug, 'yua-mikami');

const ambiguous = pickBestMatch(['Yua'], [
  { id: 1, name_en: 'Yua Mikami', name_jp: '三上悠亜', slug: 'yua-mikami', movie_count: 100 },
  { id: 2, name_en: 'Yua Aida', name_jp: 'あいだゆあ', slug: 'yua-aida', movie_count: 50 },
]);
assert.equal(ambiguous, null);

// 5. End-to-end URL resolution (swapped English name succeeds on 2nd API call)
const calls = [];
const resolvedSwapped = await resolveTargetUrl(['Mikami Yua', 'Yua Mikami'], async (q) => {
  calls.push(q);
  if (q === 'Yua Mikami') {
    return [{ id: 1, name_en: 'Yua Mikami', name_jp: '三上悠亜', slug: 'yua-mikami', movie_count: 100 }];
  }
  return [];
});
assert.deepEqual(calls, ['Mikami Yua', 'Yua Mikami']);
assert.equal(resolvedSwapped, 'https://www.similarjav.com/actress/yua-mikami');

// 6. JavBus /en/star/reg machine-translated name recovers via same-origin Japanese fallback
const jbCalls = [];
const resolvedJavBusEn = await resolveTargetUrl(
  ['Bi valley Akari'],
  async (q) => {
    jbCalls.push(q);
    if (q === '美谷朱里') {
      return [{ id: 42, name_en: 'Akari Mitani', name_jp: '美谷朱里', slug: 'akari-mitani', movie_count: 120 }];
    }
    return [];
  },
  async () => ['美谷朱里'],
);
assert.deepEqual(jbCalls, ['Bi valley Akari', '美谷朱里']);
assert.equal(resolvedJavBusEn, 'https://www.similarjav.com/actress/akari-mitani');

// 7. Fallback when ambiguous
const resolvedFallback = await resolveTargetUrl(['Yua'], async () => [
  { id: 1, name_en: 'Yua Mikami', name_jp: '三上悠亜', slug: 'yua-mikami', movie_count: 100 },
  { id: 2, name_en: 'Yua Aida', name_jp: 'あいだゆあ', slug: 'yua-aida', movie_count: 50 },
]);
assert.equal(resolvedFallback, 'https://www.similarjav.com/actresses?q=Yua');

// 8. Fallback when API returns empty / times out
const resolvedEmpty = await resolveTargetUrl(['Unknown Name'], async () => []);
assert.equal(resolvedEmpty, 'https://www.similarjav.com/actresses?q=Unknown%20Name');

console.log('ALL_USERSCRIPT_TESTS_PASSED');
