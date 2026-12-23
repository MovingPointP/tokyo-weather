import { readFileSync } from "fs";
import { join } from "path";

export type WeatherType = "clear" | "cloudy" | "rain" | "rainSnow" | "snow";

// 3時間降水量の範囲。max が null なら上限なし
export type PrecipRange = { min: number; max: number | null };

// 天気と降水量は hour 時までの3時間、気温は hour 時の値。null は気象庁のデータにない時刻
export type ForecastItem = {
  hour: number;
  temp: number | null;
  precip: PrecipRange | null;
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
