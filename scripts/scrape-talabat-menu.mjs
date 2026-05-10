#!/usr/bin/env node
/**
 * يجلب قائمة Drinkat من صفحة طلبات SSR ويخرج JSON.
 * المصدر العامّة: Talabat تنشر البيانات داخل script#__NEXT_DATA__.
 *
 * تشغيل:
 *   node scripts/scrape-talabat-menu.mjs           # العربي (تلقائي)
 *   node scripts/scrape-talabat-menu.mjs --en      # الإنجليزية
 */

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const BRANCH_ID = "769023";
const AREA_AID = "4930";

const URL_AR = `https://www.talabat.com/ar/jordan/restaurant/${BRANCH_ID}/drinkat?aid=${AREA_AID}`;
const URL_EN = `https://www.talabat.com/jordan/restaurant/${BRANCH_ID}/drinkat?aid=${AREA_AID}`;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, "..", "src", "data", "talabat-drinkat-menu.json");

function cleanTalabatImageUrl(raw) {
  if (!raw) return null;
  return String(raw).replaceAll("&amp;", "&").trim();
}

async function main() {
  const useEn = process.argv.includes("--en");
  const pageUrl = useEn ? URL_EN : URL_AR;
  const lang = useEn ? "en-JO" : "ar-JO";

  const res = await fetch(pageUrl, {
    headers: {
      "user-agent":
        "Mozilla/5.0 (compatible; DrinkatAI-scraper/1.0; +local dev snapshot)",
      "accept-language": lang + ",ar;q=0.9,en;q=0.8",
    },
  });

  if (!res.ok) {
    console.error(`فشل التحميل: HTTP ${res.status}`);
    process.exit(1);
  }

  const html = await res.text();
  const m = html.match(
    /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/,
  );
  if (!m) {
    console.error("لم نجد __NEXT_DATA__ — صفحة طلبات تغيّرت البنية.");
    process.exit(1);
  }

  const next = JSON.parse(m[1]);
  const menuState = next?.props?.pageProps?.initialMenuState;
  if (!menuState?.menuData) {
    console.error("initialMenuState.menuData مش موجود.");
    process.exit(1);
  }

  const { restaurant, menuData, area } = menuState;

  const currency = menuState?.currentCountry?.currency ?? "JOD";

  const mapped = menuData.items.map((it) => ({
    talabatItemId: it.id,
    name: it.name,
    description: (it.description ?? "").trim(),
    price: it.price,
    oldPrice: it.oldPrice,
    currency,
    sectionId: it.sectionId,
    sectionName: it.sectionName,
    originalSection: it.originalSection,
    image: cleanTalabatImageUrl(it.image),
    originalImage: cleanTalabatImageUrl(it.originalImage),
    hasChoices: !!it.hasChoices,
    rating: it.rating,
    isWithImage: !!it.isWithImage,
  }));

  /** طلبات بتكرّر الصنف بأقسام متعددة — ننشئ قاموس واحدة لكل تعريف. */
  const byId = new Map();
  for (const row of mapped) {
    if (!byId.has(row.talabatItemId)) byId.set(row.talabatItemId, row);
  }
  const items = [...byId.values()];

  const categorySummaries = (menuData.categories ?? []).map((c) => ({
    id: c.id,
    name: c.name,
  }));

  const payload = {
    sourceUrl: pageUrl,
    language: lang,
    scrapedAt: new Date().toISOString(),
    restaurant: {
      talabatRestaurantId: restaurant.id,
      name: restaurant.name,
      cuisine: restaurant.cuisineString,
      logo: restaurant.logo,
      heroImage: restaurant.heroImage,
    },
    branch: area
      ? {
          talabatBranchIdInUrl: BRANCH_ID,
          areaId: AREA_AID,
          areaName: area.name,
        }
      : null,
    categories: categorySummaries,
    itemCount: items.length,
    items,
  };

  await fs.mkdir(path.dirname(OUT), { recursive: true });
  await fs.writeFile(OUT, JSON.stringify(payload, null, 2), "utf8");
  console.log(`تم ✓ كتبنا ${items.length} صنف → ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
