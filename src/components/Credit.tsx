type Props = {
  compact?: boolean;
};

const SOURCE_URL = "https://www.jma.go.jp/bosai/wdist/";

// 気象庁ホームページの利用規約に沿って、出典と加工したことを書く
export default function Credit({ compact = false }: Props) {
  if (compact) {
    return (
      <div className="text-sm text-gray-500">
        <p>出典：気象庁ホームページ（{SOURCE_URL}）</p>
        <p>気象庁「天気分布予報」を加工して作成</p>
      </div>
    );
  }

  return (
    <div className="text-sm text-gray-500 flex flex-col gap-1">
      <p>
        出典：気象庁ホームページ「
        <a href={SOURCE_URL} className="underline" target="_blank" rel="noopener noreferrer">
          天気分布予報
        </a>
        」（{SOURCE_URL}）
      </p>
      <p>
        東京（北緯35.68度・東経139.69度）を含むメッシュの値を抜き出し、表に加工しています。
        天気と降水量は、各時刻までの3時間の予報です。
      </p>
    </div>
  );
}
