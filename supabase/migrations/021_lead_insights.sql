-- 021. DB(신청) 기반 영상 분석 · SOP 학습 기록 (v51)
create table if not exists public.lead_insights (
  id          bigserial primary key,
  created_at  timestamptz not null default now(),
  period_days int not null default 60,
  contents    int not null default 0,
  leads       int not null default 0,
  summary     text,
  report      jsonb not null default '{}'::jsonb,   -- { winning[], losing[], by_step{plan,script,copy,post}, hooks[], link_spots[], recommendations[] }
  ranking     jsonb not null default '[]'::jsonb,   -- [{ content_id, code, topic, kind, leads, views, per_1k, detail }]
  proposals   jsonb not null default '[]'::jsonb,   -- [{ step, proposal_id, auto_applied }]
  provider    text
);
alter table public.lead_insights enable row level security;
revoke all on public.lead_insights from anon, authenticated;
create index if not exists lead_insights_created_idx on public.lead_insights (created_at desc);

-- 콘텐츠 유형 (v51): briefing 공고 브리핑(랜딩 + 정보글 + 영상) · tip 팁 영상(정보글 + 영상, 랜딩 없음) · post_only 정보글만(영상 없음)
alter table public.contents add column if not exists content_kind text not null default 'briefing';
