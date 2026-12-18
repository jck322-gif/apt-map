import { ImageResponse } from "next/og";
import type { CardPayload } from "@/lib/dealCard";
import { loadKoreanFonts } from "@/lib/ogFonts";

/**
 * 단지 카드 이미지를 서버에서 PNG로 만듭니다 (카페 자동 글에 첨부).
 *
 * 팝업의 "카드 이미지" 버튼(lib/dealCard.ts, 브라우저 캔버스)과 같은 모양을 satori로 다시 그린 것입니다.
 * 자료는 lib/cardPayload.ts 의 buildCardPayload 로 만들어 두 그림의 숫자가 같습니다.
 */

const W = 880;

const C = {
  bg: "#ffffff",
  headBg: "#eef6f5",
  line: "#d7dfdc",
  lineSoft: "#e8eeec",
  ink: "#1b2430",
  inkSoft: "#445059",
  muted: "#6b7975",
  teal: "#1f6f78",
  tealDeep: "#144951",
  rise: "#c23b30",
  fall: "#2f6f9e",
  riseSoft: "#f6ded9",
  fallSoft: "#dde8f0",
  rowAlt: "#f7faf9",
  pillBg: "#e6f1f0",
};

function sparkPaths(spark: (number | null)[], w: number, h: number): { line: string; area: string; last: { x: number; y: number } | null } {
  const pts0 = spark.map((v, i) => ({ v, i })).filter((p) => p.v !== null) as { v: number; i: number }[];
  if (pts0.length === 0) return { line: "", area: "", last: null };
  const vals = pts0.map((p) => p.v);
  let min = Math.min(...vals);
  let max = Math.max(...vals);
  if (min === max) {
    min -= Math.max(min * 0.1, 1);
    max += Math.max(max * 0.1, 1);
  } else {
    const pad = (max - min) * 0.18;
    min -= pad;
    max += pad;
  }
  const n = Math.max(spark.length - 1, 1);
  const pts = pts0.map((p) => ({ x: (w * p.i) / n, y: h - ((p.v - min) / (max - min)) * h }));
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const mx = (a.x + b.x) / 2;
    d += ` C ${mx.toFixed(1)} ${a.y.toFixed(1)}, ${mx.toFixed(1)} ${b.y.toFixed(1)}, ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }
  const last = pts[pts.length - 1];
  const area = pts.length > 1 ? `${d} L ${last.x.toFixed(1)} ${h} L ${pts[0].x.toFixed(1)} ${h} Z` : "";
  return { line: pts.length > 1 ? d : "", area, last };
}

function Pill({ text, bg, fg }: { text: string; bg: string; fg: string }) {
  return (
    <div style={{ display: "flex", background: bg, color: fg, fontSize: 14, fontWeight: 700, padding: "3px 10px", borderRadius: 12 }}>{text}</div>
  );
}

function Card({ p }: { p: CardPayload }) {
  const sw = 250;
  const sh = 100;
  const sp = sparkPaths(p.spark, sw, sh);
  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: C.bg, border: `2px solid ${C.line}`, fontFamily: "NotoSansKR" }}>
      {/* 머리말 */}
      <div style={{ display: "flex", height: 104, background: C.headBg, borderLeft: `6px solid ${C.teal}`, borderBottom: `1px solid ${C.line}`, padding: "0 32px 0 26px", alignItems: "center" }}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div style={{ display: "flex", fontSize: p.complex.length > 14 ? 28 : 36, fontWeight: 800, color: C.tealDeep }}>{p.complex}</div>
          <div style={{ display: "flex", fontSize: 15, color: C.inkSoft, marginTop: 6 }}>{[p.location, p.built].filter(Boolean).join("  ·  ")}</div>
        </div>
        <div style={{ display: "flex", fontSize: 15, fontWeight: 700, color: C.teal }}>{p.siteName}</div>
      </div>

      {/* 그래프 · 가격 */}
      <div style={{ display: "flex", padding: "26px 32px 0 32px" }}>
        <div style={{ display: "flex", flexDirection: "column", width: sw, marginRight: 46 }}>
          <svg width={sw} height={sh + 8} viewBox={`0 -4 ${sw} ${sh + 8}`}>
            {sp.area ? <path d={sp.area} fill="rgba(31,111,120,0.14)" /> : null}
            {sp.line ? <path d={sp.line} fill="none" stroke={C.teal} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" /> : null}
            {sp.last ? <circle cx={sp.last.x} cy={sp.last.y} r={7} fill="rgba(31,111,120,0.22)" /> : null}
            {sp.last ? <circle cx={sp.last.x} cy={sp.last.y} r={4.5} fill={C.teal} /> : null}
          </svg>
          <div style={{ display: "flex", fontSize: 12, color: C.muted, marginTop: 10 }}>최근 12개월 흐름</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <Pill text={p.dealLabel} bg={C.teal} fg="#ffffff" />
            <div style={{ display: "flex", fontSize: 14, color: C.muted, marginLeft: 10 }}>실거래가</div>
          </div>
          <div style={{ display: "flex", fontSize: 48, fontWeight: 800, color: C.ink, marginTop: 10 }}>{p.priceText}</div>
          {p.changeText ? (
            <div style={{ display: "flex", marginTop: 8 }}>
              <Pill text={p.changeText} bg={p.changeUp ? C.riseSoft : C.fallSoft} fg={p.changeUp ? C.rise : C.fall} />
            </div>
          ) : null}
        </div>
      </div>

      {/* 요약 꼬리표 */}
      <div style={{ display: "flex", padding: "22px 32px 16px 32px" }}>
        {p.chips.map((c) => (
          <div key={c} style={{ display: "flex", fontSize: 15, fontWeight: 700, color: C.inkSoft, border: `1.2px solid ${C.line}`, borderRadius: 9, padding: "6px 13px", marginRight: 8 }}>
            {c}
          </div>
        ))}
      </div>

      {/* 표 */}
      <div style={{ display: "flex", flexDirection: "column", padding: "0 32px" }}>
        {p.rows.map((r, i) => (
          <div
            key={r.label}
            style={{ display: "flex", alignItems: "center", height: 46, background: i % 2 === 0 ? C.rowAlt : C.bg, borderBottom: `1px solid ${C.lineSoft}`, padding: "0 14px" }}
          >
            <div style={{ display: "flex", width: 116, fontSize: 15, fontWeight: 700, color: r.tone === "high" ? C.rise : r.tone === "jeonse" ? C.teal : C.muted }}>{r.label}</div>
            <div style={{ display: "flex", fontSize: 17, fontWeight: 700, color: C.ink, marginRight: 12 }}>{r.value}</div>
            {r.pill ? <Pill text={r.pill} bg={r.tone === "high" ? C.riseSoft : C.pillBg} fg={r.tone === "high" ? C.rise : C.tealDeep} /> : null}
            <div style={{ display: "flex", flex: 1 }} />
            {r.date ? <div style={{ display: "flex", fontSize: 15, color: C.muted }}>{r.date}</div> : null}
          </div>
        ))}
      </div>

      <div style={{ display: "flex", flex: 1 }} />
      <div style={{ display: "flex", fontSize: 12.5, color: C.muted, padding: "0 32px 20px 32px" }}>
        국토교통부 실거래가 공개시스템 자료 · 계약 후 30일 이내 신고분이라 최근 거래는 이후에도 추가될 수 있습니다.
      </div>
    </div>
  );
}

export function cardHeight(rowCount: number): number {
  return 364 + rowCount * 46 + 56;
}

export function dealCardImage(p: CardPayload): ImageResponse | Promise<ImageResponse> {
  return (async () => {
    const text = JSON.stringify(p) + "국토교통부 실거래가 공개시스템 자료 · 계약 후 30일 이내 신고분이라 최근 거래는 이후에도 추가될 수 있습니다.최근 12개월 흐름실거래가";
    const fonts = await loadKoreanFonts(text, [400, 700, 800]);
    return new ImageResponse(<Card p={p} />, {
      width: W,
      height: cardHeight(p.rows.length),
      fonts: fonts.length ? fonts.map((f) => ({ ...f, name: "NotoSansKR" })) : undefined,
    });
  })();
}

/** 카페 첨부용 PNG 바이트 */
export async function dealCardPng(p: CardPayload): Promise<ArrayBuffer> {
  const res = await dealCardImage(p);
  return res.arrayBuffer();
}
