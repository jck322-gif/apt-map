-- 카페 자동 글 (2026-12) — Supabase → SQL Editor 에서 한 번 실행하세요.

-- 네이버 로그인 토큰 (한 줄만 씁니다: id = 'cafe')
create table if not exists naver_tokens (
  id text primary key,
  access_token text,
  refresh_token text,
  expires_at timestamptz,
  updated_at timestamptz default now()
);
alter table naver_tokens enable row level security; -- 정책 없음 = 서버(비밀 키)만 읽고 씀

-- 올린 글 기록 (같은 날 두 번 올라가지 않게)
create table if not exists cafe_post_log (
  id bigserial primary key,
  d date not null,
  kind text not null,
  subject text,
  ok boolean not null default false,
  article_id text,
  detail text,
  created_at timestamptz default now()
);
create index if not exists cafe_post_log_d_kind on cafe_post_log (d, kind);
alter table cafe_post_log enable row level security;
