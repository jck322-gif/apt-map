import type { DailyBrief, DailyDeal, RecordHigh, Group } from "@/lib/daily";
import { koDate } from "@/lib/daily";
import { complexHref, loadComplexTrend } from "@/lib/complex";
import { trackedUrl } from "@/lib/shareSet";
import { aptLabel, fmtManwon } from "@/lib/format";
import { buildCardPayload } from "@/lib/cardPayload";
import type { CardPayload } from "@/lib/dealCard";

/**
 * 매일 아침 카페(실전 분양권투자 지원센터 · 통합 자유게시판)에 자동으로 올리는 글 두 편.
 *
 *  ① 전체 목록 글  "부산·울산 아파트 매매 시세, A·B 외 실거래가 N건 (M월 D일)"
 *     — 그날 신고된 매매 전체를 구·군별로, 단지 이름마다 단지 페이지 링크
 *  ② 하이라이트 글 "해운대 더샵센텀파크1차 국평 11억1,500 실거래"
 *     — 인기 단지 카드 이미지 + 해설 + 신고가·매매가 TOP10 표
 *
 * 운영자 규칙
 *  - 카페 글에는 사이트 주소를 글자로 적지 않습니다. 링크는 단지 이름 뒤에만 겁니다.
 *  - 매일 반복되는 글이라 전망·평가·논쟁거리는 쓰지 않습니다. 숫자(가격·직전 거래·최고가·전세)만 사실대로 적습니다.
 *    ("급등", "폭락", "거품", "사야 한다" 같은 말을 넣지 마세요.)
 */

// ── 인기 단지 ───────────────────────────────────────────────
/**
 * 카페 조회수로 본 인기 단지 (2026년 9~12월 운영자 글 약 100편 기준).
 * 단지 이름(띄어쓰기 없앤 것)에 아래 이름이 들어 있으면 그 점수를 씁니다. 숫자가 클수록 조회수가 높았던 단지.
 * 새 단지가 꾸준히 잘 나오면 여기에 더하면 됩니다.
 */
const POPULAR: [string, number][] = [
  ["센텀이편한세상", 10],
  ["경남마리나", 9],
  ["더샵센텀파크1차", 9],
  ["레이카운티", 9],
  ["동부올림픽타운", 8],
  ["남천자이", 8],
  ["쌍용예가디오션", 7],
  ["사직롯데캐슬더클래식", 7],
  ["삼익비치", 7],
  ["오션테라스", 6],
  ["해운대자이2차", 6],
  ["마린시티자이", 6],
  ["더샵남천프레스티지", 6],
  ["해운대자이", 5],
  ["더샵센텀파크2차", 5],
  ["대우트럼프월드센텀", 5],
  ["래미안포레스티지", 5],
  ["대우트럼프월드마린", 4],
  ["동래래미안아이파크", 4],
  ["롯데캐슬스타", 4],
  ["더비치푸르지오써밋", 4],
  ["코오롱하늘채골든비치", 4],
  ["광안자이", 4],
  ["더블유", 4],
  ["대연롯데캐슬", 4],
  ["대연힐스테이트푸르지오", 4],
  ["하이츠자이", 4],
  ["센텀리슈빌", 4],
  ["엘시티", 4],
  ["대우마리나", 4],
  ["롯데캐슬마린", 3],
  ["더샵센텀포레", 3],
  ["사직롯데캐슬", 3],
  ["문수로2차아이파크", 2],
  ["문수로2차IPARK", 2],
  ["번영로센트리지", 2],
  ["힐스테이트수암", 2],
];

const norm = (s: string) => s.normalize("NFC").replace(/\s+/g, "");

export function popularity(complex: string): number {
  const n = norm(complex);
  let best = 0;
  for (const [k, v] of POPULAR) if (n.includes(k) && v > best) best = v;
  return best;
}

const isGukpyeong = (a: number) => a >= 83.5 && a <= 85.5;

type Pick = {
  regionCode: string;
  regionName: string;
  group: Group;
  dong: string;
  complex: string;
  areaM2: number;
  floor: number;
  dealDate: string;
  priceManwon: number;
  isDirect: boolean;
  record: RecordHigh | null;
  score: number;
};

