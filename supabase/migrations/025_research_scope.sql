
-- 025 (v64) 조사 대상 범위: 기본 = 모든 사업자 (예비창업자 · 스타트업 · 소상공인 · 중소기업)
--   research_target_only = true 로 바꾸면 예전처럼 설정 타깃 공고 위주. 기존 값은 그대로 둠
update public.settings set value = value || '{"research_target_only": false}'::jsonb
 where id = 1 and not (value ? 'research_target_only');
