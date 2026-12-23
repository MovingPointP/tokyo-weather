import WeatherTableCore from "@/components/WeatherTableCore";
import type { ForecastItem } from "@/lib/weather";

type Props = {
  hourly: ForecastItem[];
};

const OGP_DISPLAY_TIMES = [6, 9, 12, 15, 18, 21];

// WeatherTableCoreのラッパー、OGP用
export default function WeatherTableOgp({ hourly }: Props) {
  return (
    <div className="rounded-xl border-2 border-gray-400 overflow-hidden">
      <WeatherTableCore
        hourly={hourly}
        displayTimes={OGP_DISPLAY_TIMES}
        className="w-full table-fixed"
      />
    </div>
  );
}