/** 오늘 글의 주인공을 고르는 점수: 인기 단지 > 신고가 > 국평 > 가격 */
function score(d: DailyDeal, record: RecordHigh | null): number {
  let s = popularity(d.complex) * 1.5;
  if (record) s += 6;
  if (isGukpyeong(d.areaM2)) s += 3;
  else if (d.areaM2 >= 58 && d.areaM2 <= 61) s += 1;
  s += Math.min(d.priceManwon / 100000, 3); // 10억마다 +1, 최대 +3
  if (d.group === "부산") s += 1;
  if (d.isDirect) s -= 6; // 직거래는 시세로 보기 어려워 주인공에서 뺍니다
  return s;
}

const recKey = (code: string, complex: string, area: number, floor: number, price: number) => `${code}|${complex}|${area}|${floor}|${price}`;

/** 단지마다 점수가 가장 높은 거래 한 건씩, 점수 순 */
export function rankPicks(brief: DailyBrief, records: RecordHigh[]): Pick[] {
  const recMap = new Map(records.map((r) => [recKey(r.regionCode, r.complex, r.areaM2, r.floor, r.priceManwon), r]));
  const best = new Map<string, Pick>();
  for (const d of brief.deals) {
    const record = recMap.get(recKey(d.regionCode, d.complex, d.areaM2, d.floor, d.priceManwon)) ?? null;
    const p: Pick = { ...d, record, score: score(d, record) };
    const k = `${d.regionCode}|${d.complex}`;
    const cur = best.get(k);
    if (!cur || p.score > cur.score) best.set(k, p);
  }
  return Array.from(best.values()).sort((a, b) => b.score - a.score);
}

