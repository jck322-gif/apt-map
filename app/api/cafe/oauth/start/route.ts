import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { cafeAuthorizeUrl, CAFE_STATE_COOKIE } from "@/lib/naverCafe";

export const dynamic = "force-dynamic";
// DB 조회(Supabase도 내부적으로 fetch)를 Next가 캐시하지 않게 — 안 그러면 예전 결과(빈 토큰 등)가 계속 나옵니다.
export const fetchCache = "force-no-store";
export const revalidate = 0;

/**
 * 네이버 카페 연결 시작 — 운영자만 씁니다.
 *   https://buulapt.com/api/cafe/oauth/start?secret=CRON_SECRET
 * 네이버 로그인 화면으로 넘어가고, 로그인·동의를 마치면 /api/cafe/oauth/callback 에서 토큰을 저장합니다.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const secret = process.env.CRON_SECRET;
  if (!secret || searchParams.get("secret") !== secret) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const state = randomBytes(16).toString("hex");
  const res = NextResponse.redirect(cafeAuthorizeUrl(state));
  res.cookies.set(CAFE_STATE_COOKIE, state, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 600, path: "/" });
  return res;
}
