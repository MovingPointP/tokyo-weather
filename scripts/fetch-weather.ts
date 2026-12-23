import { writeFileSync } from "fs";
import { join } from "path";
import { fileURLToPath } from "url";
import type { ForecastItem, WeatherType } from "../src/lib/weather";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

// 気象庁ホームページの天気分布予報が読み込むデータ。公式の API ではないので、形が変わったら失敗させる
const BASE_URL = "https://www.jma.go.jp/bosai/jmatile/data/wdist";

// 東京の緯度経度
const LAT = 35.68;
const LON = 139.69;

// 表にする日の 3〜24 時（3時間ごと）
const HOURS = [3, 6, 9, 12, 15, 18, 21, 24];

// この時刻（日本時間）以降に動いたら、翌日の表を作る
const NEXT_DAY_FROM_HOUR = 21;

const WEATHER_LEVELS: Record<string, WeatherType> = {
  Clear: "clear",
  Cloudy: "cloudy",
  Rain: "rain",
  "Rain/snow": "rainSnow",
  Snow: "snow",
};

// 表記は気象庁の天気分布予報の解説に合わせる
const PRECIP_LEVELS: Record<string, string> = {
  "1<=mm<5": "1〜4mm",
  "5<=mm<10": "5〜9mm",
  "10<=mm<15": "10〜14mm",
  "15<=mm<20": "15〜19mm",
  "20<=mm": "20mm以上",
};

// どの多角形にも入らない地点
const NO_PRECIP = "降水なし";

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

// 地点を含む多角形の level。どれにも入らなければ null。入ったのに level がなければ形が変わったとみなす
function levelAt(fc: FeatureCollection, element: string): string | null {
  const hit = fc.features.find((f) => containsPoint(f, LON, LAT));
  if (!hit) return null;
  if (typeof hit.properties.level !== "string") throw new Error(`${element}: no level`);
  return hit.properties.level;
}

// 天気は NoData を含めて全国を覆うので、どれにも入らなければ形が変わったとみなす
function readWeather(fc: FeatureCollection): WeatherType | null {
  const level = levelAt(fc, "wm");
  if (level === null) throw new Error("wm: Tokyo is not inside any polygon");
  if (level === "NoData") return null;
  const type = WEATHER_LEVELS[level];
  if (!type) throw new Error(`wm: unknown level ${level}`);
  return type;
}

function readPrecip(fc: FeatureCollection): string | null {
  const level = levelAt(fc, "r3");
  if (level === null) return NO_PRECIP;
  if (level === "NoData") return null;
  const label = PRECIP_LEVELS[level];
  if (!label) throw new Error(`r3: unknown level ${level}`);
  return label;
}

// 点はメッシュごとに置かれているので、いちばん近い点の気温を使う
function readTemp(fc: FeatureCollection): number {
  let best: { d: number; value: unknown } | null = null;
  for (const f of fc.features) {
    if (f.geometry.type !== "Point") continue;
    const [x, y] = f.geometry.coordinates;
    const d = Math.hypot(x - LON, y - LAT);
    if (!best || d < best.d) best = { d, value: f.properties.value };
  }
  // メッシュは 5km 四方。0.1度より近い点がなければ、形が変わったとみなす
  if (!best || best.d > 0.1) throw new Error("temp_point: no point near Tokyo");
  // Number("") は 0 になるので、整数の文字列だけを受け付ける
  if (typeof best.value !== "string" || !/^-?\d+$/.test(best.value)) {
    throw new Error(`temp_point: unexpected value ${JSON.stringify(best.value)}`);
  }
  return Number(best.value);
}

// 表にする日（日本時間）の 0 時を、UTC のミリ秒で返す
function targetDayStart(): number {
  const jstNow = new Date(Date.now() + 9 * 3600_000);
  const nextDay = jstNow.getUTCHours() >= NEXT_DAY_FROM_HOUR ? 1 : 0;
  return (
    Date.UTC(jstNow.getUTCFullYear(), jstNow.getUTCMonth(), jstNow.getUTCDate() + nextDay) -
    9 * 3600_000
  );
}

// validtime の形（UTC の yyyyMMddHHmmss）
function toValidtime(dayStart: number, h: number): string {
  return new Date(dayStart + h * 3600_000)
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

  // 発表ごとの最初の対象時刻には気温しかないのが正常。それ以外で要素が欠けたら形が変わったとみなす
  const firstValidtime = new Map<string, string>();
  for (const t of targetTimes) {
    const prev = firstValidtime.get(t.basetime);
    if (!prev || t.validtime < prev) firstValidtime.set(t.basetime, t.validtime);
  }

  const dayStart = targetDayStart();
  const hourly: ForecastItem[] = await Promise.all(
    HOURS.map(async (hour) => {
      const t = latest.get(toValidtime(dayStart, hour));
      if (!t) return { hour, temp: null, precip: null, weather: null };

      const isFirst = firstValidtime.get(t.basetime) === t.validtime;
      const required = isFirst ? ["temp_point"] : ["temp_point", "wm", "r3"];
      const missing = required.filter((e) => !t.elements.includes(e));
      if (missing.length > 0) {
        throw new Error(`${t.validtime}: missing elements ${missing.join(", ")}`);
      }

      const load = (element: string) =>
        getJson<FeatureCollection>(
          `${BASE_URL}/${t.basetime}/none/${t.validtime}/surf/${element}/data.geojson`,
        );
      const has = (element: string) => t.elements.includes(element);

      const [temp, weather, precip] = await Promise.all([
        load("temp_point").then(readTemp),
        has("wm") ? load("wm").then(readWeather) : null,
        has("r3") ? load("r3").then(readPrecip) : null,
      ]);
      return { hour, temp, precip, weather };
    }),
  );

  // 表にする日の時刻が1つも targetTimes になければ失敗させる（空のページを出さない）
  if (hourly.every((item) => item.temp === null)) {
    throw new Error("No forecast data for the target day");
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
