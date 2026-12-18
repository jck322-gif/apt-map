import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { kstToday } from "@/lib/kst";
import { getDailyBrief, getRecordHighs, isValidDate } from "@/lib/daily";
import { buildListPost, buildHighlightPost, buildWeeklyPost, type CafePost } from "@/lib/cafePosts";
import type { DailyDeal, RecordHigh } from "@/lib/daily";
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
 *   /api/cafe-post?kind=weekly      ③ 일요일 주간 정리 (지난 7일 신고분, 카드 이미지 첨부)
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

  const kindParam = searchParams.get("kind");
  const kind = kindParam === "highlight" ? "highlight" : kindParam === "weekly" ? "weekly" : "list";
  const date = isValidDate(searchParams.get("date") ?? "") ? (searchParams.get("date") as string) : kstToday();
  const dry = searchParams.get("dry") === "1";
  const force = searchParams.get("force") === "1";

  if (!dry && !(manual && searchParams.get("post") === "1") && process.env.CAFE_AUTO_POST !== "on") {
    return NextResponse.json({ skipped: "CAFE_AUTO_POST 가 on 이 아닙니다", date, kind });
  }

  // 일요일 아침에는 평일 글 두 편 대신 주간 정리 한 편만 올립니다 (자동 실행일 때)
  const isSunday = new Date(`${date}T00:00:00Z`).getUTCDay() === 0;
  if (fromCron && kind !== "weekly" && isSunday) return NextResponse.json({ skipped: "일요일은 주간 정리 글만 올립니다", date, kind });

  let post: CafePost;
  if (kind === "weekly") {
    // 일요일 주간 정리: date 포함 지난 7일 신고분
    const days = Array.from({ length: 7 }, (_, i) => new Date(Date.parse(`${date}T00:00:00Z`) - (6 - i) * 86400000).toISOString().slice(0, 10));
    const all = await Promise.all(days.map(async (d) => ({ d, brief: await getDailyBrief(d), records: await getRecordHighs(d, 300) })));
    const deals: DailyDeal[] = all.flatMap((x) => x.brief.deals).sort((a, b) => b.priceManwon - a.priceManwon);
    const records: RecordHigh[] = all.flatMap((x) => x.records);
    if (deals.length === 0) return NextResponse.json({ skipped: "이번 주 신고된 매매가 없습니다", date, kind });
    post = await buildWeeklyPost({ from: days[0], to: days[6], deals, byDay: all.map((x) => ({ date: x.d, count: x.brief.deals.length })) }, records);
  } else {
    const [brief, records] = await Promise.all([getDailyBrief(date), getRecordHighs(date, 300)]);
    if (brief.deals.length === 0) return NextResponse.json({ skipped: "이 날짜에 신고된 매매가 없습니다", date, kind });
    post = kind === "list" ? buildListPost(brief, records) : await buildHighlightPost(brief, records);
  }

  if (dry) {
    const parts: string[] = [];
    for (const c of post.cards) {
      try {
        const b64 = Buffer.from(await dealCardPng(c.payload)).toString("base64");
        parts.push(`<p><img alt="${c.label}" style="max-width:100%" src="data:image/png;base64,${b64}"></p>`);
      } catch (e) {
        parts.push(`<p style="color:#c00"><b>[첨부 이미지 실패] ${c.label}</b> ${e instanceof Error ? e.message : String(e)}</p>`);
      }
    }
    // 이미지 사이 한 줄 (마지막 이미지 아래 한 줄은 본문 첫 줄이 넣습니다)
    const imgHtml = parts.join("<p>&nbsp;</p>");
    // 카페 글 화면과 비슷하게: 카페 본문 폭(860px)·기본 글꼴 13px·문단 여백 없음, 첨부 이미지는 본문 맨 위.
    // 이 화면은 비밀값을 아는 운영자만 열 수 있고, 카페에는 아무것도 올라가지 않습니다.
    const other = kind === "list" ? "highlight" : kind === "highlight" ? "weekly" : "list";
    const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>카페 글 미리보기</title>
<style>body{margin:0;background:#f5f6f8;font-family:'Nanum Gothic','Malgun Gothic','Apple SD Gothic Neo',sans-serif;color:#000}
.bar{background:#fff8e1;border-bottom:1px solid #f0e0a0;padding:10px 16px;font-size:13px;color:#7a5b00}
.bar a{color:#7a5b00;font-weight:bold}
.wrap{max-width:860px;margin:16px auto;background:#fff;padding:28px 30px 40px;border:1px solid #e5e5e5}
.board{color:#03c75a;font-size:13px}
h2{font-size:22px;font-weight:normal;line-height:1.5;margin:8px 0 14px}
.meta{color:#979797;font-size:12px;padding-bottom:18px;border-bottom:1px solid #ebebeb;margin-bottom:28px}
.body{font-size:13px;line-height:1.8}.body p{margin:0}</style>
<div class="bar">🔒 미리보기 — 카페에 올라가지 않습니다 · ${date} 신고분 · 본문 ${cafeSafeHtml(post.html).length.toLocaleString()}자 · <a href="?kind=${other}&dry=1&date=${date}&secret=${encodeURIComponent(searchParams.get("secret") ?? "")}">${other === "list" ? "전체 목록 글" : other === "highlight" ? "하이라이트 글" : "주간 정리 글"} 보기 →</a></div>
<div class="wrap"><div class="board">통합 자유게시판(정치X) ›</div><h2>${post.subject}</h2><div class="meta">부울아파트 · ${date.replace(/-/g, ".")}. ${kind === "list" ? "06:40" : kind === "highlight" ? "06:50" : "07:00"}</div>
<div class="body">${imgHtml}${post.html}</div></div>`;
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