// ── 표기 도우미 ─────────────────────────────────────────────
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const mdKo = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`;

/** 제목용 금액: 111500 → "11억1,500", 90000 → "9억", 9500 → "9,500만" */
export function titlePrice(manwon: number): string {
  const e = Math.floor(manwon / 10000);
  const r = manwon % 10000;
  if (e === 0) return `${r.toLocaleString()}만`;
  return r === 0 ? `${e}억` : `${e}억${r.toLocaleString()}`;
}

/** 표 안 짧은 금액: "11.15억", "9,500만" */
function eok(manwon: number): string {
  if (manwon < 10000) return `${manwon.toLocaleString()}만`;
  return `${Math.round((manwon / 10000) * 100) / 100}억`;
}

/** 제목 앞 지역: "해운대구"→"해운대", "남구"→"남구", 울산은 "울산 남구" */
function regionShort(p: { group: Group; regionName: string }): string {
  if (p.group === "울산") return `울산 ${p.regionName}`;
  const n = p.regionName;
  return n.length >= 3 && /[구군]$/.test(n) ? n.slice(0, -1) : n;
}

const areaWord = (a: number) => (isGukpyeong(a) ? "국평" : `${Math.floor(a)}㎡`);

/*
 * 글 모양은 운영자가 직접 올리던 글과 같게 맞춥니다:
 *  - 본문 글자는 카페 기본 글꼴·크기 그대로 (글꼴·크기를 따로 지정하지 않음)
 *  - 단지 이름은 카페 기본 파란 링크 + 밑줄
 *  - 카드 표: 연한 살구색(#fdf1ea)·흰색 줄이 번갈아, 옅은 회색 테두리(#ececec), 순위는 회색 "1."
 *  - 금액은 "11억 3,000", 오른 금액은 빨간 "+9,300"
 *  - 문단 사이에 빈 줄을 넣어 읽기 쉽게
 */
function link(code: string, complex: string): string {
  const url = trackedUrl(complexHref(code, complex), "cafe");
  return `<a href='${esc(url)}' target='_blank' style='text-decoration:underline;'>${esc(aptLabel(complex))}</a>`;
}

const C = { red: "#e0393e", muted: "#888888", ink: "#222222", line: "#ececec", peach: "#fdf1ea", white: "#ffffff" };

/** 카드 금액: 113000 → "11억 3,000", 60000 → "6억", 9500 → "9,500" */
function cardPrice(manwon: number): string {
  const e = Math.floor(manwon / 10000);
  const r = manwon % 10000;
  if (e === 0) return r.toLocaleString();
  return r === 0 ? `${e}억` : `${e}억 ${r.toLocaleString()}`;
}

type CardItem = {
  regionCode: string;
  regionName: string;
  group: Group;
  dong: string;
  complex: string;
  areaM2: number;
  floor: number;
  dealDate: string;
  priceManwon: number;
  isDirect?: boolean;
  gainManwon?: number | null;
};

function cell(it: CardItem, row: number, rank: number | null, showGroup: boolean): string {
  const bg = row % 2 === 0 ? C.peach : C.white;
  const r = rank !== null ? `<span style='color:${C.muted};'>${rank}.</span> ` : "";
  const loc = `${showGroup ? it.group + " " : ""}${it.regionName} ${it.dong}`;
  const gain = it.gainManwon && it.gainManwon > 0 ? ` <span style='color:${C.red};font-size:12px;'>+${cardPrice(it.gainManwon)}</span>` : "";
  const direct = it.isDirect ? ` <span style='color:${C.muted};font-size:11px;'>(직거래)</span>` : "";
  return `<td style='width:50%;padding:8px 10px;border:1px solid ${C.line};background:${bg};vertical-align:top;'>${r}${link(it.regionCode, it.complex)}${direct}<br><span style='font-size:11px;color:${C.muted};'>${esc(loc)}</span><br><span style='font-size:11px;color:${C.muted};'>${Math.floor(it.areaM2)}㎡ · ${it.floor}층 · ${md(it.dealDate)}</span><br><b style='color:${C.ink};'>${cardPrice(it.priceManwon)}</b>${gain}</td>`;
}

/** 2열 카드 표 */
function grid(items: CardItem[], opts: { ranked?: boolean; showGroup?: boolean; title?: string } = {}): string {
  const rows: string[] = [];
  if (opts.title) rows.push(`<tr><td colspan='2' style='padding:8px 10px;border:1px solid ${C.line};background:#f7f7f7;'><b>${esc(opts.title)}</b></td></tr>`);
  for (let i = 0; i < items.length; i += 2) {
    const row = i / 2;
    const a = cell(items[i], row, opts.ranked ? i + 1 : null, !!opts.showGroup);
    const b = items[i + 1]
      ? cell(items[i + 1], row, opts.ranked ? i + 2 : null, !!opts.showGroup)
      : `<td style='width:50%;border:1px solid ${C.line};background:${row % 2 === 0 ? C.peach : C.white};'></td>`;
    rows.push(`<tr>${a}${b}</tr>`);
  }
  return `<table style='border-collapse:collapse;width:100%;max-width:480px;'>${rows.join("")}</table>`;
}

// 빈 줄. 네이버 편집기가 빈 <p><br></p>를 지우는 경우가 있어 공백 문자(&nbsp;)를 넣습니다.
const BR = "<p>&nbsp;</p>";
/** 단락 사이 빈 줄 3개 (운영자 요청) */
const BR3 = BR + BR + BR;
/** ▶ 소제목. 단락 사이 빈 줄 3개는 각 단락 끝(BR3)에서 넣습니다. */
const h = (t: string) => `<p><b>▶ ${esc(t)}</b></p>`;
const p = (t: string) => `<p>${t}</p>`;

/** 신고가 한 줄 정리: "부산 수영구 남천동 남천자이 60㎡ 11억3,000 (12층, 11/25 계약 / 종전 최고 10억3,700만원·26년 9월, +9,300만원)" */
function recordLine(r: RecordHigh): string {
  const when = r.prevDealDate ? `·${r.prevDealDate.slice(2, 4)}년 ${Number(r.prevDealDate.slice(5, 7))}월` : "";
  return `${esc(`${r.group} ${r.regionName} ${r.dong} ${aptLabel(r.complex)}`)} ${Math.floor(r.areaM2)}㎡ ${titlePrice(r.priceManwon)} (${r.floor}층, ${md(r.dealDate)} 계약 / 종전 최고 ${fmtManwon(r.prevPriceManwon)}${when}, +${fmtManwon(r.gainManwon)})`;
}

const recordItem = (r: RecordHigh): CardItem => ({ ...r, gainManwon: r.gainManwon });

const DISCLAIMER = "※ 신고일 기준이라 계약일과 차이가 있습니다. 취소된 거래는 제외했습니다. 신고가 = 같은 단지·같은 평형 최근 3년 최고가 경신. 자료: 국토교통부 실거래가 공개시스템";
const TAGS = "#부산아파트 #울산아파트 #부동산실거래가 #아파트신고가 #부산아파트시세";

function byRegionCounts(deals: DailyDeal[], group: Group): { name: string; count: number }[] {
  const m = new Map<string, number>();
  for (const d of deals) if (d.group === group) m.set(d.regionName, (m.get(d.regionName) ?? 0) + 1);
  return Array.from(m.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
}

export type CafePost = { kind: "list" | "highlight" | "weekly"; subject: string; html: string; cards: { label: string; payload: CardPayload }[] };

// ── ① 전체 목록 글 ──────────────────────────────────────────
export function buildListPost(brief: DailyBrief, records: RecordHigh[]): CafePost {
  const dateLabel = koDate(brief.date);
  const picks = rankPicks(brief, records);
  const total = brief.deals.length;
  const busanN = brief.deals.filter((d) => d.group === "부산").length;
  const ulsanN = total - busanN;
  // 제목: 날짜 + 건수 + 신고가 건수 + 단지·금액 나열
  //  예) [12월 18일] 부산·울산 실거래 258건·신고가 12건 - 남천자이 15.2억 신고가, 레이카운티 11.75억, …
  const head = `[${dateLabel}] 부산·울산 실거래 ${total}건${records.length ? `·신고가 ${records.length}건` : ""} - `;
  const subject = packTitle(head, titleOrder([], picks), "", 95, ", ", "신고가");

  const parts: string[] = [
    p(`${dateLabel} 국토교통부에 새로 신고된 부산·울산 아파트 매매 <b>${total}건</b>(부산 ${busanN}건 · 울산 ${ulsanN}건) 전체입니다.${records.length ? ` 이 중 신고가는 <b style='color:${C.red};'>${records.length}건</b>입니다.` : ""}<br>구·군별, 동별로 정리했고 단지 이름을 누르면 그 단지의 거래 이력과 가격 그래프를 볼 수 있어요.`),
    BR3,
  ];

  if (records.length) {
    parts.push(h(`오늘 신고가 (전체 ${records.length}건)`));
    parts.push(grid([...records].sort((a, b) => b.priceManwon - a.priceManwon).map(recordItem), { ranked: true, showGroup: true }), BR3);
  }

  for (const group of ["부산", "울산"] as Group[]) {
    const list = brief.deals.filter((d) => d.group === group);
    if (!list.length) continue;
    const recSet = new Set(records.map((r) => recKey(r.regionCode, r.complex, r.areaM2, r.floor, r.priceManwon)));
    parts.push(h(`${group} 전체 매매 (${list.length}건, 구·군별)`));
    for (const { name } of byRegionCounts(list, group)) {
      const inGu = list
        .filter((d) => d.regionName === name)
        .sort((a, b) => (a.dong === b.dong ? b.priceManwon - a.priceManwon : a.dong < b.dong ? -1 : 1))
        .map((d): CardItem => {
          const r = recSet.has(recKey(d.regionCode, d.complex, d.areaM2, d.floor, d.priceManwon))
            ? records.find((x) => recKey(x.regionCode, x.complex, x.areaM2, x.floor, x.priceManwon) === recKey(d.regionCode, d.complex, d.areaM2, d.floor, d.priceManwon))
            : undefined;
          return { ...d, gainManwon: r?.gainManwon ?? null };
        });
      parts.push(BR + grid(inGu, { title: `${name} (${inGu.length}건)` }));
    }
    parts.push(BR3);
  }

  parts.push(`<p style='color:${C.muted};'>${esc(DISCLAIMER)}</p>`, p(TAGS));
  return { kind: "list", subject, html: parts.join(""), cards: [] };
}

// ── ② 하이라이트 글 ─────────────────────────────────────────
function headline(x: Pick): string {
  return `${aptLabel(x.complex)} ${areaWord(x.areaM2)} ${titlePrice(x.priceManwon)}`;
}

function topN<T extends { regionCode: string; complex: string }>(arr: T[], n: number): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const x of arr) {
    const k = `${x.regionCode}|${x.complex}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(x);
    if (out.length >= n) break;
  }
  return out;
}

