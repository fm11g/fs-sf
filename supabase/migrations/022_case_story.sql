-- 022 (v63) 고객 후기 영상: 실제 사례에 소요 기간 · 이야기 칸
--   duration  신청부터 승인까지 걸린 기간 (예: "3주") — 후기 훅 "N주 만에 N억"
--   story     후기 영상용 이야기 (고객이 실제로 한 말 기준)
--             { pain 겪은 어려움, worst 가장 힘든 순간, tried 해 본 것, trigger 알게 된 계기,
--               discovery 상담하며 알게 된 것, after 지금 달라진 것, words 다른 대표님께 한마디 }
alter table public.landing_cases add column if not exists duration text;
alter table public.landing_cases add column if not exists story jsonb not null default '{}'::jsonb;
