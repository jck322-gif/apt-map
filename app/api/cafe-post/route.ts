import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { kstToday } from "@/lib/kst";
import { getDailyBrief, getRecordHighs, isValidDate } from "@/lib/daily";
import { buildListPost, buildHighlightPost, type CafePost } from "@/lib/cafePosts";
import { postCafeArticle, cafeTarget, cafeSafeHtml, type CafeImage } from "@/lib/naverCafe";
import { dealCardPng } from "@/lib/dealCardOg";

export const dynamic = "force-dynamic";
// DB 조회(Supabase도 내부적으로 fetch)를 Next가 캐시하지 않게 — 안 그러면 예전 결과(빈 토큰 등)가 계속 나옵니다.
export const fetchCache = "force-no-store";
export const revalidate = 0;
export const maxDuration = 60;

/**
 * 카페 자동 글 — Vercel Cron이 매일 아침 부릅니다 (vercel.json).
 *   /api/cafe-post?kind=list        ① 전체 목록 글
 *   /api/cafe-post?kind=highlight   ② 하이라이트 글 (카드 이미지 첨부)
 *
 * 수동 확인 (secret=CRON_SECRET 필요)
 *   &dry=1        올리지 않고 글을 화면에 미리 보여줍니다 (카드 이미지 포함)
 *   &post=1       CAFE_AUTO_POST 설정과 상관없이 지금 바로 올립니다
 *   &date=2026-12-08  날짜 지정 (기본: 오늘)
 *   &force=1      그날 이미 올린 글이 있어도 다시 올립니다
 *
 * 자동(크론)으로는 Vercel 환경변수 CAFE_AUTO_POST=on 일 때만 실제로 올립니다.
 * 같은 날 같은 종류 글은 cafe_post_log 로 한 번만 올라갑니다.
 */
export async function GET(request: Request) {
  try {
    return await handle(request);
  } catch (e) {
    console.error("[cafe] 실패", e);
    const msg = e instanceof Error ? `${e.message}\n${e.stack ?? ""}` : String(e);
    return new NextResponse(`카페 글 만들기 실패\n\n${msg}`, { status: 500, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
}

async function handle(request: Request) {
  const { searchParams } = new URL(request.url);
  const secret = process.env.CRON_SECRET;
  const fromCron = !!secret && request.headers.get("authorization") === `Bearer ${secret}`;
  const manual = !!secret && searchParams.get("secret") === secret;
  if (!fromCron && !manual) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const kind = searchParams.get("kind") === "highlight" ? "highlight" : "list";
  const date = isValidDate(searchParams.get("date") ?? "") ? (searchParams.get("date") as string) : kstToday();
  const dry = searchParams.get("dry") === "1";
  const force = searchParams.get("force") === "1";

  if (!dry && !(manual && searchParams.get("post") === "1") && process.env.CAFE_AUTO_POST !== "on") {
    return NextResponse.json({ skipped: "CAFE_AUTO_POST 가 on 이 아닙니다", date, kind });
  }

  const [brief, records] = await Promise.all([getDailyBrief(date), getRecordHighs(date, 300)]);
  if (brief.deals.length === 0) return NextResponse.json({ skipped: "이 날짜에 신고된 매매가 없습니다", date, kind });

  const post: CafePost = kind === "list" ? buildListPost(brief, records) : await buildHighlightPost(brief, records);

  if (dry) {
    const parts: string[] = [];
    for (const c of post.cards) {
      try {
        const b64 = Buffer.from(await dealCardPng(c.payload)).toString("base64");
        parts.push(`<p><b>[첨부 이미지] ${c.label}</b></p><img alt="" style="max-width:100%;border:1px solid #ddd" src="data:image/png;base64,${b64}">`);
      } catch (e) {
        parts.push(`<p style="color:#c00"><b>[첨부 이미지 실패] ${c.label}</b> ${e instanceof Error ? e.message : String(e)}</p>`);
      }
    }
    const imgHtml = parts.join("");
    const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>카페 글 미리보기</title>
<body style="font-family:sans-serif;max-width:760px;margin:0 auto;padding:16px;line-height:1.6">
<p style="color:#888">미리보기 · ${date} · ${kind} · 올릴 곳 clubid ${cafeTarget().clubId} / menuid ${cafeTarget().menuId} · 본문 ${cafeSafeHtml(post.html).length.toLocaleString()}자</p>
<h2>${post.subject}</h2>${imgHtml}<hr>${post.html}</body>`;
    return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
  }

  const db = getDb();
  if (!force) {
    const { data: done } = await db.from("cafe_post_log").select("article_id").eq("d", date).eq("kind", kind).eq("ok", true).limit(1);
    if (done && done.length) return NextResponse.json({ skipped: "이미 올린 글이 있습니다", date, kind });
  }

  const images: CafeImage[] = [];
  for (const [i, c] of post.cards.entries()) {
    try {
      images.push({ filename: `card${i + 1}.png`, data: await dealCardPng(c.payload) });
    } catch (e) {
      console.error("[cafe] 카드 이미지 실패", c.label, e);
    }
  }

  let result;
  try {
    result = await postCafeArticle({ subject: post.subject, html: post.html, images });
  } catch (e) {
    result = { ok: false as const, status: 0, raw: { error: e instanceof Error ? e.message : String(e) } };
  }
  await db.from("cafe_post_log").insert({
    d: date,
    kind,
    subject: post.subject,
    ok: result.ok,
    article_id: result.ok ? result.articleId : null,
    detail: JSON.stringify(result.raw).slice(0, 2000),
  });
  if (!result.ok) console.error("[cafe] 글 등록 실패", result);
  return NextResponse.json({ date, kind, subject: post.subject, images: images.length, result }, { status: result.ok ? 200 : 502 });
}
