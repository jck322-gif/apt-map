import { fmtManwon, areaDetail } from "@/lib/format";
import { SITE_NAME } from "@/lib/site";
import type { CardPayload, CardRow } from "@/lib/dealCard";

/**
 * 단지 카드 이미지(팝업의 "카드 이미지" 버튼, 카페 자동 글의 첨부 이미지)에 들어갈 자료.
 * 팝업 화면과 서버(카페 자동 글)가 같은 함수를 써야 두 그림의 숫자가 어긋나지 않습니다.
 */

type Tx = { dateLabel: string; priceManwon: number; floor: number; areaM2: number };

export type CardSource = {
  complex: string;
  regionName: string;
  group: string;
  dong: string | null;
  buildYear: number | null;
  age: number | null;
  history: Tx[];
  points: { avgPriceManwon: number | null }[];
  stats: {
    latestSale: Tx | null;
    latestJeonse: Tx | null;
    gapManwon: number | null;
    gapPct: number | null;
  };
};

const DEAL_LABEL: Record<string, string> = { sale: "매매", jeonse: "전세", monthly: "월세" };

/**
 * 화면에 보이는 값 그대로 카드 이미지용 자료를 만듭니다.
 * (표에 없는 숫자를 새로 계산하지 않습니다 — 화면과 카드가 다르면 안 되니까요.)
 */
export function buildCardPayload(data: CardSource, viewType: "sale" | "jeonse" | "monthly"): CardPayload | null {
  const hist = data.history;
  const h0 = hist[0];
  if (!h0) return null;
  const h1 = hist[1];
  const s = data.stats;

  const high = hist.length ? hist.reduce((m, c) => (c.priceManwon > m.priceManwon ? c : m)) : null;
  const low = hist.length ? hist.reduce((m, c) => (c.priceManwon < m.priceManwon ? c : m)) : null;
  const recovery = high && high.priceManwon !== 0 ? (h0.priceManwon / high.priceManwon) * 100 : null;

  const change = h1 ? h0.priceManwon - h1.priceManwon : null;
  const changePct = h1 && h1.priceManwon !== 0 ? ((change as number) / h1.priceManwon) * 100 : null;

  const rows: CardRow[] = [];
  if (h1) {
    rows.push({
      label: "직전거래",
      value: `${fmtManwon(h1.priceManwon)} · ${h1.floor}층`,
      date: h1.dateLabel,
    });
  }
  if (high) {
    rows.push({
      label: "3년 최고",
      value: `${fmtManwon(high.priceManwon)} · ${high.floor}층`,
      pill: recovery !== null ? `회복율 ${recovery.toFixed(0)}%` : undefined,
      date: high.dateLabel,
      tone: "high",
    });
  }
  if (low) {
    rows.push({
      label: "3년 최저",
      value: `${fmtManwon(low.priceManwon)} · ${low.floor}층`,
      date: low.dateLabel,
    });
  }
  // 매매 카드에는 전세를, 전세·월세 카드에는 매매를 한 줄 곁들입니다.
  if (viewType === "sale") {
    if (s.latestJeonse) {
      rows.push({
        label: "전세",
        value: `${fmtManwon(s.latestJeonse.priceManwon)} · ${s.latestJeonse.floor}층`,
        pill:
          s.gapManwon !== null && s.gapPct !== null
            ? `갭 ${fmtManwon(s.gapManwon)} (${s.gapPct.toFixed(0)}%)`
            : undefined,
        date: s.latestJeonse.dateLabel,
        tone: "jeonse",
      });
    }
  } else if (s.latestSale) {
    rows.push({
      label: "매매",
      value: `${fmtManwon(s.latestSale.priceManwon)} · ${s.latestSale.floor}층`,
      date: s.latestSale.dateLabel,
      tone: "jeonse",
    });
  }

  return {
    complex: data.complex,
    location: `${data.group}광역시 ${data.regionName}${data.dong ? " " + data.dong : ""}`,
    built: data.buildYear ? `${data.buildYear}년 준공 (${data.age}년차)` : "",
    dealLabel: DEAL_LABEL[viewType],
    priceText: fmtManwon(h0.priceManwon),
    changeText:
      change !== null && changePct !== null
        ? `${change >= 0 ? "▲" : "▼"} ${fmtManwon(Math.abs(change))} (${Math.abs(changePct).toFixed(1)}%)`
        : null,
    changeUp: (change ?? 0) >= 0,
    chips: [`${h0.floor}층`, areaDetail(h0.areaM2), `계약일 ${h0.dateLabel}`],
    rows,
    spark: data.points.map((p) => p.avgPriceManwon),
    // 사이트 주소는 일부러 넣지 않습니다 (카페 홍보 규정) — 이름만으로 충분합니다.
    siteName: SITE_NAME,
  };
}
