import { loadComplexTrend } from "@/lib/complex";
import { buildCardPayload } from "@/lib/cardPayload";
import { dealCardImage } from "@/lib/dealCardOg";

export const dynamic = "force-dynamic";
// DB 조회(Supabase도 내부적으로 fetch)를 Next가 캐시하지 않게 — 안 그러면 예전 결과(빈 토큰 등)가 계속 나옵니다.
export const fetchCache = "force-no-store";
export const revalidate = 0;

/** 단지 카드 이미지 미리보기 — /api/og/deal-card?code=26350&complex=더샵센텀파크1차&area=84.97 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const area = searchParams.get("area");
  try {
    const trend = await loadComplexTrend({
      code: searchParams.get("code") ?? "",
      complex: searchParams.get("complex") ?? "",
      dealType: "sale",
      area: area ? Number(area) : null,
    });
    const payload = buildCardPayload({ ...trend, history: trend.history.filter((t) => !t.cancelDate) }, "sale");
    if (!payload) return new Response("거래 자료가 없습니다", { status: 404 });
    return await dealCardImage(payload);
  } catch (e) {
    return new Response(e instanceof Error ? e.message : String(e), { status: 400 });
  }
}
