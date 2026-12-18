import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { exchangeCode, CAFE_STATE_COOKIE } from "@/lib/naverCafe";

export const dynamic = "force-dynamic";
// DB 조회(Supabase도 내부적으로 fetch)를 Next가 캐시하지 않게 — 안 그러면 예전 결과(빈 토큰 등)가 계속 나옵니다.
export const fetchCache = "force-no-store";
export const revalidate = 0;

function page(title: string, body: string, status = 200) {
  return new NextResponse(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><body style="font-family:sans-serif;padding:32px;line-height:1.7"><h2>${title}</h2><p>${body}</p></body>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
  );
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state") ?? "";
  const saved = cookies().get(CAFE_STATE_COOKIE)?.value;
  if (searchParams.get("error")) return page("연결 취소", `네이버에서 돌아온 메시지: ${searchParams.get("error_description") ?? searchParams.get("error")}`, 400);
  if (!code || !saved || saved !== state) return page("연결 실패", "로그인 확인값이 맞지 않습니다. 처음 주소부터 다시 시도해 주세요.", 400);
  try {
    await exchangeCode(code, state);
  } catch (e) {
    return page("연결 실패", e instanceof Error ? e.message : String(e), 500);
  }
  const res = page("네이버 카페 연결 완료 ✅", "이제 이 창을 닫으셔도 됩니다. 매일 아침 카페 글은 이 계정으로 올라갑니다.");
  res.cookies.delete(CAFE_STATE_COOKIE);
  return res;
}
