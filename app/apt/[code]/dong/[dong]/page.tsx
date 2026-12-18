import type { Metadata } from "next";
import { THIN_DONG_MIN_COMPLEXES, THIN_DONG_MIN_SALES, NOINDEX } from "@/lib/thin";
import Link from "next/link";
import { notFound } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import AdSlot from "@/components/AdSlot";
import { REGIONS } from "@/lib/regions";
import { SITE_NAME } from "@/lib/site";
import { eokShort, fmtManwon, aptLabel } from "@/lib/format";
import { getDongSummary, listDongs, complexHref, dongHref, type DongDeal } from "@/lib/complex";
import JsonLd from "@/components/JsonLd";

/**
 * 동 이름 대신 동네 별칭으로 많이 검색하는 곳 — 제목·설명에 같이 적어 "광안리 아파트 가격"처럼
 * 찾는 사람도 이 페이지에 닿게 합니다. 키: "구·군코드|동"
 */
const DONG_ALIAS: Record<string, string> = {
  "26500|광안동": "광안리",
  "26500|민락동": "광안리·민락수변",
  "26500|남천동": "남천·광안리",
  "26350|우동": "해운대·마린시티·센텀",
  "26350|중동": "해운대",
  "26350|좌동": "해운대 신시가지",
  "26350|재송동": "센텀",
  "26290|대연동": "대연·경성대",
  "26290|용호동": "용호·오륙도",
  "26230|부전동": "서면",
  "26230|전포동": "서면·전포",
  "26260|온천동": "온천장·동래",
  "26260|명륜동": "동래",
  "26470|거제동": "아시아드·거제",
  "26440|명지동": "명지국제신도시",
  "26440|강동동": "에코델타시티",
  "26710|정관읍": "정관신도시",
  "26710|일광읍": "일광신도시",
  "31140|신정동": "울산 문수로",
  "31140|옥동": "울산 옥동 학군",
  "31110|우정동": "울산 혁신도시",
  "31110|유곡동": "울산 혁신도시",
};

export const revalidate = 86400;
export const dynamicParams = true;

function decodeName(v: string): string {
  try {
    // 한글 자모가 풀어진 형태(NFD)로 들어온 주소도 같은 단지로 보도록 NFC로 맞춥니다.
    // (같은 단지가 주소 두 개로 잡혀 "표준(canonical) 없는 중복 페이지"가 되는 것을 막습니다.)
    return decodeURIComponent(v).normalize("NFC");
  } catch {
    return v.normalize("NFC");
  }
}

type Params = { code: string; dong: string };

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const region = REGIONS.find((r) => r.code === params.code);
  const dong = decodeName(params.dong);
  if (!region) return { title: `${dong} 아파트 실거래가 | ${SITE_NAME}` };

  const full = `${region.group}광역시 ${region.name} ${dong}`;
  const alias = DONG_ALIAS[`${region.code}|${dong}`];
  const year = new Date().getFullYear();
  let extra = "";
  let topLabel = "";
  let thin = false;
  try {
    const s = await getDongSummary(params.code, dong);
    // 단지도 몇 곳 없고 1년 매매도 몇 건 없는 동은 검색엔진에 올리지 않습니다 (lib/thin.ts).
    if (s) thin = s.complexes.length < THIN_DONG_MIN_COMPLEXES && s.saleCount12m < THIN_DONG_MIN_SALES;
    if (s?.topSales[0]) {
      topLabel = ` · 최고 ${eokShort(s.topSales[0].priceManwon)}(${s.topSales[0].complex})`;
      extra = ` 최근 1년 이 동에서 가장 비싼 매매는 ${s.topSales[0].complex} ${Math.round(
        s.topSales[0].areaM2
      )}㎡ ${fmtManwon(s.topSales[0].priceManwon)}입니다.`;
    }
  } catch {
    /* 설명 문구만 빠집니다 */
  }

  return {
    title: `${dong}${alias ? `(${alias})` : ""} 아파트 가격 순위 ${year}${topLabel} — ${region.name} 실거래가 | ${SITE_NAME}`,
    description: `${full}${alias ? `(${alias})` : ""} 아파트 가격 순위입니다. 단지별 평당가 순위, 최근 1년 최고가 거래, 국평(84㎡) 시세를 국토교통부 실거래가로 정리했습니다.${extra}`,
    alternates: { canonical: `/apt/${region.code}/dong/${encodeURIComponent(dong)}` },
    ...(thin ? { robots: NOINDEX } : {}),
  };
}

