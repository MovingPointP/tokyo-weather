import { readFileSync } from "fs";
import { join } from "path";

export type WeatherType = "clear" | "cloudy" | "rain" | "rainSnow" | "snow";

// 天気と降水量は hour 時までの3時間、気温は hour 時の値。null は気象庁のデータにない時刻
// precip は気象庁の表記（「降水なし」「1〜4mm」…「20mm以上」）
export type ForecastItem = {
  hour: number;
  temp: number | null;
  precip: string | null;
  weather: WeatherType | null;
};

type WeatherData = {
  updatedAt: string;
  hourly: ForecastItem[];
};

export function loadWeatherData(): WeatherData {
  const raw = readFileSync(
    join(process.cwd(), "src/data/weather.json"),
    "utf-8",
  );
  return JSON.parse(raw);
}