/**
 * 제목에 단지를 여러 개 이어 붙입니다 — 카페에서 조회수가 높은 실거래 글들의 공통점이
 * "단지명 + 짧은 금액(12.15억)"을 여러 개 나열하고, 신고가 단지 뒤에 "신고가~!!"를 붙이는 형태였습니다.
 * (예: "부산더샵센텀포레 신고가~!! 레이카운티2단지 12.15억 동래아이파크 8.65억 …" 조회수 600~900대)
 * 숫자만 나열하고 전망·평가하는 말("급등", "폭락", "역대급")은 쓰지 않습니다.
 */
function packTitle(head: string, items: Pick[], tail: string, max: number, joiner: string, recordMark: string): string {
  let body = "";
  for (const x of items) {
    const token = `${aptLabel(x.complex)} ${eok(x.priceManwon)}${x.record ? ` ${recordMark}` : ""}`;
    const next = body ? `${body}${joiner}${token}` : token;
    if ((head + next + tail).length > max) break;
    body = next;
  }
  return `${head}${body}${tail}`;
}

/** 제목에 넣을 단지 순서: 오늘 글 주인공들 → 신고가 → 나머지 인기·고가 단지 (직거래 제외) */
function titleOrder(first: Pick[], picks: Pick[]): Pick[] {
  const seen = new Set<string>();
  const out: Pick[] = [];
  const add = (x: Pick) => {
    const k = `${x.regionCode}|${x.complex}`;
    if (seen.has(k) || x.isDirect) return;
    seen.add(k);
    out.push(x);
  };
  first.forEach(add);
  picks.filter((x) => x.record).forEach(add);
  picks.forEach(add);
  return out;
}

