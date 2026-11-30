-- 019: 참고 대사 샘플 — 좋은 대사를 저장해 두고 03 대사 단계가 그 말투 · 리듬 · 구성대로 쓰게
--  · script_samples        : 샘플 라이브러리 (기본 적용 켜면 모든 콘텐츠에 자동으로)
--  · contents.script_samples : 이 콘텐츠에 고른 샘플 id 목록 (비어 있으면 '기본 적용' 샘플)
create table if not exists public.script_samples (
  id bigserial primary key,
  title text not null,
  body text not null,                  -- 대사 전문 (줄 = 장면/문장)
  note text,                           -- 따라 할 점 (훅 · 말투 · 리듬 · 마무리 …)
  tags text[] not null default '{}',   -- 예: 운전자금, 질문형 훅, 반말, 40초
  source_url text,                     -- 원본 영상 주소 (있으면)
  is_default boolean not null default false,
  active boolean not null default true,
  used_count int not null default 0,
  last_used_at timestamptz,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists script_samples_active_idx on public.script_samples(active, is_default, updated_at desc);
alter table public.script_samples enable row level security;
drop policy if exists admin_all on public.script_samples;
create policy admin_all on public.script_samples for all to authenticated using (public.is_admin()) with check (public.is_admin());

alter table public.contents add column if not exists script_samples bigint[];
