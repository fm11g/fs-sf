-- 020: BGM 곡별 기본 음량 · 메모 (설정 > BGM 라이브러리에서 이름 · 종류 · 음량 수정, 삭제)
alter table public.bgm_tracks add column if not exists volume numeric;          -- 0~0.5, 비우면 공장 기본(설정 bgm_volume, 기본 0.12)
alter table public.bgm_tracks add column if not exists note text;               -- 메모 (출처 · 라이선스 등)
alter table public.bgm_tracks add column if not exists updated_at timestamptz default now();
