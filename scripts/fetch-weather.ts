import { writeFileSync } from "fs";
import { join } from "path";
import { fileURLToPath } from "url";
import type { ForecastItem, PrecipRange, WeatherType } from "../src/lib/weather";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

// 気象庁ホームページの天気分布予報が読み込むデータ。公式の API ではないので、形が変わったら失敗させる
const BASE_URL = "https://www.jma.go.jp/bosai/jmatile/data/wdist";

// 東京の緯度経度
const LAT = 35.68;
const LON = 139.69;

// 今日の 3〜24 時（3時間ごと）
const HOURS = [3, 6, 9, 12, 15, 18, 21, 24];

const WEATHER_LEVELS: Record<string, WeatherType> = {
  Clear: "clear",
  Cloudy: "cloudy",
  Rain: "rain",
  "Rain/snow": "rainSnow",
  Snow: "snow",
};

const PRECIP_LEVELS: Record<string, PrecipRange> = {
  "1<=mm<5": { min: 1, max: 5 },
  "5<=mm<10": { min: 5, max: 10 },
  "10<=mm<15": { min: 10, max: 15 },
  "15<=mm<20": { min: 15, max: 20 },
  "20<=mm": { min: 20, max: null },
};

// どの多角形にも入らない地点は 1mm 未満
const PRECIP_BELOW_1MM: PrecipRange = { min: 0, max: 1 };

type TargetTime = { basetime: string; validtime: string; elements: string[] };

type Feature = {
  geometry:
    | { type: "Polygon"; coordinates: number[][][] }
    | { type: "MultiPolygon"; coordinates: number[][][][] }
    | { type: "Point"; coordinates: number[] };
  properties: { level?: string; value?: string };
};

type FeatureCollection = { features: Feature[] };

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`JMA error: ${res.status} ${url}`);
  return res.json() as Promise<T>;
}

function inRing(ring: number[][], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

// 離れた区域も1つの Polygon の輪として並んでいるので、全部の輪で偶奇を数える
function containsPoint(feature: Feature, x: number, y: number): boolean {
  const g = feature.geometry;
  const rings =
    g.type === "Polygon" ? g.coordinates : g.type === "MultiPolygon" ? g.coordinates.flat() : [];
  return rings.filter((ring) => inRing(ring, x, y)).length % 2 === 1;
}

// 地点を含む多角形の level。どれにも入らなければ null
function levelAt(fc: FeatureCollection): string | null {
  const hit = fc.features.find((f) => containsPoint(f, LON, LAT));
  return hit?.properties.level ?? null;
}

function readWeather(fc: FeatureCollection): WeatherType | null {
  const level = levelAt(fc);
  if (level === null || level === "NoData") return null;
  const type = WEATHER_LEVELS[level];
  if (!type) throw new Error(`Unknown weather level: ${level}`);
  return type;
}

function readPrecip(fc: FeatureCollection): PrecipRange | null {
  const level = levelAt(fc);
  if (level === null) return PRECIP_BELOW_1MM;
  if (level === "NoData") return null;
  const range = PRECIP_LEVELS[level];
  if (!range) throw new Error(`Unknown precipitation level: ${level}`);
  return range;
}

// 点はメッシュごとに置かれているので、いちばん近い点の気温を使う
function readTemp(fc: FeatureCollection): number | null {
  let best: { d: number; value: string } | null = null;
  for (const f of fc.features) {
    if (f.geometry.type !== "Point" || f.properties.value === undefined) continue;
    const [x, y] = f.geometry.coordinates;
    const d = Math.hypot(x - LON, y - LAT);
    if (!best || d < best.d) best = { d, value: f.properties.value };
  }
  // メッシュは 5km 四方。0.1度より近い点がなければ、形が変わったとみなす
  if (!best || best.d > 0.1) throw new Error("No temperature point near Tokyo");
  const temp = Number(best.value);
  return Number.isFinite(temp) ? temp : null;
}

// 日本時間の今日の h 時を、validtime の形（UTC の yyyyMMddHHmmss）にする
function toValidtime(h: number): string {
  const jstNow = new Date(Date.now() + 9 * 3600_000);
  const jstMidnight =
    Date.UTC(jstNow.getUTCFullYear(), jstNow.getUTCMonth(), jstNow.getUTCDate()) -
    9 * 3600_000;
  return new Date(jstMidnight + h * 3600_000)
    .toISOString()
    .replace(/[-:T]/g, "")
    .slice(0, 14);
}

async function main() {
  const targetTimes = await getJson<TargetTime[]>(`${BASE_URL}/targetTimes.json`);

  // 同じ時刻に複数の発表があれば、新しいほうを使う
  const latest = new Map<string, TargetTime>();
  for (const t of targetTimes) {
    const prev = latest.get(t.validtime);
    if (!prev || t.basetime > prev.basetime) latest.set(t.validtime, t);
  }

  const hourly: ForecastItem[] = await Promise.all(
    HOURS.map(async (hour) => {
      const t = latest.get(toValidtime(hour));
      if (!t) return { hour, temp: null, precip: null, weather: null };

      const load = (element: string) =>
        getJson<FeatureCollection>(
          `${BASE_URL}/${t.basetime}/none/${t.validtime}/surf/${element}/data.geojson`,
        );
      const has = (element: string) => t.elements.includes(element);

      const [temp, weather, precip] = await Promise.all([
        has("temp_point") ? load("temp_point").then(readTemp) : null,
        has("wm") ? load("wm").then(readWeather) : null,
        has("r3") ? load("r3").then(readPrecip) : null,
      ]);
      return { hour, temp, precip, weather };
    }),
  );

  // 1つも取れなければ、データの形が変わったとみなして失敗させる（空のページを出さない）
  if (hourly.every((item) => item.temp === null && item.weather === null)) {
    throw new Error("No forecast data for today");
  }

  const output = {
    updatedAt: new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" }),
    hourly,
  };

  // JSON出力
  writeFileSync(
    join(__dirname, "../src/data/weather.json"),
    JSON.stringify(output, null, 2),
  );

  console.log("weather.json saved.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
