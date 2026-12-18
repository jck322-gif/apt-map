import { REGIONS } from "@/lib/regions";
import { yyyymm } from "@/lib/molit";
import { getDb } from "@/lib/db";
import { fetchAll } from "@/lib/fetchAll";

/**
 * 단지 하나에 대한 실거래 자료를 모으는 곳.
 *
 * 팝업(/api/complex-trend)과 단지 페이지(/apt/...)가 **같은 함수**를 씁니다.
 * 두 화면에 다른 숫자가 나오면 안 되기 때문에, 계산은 여기 한 곳에만 둡니다.
 */

export type DealTypeParam = "sale" | "jeonse" | "monthly";

export const YEARS_BACK = 3; // 3년 최고/최저 계산 범위
// 화면 그래프에 표시할 개월 수.
// 전세·월세는 단지·평형별로 거래가 드물어 6개월로 자르면 그래프가 자주 비어서, 1년으로 넓게 봅니다.
export const CHART_MONTHS = 12;

export type MonthlyPoint = {
  ymd: string;
  label: string;
  avgPriceManwon: number | null;
  minPriceManwon: number | null;
  maxPriceManwon: number | null;
  count: number;
};

export type TxDetail = {
  ymd: number;
  dateLabel: string;
  priceManwon: number;
  floor: number;
  areaM2: number;
  isRecordHigh?: boolean; // 신고가 — 그 시점까지의 최고가
  cancelDate?: string | null; // 해제(거래취소)일
  isDirect?: boolean; // 직거래 여부
  registerDate?: string | null; // 등기일자
  aptDong?: string | null; // 동
};

type DealRow = {
  deal_type: DealTypeParam;
  deal_date: string; // "2026-08-24"
  floor: number;
  area_m2: number;
  dong: string;
  build_year: number | null;
  price_manwon: number | null;
  deposit_manwon: number | null;
  monthly_rent_manwon: number | null;
  cancel_date: string | null;
  dealing_type: string | null;
  register_date: string | null;
  apt_dong: string | null;
};

export type ComplexTrend = {
  code: string;
  regionName: string;
  group: string;
  complex: string;
  dong: string | null;
  buildYear: number | null;
  age: number | null;
  dealType: DealTypeParam;
  types: number[];
  counts: { sale: number; jeonse: number; monthly: number };
  comparePoints: { sale: MonthlyPoint[]; jeonse: MonthlyPoint[] };
  history: TxDetail[];
  points: MonthlyPoint[];
  stats: {
    latestSale: TxDetail | null;
    previousSale: TxDetail | null;
    saleChangeManwon: number | null;
    saleChangePct: number | null;
    highSale: TxDetail | null;
    lowSale: TxDetail | null;
    recoveryPct: number | null;
    latestJeonse: TxDetail | null;
    gapManwon: number | null;
    gapPct: number | null;
  };
  /** 단지 페이지 해설·표에 쓰는 추가 숫자 (취소된 거래는 모두 제외) */
  insights: ComplexInsights;
  errors: { ymd: string; message: string }[];
};

/** 평형 하나의 매매 요약 */
export type AreaStat = {
  /** 대표 전용면적(㎡) — complex_types 값이 있으면 그 값, 없으면 거래에서 본 값 */
  areaM2: number;
  count3y: number;
  count12m: number;
  latest: TxDetail | null;
  high12m: number | null;
  low12m: number | null;
  median12m: number | null;
};

export type ComplexInsights = {
  /** 계약일 기준 매매 거래량 (취소 제외) */
  volume: { d30: number; m3: number; m12: number; prev3: number };
  /** 최근 매매와 "같은 평형"의 직전 매매 — 평형이 다른 거래끼리 비교하면 오해가 생겨 따로 둡니다 */
  sameAreaPrev: TxDetail | null;
  sameAreaChangePct: number | null;
  /** 최근 90일 안에 나온 신고가 건수 */
  recordHighs90d: number;
  /** 최근 12개월 안에 계약됐다가 해제(취소)된 매매 건수 */
  cancelled12m: number;
  /** 최근 12개월 직거래 비율(%) */
  directPct12m: number | null;
  /** 전세가율(%) = 최근 전세 ÷ 같은 평형 최근 매매 */
  jeonseRatePct: number | null;
  areaStats: AreaStat[];
};

