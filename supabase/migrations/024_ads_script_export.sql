-- 024: 광고 제작 — 참고 영상 대본 · 광고 문구 · 유튜브/인스타 광고로 보낸 기록
-- 023_ads.sql 다음에 실행. 여러 번 실행해도 안전합니다.
alter table public.ad_projects add column if not exists ref_script jsonb;  -- { name, text, segments[{start,end,text}], via, at }
alter table public.ad_projects add column if not exists ad_copy jsonb;     -- { headline1, headline2, long, desc, message, link, cta, logo_url }
alter table public.ad_projects add column if not exists auto jsonb;        -- 전부 자동 만들기 { state, script, video, hook, brief }

create table if not exists public.ad_exports (
  id uuid primary key default gen_random_uuid(),
  ad_id uuid not null references public.ad_projects(id) on delete cascade,
  platform text not null check (platform in ('youtube', 'instagram')),
  video_url text not null,                     -- 보낸 완성본 (다시 렌더하면 새 기록)
  status text not null default 'running' check (status in ('running', 'done', 'failed')),
  ids jsonb not null default '{}'::jsonb,      -- { video_id, asset, creative_id, ad_id, privacy } — 중간에 실패해도 이어서 진행
  target jsonb,                                -- { id, name } 넣은 광고 그룹 · 광고 세트
  error text,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (ad_id, platform, video_url)
);
create index if not exists ad_exports_ad_idx on public.ad_exports (ad_id, updated_at desc);
drop trigger if exists ad_exports_touch on public.ad_exports;
create trigger ad_exports_touch before update on public.ad_exports for each row execute function public.touch_updated_at();
alter table public.ad_exports enable row level security;
drop policy if exists admin_all on public.ad_exports;
create policy admin_all on public.ad_exports for all to authenticated using (public.is_admin()) with check (public.is_admin());
