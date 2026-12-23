import type { WeatherType } from "@/lib/weather";
import {
  SunnySvg,
  CloudySvg,
  RainSvg,
  RainSnowSvg,
  SnowSvg,
  UnknownSvg,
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
  const Icon = type ? SVG_MAP[type] : UnknownSvg;
  return <Icon />;
}