function average(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

/** 거래 목록을 월별 평균·최저·최고·건수로 묶습니다 (그래프용). */
function monthlySeries(list: TxDetail[], ymds: string[]): MonthlyPoint[] {
  return ymds.map((ym) => {
    const values = list.filter((tx) => String(tx.ymd).slice(0, 6) === ym).map((tx) => tx.priceManwon);
    const m = Number(ym.slice(4, 6));
    return {
      ymd: ym,
      label: `${m}월`,
      avgPriceManwon: average(values),
      minPriceManwon: values.length ? Math.min(...values) : null,
      maxPriceManwon: values.length ? Math.max(...values) : null,
      count: values.length,
    };
  });
}

function toTx(r: DealRow, value: number): TxDetail {
  const [y, m, d] = r.deal_date.split("-").map(Number);
  return {
    ymd: y * 10000 + m * 100 + d,
    dateLabel: `${String(y).slice(2)}.${String(m).padStart(2, "0")}.${String(d).padStart(2, "0")}`,
    priceManwon: value,
    floor: r.floor,
    areaM2: Number(r.area_m2),
    cancelDate: r.cancel_date ?? null,
    isDirect: (r.dealing_type ?? "").includes("직거래"),
    registerDate: r.register_date ?? null,
    aptDong: r.apt_dong ?? null,
  };
}

/**
 * 신고가 표시 — 오래된 거래부터 훑으면서, 그 시점까지의 최고가를 넘어선 거래에 표시합니다.
 * 취소된 거래는 최고가 계산에서 제외합니다.
 * (우리가 가진 자료가 3년치라 "3년 내 최고가"라는 뜻입니다.)
 *
 * 평형별로 따로 셉니다. 한 단지에 84㎡와 59㎡가 섞여 있으면 59㎡ 거래는
 * 아무리 비싸게 팔려도 84㎡ 가격을 넘지 못해 영영 신고가가 될 수 없기 때문입니다.
 * 면적은 반올림해서 묶습니다 — 84.82㎡와 84.98㎡는 사실상 같은 타입입니다.
 * 그 평형의 첫 거래는 비교할 앞선 거래가 없으므로 신고가로 세지 않습니다.
 * (Supabase의 record_highs 뷰와 같은 규칙입니다.)
 */
function markRecordHighs(list: TxDetail[]): TxDetail[] {
  const oldestFirst = [...list].sort((a, b) => a.ymd - b.ymd);
  const bestByArea = new Map<number, number>();
  for (const tx of oldestFirst) {
    if (tx.cancelDate) continue;
    const key = Math.round(tx.areaM2);
    const best = bestByArea.get(key);
    if (best === undefined) {
      bestByArea.set(key, tx.priceManwon);
      continue;
    }
    if (tx.priceManwon > best) {
      tx.isRecordHigh = true;
      bestByArea.set(key, tx.priceManwon);
    }
  }
  return list;
}

function median(nums: number[]): number | null {
  if (nums.length === 0) return null;
  const a = [...nums].sort((x, y) => x - y);
  const mid = Math.floor(a.length / 2);
  return a.length % 2 ? a[mid] : Math.round((a[mid - 1] + a[mid]) / 2);
}

/** Date → 20260923 같은 숫자 (TxDetail.ymd와 같은 형식) */
function ymdNum(d: Date): number {
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

function daysAgo(now: Date, days: number): number {
  return ymdNum(new Date(now.getTime() - days * 86400000));
}

export function buildInsights(
  sales: TxDetail[],
  jeonse: TxDetail[],
  types: number[],
  now: Date
): ComplexInsights {
  // sales/jeonse는 최신순, 취소 거래 포함 상태로 들어옵니다.
  const valid = sales.filter((t) => !t.cancelDate);
  const validJeonse = jeonse.filter((t) => !t.cancelDate);
  const d30 = daysAgo(now, 30);
  const d90 = daysAgo(now, 90);
  const d180 = daysAgo(now, 182);
  const d365 = daysAgo(now, 365);

  const volume = {
    d30: valid.filter((t) => t.ymd >= d30).length,
    m3: valid.filter((t) => t.ymd >= d90).length,
    prev3: valid.filter((t) => t.ymd >= d180 && t.ymd < d90).length,
    m12: valid.filter((t) => t.ymd >= d365).length,
  };

  const latest = valid[0] ?? null;
  const key = (a: number) => Math.round(a);
  const sameAreaPrev = latest ? valid.slice(1).find((t) => key(t.areaM2) === key(latest.areaM2)) ?? null : null;
  const sameAreaChangePct =
    latest && sameAreaPrev && sameAreaPrev.priceManwon
      ? ((latest.priceManwon - sameAreaPrev.priceManwon) / sameAreaPrev.priceManwon) * 100
      : null;

  const recordHighs90d = valid.filter((t) => t.isRecordHigh && t.ymd >= d90).length;
  const cancelled12m = sales.filter((t) => t.cancelDate && t.ymd >= d365).length;
  const last12 = valid.filter((t) => t.ymd >= d365);
  const directPct12m = last12.length >= 5 ? (last12.filter((t) => t.isDirect).length / last12.length) * 100 : null;

  // 전세가율 — 최근 전세와 같은 평형의 최근 매매를 비교합니다 (1년 안의 거래끼리만).
  let jeonseRatePct: number | null = null;
  const lj = validJeonse[0];
  if (lj && lj.ymd >= d365) {
    const ls = valid.find((t) => key(t.areaM2) === key(lj.areaM2) && t.ymd >= d365);
    if (ls && ls.priceManwon) jeonseRatePct = (lj.priceManwon / ls.priceManwon) * 100;
  }

  // 평형별 요약 — 면적을 반올림해 묶습니다 (84.82㎡와 84.98㎡는 같은 타입).
  const groups = new Map<number, TxDetail[]>();
  for (const t of valid) {
    const k = key(t.areaM2);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(t);
  }
  const areaStats: AreaStat[] = [...groups.entries()]
    .map(([k, list]) => {
      const recent = list.filter((t) => t.ymd >= d365).map((t) => t.priceManwon);
      const typed = types.find((a) => key(a) === k);
      return {
        areaM2: typed ?? list[0].areaM2,
        count3y: list.length,
        count12m: recent.length,
        latest: list[0] ?? null,
        high12m: recent.length ? Math.max(...recent) : null,
        low12m: recent.length ? Math.min(...recent) : null,
        median12m: median(recent),
      };
    })
    .sort((a, b) => a.areaM2 - b.areaM2);

  return {
    volume,
    sameAreaPrev,
    sameAreaChangePct,
    recordHighs90d,
    cancelled12m,
    directPct12m,
    jeonseRatePct,
    areaStats,
  };
}

export class ComplexError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/** 단지(+평형) 하나의 3년치 실거래를 읽어 화면에 필요한 형태로 정리합니다. */
export async function loadComplexTrend(opts: {
  code: string;
  complex: string;
  dealType?: DealTypeParam;
  area?: number | null;
}): Promise<ComplexTrend> {
  const code = opts.code;
  const complex = (opts.complex ?? "").trim();
  const dealType = (opts.dealType ?? "sale") as DealTypeParam;
  const targetArea = opts.area ?? null;

  const region = REGIONS.find((r) => r.code === code);
  if (!region) throw new ComplexError(`알 수 없는 지역 코드입니다: ${code}`, 400);
  if (!complex) throw new ComplexError("단지명(complex)이 필요합니다.", 400);
  if (!["sale", "jeonse", "monthly"].includes(dealType)) {
    throw new ComplexError(`알 수 없는 dealType입니다: ${dealType}`, 400);
  }

  let db;
  try {
    db = getDb();
  } catch (err) {
    throw new ComplexError(err instanceof Error ? err.message : String(err), 500);
  }

  const now = new Date();
  const from = new Date(now.getFullYear() - YEARS_BACK, now.getMonth(), 1);
  const fromStr = `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, "0")}-01`;

  // 이 단지(+평형)의 3년치 거래를 표에서 직접 가져와, 필요한 통계는 여기서 계산합니다.
  //
  // 데이터베이스는 한 번에 1000건까지만 돌려줍니다. 예전에는 limit(1000) 한 번으로 받아서
  // 삼익비치·엘시티 같은 대단지는 최근 1년 남짓만 들어오고 "3년 최고가·거래 건수"가 틀렸습니다.
  // 이제 1000건씩 나눠 끝까지 받습니다.
  const hasArea = targetArea !== null && Number.isFinite(targetArea);
  const makeQuery = (f: number, t: number) => {
    let q = db
      .from("deals")
      .select(
        "deal_type, deal_date, floor, area_m2, dong, build_year, price_manwon, deposit_manwon, monthly_rent_manwon, cancel_date, dealing_type, register_date, apt_dong"
      )
      .eq("region_code", region.code)
      .eq("complex", complex)
      .gte("deal_date", fromStr);
    // 같은 단지라도 평형이 다르면 가격대가 크게 달라서, 특정 거래로 들어온 경우
    // 같은 평형(오차 0.5㎡ 이내)끼리만 비교합니다.
    if (hasArea) q = q.gte("area_m2", (targetArea as number) - 0.5).lte("area_m2", (targetArea as number) + 0.5);
    return q.order("deal_date", { ascending: false }).order("id", { ascending: false }).range(f, t);
  };

  // 이 단지가 가진 평형(타입) 목록 — 화면에서 타입을 바꿔가며 볼 수 있도록 항상 함께 내려줍니다.
  const typesQuery = db
    .from("complex_types")
    .select("area_m2")
    .eq("region_code", region.code)
    .eq("complex", complex);

  let rows: DealRow[];
  let typesRes;
  try {
    [rows, typesRes] = await Promise.all([
      fetchAll<DealRow>(makeQuery, { hardCap: 20000, parallel: 3 }),
      typesQuery,
    ]);
  } catch (err) {
    throw new ComplexError(`데이터베이스 조회 실패: ${err instanceof Error ? err.message : String(err)}`, 500);
  }
  if (typesRes.error) throw new ComplexError(`데이터베이스 조회 실패: ${typesRes.error.message}`, 500);
  const types = Array.from(
    new Set((typesRes.data ?? []).map((t: { area_m2: number | string }) => Number(t.area_m2)))
  ).sort((a, b) => a - b);

  const allSales = rows
    .filter((r) => r.deal_type === "sale" && r.price_manwon !== null)
    .map((r) => toTx(r, r.price_manwon as number))
    .sort((a, b) => b.ymd - a.ymd);

  const allJeonse = rows
    .filter((r) => r.deal_type === "jeonse" && r.deposit_manwon !== null)
    .map((r) => toTx(r, r.deposit_manwon as number))
    .sort((a, b) => b.ymd - a.ymd);

  const allMonthly = rows
    .filter((r) => r.deal_type === "monthly" && r.monthly_rent_manwon !== null)
    .map((r) => toTx(r, r.monthly_rent_manwon as number))
    .sort((a, b) => b.ymd - a.ymd);

  // 단지 기본 정보 — 가장 최근 거래에서 동·준공년도를 가져옵니다.
  const infoRow = rows.slice().sort((a, b) => (a.deal_date < b.deal_date ? 1 : -1))[0];
  const buildYear = infoRow?.build_year ?? null;
  const age = buildYear ? now.getFullYear() - buildYear + 1 : null;
  const dong = infoRow?.dong ?? null;

  // 요약 숫자에서는 해제(취소)된 거래를 뺍니다. 취소된 고가 거래가 "3년 최고가"로 잡히면
  // 실제로는 성사되지 않은 가격을 보여주게 되기 때문입니다. (거래 목록에는 "취소"로 그대로 보입니다.)
  const validSales = allSales.filter((t) => !t.cancelDate);
  const validJeonse = allJeonse.filter((t) => !t.cancelDate);
  const latestSale = validSales[0] ?? null;
  // 직전 거래·3년 최고/최저·회복율은 "최근 거래와 같은 평형"끼리만 견줍니다.
  // 단지 전체 페이지에서 평형을 섞으면 "24억(대형) 대비 8억(소형) → 회복율 33%" 같은
  // 의미 없는 숫자가 나오기 때문입니다. (평형별 페이지에서는 원래 한 평형만 들어옵니다.)
  const sameArea = latestSale
    ? validSales.filter((t) => Math.round(t.areaM2) === Math.round(latestSale.areaM2))
    : [];
  const previousSale = sameArea[1] ?? null;
  const highSale = sameArea.length
    ? sameArea.reduce((max, cur) => (cur.priceManwon > max.priceManwon ? cur : max))
    : null;
  const lowSale = sameArea.length
    ? sameArea.reduce((min, cur) => (cur.priceManwon < min.priceManwon ? cur : min))
    : null;
  const recoveryPct =
    latestSale && highSale && highSale.priceManwon !== 0
      ? (latestSale.priceManwon / highSale.priceManwon) * 100
      : null;
  const saleChangeManwon = latestSale && previousSale ? latestSale.priceManwon - previousSale.priceManwon : null;
  const saleChangePct =
    latestSale && previousSale && previousSale.priceManwon !== 0
      ? ((saleChangeManwon as number) / previousSale.priceManwon) * 100
      : null;

  // 전세도 가능하면 같은 평형의 최근 전세와 견줘 갭을 계산합니다.
  const latestJeonse =
    (latestSale && validJeonse.find((t) => Math.round(t.areaM2) === Math.round(latestSale.areaM2))) ||
    validJeonse[0] ||
    null;
  const gapManwon = latestSale && latestJeonse ? latestSale.priceManwon - latestJeonse.priceManwon : null;
  const gapPct =
    latestSale && gapManwon !== null && latestSale.priceManwon !== 0
      ? (gapManwon / latestSale.priceManwon) * 100
      : null;

  // 그래프용 월별 집계 — 현재 보고 있는 거래유형 기준
  const chartYmds = Array.from({ length: CHART_MONTHS }, (_, i) => yyyymm(-(CHART_MONTHS - 1) + i, now));
  markRecordHighs(allSales);
  const source = dealType === "sale" ? allSales : markRecordHighs(dealType === "jeonse" ? allJeonse : allMonthly);
  const noCancel = (list: TxDetail[]) => list.filter((t) => !t.cancelDate);
  const points: MonthlyPoint[] = monthlySeries(noCancel(source), chartYmds);
  const insights = buildInsights(allSales, allJeonse, types, now);

  return {
    code: region.code,
    regionName: region.name,
    group: region.group,
    complex,
    dong,
    buildYear,
    age,
    dealType,
    types,
    counts: { sale: allSales.length, jeonse: allJeonse.length, monthly: allMonthly.length },
    comparePoints: {
      sale: monthlySeries(validSales, chartYmds),
      jeonse: monthlySeries(validJeonse, chartYmds),
    },
    history: source.slice(0, 200),
    points,
    stats: {
      latestSale,
      previousSale,
      saleChangeManwon,
      saleChangePct,
      highSale,
      lowSale,
      recoveryPct,
      latestJeonse,
      gapManwon,
      gapPct,
    },
    insights,
    errors: [],
  };
}

export type ComplexListRow = {
  regionCode: string;
  complex: string;
  dong: string | null;
  buildYear: number | null;
  saleCount: number;
  totalCount: number;
  lastDealDate: string | null;
};

/**
 * 같은 동의 다른 단지 — 단지 페이지 아래 "주변 단지" 링크에 씁니다.
 * 거래가 많은 순으로 몇 개만 고릅니다. 실패해도 페이지는 떠야 하므로 빈 배열을 돌려줍니다.
 */
export async function listNearbyComplexes(
  regionCode: string,
  dong: string | null,
  exclude: string,
  limit = 6
): Promise<ComplexListRow[]> {
  if (!dong) return [];
  try {
    const rows = await listComplexes(regionCode);
    return rows
      .filter((r) => r.dong === dong && r.complex !== exclude && r.saleCount >= 3)
      .sort((a, b) => b.totalCount - a.totalCount)
      .slice(0, limit);
  } catch {
    return [];
  }
}

/**
 * 같은 구·군 안에서 준공연도가 비슷한(±3년) 다른 동 단지 — 단지 페이지 아래 "비슷한 연식 단지" 링크에 씁니다.
 * 같은 동 단지(listNearbyComplexes)와 겹치지 않게 다른 동만 고르고, 거래가 많은 순으로 몇 개만 보여줍니다.
 * 구 전체로 링크가 퍼져서 검색엔진이 단지 페이지를 더 고르게 찾아가고, 방문자도 비교할 단지를 바로 누를 수 있습니다.
 * 실패해도 페이지는 떠야 하므로 빈 배열을 돌려줍니다.
 */
export async function listSimilarComplexes(
  regionCode: string,
  buildYear: number | null,
  dong: string | null,
  exclude: string,
  limit = 6
): Promise<ComplexListRow[]> {
  if (!buildYear) return [];
  try {
    const rows = await listComplexes(regionCode);
    return rows
      .filter(
        (r) =>
          r.complex !== exclude &&
          r.dong !== dong &&
          r.buildYear !== null &&
          Math.abs(r.buildYear - buildYear) <= 3 &&
          r.saleCount >= 5
      )
      .sort((a, b) => b.totalCount - a.totalCount)
      .slice(0, limit);
  } catch {
    return [];
  }
}

/** 한 지역의 단지 목록 (거래가 많은 순). 단지 목록 페이지와 사이트맵이 씁니다. */
export async function listComplexes(regionCode: string, limit = 1000): Promise<ComplexListRow[]> {
  const db = getDb();
  const { data, error } = await db
    .from("complex_list")
    .select("region_code, complex, dong, build_year, sale_cnt, total_cnt, last_deal_date")
    .eq("region_code", regionCode)
    .order("total_cnt", { ascending: false })
    .limit(limit);
  if (error) throw new ComplexError(`단지 목록 조회 실패: ${error.message}`, 500);
  return (data ?? []).map((r: Record<string, unknown>) => ({
    regionCode: String(r.region_code),
    complex: String(r.complex),
    dong: (r.dong as string) ?? null,
    buildYear: (r.build_year as number) ?? null,
    saleCount: Number(r.sale_cnt ?? 0),
    totalCount: Number(r.total_cnt ?? 0),
    lastDealDate: (r.last_deal_date as string) ?? null,
  }));
}

/**
 * 사이트맵에 넣을 단지 목록 — 거래가 minCount건 이상인 단지만.
 * 거래 1~2건짜리 단지까지 전부 올리면 내용이 얇은 페이지가 무더기로 색인 요청되어 오히려 손해입니다.
 * PostgREST가 한 번에 1000행까지만 주기 때문에 나눠서 받아옵니다.
 */
export async function listAllComplexesForSitemap(minCount = 3, hardCap = 8000): Promise<ComplexListRow[]> {
  const db = getDb();
  const out: ComplexListRow[] = [];
  const PAGE = 1000;
  for (let from = 0; from < hardCap; from += PAGE) {
    const { data, error } = await db
      .from("complex_list")
      .select("region_code, complex, dong, build_year, sale_cnt, total_cnt, last_deal_date")
      .gte("total_cnt", minCount)
      .order("region_code", { ascending: true })
      .order("complex", { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw new ComplexError(`사이트맵용 단지 목록 조회 실패: ${error.message}`, 500);
    const rows = data ?? [];
    for (const r of rows as Record<string, unknown>[]) {
      out.push({
        regionCode: String(r.region_code),
        complex: String(r.complex),
        dong: (r.dong as string) ?? null,
        buildYear: (r.build_year as number) ?? null,
        saleCount: Number(r.sale_cnt ?? 0),
        totalCount: Number(r.total_cnt ?? 0),
        lastDealDate: (r.last_deal_date as string) ?? null,
      });
    }
    if (rows.length < PAGE) break;
  }
  return out;
}

/** 단지 페이지 주소 — 한글이 그대로 들어가야 검색에 유리합니다. */
export function complexHref(regionCode: string, complex: string): string {
  // 주소는 늘 NFC 한글로 만듭니다 (canonical·사이트맵·내부 링크가 같은 주소를 가리키도록).
  return `/apt/${regionCode}/${encodeURIComponent(complex.normalize("NFC"))}`;
}

/** 동 페이지 주소 (예: /apt/26500/dong/남천동)
 *  단지 주소(/apt/26500/삼익비치)와 섞이지 않도록 가운데에 dong 을 끼워 넣었습니다.
 *  Next.js는 같은 자리에서 고정 글자(dong)를 [complex] 같은 변수보다 먼저 맞춰봅니다. */
export function dongHref(regionCode: string, dong: string): string {
  return `/apt/${regionCode}/dong/${encodeURIComponent(dong.normalize("NFC"))}`;
}

/** 평형별 단지 페이지 주소 (예: /apt/26500/삼익비치/95.17) */
export function complexAreaHref(regionCode: string, complex: string, areaM2: number): string {
  return `${complexHref(regionCode, complex)}/${areaM2}`;
}

export type DongDeal = {
  complex: string;
  areaM2: number;
  floor: number;
  priceManwon: number;
  dateLabel: string;
};

export type DongSummary = {
  regionCode: string;
  regionName: string;
  group: string;
  dong: string;
  complexes: ComplexListRow[];
  /** 최근 1년 이 동에서 가장 비싸게 팔린 매매 (평형 무관) */
  topSales: DongDeal[];
  /** 최근 1년 국평(전용 83~86㎡) 중 가장 비싸게 팔린 매매 */
  topSales84: DongDeal[];
  /** 최근 1년 이 동의 매매 신고 건수 */
  saleCount12m: number;
  /** 최근 1년 단지별 전용 3.3㎡당 매매가(중간값) 순위 — 매매 2건 이상인 단지만 */
  priceRank: DongPriceRank[];
};

export type DongPriceRank = {
  complex: string;
  /** 전용면적 3.3㎡당 매매가 중간값 (만원) */
  perPyeongManwon: number;
  /** 최근 1년 매매 건수 */
  count: number;
  /** 국평(83~86㎡) 최근 매매가 (만원). 없으면 null */
  latest84Manwon: number | null;
  buildYear: number | null;
};

type RawDeal = {
  complex: string;
  area_m2: number | string;
  floor: number;
  price_manwon: number | null;
  deal_date: string;
  cancel_date: string | null;
};

/** 가격 높은 순으로 정렬된 목록에서 단지마다 첫 한 건씩만 골라냅니다. */
function pickOnePerComplex(rows: RawDeal[], limit: number): DongDeal[] {
  const seen = new Set<string>();
  const out: DongDeal[] = [];
  for (const r of rows) {
    if (seen.has(r.complex)) continue;
    seen.add(r.complex);
    out.push(toDongDeal(r));
    if (out.length >= limit) break;
  }
  return out;
}

function toDongDeal(r: RawDeal): DongDeal {
  const [y, m, d] = r.deal_date.split("-").map(Number);
  return {
    complex: r.complex,
    areaM2: Number(r.area_m2),
    floor: r.floor,
    priceManwon: r.price_manwon as number,
    dateLabel: `${String(y).slice(2)}.${String(m).padStart(2, "0")}.${String(d).padStart(2, "0")}`,
  };
}

/**
 * 동(법정동) 하나의 요약 — 단지 목록 + 최근 1년 최고가 거래 + 국평 최고가.
 *
 * 단지 링크만 늘어놓은 페이지는 검색엔진이 "내용이 얇다"고 봅니다.
 * 그 동에서 실제로 무슨 일이 있었는지 숫자로 보여주려고 거래 목록을 함께 담습니다.
 */
export async function getDongSummary(regionCode: string, dong: string): Promise<DongSummary | null> {
  const region = REGIONS.find((r) => r.code === regionCode);
  if (!region) return null;

  const db = getDb();
  const from = new Date();
  from.setFullYear(from.getFullYear() - 1);
  const fromStr = `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, "0")}-01`;

  const [complexes, dealsRes, countRes, allRes] = await Promise.all([
    listComplexes(regionCode),
    db
      .from("deals")
      .select("complex, area_m2, floor, price_manwon, deal_date, cancel_date")
      .eq("region_code", regionCode)
      .eq("dong", dong)
      .eq("deal_type", "sale")
      .gte("deal_date", fromStr)
      .order("price_manwon", { ascending: false })
      .limit(600),
    // 최근 1년 매매 건수는 따로 셉니다. 위 목록은 비싼 순 600건까지만 받아서, 우동처럼 거래가 많은
    // 동은 건수가 600에서 멈춰 버렸습니다.
    db
      .from("deals")
      .select("id", { count: "exact", head: true })
      .eq("region_code", regionCode)
      .eq("dong", dong)
      .eq("deal_type", "sale")
      .is("cancel_date", null)
      .gte("deal_date", fromStr),
    // 단지별 평당가 순위용 — 최근 1년 매매 전부(가격순 600건 제한 없이). 동 하나라 많아야 수천 건입니다.
    db
      .from("deals")
      .select("complex, area_m2, price_manwon, deal_date")
      .eq("region_code", regionCode)
      .eq("dong", dong)
      .eq("deal_type", "sale")
      .is("cancel_date", null)
      .gte("deal_date", fromStr)
      .order("deal_date", { ascending: false })
      .limit(5000),
  ]);
  // 조회 오류를 "거래 없음"으로 보여주지 않고 그대로 던집니다 (페이지가 500 → 마지막 정상 화면 유지).
  if (dealsRes.error) throw new ComplexError(`동 거래 조회 실패: ${dealsRes.error.message}`, 500);

  const mine = complexes.filter((c) => c.dong === dong);
  if (mine.length === 0) return null;

  const rows = ((dealsRes.data ?? []) as RawDeal[]).filter(
    (r) => !r.cancel_date && r.price_manwon !== null
  );

  // 한 단지가 표를 독식하지 않게 단지마다 가장 비싼 거래 1건씩만 뽑습니다.
  // (그러지 않으면 큰 단지 하나가 10칸을 다 차지해서 "이 동에서 비싼 아파트"를 알 수 없습니다.)
  const topSales = pickOnePerComplex(rows, 10);
  const topSales84 = pickOnePerComplex(
    rows.filter((r) => Number(r.area_m2) >= 83 && Number(r.area_m2) <= 86),
    10
  );

  // 단지별 전용 3.3㎡당 가격(중간값) — 평형이 섞여도 단지끼리 비교할 수 있는 숫자입니다.
  const byComplex = new Map<string, { per: number[]; latest84: number | null }>();
  for (const r of (allRes.data ?? []) as { complex: string; area_m2: number | string; price_manwon: number | null }[]) {
    const a = Number(r.area_m2);
    if (!r.price_manwon || !a) continue;
    const e = byComplex.get(r.complex) ?? { per: [], latest84: null };
    e.per.push((r.price_manwon / a) * 3.305785);
    // 최신순으로 받았으니 처음 만난 국평 거래가 가장 최근 거래입니다.
    if (e.latest84 === null && a >= 83 && a <= 86) e.latest84 = r.price_manwon;
    byComplex.set(r.complex, e);
  }
  const median = (xs: number[]) => {
    const v = [...xs].sort((x, y) => x - y);
    const m = Math.floor(v.length / 2);
    return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
  };
  const yearOf = new Map(mine.map((c) => [c.complex, c.buildYear ?? null]));
  const priceRank: DongPriceRank[] = [...byComplex.entries()]
    .filter(([, e]) => e.per.length >= 2)
    .map(([complex, e]) => ({
      complex,
      perPyeongManwon: Math.round(median(e.per)),
      count: e.per.length,
      latest84Manwon: e.latest84,
      buildYear: yearOf.get(complex) ?? null,
    }))
    .sort((a, b) => b.perPyeongManwon - a.perPyeongManwon)
    .slice(0, 20);

  return {
    regionCode,
    regionName: region.name,
    group: region.group,
    dong,
    priceRank,
    complexes: mine.sort((a, b) => a.complex.localeCompare(b.complex, "ko")),
    topSales,
    topSales84,
    saleCount12m: countRes.error || countRes.count === null ? rows.length : countRes.count,
  };
}

/** 한 구·군에 있는 동 목록 (단지 수와 함께). 구 페이지와 사이트맵이 씁니다. */
export async function listDongs(
  regionCode: string
): Promise<{ dong: string; complexCount: number }[]> {
  const rows = await listComplexes(regionCode);
  const map = new Map<string, number>();
  for (const r of rows) {
    const key = r.dong ?? "기타";
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return [...map.entries()]
    .map(([dong, complexCount]) => ({ dong, complexCount }))
    .sort((a, b) => a.dong.localeCompare(b.dong, "ko"));
}