/** 단지 하나에 대한 해설 문단 + 카드 이미지 자료 */
type Facts = { prevDiff: number | null; highPct: number | null };

async function commentary(x: Pick): Promise<{ text: string; card: CardPayload | null; facts: Facts }> {
  // 단지마다 두 줄:
  //  1줄) 오늘 거래 + (신고가면) 종전 최고 대비
  //  2줄) 직전 거래 · 3년 최고 · 3년 최저 · 최근 전세 (같은 평형, 숫자만)
  const facts: Facts = { prevDiff: null, highPct: null };
  const loc = `${x.group} ${x.regionName} ${x.dong}`;
  let line1 = `<b>${link(x.regionCode, x.complex)}</b>(${esc(loc)}) 전용 ${Math.floor(x.areaM2)}㎡ ${x.floor}층이 <b>${fmtManwon(x.priceManwon)}</b>에 거래됐습니다(${mdKo(x.dealDate)} 계약).`;
  if (x.record && x.record.gainManwon > 0) {
    const when = x.record.prevDealDate ? `(${x.record.prevDealDate.slice(2, 4)}년 ${Number(x.record.prevDealDate.slice(5, 7))}월)` : "";
    line1 += ` 종전 최고 ${fmtManwon(x.record.prevPriceManwon)}${when}보다 <b style='color:${C.red};'>${fmtManwon(x.record.gainManwon)}</b> 높은 신고가입니다.`;
  }
  const bits: string[] = [];
  let card: CardPayload | null = null;
  try {
    const trend = await loadComplexTrend({ code: x.regionCode, complex: x.complex, dealType: "sale", area: x.areaM2 });
    const history = trend.history.filter((t) => !t.cancelDate);
    card = buildCardPayload({ ...trend, history }, "sale");
    // 오늘 거래를 뺀 바로 앞 거래
    const ymd = Number(x.dealDate.replace(/-/g, ""));
    const prev = history.find((t) => t.ymd <= ymd && !(t.ymd === ymd && t.priceManwon === x.priceManwon && t.floor === x.floor));
    if (prev) {
      const diff = x.priceManwon - prev.priceManwon;
      facts.prevDiff = diff;
      const dir = diff > 0 ? ` → ${fmtManwon(diff)} ↑` : diff < 0 ? ` → ${fmtManwon(-diff)} ↓` : "";
      bits.push(`직전 거래 ${fmtManwon(prev.priceManwon)}(${prev.dateLabel}, ${prev.floor}층)${dir}`);
    }
    if (history.length) {
      const high = history.reduce((m, c) => (c.priceManwon > m.priceManwon ? c : m));
      const low = history.reduce((m, c) => (c.priceManwon < m.priceManwon ? c : m));
      if (high.priceManwon > x.priceManwon) facts.highPct = Math.round((x.priceManwon / high.priceManwon) * 100);
      bits.push(`3년 최고 ${fmtManwon(high.priceManwon)}(${high.dateLabel})`);
      if (low.priceManwon < high.priceManwon) bits.push(`3년 최저 ${fmtManwon(low.priceManwon)}(${low.dateLabel})`);
    }
    const j = trend.stats.latestJeonse;
    if (j && j.priceManwon > 0) bits.push(`최근 전세 ${fmtManwon(j.priceManwon)}(${j.dateLabel})`);
  } catch (e) {
    console.error("[cafe] 단지 자료 조회 실패", x.complex, e);
  }
  const line2 = bits.length ? `<br><span style='color:#555555;'>${bits.join(" · ")}</span>` : "";
  return { text: p(line1 + line2), card, facts };
}

