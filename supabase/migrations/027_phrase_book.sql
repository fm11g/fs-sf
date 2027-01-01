-- 027 (v66) 문구 보관함: 영상으로 만들어진 최종 문구를 모아 다음 기획 · 대사 · 카피 · 광고에 다시 씀
--   여러 번 실행해도 안전합니다. 영상(콘텐츠)을 지워도 문구는 남습니다.
create table if not exists public.phrase_book (
  id bigserial primary key,
  source text not null default 'content' check (source in ('content', 'ad')),
  ref_id uuid not null,               -- contents.id 또는 ad_projects.id
  slug text,
  kind text not null,                 -- briefing · tip · issue · info · review · ad
  topic text,
  slot text not null,                 -- narration · caption · headline · sub · items · title · short · points · cta · flow
  ord int not null default 0,         -- 장면 순서
  beat text, role text,
  text text not null,
  before_text text,                   -- 사람이 고쳤으면 고치기 전 AI 문장
  score numeric, leads int,
  pinned boolean not null default false,
  hidden boolean not null default false,
  used_count int not null default 0,
  final_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source, ref_id, slot, ord)
);
create index if not exists phrase_book_kind_idx on public.phrase_book (kind, final_at desc);
create index if not exists phrase_book_slot_idx on public.phrase_book (slot, ord, final_at desc);
alter table public.phrase_book enable row level security;
