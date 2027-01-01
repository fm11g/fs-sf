-- 026 (v65) 인기 영상 분석
--   trend_cache     검색 결과 12시간 · 영상 분석 120일 저장 (같은 영상은 한 번만 분석)
--   contents.trend  콘텐츠에 쓴 분석 (관심 키워드 · 인기 쇼츠 · 흐름)
create table if not exists public.trend_cache (
  key text primary key,
  data jsonb not null,
  fetched_at timestamptz not null default now()
);
alter table public.trend_cache enable row level security;
alter table public.contents add column if not exists trend jsonb;
