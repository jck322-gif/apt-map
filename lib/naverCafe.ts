import { getDb } from "@/lib/db";
import { SITE_URL } from "@/lib/site";

/**
 * 네이버 카페 글쓰기 (네이버 공식 "카페 API").
 *
 * Vercel 환경변수
 *   NAVER_CAFE_CLIENT_ID, NAVER_CAFE_CLIENT_SECRET — 네이버 개발자센터 → 내 애플리케이션(부울아파트)
 *   NAVER_CAFE_CLUB_ID, NAVER_CAFE_MENU_ID (선택)   — 비워 두면 아래 기본값(실전 분양권투자 지원센터 · 통합 자유게시판)
 *   CAFE_AUTO_POST=on                               — 이 값이 있어야 매일 아침 자동 등록이 실제로 글을 올립니다
 *
 * 토큰은 Supabase naver_tokens 표(id='cafe')에 보관합니다. 처음 한 번
 *   https://buulapt.com/api/cafe/oauth/start?secret=CRON_SECRET
 * 으로 네이버 로그인을 하면 저장되고, 이후에는 refresh_token 으로 알아서 새로 받습니다.
 */

/** 실전 분양권투자 지원센터(cafe.naver.com/kmhking) · 통합 자유게시판(정치X) */
const DEFAULT_CLUB_ID = "19994344";
const DEFAULT_MENU_ID = "68";

export const CAFE_REDIRECT_URI = `${SITE_URL}/api/cafe/oauth/callback`;
export const CAFE_STATE_COOKIE = "bu_cafe_oauth";

export function cafeTarget(): { clubId: string; menuId: string } {
  return {
    clubId: process.env.NAVER_CAFE_CLUB_ID || DEFAULT_CLUB_ID,
    menuId: process.env.NAVER_CAFE_MENU_ID || DEFAULT_MENU_ID,
  };
}

function clientCreds(): { id: string; secret: string } {
  const id = process.env.NAVER_CAFE_CLIENT_ID;
  const secret = process.env.NAVER_CAFE_CLIENT_SECRET;
  if (!id || !secret) throw new Error("NAVER_CAFE_CLIENT_ID / NAVER_CAFE_CLIENT_SECRET 환경변수가 없습니다.");
  return { id, secret };
}

export function cafeAuthorizeUrl(state: string): string {
  const { id } = clientCreds();
  const q = new URLSearchParams({ response_type: "code", client_id: id, redirect_uri: CAFE_REDIRECT_URI, state });
  return `https://nid.naver.com/oauth2.0/authorize?${q}`;
}

type TokenRes = { access_token?: string; refresh_token?: string; expires_in?: string | number; error?: string; error_description?: string };

async function tokenRequest(params: Record<string, string>): Promise<TokenRes> {
  const { id, secret } = clientCreds();
  const q = new URLSearchParams({ client_id: id, client_secret: secret, ...params });
  const res = await fetch(`https://nid.naver.com/oauth2.0/token?${q}`, { method: "POST", cache: "no-store" });
  const json = (await res.json().catch(() => ({}))) as TokenRes;
  if (!res.ok || json.error || !json.access_token) {
    throw new Error(`네이버 토큰 요청 실패: ${json.error ?? res.status} ${json.error_description ?? ""}`.trim());
  }
  return json;
}

async function saveTokens(t: TokenRes, prevRefresh?: string) {
  const expiresIn = Number(t.expires_in ?? 3600);
  const row = {
    id: "cafe",
    access_token: t.access_token,
    // 갱신 응답에는 refresh_token 이 없을 수 있어, 없으면 원래 것을 그대로 둡니다.
    refresh_token: t.refresh_token || prevRefresh,
    expires_at: new Date(Date.now() + expiresIn * 1000).toISOString(),
    updated_at: new Date().toISOString(),
  };
  const { error } = await getDb().from("naver_tokens").upsert(row);
  if (error) throw new Error(`토큰 저장 실패: ${error.message}`);
}

/** 로그인 직후 받은 code 를 토큰으로 바꿔 저장합니다. */
export async function exchangeCode(code: string, state: string) {
  const t = await tokenRequest({ grant_type: "authorization_code", code, state });
  await saveTokens(t);
}

/** 쓸 수 있는 access token (만료 5분 전이면 새로 받습니다) */
export async function getCafeAccessToken(): Promise<string> {
  const { data, error } = await getDb().from("naver_tokens").select("access_token, refresh_token, expires_at").eq("id", "cafe").maybeSingle();
  if (error) throw new Error(`토큰 조회 실패: ${error.message}`);
  if (!data?.refresh_token) throw new Error("네이버 카페 연결이 아직 안 되어 있습니다 (/api/cafe/oauth/start).");
  const left = Date.parse(data.expires_at as string) - Date.now();
  if (data.access_token && left > 5 * 60 * 1000) return data.access_token as string;
  const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: data.refresh_token as string });
  await saveTokens(t, data.refresh_token as string);
  return t.access_token as string;
}

export type CafeImage = { filename: string; data: ArrayBuffer };

/**
 * 카페 API는 본문 HTML 속성에 큰따옴표(")가 있으면 403/999 오류를 내는 경우가 있어
 * 작은따옴표로 바꾸고, 줄바꿈도 없앱니다.
 */
export function cafeSafeHtml(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/"/g, "'")
    .replace(/\s*\n\s*/g, "");
}

export type CafePostResult = { ok: true; articleId: string | null; articleUrl: string | null; raw: unknown } | { ok: false; status: number; raw: unknown };

/** 글 한 편 등록. 이미지는 본문 맨 위에 붙고, 첫 장이 대표 사진이 됩니다. */
export async function postCafeArticle(opts: { subject: string; html: string; images?: CafeImage[] }): Promise<CafePostResult> {
  const token = await getCafeAccessToken();
  const { clubId, menuId } = cafeTarget();
  const form = new FormData();
  form.append("subject", encodeURIComponent(opts.subject));
  form.append("content", encodeURIComponent(cafeSafeHtml(opts.html)));
  form.append("openyn", "true"); // 전체 공개 (기본값은 멤버 공개)
  form.append("searchopen", "true");
  for (const img of opts.images ?? []) {
    form.append("image", new Blob([img.data], { type: "image/png" }), img.filename);
  }
  const res = await fetch(`https://openapi.naver.com/v1/cafe/${clubId}/menu/${menuId}/articles`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
    cache: "no-store",
  });
  const body = await res.text();
  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch {
    raw = { text: body.slice(0, 500) };
  }
  if (!res.ok) return { ok: false, status: res.status, raw };
  const result = (raw as { message?: { result?: { articleId?: number | string; articleUrl?: string } } })?.message?.result;
  return { ok: true, articleId: result?.articleId != null ? String(result.articleId) : null, articleUrl: result?.articleUrl ?? null, raw };
}