export async function buildHighlightPost(brief: DailyBrief, records: RecordHigh[]): Promise<CafePost> {
  const dateLabel = koDate(brief.date);
  const picks = rankPicks(brief, records);
  const hero = picks[0];
  if (!hero) throw new Error("그날 매매 거래가 없습니다.");

  // 이미지를 붙일 단지: 주인공 + 다른 인기 단지 최대 2곳 (부산·울산 매매 TOP10·신고가 안에서)
  const busanTop = topN(brief.deals.filter((d) => d.group === "부산"), 10);
  const ulsanTop = topN(brief.deals.filter((d) => d.group === "울산"), 10);
  const recTop = topN([...records].sort((a, b) => b.priceManwon - a.priceManwon), 10);
  const inTables = new Set([...busanTop, ...ulsanTop, ...recTop].map((d) => `${d.regionCode}|${d.complex}`));
  const featured: Pick[] = [hero];
  for (const x of picks.slice(1)) {
    if (featured.length >= 3) break;
    if (popularity(x.complex) > 0 && inTables.has(`${x.regionCode}|${x.complex}`) && !x.isDirect) featured.push(x);
  }

  const total = brief.deals.length;
  const busanN = brief.deals.filter((d) => d.group === "부산").length;
  // 첨부 이미지는 네이버가 본문 맨 위에 붙이므로, 본문을 빈 줄 1개로 시작해 이미지 아래를 살짝 띄웁니다.
  const parts: string[] = [
    BR,
    p(`${dateLabel} 국토교통부에 신고된 부산·울산 아파트 매매는 <b>${total}건</b>(부산 ${busanN} · 울산 ${total - busanN})${records.length ? `, 그중 신고가는 <b style='color:${C.red};'>${records.length}건</b>` : ""}입니다.<br>오늘 따로 정리한 단지는 <b>${esc(featured.map((f) => aptLabel(f.complex)).join(", "))}</b>이고, 위 그래프는 각 단지의 최근 12개월 가격 흐름과 직전 거래·3년 최고/최저·전세 비교예요.`),
  ];

  const cards: CafePost["cards"] = [];
  const factsOf = new Map<Pick, Facts>();
  for (const f of featured) {
    const c = await commentary(f);
    factsOf.set(f, c.facts);
    // 단지 설명끼리는 빈 줄 없이 붙이고, 소개 문단과만 한 줄 띄웁니다
    parts.push(...(f === featured[0] ? [BR] : []), c.text);
    if (c.card) cards.push({ label: aptLabel(f.complex), payload: c.card });
  }
  parts.push(BR3);

  if (recTop.length) {
    parts.push(h(`오늘 신고가 TOP${recTop.length} (전체 ${records.length}건)`), grid(recTop.map(recordItem), { ranked: true, showGroup: true }));
    // 표 아래 한 줄 정리 (운영자가 쓰던 형식) — 검색에도 잡히게 글자로 한 번 더
    parts.push(BR, p([...records].sort((a, b) => b.priceManwon - a.priceManwon).map(recordLine).join("<br>")), BR3);
  }
  const recSet = new Map(records.map((r) => [recKey(r.regionCode, r.complex, r.areaM2, r.floor, r.priceManwon), r]));
  const withGain = (d: DailyDeal): CardItem => ({ ...d, gainManwon: recSet.get(recKey(d.regionCode, d.complex, d.areaM2, d.floor, d.priceManwon))?.gainManwon ?? null });
  if (busanTop.length) parts.push(h(`부산 (매매 TOP${busanTop.length})`), grid(busanTop.map(withGain), { ranked: true }), BR3);
  if (ulsanTop.length) parts.push(h(`울산 (매매 TOP${ulsanTop.length})`), grid(ulsanTop.map(withGain), { ranked: true }), BR3);

  const counts = (g: Group) =>
    byRegionCounts(brief.deals, g)
      .map((r) => `${r.name} ${r.count}`)
      .join(" · ");
  parts.push(h("구·군별 신고 건수"), p(`부산: ${esc(counts("부산"))}`), p(`울산: ${esc(counts("울산"))}`), BR3);
  parts.push(`<p style='color:${C.muted};'>${esc(DISCLAIMER)}</p>`, p(TAGS));

  // 예) 남천자이 15.2억 신고가~!! 레이카운티 11.75억 더샵센텀파크1차 11.15억 … | 부산·울산 실거래가
  const subject = packTitle("", titleOrder(featured, picks), " | 부산·울산 실거래가", 95, " ", "신고가~!!");
  return { kind: "highlight", subject, html: parts.join(""), cards };
}

