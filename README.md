# SimilarJAV Quick Lookup (Userscript)

A lightweight, privacy-friendly Tampermonkey / Violentmonkey userscript that adds a **`Find Similar on SimilarJAV ↗`** button to actress profile pages on major JAV databases.

Built for [SimilarJAV](https://www.similarjav.com/) — a free, ad-free, metadata-only JAV actress similarity and discovery engine covering 5,500+ actresses and 61,000+ titles.

## What It Does

When you view an actress profile on a supported site, this script adds a single non-intrusive button next to the performer's name:

- **Smart direct jump**: On click, queries SimilarJAV's read-only search API (`/api/search`) and opens the matched actress page (`/actress/<slug>`) directly.
- **Handles name order & aliases**: Automatically retries English name order swaps (e.g., `Mikami Yua` ↔ `Yua Mikami`) and splits Japanese/alias names.
- **Safe fallback**: If there is no exact match or the request times out, opens SimilarJAV search results (`/actresses?q=...`) so you can pick manually.
- **Zero background requests**: Makes **no network requests on page load**—only sends the performer's name to SimilarJAV when you click the button. No tracking, no ads, no data collection.

## Supported Sites

| Site | Page Type |
|---|---|
| **JavDatabase** | `javdatabase.com/idols/*` |
| **JavLibrary** | `*.javlibrary.com/*/vl_star.php*` |
| **JavDB** | `javdb.com/actors/*` |
| **JavBus** | `javbus.com/star/*` & `/uncensored/star/*` |

## Installation

1. Install a userscript manager browser extension:
   - [Tampermonkey](https://www.tampermonkey.net/) (Chrome, Edge, Firefox, Safari)
   - [Violentmonkey](https://violentmonkey.github.io/) (Chrome, Edge, Firefox)
2. Install **`similarjav-quick-lookup.user.js`**:
   - From [Sleazy Fork](https://sleazyfork.org/en/scripts/612971-similarjav-quick-lookup) (recommended for automatic updates), or
   - Direct install from GitHub: [Install `similarjav-quick-lookup.user.js`](https://raw.githubusercontent.com/SimilarJAV/similarjav-userscript/main/similarjav-quick-lookup.user.js)

## Explore More on SimilarJAV

- [Similar Actresses Database](https://www.similarjav.com/) — Rank similar actresses by genre-vector overlap
- [Genre Recommender](https://www.similarjav.com/recommend) — Find top performers matching multiple genres
- [Actress Blender](https://www.similarjav.com/blend) — Mix 2+ favorite actresses with custom weights
- [Side-by-Side Compare](https://www.similarjav.com/compare) — Compare shared genres, studios, and filmography stats

## Local Tests

```bash
node tests/test_logic.mjs
```

---

## 中文简介

**SimilarJAV Quick Lookup** 是一个极简、无追踪的油猴（Tampermonkey / Violentmonkey）用户脚本。

- 在 **JavDatabase、JavLibrary、JavDB、JavBus** 的女优详情页名字旁插入一个 **`Find Similar on SimilarJAV ↗`** 按钮；
- 仅在你点击按钮时，按需查询 [SimilarJAV](https://www.similarjav.com/) 只读检索接口：精准命中则直达对应女优的相似推荐页，未精确命中则自动跳转到站内搜索列表；
- 页面加载时不发任何后台请求，不包含广告或统计代码。

## License

[MIT](./LICENSE)
