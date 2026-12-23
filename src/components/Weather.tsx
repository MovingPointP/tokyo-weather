import type { WeatherType } from "@/lib/weather";
import {
  SunnySvg,
  CloudySvg,
  RainSvg,
  RainSnowSvg,
  SnowSvg,
} from "@/components/icons/weatherSvg";

type Props = {
  type: WeatherType | null;
};

const SVG_MAP: Record<WeatherType, () => React.ReactElement> = {
  clear: SunnySvg,
  cloudy: CloudySvg,
  rain: RainSvg,
  rainSnow: RainSnowSvg,
  snow: SnowSvg,
};

export default function Weather({ type }: Props) {
  if (!type) return <span className="text-2xl text-gray-700">-</span>;
  const Icon = SVG_MAP[type];
  return <Icon />;
}
