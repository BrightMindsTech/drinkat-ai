const AMMAN_LAT = 31.9539;
const AMMAN_LON = 35.9106;

export type JordanWeatherSnapshot = {
  temperatureC: number;
  weatherCode: number;
  label: string;
  fetchedAt: string;
};

/** وصف مختصر ومفهوم لحالة الطقس (رمز WMO من Open‑Meteo). */
const WMO_AR: Record<number, string> = {
  0: "سماء صافية",
  1: "صافٍ عموماً",
  2: "غائم جزئياً",
  3: "غائم",
  45: "ضباب",
  48: "ضباب داكن أو جليدي",
  51: "رذاذ خفيف",
  53: "رذاذ متوسط",
  55: "رذاذ كثيف",
  56: "رذاذ متجمد خفيف",
  61: "مطر خفيف",
  63: "مطر متوسط",
  65: "مطر غزير",
  66: "مطر متجمد",
  71: "ثلج خفيف",
  73: "ثلج متوسط",
  77: "حبات ثلج",
  80: "زخّات مطر متقطّعة",
  81: "زخّات مطر متوسطة",
  82: "زخّات مطر غزيرة",
  85: "زخّات ثلج",
  86: "زخّات ثلج غزيرة",
  95: "عاصفة رعدية",
  96: "عاصفة رعدية مع بَرَد خفيف",
};

function labelFromCode(code: number): string {
  return WMO_AR[code] ?? `حالة جوّ (${code})`;
}

export async function fetchJordanWeather(): Promise<JordanWeatherSnapshot> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(AMMAN_LAT));
  url.searchParams.set("longitude", String(AMMAN_LON));
  url.searchParams.set("timezone", "Asia/Amman");
  url.searchParams.set("current", "temperature_2m,weather_code");

  let res: Response;
  try {
    res = await fetch(url.toString());
  } catch {
    throw new Error(
      "تعذّر الوصول إلى خدمة الطقس. تحقّق من الاتصال بالإنترنت وحاول مجدداً.",
    );
  }

  if (!res.ok)
    throw new Error(
      `خدمة الطقس لم ترجع بياناً صحيحاً (رمز ${res.status}). حاول لاحقاً.`,
    );

  let data: {
    current: { temperature_2m: number; weather_code: number; time: string };
  };
  try {
    data = (await res.json()) as typeof data;
  } catch {
    throw new Error("تعذّر قراءة بيانات الطقس الواردة. حاول مجدداً.");
  }

  const code = data.current.weather_code;
  return {
    temperatureC: data.current.temperature_2m,
    weatherCode: code,
    label: labelFromCode(code),
    fetchedAt: data.current.time,
  };
}

export function formatAmmanTime(now = new Date()): string {
  return new Intl.DateTimeFormat("ar-JO", {
    timeZone: "Asia/Amman",
    weekday: "long",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    numberingSystem: "latn",
  }).format(now);
}

export function ammanHour(now = new Date()): number {
  const parts = new Intl.DateTimeFormat("ar-JO", {
    timeZone: "Asia/Amman",
    hour: "numeric",
    hourCycle: "h23",
    numberingSystem: "latn",
  }).formatToParts(now);
  const hour = parts.find((p) => p.type === "hour")?.value ?? "12";
  return Number.parseInt(hour, 10);
}
