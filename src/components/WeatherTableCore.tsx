import Weather from "@/components/Weather";
import type { ForecastItem, PrecipRange } from "@/lib/weather";

type Props = {
  hourly: ForecastItem[];
  displayTimes?: number[];
  className?: string;
};

const DEFAULT_DISPLAY_TIMES = [3, 6, 9, 12, 15, 18, 21, 24];

function formatPrecip(precip: PrecipRange | null): string {
  if (!precip) return "-";
  if (precip.max === null) return `${precip.min}mm〜`;
  return `${precip.min}〜${precip.max}mm`;
}

export default function WeatherTableCore({
  hourly,
  displayTimes = DEFAULT_DISPLAY_TIMES,
  className,
}: Props) {
  const filtered = hourly.filter((item) => displayTimes.includes(item.hour));

  return (
    <table className={`text-2xl text-center border-collapse font-bold ${className ?? ""}`}>
      <tbody>
        <tr className="border-b-2 border-gray-400">
          <th className="sticky left-0 bg-white px-4 py-3 text-gray-600 font-medium whitespace-nowrap border-r-2 border-gray-400">
            時間
          </th>
          {filtered.map((item) => (
            <td
              key={item.hour}
              data-hour={item.hour}
              className="px-3 py-3 text-gray-600 whitespace-nowrap min-w-12"
            >
              {item.hour}時
            </td>
          ))}
        </tr>
        <tr className="border-b-2 border-gray-400">
          <th className="sticky left-0 bg-white px-4 py-3 text-gray-600 font-medium whitespace-nowrap border-r-2 border-gray-400">
            天気
          </th>
          {filtered.map((item) => (
            <td key={item.hour} className="px-3 py-3 text-3xl">
              <div className="flex justify-center">
                <Weather type={item.weather} />
              </div>
            </td>
          ))}
        </tr>
        <tr className="border-b-2 border-gray-400">
          <th className="sticky left-0 bg-white px-4 py-3 text-gray-600 font-medium whitespace-nowrap border-r-2 border-gray-400">
            気温
          </th>
          {filtered.map((item) => (
            <td
              key={item.hour}
              className="px-3 py-3 text-gray-700 whitespace-nowrap"
            >
              {item.temp === null ? "-" : `${item.temp}°C`}
            </td>
          ))}
        </tr>
        <tr>
          <th className="sticky left-0 bg-white px-4 py-3 text-gray-600 font-medium whitespace-nowrap border-r-2 border-gray-400">
            降水
          </th>
          {filtered.map((item) => (
            <td
              key={item.hour}
              className="px-3 py-3 text-sky-500 whitespace-nowrap"
            >
              {formatPrecip(item.precip)}
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}
