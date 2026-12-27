-- 023: 광고 제작 — 광고 틀(ad_projects) · 광고 보관함(ad_media) · 구매심리 기반 5가지 버전
-- 여러 번 실행해도 안전합니다. 기존 테이블은 바꾸지 않습니다.

-- ── 1. 광고 (원본 · 자동으로 만든 버전) ─────────────────────────────
create table if not exists public.ad_projects (
  id uuid primary key default gen_random_uuid(),
  name text not null default '새 광고',
  parent_id uuid references public.ad_projects(id) on delete cascade,  -- 버전이면 원본 광고
  batch text,                                  -- 같이 만들어진 5개 버전 묶음
  variant_no int,                              -- 버전 번호 1~5
  target text,                                 -- 세부 타겟 (예: 설비를 바꿔야 하는 금속가공 대표)
  psych jsonb,                                 -- { principles[], hook, why, caution, checks[] }
  spec jsonb not null default '{}'::jsonb,     -- 광고 틀 전체 (문구 · 폰트 · 로고 · 배경 · 장면 · 음성) worker/video/ad-core.ts
  status text not null default 'draft' check (status in ('draft', 'queued', 'rendering', 'done', 'failed')),
  progress jsonb,                              -- { job, pct, msg, updated_at, run_url }
  error text,
  cancel_requested_at timestamptz,
  video_url text,
  thumb_url text,
  frames jsonb not null default '[]'::jsonb,   -- 완성 영상의 장면별 정지 화면 (AI 영상 분석용)
  total_sec numeric,
  rendered_at timestamptz,
  auto_variants boolean not null default true, -- 완성되면 5가지 버전 자동 제작
  analysis jsonb,                              -- 완성본 대사 · 화면 분석 결과
  variants_state text not null default 'none' check (variants_state in ('none', 'running', 'done', 'failed')),
  variants_at timestamptz,
  variants_error text,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ad_projects_list_idx on public.ad_projects (parent_id, updated_at desc);
create index if not exists ad_projects_status_idx on public.ad_projects (status);
drop trigger if exists ad_projects_touch on public.ad_projects;
create trigger ad_projects_touch before update on public.ad_projects for each row execute function public.touch_updated_at();
alter table public.ad_projects enable row level security;
drop policy if exists admin_all on public.ad_projects;
create policy admin_all on public.ad_projects for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ── 2. 광고 보관함 (올린 영상 · 사진 · 로고 · 음악 · 음성) ───────────────
-- 파일은 스토리지 media 버킷 ads/library/ 에 저장
create table if not exists public.ad_media (
  id bigserial primary key,
  kind text not null check (kind in ('video', 'image', 'audio')),
  path text not null,
  url text not null,
  name text,
  note text,                                   -- 내용 설명. AI 가 버전별로 어울리는 자료를 고를 때 읽음
  mime text,
  size bigint,
  width int, height int,
  duration numeric,
  created_by text,
  created_at timestamptz not null default now()
);
create index if not exists ad_media_kind_idx on public.ad_media (kind, created_at desc);
alter table public.ad_media enable row level security;
drop policy if exists admin_all on public.ad_media;
create policy admin_all on public.ad_media for all to authenticated using (public.is_admin()) with check (public.is_admin());
