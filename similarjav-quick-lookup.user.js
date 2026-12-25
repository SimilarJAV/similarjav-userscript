// ==UserScript==
// @name         SimilarJAV Quick Lookup
// @namespace    https://www.similarjav.com/
// @version      1.0.0
// @description  Adds a "Find Similar on SimilarJAV" button on actress profile pages across JavDatabase, JavLibrary, JavDB, and JavBus.
// @author       SimilarJAV
// @license      MIT
// @homepageURL  https://www.similarjav.com/
// @supportURL   https://github.com/SimilarJAV/similarjav-userscript/issues
// @match        https://www.javdatabase.com/idols/*
// @match        https://javdatabase.com/idols/*
// @match        https://*.javlibrary.com/*/vl_star.php*
// @match        https://*.javlibrary.com/vl_star.php*
// @match        https://javdb.com/actors/*
// @match        https://*.javdb.com/actors/*
// @match        https://www.javbus.com/star/*
// @match        https://javbus.com/star/*
// @match        https://www.javbus.com/*/star/*
// @match        https://javbus.com/*/star/*
// @match        https://www.javbus.com/uncensored/star/*
// @match        https://javbus.com/uncensored/star/*
// @match        https://www.javbus.com/*/uncensored/star/*
// @match        https://javbus.com/*/uncensored/star/*
// @grant        GM_xmlhttpRequest
// @grant        GM_openInTab
// @connect      www.similarjav.com
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  const SIMILARJAV_ORIGIN = 'https://www.similarjav.com';
  const BUTTON_ID = 'similarjav-quick-lookup-btn';
  const REQUEST_TIMEOUT_MS = 5000;
  const MAX_API_ATTEMPTS = 4;

  function normalizeForCompare(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/['’`.()\-_]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function cleanSiteName(raw, siteKey) {
    let text = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!text) return '';

    if (siteKey === 'javdatabase') {
      text = text
        .replace(/\s*[-|–—]\s*JAV\s*(Profile|Database|Idol).*$/i, '')
        .replace(/\s+JAV\s+Profile$/i, '')
        .trim();
    } else if (siteKey === 'javlibrary') {
      text = text
        .replace(/^Videos\s+Starring\s+/i, '')
        .replace(/の(?:ビデオ|DVD|作品).*$/u, '')
        .replace(/的(?:影片|作品).*$/u, '')
        .trim();
    } else if (siteKey === 'javbus') {
      text = text
        .replace(/\s*[-|–—]\s*(?:女優|女优|作品|Movies|JavBus).*$/i, '')
        .trim();
    } else if (siteKey === 'javdb') {
      text = text
        .replace(/\s*[-|–—]\s*JavDB.*$/i, '')
        .trim();
    }

    return text;
  }

  function extractJavDatabaseExtraNames(text) {
    const extras = [];
    const lines = String(text || '')
      .split(/\r?\n/)
      .map((line) => line.replace(/[ \t]+/g, ' ').trim())
      .filter(Boolean);

    for (const line of lines) {
      const jpMatch = line.match(/\bJP:\s*([^-\n|]+?)(?=\s*[-|]\s*Alt:|$)/i);
      if (jpMatch && jpMatch[1]) {
        const jp = jpMatch[1].trim();
        if (jp && jp !== '?' && jp.length <= 40) extras.push(jp);
      }
      const altMatch = line.match(/\bAlt:\s*([^|\n]+)/i);
      if (altMatch && altMatch[1]) {
        const alt = altMatch[1].trim();
        if (alt && alt !== '?' && alt.length <= 120) extras.push(alt);
      }
    }
    return extras;
  }

  function buildSearchCandidates(rawNames) {
    const ordered = [];
    const seen = new Set();

    function push(value) {
      const cleaned = String(value || '').replace(/\s+/g, ' ').trim();
      if (!cleaned) return;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      ordered.push(cleaned);
    }

    function pushWithOrderSwap(value) {
      push(value);
      // Many sites use "Surname Given" (e.g. "Mikami Yua") while SimilarJAV uses "Given Surname" ("Yua Mikami").
      const asciiWords = String(value || '').trim().split(/\s+/);
      if (asciiWords.length === 2 && asciiWords.every((w) => /^[A-Za-z][A-Za-z'-]*$/.test(w))) {
        push(`${asciiWords[1]} ${asciiWords[0]}`);
      }
    }

    for (const raw of rawNames) {
      const base = String(raw || '').replace(/\s+/g, ' ').trim();
      if (!base) continue;

      // Extract parenthetical aliases: "Name A (Name B)" -> ["Name A", "Name B"]
      const parenMatches = [];
      const withoutParens = base
        .replace(/[（(]([^()（）]+)[)）]/g, (_, inner) => {
          parenMatches.push(inner);
          return ' ';
        })
        .replace(/\s+/g, ' ')
        .trim();

      const segments = [withoutParens, ...parenMatches]
        .flatMap((part) => part.split(/[,，、/|]+/))
        .map((s) => s.trim())
        .filter(Boolean);

      for (const seg of segments) {
        pushWithOrderSwap(seg);
      }
    }

    return ordered;
  }

  function pickBestMatch(candidates, results) {
    if (!Array.isArray(results) || results.length === 0) return null;

    const normalizedCandidates = candidates.map(normalizeForCompare).filter(Boolean);
    for (const cand of normalizedCandidates) {
      const exact = results.find((row) => {
        if (!row || !row.slug) return false;
        const en = normalizeForCompare(row.name_en);
        const jp = normalizeForCompare(row.name_jp);
        return (en && en === cand) || (jp && jp === cand);
      });
      if (exact) return exact;
    }

    if (results.length === 1 && results[0] && results[0].slug) {
      return results[0];
    }

    return null;
  }

  function toJapaneseFallbackUrl(href, siteKey) {
    try {
      const u = new URL(href);
      if (siteKey === 'javbus') {
        // JavBus English/Korean modes machine-translate kanji names (e.g. 美谷朱里 -> "Bi valley Akari").
        if (/^\/(en|ko)\/(uncensored\/)?star\/[^/]+/i.test(u.pathname)) {
          u.pathname = u.pathname.replace(/^\/(en|ko)\//i, '/ja/');
          return u.toString();
        }
      } else if (siteKey === 'javlibrary') {
        if (/^\/(en|cn|tw)\/vl_star\.php/i.test(u.pathname)) {
          u.pathname = u.pathname.replace(/^\/(en|cn|tw)\//i, '/ja/');
          return u.toString();
        }
      }
    } catch (_) {
      return null;
    }
    return null;
  }

  function extractHeadingForSite(doc, siteKey) {
    if (siteKey === 'javdatabase') {
      return (
        doc.querySelector('h1.idol-name') ||
        doc.querySelector('h1.entry-title') ||
        doc.querySelector('h1.page-title') ||
        doc.querySelector('main h1') ||
        doc.querySelector('h1')
      );
    }
    if (siteKey === 'javlibrary') {
      return (
        doc.querySelector('#rightcolumn .boxtitle') ||
        doc.querySelector('.boxtitle') ||
        doc.querySelector('h1')
      );
    }
    if (siteKey === 'javdb') {
      return (
        doc.querySelector('.actor-section-name') ||
        doc.querySelector('h2.title .actor-section-name') ||
        doc.querySelector('h2.title') ||
        doc.querySelector('h1')
      );
    }
    if (siteKey === 'javbus') {
      return (
        doc.querySelector('.avatar-box .photo-info .pb10') ||
        doc.querySelector('.avatar-box .pb10') ||
        doc.querySelector('.star-name') ||
        doc.querySelector('h4')
      );
    }
    return null;
  }

  function detectSiteContext(loc, doc) {
    const host = loc.hostname.toLowerCase();
    const path = loc.pathname;

    // 1. JavDatabase: /idols/<slug>/ (skip index /idols/ and pagination /idols/page/2/)
    if (host.includes('javdatabase.com') && /^\/idols\/(?!page\/)[^/]+\/?$/i.test(path)) {
      const heading = extractHeadingForSite(doc, 'javdatabase');
      if (!heading) return null;
      const slugPart = decodeURIComponent(path.replace(/^\/idols\//i, '').replace(/\/+$/, ''));
      const slugFallback = slugPart.replace(/-/g, ' ');
      const names = [];
      if (heading.textContent) names.push(cleanSiteName(heading.textContent, 'javdatabase'));
      if (heading.parentElement && heading.parentElement.textContent) {
        names.push(...extractJavDatabaseExtraNames(heading.parentElement.textContent));
      }
      if (slugFallback) names.push(slugFallback);
      return { siteKey: 'javdatabase', anchor: heading, rawNames: names, href: loc.href };
    }

    // 2. JavLibrary: /*/vl_star.php?s=...
    if (host.includes('javlibrary.com') && path.includes('vl_star.php')) {
      const heading = extractHeadingForSite(doc, 'javlibrary');
      if (!heading) return null;
      const cleaned = cleanSiteName(heading.textContent, 'javlibrary');
      return { siteKey: 'javlibrary', anchor: heading, rawNames: [cleaned], href: loc.href };
    }

    // 3. JavDB: /actors/<id>
    if (host.includes('javdb') && /^\/actors\/[^/]+/i.test(path)) {
      const heading = extractHeadingForSite(doc, 'javdb');
      if (!heading) return null;
      const cleaned = cleanSiteName(heading.textContent, 'javdb');
      return { siteKey: 'javdb', anchor: heading, rawNames: [cleaned], href: loc.href };
    }

    // 4. JavBus: /star/<id> or /uncensored/star/<id>
    if (host.includes('javbus') && /\/star\/[^/]+/i.test(path)) {
      const heading = extractHeadingForSite(doc, 'javbus');
      if (!heading) return null;
      const cleaned = cleanSiteName(heading.textContent, 'javbus');
      return { siteKey: 'javbus', anchor: heading, rawNames: [cleaned], href: loc.href };
    }

    return null;
  }

  function openExternalUrl(url) {
    if (typeof GM_openInTab === 'function') {
      GM_openInTab(url, { active: true, insert: true });
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  function querySimilarJavApi(query) {
    return new Promise((resolve) => {
      if (typeof GM_xmlhttpRequest !== 'function') {
        resolve([]);
        return;
      }
      const url = `${SIMILARJAV_ORIGIN}/api/search?q=${encodeURIComponent(query)}`;
      GM_xmlhttpRequest({
        method: 'GET',
        url,
        timeout: REQUEST_TIMEOUT_MS,
        headers: { Accept: 'application/json' },
        onload(res) {
          if (res.status >= 200 && res.status < 300) {
            try {
              const parsed = JSON.parse(res.responseText);
              resolve(Array.isArray(parsed) ? parsed : []);
              return;
            } catch (_) {
              resolve([]);
              return;
            }
          }
          resolve([]);
        },
        onerror() {
          resolve([]);
        },
        ontimeout() {
          resolve([]);
        },
      });
    });
  }

  async function fetchJapaneseNamesSameOrigin(href, siteKey) {
    const jaUrl = toJapaneseFallbackUrl(href, siteKey);
    if (!jaUrl || typeof fetch !== 'function' || typeof DOMParser !== 'function') {
      return [];
    }
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS) : null;
    try {
      const res = await fetch(jaUrl, {
        credentials: 'same-origin',
        signal: controller ? controller.signal : undefined,
      });
      if (!res.ok) return [];
      const html = await res.text();
      const parsedDoc = new DOMParser().parseFromString(html, 'text/html');
      const heading = extractHeadingForSite(parsedDoc, siteKey);
      if (!heading || !heading.textContent) return [];
      const cleaned = cleanSiteName(heading.textContent, siteKey);
      return cleaned ? buildSearchCandidates([cleaned]) : [];
    } catch (_) {
      return [];
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function resolveTargetUrl(candidates, searchFn, extraCandidatesFn) {
    let bestNonEmptyQuery = '';
    const tried = new Set();

    async function tryList(list, allCandidates) {
      for (const query of list.slice(0, MAX_API_ATTEMPTS)) {
        const key = query.toLowerCase();
        if (tried.has(key)) continue;
        tried.add(key);

        const results = await searchFn(query);
        if (results.length > 0 && !bestNonEmptyQuery) {
          bestNonEmptyQuery = query;
        }
        const match = pickBestMatch(allCandidates, results);
        if (match && match.slug) {
          return `${SIMILARJAV_ORIGIN}/actress/${encodeURIComponent(match.slug)}`;
        }
      }
      return null;
    }

    const directHit = await tryList(candidates, candidates);
    if (directHit) return directHit;

    // If the current page is in a translated language (e.g. JavBus /en/ machine-translated names),
    // fetch the same-origin Japanese page on demand to recover the real Japanese name.
    if (typeof extraCandidatesFn === 'function') {
      const extraCandidates = await extraCandidatesFn();
      if (Array.isArray(extraCandidates) && extraCandidates.length > 0) {
        const combined = [...extraCandidates, ...candidates];
        const extraHit = await tryList(extraCandidates, combined);
        if (extraHit) return extraHit;
        if (!bestNonEmptyQuery) {
          bestNonEmptyQuery = extraCandidates[0];
        }
      }
    }

    const fallbackQuery = bestNonEmptyQuery || candidates[0] || '';
    if (!fallbackQuery) return `${SIMILARJAV_ORIGIN}/actresses`;
    return `${SIMILARJAV_ORIGIN}/actresses?q=${encodeURIComponent(fallbackQuery)}`;
  }

  function createLookupButton(candidates, ctx) {
    const btn = document.createElement('button');
    btn.id = BUTTON_ID;
    btn.type = 'button';
    btn.textContent = 'Find Similar on SimilarJAV ↗';
    btn.title = `Find actresses similar to ${candidates[0]} on SimilarJAV`;

    const baseStyle = {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '4px',
      marginLeft: '10px',
      padding: '4px 10px',
      fontSize: '12px',
      fontWeight: '600',
      lineHeight: '1.35',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      color: '#ffffff',
      backgroundColor: '#1f2937',
      border: '1px solid #4b5563',
      borderRadius: '6px',
      cursor: 'pointer',
      verticalAlign: 'middle',
      textDecoration: 'none',
      userSelect: 'none',
      boxSizing: 'border-box',
      transition: 'background-color 0.15s ease, opacity 0.15s ease',
    };

    if (ctx.siteKey === 'javdatabase') {
      Object.assign(baseStyle, {
        marginLeft: '0',
        padding: '5px 12px',
        fontSize: '13px',
      });
    } else if (ctx.siteKey === 'javlibrary') {
      Object.assign(baseStyle, {
        marginLeft: '8px',
        padding: '2px 8px',
        fontSize: '11px',
        lineHeight: '1.2',
        borderRadius: '4px',
      });
    } else if (ctx.siteKey === 'javbus') {
      Object.assign(baseStyle, {
        display: 'flex',
        width: '100%',
        marginLeft: '0',
        marginTop: '6px',
        marginBottom: '4px',
        padding: '4px 8px',
        fontSize: '12px',
        whiteSpace: 'normal',
        textAlign: 'center',
      });
    }

    Object.assign(btn.style, baseStyle);

    btn.addEventListener('mouseenter', () => {
      if (!btn.disabled) btn.style.backgroundColor = '#111827';
    });
    btn.addEventListener('mouseleave', () => {
      if (!btn.disabled) btn.style.backgroundColor = '#1f2937';
    });

    btn.addEventListener('click', async (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (btn.disabled) return;

      const originalLabel = btn.textContent;
      btn.disabled = true;
      btn.style.opacity = '0.7';
      btn.textContent = 'Searching SimilarJAV…';

      try {
        const extraFetcher = () => fetchJapaneseNamesSameOrigin(ctx.href, ctx.siteKey);
        const targetUrl = await resolveTargetUrl(candidates, querySimilarJavApi, extraFetcher);
        openExternalUrl(targetUrl);
      } catch (_) {
        const fallback = `${SIMILARJAV_ORIGIN}/actresses?q=${encodeURIComponent(candidates[0] || '')}`;
        openExternalUrl(fallback);
      } finally {
        btn.disabled = false;
        btn.style.opacity = '1';
        btn.textContent = originalLabel;
      }
    });

    return btn;
  }

  function mountButton() {
    if (document.getElementById(BUTTON_ID)) return;
    const ctx = detectSiteContext(window.location, document);
    if (!ctx || !ctx.anchor) return;

    const candidates = buildSearchCandidates(ctx.rawNames);
    if (candidates.length === 0) return;

    const btn = createLookupButton(candidates, ctx);

    if (ctx.siteKey === 'javdatabase') {
      const wrap = document.createElement('div');
      wrap.style.margin = '4px 0 10px 0';
      wrap.appendChild(btn);
      ctx.anchor.insertAdjacentElement('afterend', wrap);
      return;
    }

    ctx.anchor.appendChild(btn);
  }

  // Export pure helpers when loaded under Node.js for unit testing.
  if (typeof window === 'undefined' && typeof module !== 'undefined' && module.exports) {
    module.exports = {
      normalizeForCompare,
      cleanSiteName,
      extractJavDatabaseExtraNames,
      buildSearchCandidates,
      pickBestMatch,
      toJapaneseFallbackUrl,
      resolveTargetUrl,
    };
    return;
  }

  mountButton();
})();
