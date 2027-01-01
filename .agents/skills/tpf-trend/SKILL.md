---
name: tpf-trend
description: 유튜브 쇼츠 · 인스타에서 지금 조회수가 나오는 정책자금 영상을 찾아 시작 방식 · 흐름 · 말하는 법을 분석하고 기획에 연결한다. "요즘 뭐가 잘 나가?", "인기 영상 분석해줘", "조회수 높은 영상처럼 기획해줘", "트렌드 반영해줘"라고 할 때 사용.
---

# 인기 영상 분석 → 기획

1. `tpf trend <id>` 로 이 콘텐츠의 분석을 본다 (MCP: `trend_get`). 비어 있거나 오래됐으면 `tpf trend <id> --refresh` (1~3분).
2. 운영자에게 짧게 보고한다
   - 조회수 상위 3편: 제목 · 조회수 · 하루 평균 조회수
   - 공통으로 통하는 시작 방식과 흐름, 관심 키워드
   - 인기 영상이 빠뜨린 것 = 우리가 채울 자리
   - `notes` 에 수집하지 못한 것이 있으면 그대로 알린다 (추측으로 채우지 않는다)
3. 기획을 다시 만들 때: `tpf run <id> plan --feedback "video_id ○○ 의 시작 방식과 흐름으로, 사실은 조사 기준"`
4. 직접 쓸 때는 `tpf-shorts-writer` 스킬의 기준으로 쓰고 `tpf-step-local` 절차로 제출한다.

- 배우는 것은 형식과 순서다. 제목 · 문장 · 숫자 · 사례를 옮기지 않는다.
- 조회수를 확인하지 못한 게시물을 "인기 있다"고 말하지 않는다.

## 공장 조작 방법 (모든 스킬 공통)

두 가지 중 되는 것을 씁니다. 도구 이름과 인자는 같습니다.

1. **MCP 도구** — `tpf` 서버가 연결되어 있으면 `factory_board`, `content_get`, `pipeline_advance`, `step_run`, `step_decide`, `step_brief`, `step_submit`, `sop_get` … 을 직접 호출
2. **CLI** — MCP가 없으면 저장소 루트에서 `node bin/tpf.mjs <명령>` (환경변수 `TPF_URL`, `MCP_TOKEN` 또는 `.env.tpf`). `node bin/tpf.mjs help` 로 전체 명령 확인

단계 키: `research`(조사) `plan`(기획) `script`(40초 대사) `offer`(이벤트) `landing`(랜딩 문구) `design`(디자인) `copy`(채널 카피) `post`(SEO 글) `render`(렌더) `publish`(업로드)
상태: `pending` 대기 · `running` 작업 중 · `review` 검수 대기 · `approved` 승인 · `rejected` 반려 · `stale` 재작업 필요 · `failed` 실패

## 반드시 지킬 것

- `publish`(외부 공개)는 운영자가 이번 대화에서 명시적으로 요청했을 때만 실행합니다.
- 승인(`approve`)은 운영자가 맡겼을 때만 대신 합니다. 맡기지 않았으면 산출물을 요약해 보여주고 결정을 묻습니다.
- 금액·금리·기간·자격은 조사 산출물에 있는 것만 씁니다. 승인·한도 보장 표현, 근거 없는 마감·선착순은 만들지 않습니다.