function DealTable({ rows, code, caption }: { rows: DongDeal[]; code: string; caption: string }) {
  if (rows.length === 0) return <p className="empty-note">{caption} 해당하는 거래가 없습니다.</p>;
  return (
    <div className="top5-table-wrap">
      <table className="top5-table">
        <thead>
          <tr>
            <th className="c-rank">#</th>
            <th className="c-name">아파트</th>
            <th className="c-area">전용</th>
            <th className="c-price">매매가</th>
            <th className="c-date">계약일</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((d, i) => (
            <tr key={`${d.complex}-${d.priceManwon}-${i}`}>
              <td className="c-rank">
                <span className={`rank-badge${i === 0 ? " first" : ""}`}>{i + 1}</span>
              </td>
              <td className="c-name">
                <Link href={complexHref(code, d.complex)} className="t5-complex-link">
                  {aptLabel(d.complex)}
                </Link>
                <span className="t5-loc">{d.floor}층</span>
              </td>
              <td className="c-area">{Math.round(d.areaM2)}㎡</td>
              <td className="c-price">{fmtManwon(d.priceManwon)}</td>
              <td className="c-date">{d.dateLabel}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function DongPage({ params }: { params: Params }) {
  const region = REGIONS.find((r) => r.code === params.code);
  if (!region) notFound();

  const dong = decodeName(params.dong);
  // 데이터베이스 오류는 그대로 던집니다(500). 예전에는 오류도 404로 보내서, 잠깐의 장애 때
  // 구글이 멀쩡한 동 페이지를 "없는 페이지"로 기록할 수 있었습니다.
  const s = await getDongSummary(params.code, dong);
  if (!s) notFound();

  const full = `${s.group}광역시 ${s.regionName} ${s.dong}`;
  const alias = DONG_ALIAS[`${region.code}|${s.dong}`];
  // 같은 구·군의 다른 동 (단지 3곳 이상) — 옆 동으로 넘어가 보게 합니다.
  const otherDongs = (await listDongs(region.code).catch(() => []))
    .filter((d) => d.dong !== s.dong && d.dong !== "기타" && d.complexCount >= 3)
    .sort((a, b) => b.complexCount - a.complexCount)
    .slice(0, 12);
  const p1 = s.priceRank[0];
  const k1 = s.topSales84[0];
  const faq = [
    s.topSales[0] && {
      q: `${s.dong}에서 가장 비싸게 팔린 아파트는?`,
      a: `최근 1년 동안 ${s.dong}에서 가장 비싼 매매는 ${s.topSales[0].complex} 전용 ${Math.round(
        s.topSales[0].areaM2
      )}㎡ ${fmtManwon(s.topSales[0].priceManwon)}(${s.topSales[0].dateLabel} 계약)입니다.`,
    },
    p1 && {
      q: `${s.dong}에서 평당가가 가장 높은 단지는?`,
      a: `최근 1년 매매 기준 전용 3.3㎡당 가격이 가장 높은 단지는 ${p1.complex}로 약 ${fmtManwon(
        p1.perPyeongManwon
      )}입니다(매매 ${p1.count}건의 중간값).`,
    },
    k1 && {
      q: `${s.dong} 국평(84㎡) 아파트 최고가는?`,
      a: `최근 1년 ${s.dong} 국평(전용 83~86㎡) 최고가는 ${k1.complex} ${fmtManwon(k1.priceManwon)}(${k1.floor}층, ${k1.dateLabel} 계약)입니다.`,
    },
    {
      q: `${s.dong} 아파트 거래는 얼마나 되나요?`,
      a: `${full}에는 최근 3년 안에 거래가 신고된 아파트가 ${s.complexes.length}개 단지 있고, 최근 1년 매매 신고는 ${s.saleCount12m.toLocaleString()}건입니다.`,
    },
  ].filter(Boolean) as { q: string; a: string }[];
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };

  return (
    <div className="wrap">
      <SiteHeader current="apt" />

      <article className="block">
        <nav className="crumbs">
          <Link href="/apt">단지</Link>
          <span>›</span>
          <Link href={`/apt/${region.code}`}>{region.name}</Link>
        </nav>

        <JsonLd data={jsonLd} />
        <h1 className="guide-title">
          {s.dong} 아파트 가격 순위 · 실거래가
        </h1>
        <p className="guide-meta">
          {full}
          {alias ? ` · ${alias}` : ""}
        </p>

        <p className="guide-summary">
          {full}에는 최근 3년 안에 거래가 신고된 아파트가 <strong>{s.complexes.length}개 단지</strong>{" "}
          있습니다. 최근 1년간 이 동에서 신고된 매매는 {s.saleCount12m.toLocaleString()}건입니다.
          {s.topSales[0] && (
            <>
              {" "}
              가장 비싼 거래는 <strong>{s.topSales[0].complex}</strong>{" "}
              {Math.round(s.topSales[0].areaM2)}㎡ <strong>{fmtManwon(s.topSales[0].priceManwon)}</strong>
              였습니다.
            </>
          )}
        </p>

        {s.priceRank.length > 0 && (
          <section className="brief-section">
            <h2 className="brief-h2">
              {s.dong} 단지별 가격 순위 <span className="brief-count">평당가 · 최근 1년</span>
            </h2>
            <p className="type-help">
              평형이 달라도 비교할 수 있게, 단지마다 최근 1년 매매가를 전용 3.3㎡(1평)당 가격으로 바꿔 중간값으로
              줄 세웠습니다. 매매가 2건 이상인 단지만 넣었습니다.
            </p>
            <div className="top5-table-wrap">
              <table className="top5-table">
                <thead>
                  <tr>
                    <th className="c-rank">#</th>
                    <th className="c-name">아파트</th>
                    <th className="c-price">3.3㎡당</th>
                    <th className="c-area">국평 최근</th>
                    <th className="c-date">매매</th>
                  </tr>
                </thead>
                <tbody>
                  {s.priceRank.map((r, i) => (
                    <tr key={r.complex}>
                      <td className="c-rank">
                        <span className={`rank-badge${i === 0 ? " first" : ""}`}>{i + 1}</span>
                      </td>
                      <td className="c-name">
                        <Link href={complexHref(region.code, r.complex)} className="t5-complex-link">
                          {aptLabel(r.complex)}
                        </Link>
                        {r.buildYear && <span className="t5-loc">{r.buildYear}년 준공</span>}
                      </td>
                      <td className="c-price">{fmtManwon(r.perPyeongManwon)}</td>
                      <td className="c-area">{r.latest84Manwon ? eokShort(r.latest84Manwon) : "-"}</td>
                      <td className="c-date">{r.count}건</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <section className="brief-section">
          <h2 className="brief-h2">
            최근 1년 최고가 <span className="brief-count">전 평형</span>
          </h2>
          <DealTable rows={s.topSales} code={region.code} caption="최근 1년 안에" />
        </section>

        <section className="brief-section">
          <h2 className="brief-h2">
            국평(84㎡) 최고가 <span className="brief-count">전용 83~86㎡</span>
          </h2>
          <p className="type-help">
            가장 흔한 평형이라 시세를 가늠하기 좋습니다. 대형 평형은 위 표에서 보세요.
          </p>
          <DealTable rows={s.topSales84} code={region.code} caption="최근 1년 안에 국평 중" />
        </section>

        <section className="brief-section">
          <h2 className="brief-h2">
            {s.dong} 단지 목록 <span className="brief-count">{s.complexes.length}개</span>
          </h2>
          <div className="complex-grid">
            {s.complexes.map((c) => (
              <Link key={c.complex} href={complexHref(c.regionCode, c.complex)} className="complex-link">
                <span className="complex-link-name">{aptLabel(c.complex)}</span>
                <span className="complex-link-meta">
                  {c.buildYear ? `${c.buildYear}년 · ` : ""}
                  거래 {c.totalCount}건
                </span>
              </Link>
            ))}
          </div>
        </section>

        <AdSlot name="list" />

        {faq.length > 0 && (
          <section className="brief-section">
            <h2 className="brief-h2">{s.dong} 아파트 자주 묻는 질문</h2>
            <dl className="faq-list">
              {faq.map((f) => (
                <div key={f.q} className="faq-item">
                  <dt>Q. {f.q}</dt>
                  <dd>{f.a}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        {otherDongs.length > 0 && (
          <section className="brief-section">
            <h2 className="brief-h2">{s.regionName} 다른 동 아파트 가격 순위</h2>
            <div className="complex-grid">
              {otherDongs.map((d) => (
                <Link key={d.dong} href={dongHref(region.code, d.dong)} className="complex-link">
                  <span className="complex-link-name">{d.dong}</span>
                  <span className="complex-link-meta">단지 {d.complexCount}곳</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        <p className="section-note" style={{ marginTop: 22 }}>
          모든 숫자는 국토교통부 실거래가 공개시스템에 신고된 자료입니다. 매매는 계약 후 30일 이내에
          신고하면 되기 때문에 최근 계약은 아직 반영되지 않았을 수 있고, 해제(취소)된 거래는
          제외했습니다.
        </p>

        <p className="section-note">
          <Link href={`/apt/${region.code}`}>{region.name}의 다른 동 보기</Link>
          {" · "}
          <Link href="/daily">오늘의 실거래 브리핑</Link>
        </p>
      </article>
    </div>
  );
}
