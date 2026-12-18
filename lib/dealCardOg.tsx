import { ImageResponse } from "next/og";
import type { CardPayload } from "@/lib/dealCard";
import { loadKoreanFonts, loadKoreanSerif } from "@/lib/ogFonts";

/**
 * 단지 카드 이미지를 서버에서 PNG로 만듭니다 (카페 자동 글에 첨부).
 *
 * 팝업의 "카드 이미지" 버튼(lib/dealCard.ts, 브라우저 캔버스)과 같은 모양이 나오도록
 * 같은 좌표·글자 크기·글꼴(단지명 명조체)을 satori로 옮겼습니다. 크기만 아래 S 배율로 줄였습니다.
 * 자료는 lib/cardPayload.ts 의 buildCardPayload 로 만들어 두 그림의 숫자가 같습니다.
 */

/**
 * 배율. 카페에서는 첨부 이미지가 원래 크기대로(본문 폭까지) 나오기 때문에, 2배(1760px)로 만들면
 * 글에 비해 그림이 너무 커 보입니다. 운영자가 올리던 글처럼 본문의 2/3쯤(660px) 되게 0.75배로 만듭니다.
 */
const S = 0.75;
const W = 880;
const HEAD_H = 104;
const MID_TOP = HEAD_H + 26;
const CHIP_CY = MID_TOP + 168;
const TABLE_TOP = CHIP_CY + 34;
const ROW_H = 46;
const FOOT_H = 56;
const PAD = 32;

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

const SANS = "NotoSansKR";
const SERIF = "NotoSerifKR";

/** 캔버스 카드와 같은 곡선(중간점 베지어) */
function sparkPaths(spark: (number | null)[], w: number, h: number) {
  const pts0 = spark.map((v, i) => ({ v, i })).filter((p) => p.v !== null) as { v: number; i: number }[];
  if (pts0.length === 0) return { line: "", area: "", last: null as { x: number; y: number } | null };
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
  const f = (v: number) => v.toFixed(1);
  let d = `M ${f(pts[0].x)} ${f(pts[0].y)}`;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const mx = (a.x + b.x) / 2;
    d += ` C ${f(mx)} ${f(a.y)}, ${f(mx)} ${f(b.y)}, ${f(b.x)} ${f(b.y)}`;
  }
  const last = pts[pts.length - 1];
  return {
    line: pts.length > 1 ? d : "",
    area: pts.length > 1 ? `${d} L ${f(last.x)} ${h} L ${f(pts[0].x)} ${h} Z` : "",
    last,
  };
}

/** 알약 꼬리표 (캔버스: 14px 700, 높이 24, 좌우 10) */
function Pill({ text, bg, fg }: { text: string; bg: string; fg: string }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        height: 24 * S,
        padding: `0 ${10 * S}px`,
        borderRadius: 12 * S,
        background: bg,
        color: fg,
        fontFamily: SANS,
        fontSize: 14 * S,
        fontWeight: 700,
      }}
    >
      {text}
    </div>
  );
}

/** 단지명이 길면 캔버스처럼 글자 크기를 줄입니다 (대략 한 글자 = 크기 × 1.0) */
function nameSize(name: string): number {
  const maxW = W - PAD * 2 - 150;
  let s = 36;
  const est = (size: number) => Array.from(name).reduce((w, ch) => w + (/[가-힣]/.test(ch) ? size : size * 0.6), 0);
  while (est(s) > maxW && s > 14) s -= 1;
  return s;
}

