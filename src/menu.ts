import talabatData from "./data/talabat-drinkat-menu.json";

export type MenuItem = {
  /** تعريف طلبات للصنف */
  id: string;
  name: string;
  /** جزء بارز للعرض؛ يُستمد من الوصف عند الطول */
  tagline: string;
  description: string;
  category: string;
  imageUrl: string;
  /** أسعار المنصة؛ قد تكون ٠ عند اختيارات مطلوبة قبل السعر النهائي */
  priceJod?: number;
};

type TalabatRow = {
  talabatItemId: number;
  name: string;
  description: string;
  price: number;
  sectionName: string | null;
  originalSection?: string | null;
  originalImage?: string | null;
  image?: string | null;
};

function cleanUrl(raw: string | null | undefined): string | null {
  if (raw == null || String(raw).trim() === "") return null;
  return String(raw).replaceAll("&amp;", "&").trim();
}

function sizedTalabatImage(item: TalabatRow): string {
  const base =
    cleanUrl(item.originalImage) ?? cleanUrl(item.image);
  const fallback = "/logo.png";
  if (!base) return fallback;
  try {
    const u = new URL(base);
    u.searchParams.set("width", "720");
    return u.toString();
  } catch {
    return base;
  }
}

function whitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** سطر ظاهر بخط أكبر؛ نختصر الوصف بحكمة إذا كان طويلاً */
function taglineFromDescription(desc: string): string {
  const t = whitespace(desc);
  if (!t) return "";
  const firstChunk = t.split(/(?<=[.!?؟।])\s+/)[0]?.trim() ?? t;
  const headline = firstChunk.length > 260 ? firstChunk.slice(0, 257).trimEnd() + "…" : firstChunk;
  if (headline.length <= 280) return headline;
  const cut = t.slice(0, 267).trimEnd();
  const i = cut.lastIndexOf(" ");
  return (i > 140 ? cut.slice(0, i) : cut) + "…";
}

function mapTalabatItem(row: TalabatRow): MenuItem {
  const desc = whitespace(row.description ?? "");
  const category =
    whitespace(row.sectionName ?? "") ||
    whitespace(row.originalSection ?? "") ||
    "القائمة";
  const name = whitespace(row.name);

  const priceOk = typeof row.price === "number" && row.price > 0;

  return {
    id: String(row.talabatItemId),
    name,
    tagline: taglineFromDescription(desc) || name,
    description: desc || name,
    category,
    imageUrl: sizedTalabatImage(row),
    priceJod: priceOk ? row.price : undefined,
  };
}

const rawItems = (talabatData.items ?? []) as unknown as TalabatRow[];

export const DRINKAT_MENU: MenuItem[] = rawItems.map(mapTalabatItem);

export const TALABAT_MENU_META = {
  sourceUrl: talabatData.sourceUrl,
  scrapedAt: talabatData.scrapedAt,
  branch: talabatData.branch,
  restaurantName: talabatData.restaurant.name,
} as const;

function fnv1a(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function combineFaceWeatherTime(args: {
  faceSignature: string;
  temperatureC: number;
  weatherCode: number;
  hourAmman: number;
}): MenuItem {
  if (!DRINKAT_MENU.length)
    throw new Error("القائمة فارغة. شغّل npm run scrape-menu ثم أعد المحاولة.");
  let h = fnv1a(args.faceSignature);
  h ^= fnv1a(String(Math.round(args.temperatureC * 10)));
  h ^= args.weatherCode * 2654435761;
  h ^= args.hourAmman * 97531;
  const idx = Math.abs(h) % DRINKAT_MENU.length;
  return DRINKAT_MENU[idx]!;
}
