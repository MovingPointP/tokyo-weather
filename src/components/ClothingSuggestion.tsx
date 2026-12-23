import { getClothing } from "@/lib/clothing";
import type { ForecastItem } from "@/lib/weather";

type Props = {
  hourly: ForecastItem[];
};

export default function ClothingSuggestion({ hourly }: Props) {
  // 指定した時間帯の気温だけを抜き出す関数（データのない時刻は除く）
  const tempsInRange = (from: number, to: number) =>
    hourly
      .filter((item) => item.hour >= from && item.hour <= to)
      .map((item) => item.temp)
      .filter((temp): temp is number => temp !== null);

  // 朝晩の温度
  const morningEveningTemps = [...tempsInRange(7, 9), ...tempsInRange(18, 21)];
  const morningEveningTemp =
    morningEveningTemps.length > 0 ? Math.min(...morningEveningTemps) : null;

  // 日中の温度
  const daytimeTemps = tempsInRange(10, 17);
  const daytimeTemp = daytimeTemps.length > 0 ? Math.max(...daytimeTemps) : null;

  return (
    <div className="bg-gray-50 rounded-xl px-4 py-4 flex items-center gap-2 text-gray-700 text-2xl font-bold">
      <span>
        朝晩: <Suggestion temp={morningEveningTemp} />
      </span>
      <span className="text-gray-300">|</span>
      <span>
        日中: <Suggestion temp={daytimeTemp} />
      </span>
    </div>
  );
}

function Suggestion({ temp }: { temp: number | null }) {
  if (temp === null) return <strong>-</strong>;
  return (
    <>
      <strong>{getClothing(temp)}</strong>{" "}
      <span className="text-gray-600 text-xl">({temp}°C)</span>
    </>
  );
}