function Card({ p }: { p: CardPayload }) {
  const sw = 250;
  const sh = 100;
  const sp = sparkPaths(p.spark, sw, sh);
  const H = TABLE_TOP + p.rows.length * ROW_H + FOOT_H;
  const abs = (top: number, left: number) => ({ position: "absolute" as const, top: top * S, left: left * S, display: "flex" });

  return (
    <div style={{ display: "flex", position: "relative", width: W * S, height: H * S, background: C.bg, fontFamily: SANS }}>
      {/* 머리말 */}
      <div style={{ ...abs(0, 0), width: W * S, height: HEAD_H * S, background: C.headBg, borderBottom: `${S}px solid ${C.line}` }} />
      <div style={{ ...abs(0, 0), width: 6 * S, height: HEAD_H * S, background: C.teal }} />
      <div style={{ ...abs(50 - nameSize(p.complex) * 1.05, PAD), fontFamily: SERIF, fontWeight: 700, fontSize: nameSize(p.complex) * S, color: C.tealDeep, lineHeight: 1.3 }}>
        {p.complex}
      </div>
      <div style={{ ...abs(63, PAD), fontSize: 15 * S, color: C.inkSoft, fontWeight: 400, whiteSpace: "pre" }}>{[p.location, p.built].filter(Boolean).join("  ·  ")}</div>
      <div style={{ ...abs(40, W - PAD - 200), width: 200 * S, justifyContent: "flex-end", fontSize: 15 * S, fontWeight: 700, color: C.teal }}>{p.siteName}</div>

      {/* 미니 그래프 */}
      <div style={{ ...abs(MID_TOP + 4, PAD) }}>
        <svg width={sw * S} height={sh * S} viewBox={`0 0 ${sw} ${sh}`} style={{ overflow: "visible" }}>
          <defs>
            <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgb(31,111,120)" stopOpacity={0.2} />
              <stop offset="100%" stopColor="rgb(31,111,120)" stopOpacity={0} />
            </linearGradient>
          </defs>
          {sp.area ? <path d={sp.area} fill="url(#g)" /> : null}
          {sp.line ? <path d={sp.line} fill="none" stroke={C.teal} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" /> : null}
          {sp.last ? <circle cx={sp.last.x} cy={sp.last.y} r={7} fill="rgba(31,111,120,0.22)" /> : null}
          {sp.last ? <circle cx={sp.last.x} cy={sp.last.y} r={4.5} fill={C.teal} /> : null}
        </svg>
      </div>
      <div style={{ ...abs(MID_TOP + 112, PAD), fontSize: 12 * S, color: C.muted }}>최근 12개월 흐름</div>

      {/* 가격 */}
      <div style={{ ...abs(MID_TOP + 2, PAD + 296), alignItems: "center" }}>
        <Pill text={p.dealLabel} bg={C.teal} fg="#ffffff" />
        <div style={{ display: "flex", marginLeft: 10 * S, fontSize: 14 * S, color: C.muted, fontWeight: 400 }}>실거래가</div>
      </div>
      <div style={{ ...abs(MID_TOP + 26, PAD + 296), fontSize: 48 * S, fontWeight: 700, color: C.ink, lineHeight: 1.25 }}>{p.priceText}</div>
      {p.changeText ? (
        <div style={{ ...abs(MID_TOP + 96, PAD + 296) }}>
          <Pill text={p.changeText} bg={p.changeUp ? C.riseSoft : C.fallSoft} fg={p.changeUp ? C.rise : C.fall} />
        </div>
      ) : null}

      {/* 요약 꼬리표 */}
      <div style={{ ...abs(CHIP_CY - 17, PAD) }}>
        {p.chips.map((c) => (
          <div
            key={c}
            style={{
              display: "flex",
              alignItems: "center",
              height: 34 * S,
              padding: `0 ${13 * S}px`,
              marginRight: 8 * S,
              border: `${1.2 * S}px solid ${C.line}`,
              borderRadius: 9 * S,
              background: "#ffffff",
              fontSize: 15 * S,
              fontWeight: 700,
              color: C.inkSoft,
            }}
          >
            {c}
          </div>
        ))}
      </div>

      {/* 표 */}
      {p.rows.map((r, i) => {
        const y = TABLE_TOP + i * ROW_H;
        return (
          <div
            key={r.label}
            style={{
              ...abs(y, PAD),
              width: (W - PAD * 2) * S,
              height: ROW_H * S,
              alignItems: "center",
              background: i % 2 === 0 ? C.rowAlt : C.bg,
              borderBottom: `${S}px solid ${C.lineSoft}`,
            }}
          >
            <div style={{ display: "flex", position: "absolute", left: 14 * S, fontSize: 15 * S, fontWeight: 700, color: r.tone === "high" ? C.rise : r.tone === "jeonse" ? C.teal : C.muted }}>
              {r.label}
            </div>
            <div style={{ display: "flex", position: "absolute", left: 130 * S, alignItems: "center" }}>
              <div style={{ display: "flex", fontSize: 17 * S, fontWeight: 700, color: C.ink, marginRight: 12 * S }}>{r.value}</div>
              {r.pill ? <Pill text={r.pill} bg={r.tone === "high" ? C.riseSoft : C.pillBg} fg={r.tone === "high" ? C.rise : C.tealDeep} /> : null}
            </div>
            {r.date ? (
              <div style={{ display: "flex", position: "absolute", right: 14 * S, fontSize: 15 * S, fontWeight: 400, color: C.muted }}>{r.date}</div>
            ) : null}
          </div>
        );
      })}

      {/* 꼬리말 */}
      <div style={{ ...abs(H - 40, PAD), fontSize: Math.max(12.5 * S, 10.5), color: C.muted }}>
        국토교통부 실거래가 공개시스템 자료 · 계약 후 30일 이내 신고분이라 최근 거래는 이후에도 추가될 수 있습니다.
      </div>

      {/* 테두리 */}
      <div style={{ ...abs(0, 0), width: W * S, height: H * S, border: `${2 * S}px solid ${C.line}` }} />
    </div>
  );
}

export function cardHeight(rowCount: number): number {
  return (TABLE_TOP + rowCount * ROW_H + FOOT_H) * S;
}

export async function dealCardImage(p: CardPayload): Promise<ImageResponse> {
  const text =
    JSON.stringify(p) + "국토교통부 실거래가 공개시스템 자료 · 계약 후 30일 이내 신고분이라 최근 거래는 이후에도 추가될 수 있습니다.최근 12개월 흐름실거래가";
  const [sans, serif] = await Promise.all([loadKoreanFonts(text, [400, 700]), loadKoreanSerif(p.complex)]);
  const fonts = [
    ...sans.map((f) => ({ ...f, name: SANS })),
    // 명조체를 못 받으면 단지명도 고딕으로 나옵니다 (이미지는 그대로 만들어집니다)
    ...(serif ? [{ ...serif, name: SERIF }] : sans.filter((f) => f.weight === 700).map((f) => ({ ...f, name: SERIF }))),
  ];
  return new ImageResponse(<Card p={p} />, {
    width: W * S,
    height: cardHeight(p.rows.length),
    fonts: fonts.length ? fonts : undefined,
  });
}

/** 카페 첨부용 PNG 바이트 */
export async function dealCardPng(p: CardPayload): Promise<ArrayBuffer> {
  const res = await dealCardImage(p);
  return res.arrayBuffer();
}