// ── ③ 일요일 주간 정리 글 ───────────────────────────────────
/**
 * 일요일은 새로 신고된 거래가 거의 없어서, 지난 7일 신고분을 모아 한 편으로 정리합니다.
 *  - 이미지: 이번 주 주인공 단지 + 인기 단지 최대 3곳 (평일 글과 같은 카드)
 *  - 이번 주 신고가 TOP10 · 부산/울산 매매가 TOP10 · 거래 많은 단지 TOP10 · 날짜별/구·군별 건수
 * deals 에는 7일치 매매를 모두 넣고(가격 높은 순), byDay 에는 날짜별 건수를 넣어 부릅니다.
 */
export async function buildWeeklyPost(
  week: { from: string; to: string; deals: DailyDeal[]; byDay: { date: string; count: number }[] },
  records: RecordHigh[]
): Promise<CafePost> {
  const range = `${md(week.from)}~${md(week.to)}`;
  const brief = { date: week.to, totals: { sale: week.deals.length, jeonse: 0, monthly: 0 }, groups: [], highlight: week.deals[0] ?? null, records: [], deals: week.deals } as DailyBrief;
  const picks = rankPicks(brief, records);
  if (!picks.length) throw new Error("이번 주 매매 거래가 없습니다.");

  const busanTop = topN(week.deals.filter((d) => d.group === "부산"), 10);
  const ulsanTop = topN(week.deals.filter((d) => d.group === "울산"), 10);
  const recSorted = [...records].sort((a, b) => b.priceManwon - a.priceManwon);
  const recTop = topN(recSorted, 10);
  const inTables = new Set([...busanTop, ...ulsanTop, ...recTop].map((d) => `${d.regionCode}|${d.complex}`));
  const featured: Pick[] = [picks[0]];
  for (const x of picks.slice(1)) {
    if (featured.length >= 3) break;
    if (popularity(x.complex) > 0 && inTables.has(`${x.regionCode}|${x.complex}`) && !x.isDirect) featured.push(x);
  }

  const total = week.deals.length;
  const busanN = week.deals.filter((d) => d.group === "부산").length;
  const parts: string[] = [
    BR,
    p(`${range} 한 주 동안 국토교통부에 신고된 부산·울산 아파트 매매는 <b>${total}건</b>(부산 ${busanN} · 울산 ${total - busanN})${records.length ? `, 그중 신고가는 <b style='color:${C.red};'>${records.length}건</b>` : ""}입니다.<br>이번 주 따로 정리한 단지는 <b>${esc(featured.map((f) => aptLabel(f.complex)).join(", "))}</b>이고, 위 그래프는 각 단지의 최근 12개월 가격 흐름과 직전 거래·3년 최고/최저·전세 비교예요.`),
  ];
  const cards: CafePost["cards"] = [];
  for (const f of featured) {
    const c = await commentary(f);
    parts.push(...(f === featured[0] ? [BR] : []), c.text);
    if (c.card) cards.push({ label: aptLabel(f.complex), payload: c.card });
  }
  parts.push(BR3);

  if (recTop.length) {
    parts.push(h(`이번 주 신고가 TOP${recTop.length} (전체 ${records.length}건)`), grid(recTop.map(recordItem), { ranked: true, showGroup: true }));
    parts.push(BR, p(recTop.map(recordLine).join("<br>")), BR3);
  }
  const recSet = new Map(records.map((r) => [recKey(r.regionCode, r.complex, r.areaM2, r.floor, r.priceManwon), r]));
  const withGain = (d: DailyDeal): CardItem => ({ ...d, gainManwon: recSet.get(recKey(d.regionCode, d.complex, d.areaM2, d.floor, d.priceManwon))?.gainManwon ?? null });
  if (busanTop.length) parts.push(h(`부산 이번 주 매매 TOP${busanTop.length}`), grid(busanTop.map(withGain), { ranked: true }), BR3);
  if (ulsanTop.length) parts.push(h(`울산 이번 주 매매 TOP${ulsanTop.length}`), grid(ulsanTop.map(withGain), { ranked: true }), BR3);

  // 거래 많은 단지 (같은 단지 여러 건)
  const cnt = new Map<string, { d: DailyDeal; n: number }>();
  for (const d of week.deals) {
    const k = `${d.regionCode}|${d.complex}`;
    const cur = cnt.get(k);
    if (cur) cur.n++;
    else cnt.set(k, { d, n: 1 });
  }
  const busy = Array.from(cnt.values())
    .filter((x) => x.n >= 2)
    .sort((a, b) => b.n - a.n || b.d.priceManwon - a.d.priceManwon)
    .slice(0, 10);
  if (busy.length) {
    parts.push(
      h(`이번 주 거래 많은 단지 TOP${busy.length}`),
      p(busy.map((x, i) => `${i + 1}. ${link(x.d.regionCode, x.d.complex)} ${x.n}건 <span style='color:${C.muted};'>(${esc(`${x.d.group} ${x.d.regionName} ${x.d.dong}`)})</span>`).join("<br>")),
      BR3
    );
  }

  const counts = (g: Group) =>
    byRegionCounts(week.deals, g)
      .map((r) => `${r.name} ${r.count}`)
      .join(" · ");
  const days = week.byDay.filter((x) => x.count > 0).map((x) => `${md(x.date)}(${"일월화수목금토"[new Date(`${x.date}T00:00:00Z`).getUTCDay()]}) ${x.count}`).join(" · ");
  parts.push(h("신고 건수"), p(`날짜별: ${esc(days)}`), p(`부산: ${esc(counts("부산"))}`), p(`울산: ${esc(counts("울산"))}`), BR3);
  parts.push(`<p style='color:${C.muted};'>${esc(DISCLAIMER)}</p>`, p(TAGS + " #주간실거래"));

  const head = `[${range} 주간] 부산·울산 실거래 ${total}건${records.length ? `·신고가 ${records.length}건` : ""} - `;
  const subject = packTitle(head, titleOrder(featured, picks), "", 95, ", ", "신고가");
  return { kind: "weekly", subject, html: parts.join(""), cards };
}
