# 오늘의 정책자금 — 숏폼 공장

유튜브 쇼츠·인스타 릴스 채널 '오늘의 정책자금'의 **조사 → 기획 → 40초 대사 → 이벤트 → 랜딩 문구 → 디자인·모션 → 채널 카피 → SEO 정보글 → 렌더 → 업로드**를 한 관리자 페이지에서 단계별로 확인·결정하며 흘려보내는 웹 공장입니다.

- 단계마다 **중간 산출물 → 규칙 검사 → AI 의견 → 결정(사람 / AI / 자동)** 을 거쳐야 다음 단계가 그 값을 받아 진행합니다.
- 단계마다 **SOP(md)** 가 있어 AI가 무엇에 집중할지, 얼마나 자유롭게 일할지(자유도 0~3), 누가 결정할지를 관리자에서 언제든 바꿉니다.
- **현황판**(어느 콘텐츠가 어느 단계에서 무엇을 기다리는지)과 **작업 효율**(단계별 작업·대기 시간, 재작업률, AI 결정 비율, 비용, 조회→신청 전환)을 제공합니다.
- **API + MCP 서버 + CLI**로 Claude Code · Codex · 그 밖의 에이전트에서 같은 스킬로 공장을 조작합니다.
- 숏폼마다 **고유 코드**가 붙어 유튜브·인스타 링크 → 오늘의 정책자금 홈페이지 → 신청(DB)까지 추적되고, 업로드되면 대사·조사로 만든 **SEO 정보글(목차·FAQ·영상)**이 홈페이지 「정책자금 정보」에 자동 발행됩니다 → [docs/SITE-TRACKING.md](docs/SITE-TRACKING.md)
- 매일 조사 전에 **숏폼별 홈페이지 DB 수(가장 큰 비중) + 내 유튜브·인스타 채널의 조회·공유·댓글·구독을 모아 최종 점수**를 매기고, 점수가 높은 형태를 **겹치지 않게 7일 편성**(선별·흐름·순서)한 뒤 오늘 슬롯으로 기획합니다.
- 결과물마다 **1~5점과 태그**를 매기고, 모든 결과물·중간 데이터를 점수·등급·특징 태그로 나눠 **GitHub(data 브랜치)와 구글 시트**에 저장합니다.
- 점수로 결과물을 최적화합니다: 고득점 예시를 생성에 참고로 넣고, 후보 여러 개 중 내 채점 기준으로 가장 높게 예측된 것을 고릅니다.
- **지금까지의 학습(학습 노트)**을 읽고 SOP md 를 줄 단위로 보완하거나 전체를 다시 정리합니다. 제안만 받거나 자동 반영하거나, 변경별로 골라·고쳐 반영하고 되돌릴 수 있습니다.
- 단계가 끝날 때마다 **입력한 이메일로 일의 흐름과 정리된 내용**을 보내고, 매일 18시에 하루 요약을 보냅니다.
- 서버 AI는 **Claude → OpenAI → 오픈소스 모델** 순으로 자동 전환되고, 전부 안 되면 **에이전트가 직접 작성해 제출**하는 경로가 있습니다.

## 흐름

```
01 조사 ──▶ 02 기획 ──▶ 03 40초 대사 ──┬─▶ 04 랜딩 문구 ─────────────────┐
 (웹검색·MCP)            (모든 하위 단계의 기준) ├─▶ 06 채널 카피 ─────────────────┤
                                       ├─▶ 07 SEO 정보글 ───────────────┤
                                       └─▶ 05 디자인·모션 ──▶ 08 렌더(음성·자막·BGM) ─┴─▶ 09 업로드·공개
(v39: 04 이벤트·오퍼 단계 삭제 — 대사 다음 바로 랜딩 문구)
```

| 구성 | 역할 |
|---|---|
| **Vercel** (Next.js 14) | 관리자 `/admin`, AI 단계 실행 API, MCP 서버 `/api/mcp`, 공개 랜딩 `/l/슬러그`·`/l/today`, 정보글 `/policy/슬러그`, 신청 접수 `/api/leads` |
| **GitHub Actions** (`worker/`) | AI 목소리(Fish Audio) → Remotion 모션그래픽·자막·BGM 렌더 → 유튜브·인스타 업로드·댓글. 매일 06:10 KST 자동 가동 |
| **Supabase** | 콘텐츠·단계 상태·SOP·랜딩·신청 데이터, 영상·음성·이미지 스토리지 |
| **GitHub 저장소** | 코드 + `sop/*.md`(SOP 기본값, 관리자에서 고친 내용을 커밋 가능) |

## 폴더

```
app/admin/            현황판 · 편성표 · 채널 성과 · 작업대(contents/[id]) · 작업 효율 · SOP·AI 제어 · 랜딩 템플릿 · 신청 내역 · 설정
app/api/              pipeline(단계 실행·advance) · steps(결정) · sop · board · metrics · leads · track · mcp · render · publish
app/(site)/, app/l/   공개 사이트(SEO 정보글) · 랜딩 서빙
lib/steps.ts          공정 정의(순서·의존 관계) ← 단계를 추가/변경할 때 여기부터
lib/pipeline.ts       생성 → 규칙 검사 → 결정 방식 적용 → 하위 단계 무효화
lib/prompts.ts        단계별 출력 형식(JSON 스키마). SOP md 는 여기에 주입됨
lib/perf.ts           채널 영상 최종 점수 (순수 · DB 40%)
lib/track.ts          숏폼 고유 코드 · 추적 링크 · 영상별 DB 배분 (순수)
lib/tpf-site.ts       홈페이지 연동: 정보글 발행 · 숏폼 등록 · DB 수 동기화 · 랜딩 신청 전달
lib/photo.ts          정보글 대표 사진 찾기 (Pexels · Unsplash)
lib/deadline.ts       공고 마감일 글 → 날짜 (순수)
lib/script-samples.ts 참고 대사 샘플: 저장 · 기본 적용 · 03 대사 프롬프트 · AI 검수에 주입
lib/program-watch.ts  공고 변경 확인: 다룬 공고 재확인 → 근거 링크와 함께 결정 대기 → 반영 시 홈페이지 갱신
lib/performance.ts    콘텐츠별 성과 한눈에 (DB · 조회 · 공유 · 구독 · 점수) + 홈페이지 관리자로 지표 전송 · lib/channels.ts 댓글 분석·형태 분류·인사이트
lib/editorial*.ts     편성: 분류 목록(taxonomy) · 후보 점수·반복 규칙(core, 순수) · 편성표·슬롯·브리프(서버)
worker/src/channels.ts 유튜브·인스타 수집
lib/tags.ts           점수·등급·태그·특징 추출 (순수)
lib/learn.ts          평가 · 참고 예시 주입 · 후보 채점 · SOP 보완/재정리·반영·되돌리기 (lib/sop-merge.ts)
lib/learn-data.ts     지금까지의 학습 원자료 → lib/learn-notes.ts 학습 노트 md
lib/export.ts         GitHub data 브랜치(lib/github-data.ts) · 구글 시트(lib/sheets.ts) 내보내기 큐·데이터셋
integrations/google-sheets/Code.gs   시트 수신용 Apps Script
lib/notify.ts         이메일 알림 (lib/email.ts: 발송·템플릿) · vercel.json 크론(매일 18시 요약)
lib/llm.ts            AI 제공자 전환 (claude → openai → oss) · 외부 검색 주입
lib/sop.ts, sop/*.md  SOP 로딩·저장·GitHub 커밋 / 단계별 SOP 기본값
skills/               에이전트 스킬 원본 → .claude/skills · .agents/skills 로 동기화 (npm run skills:sync)
.claude/agents/       Claude Code 서브에이전트 (producer · reviewer · researcher · sop-editor)
AGENTS.md, CLAUDE.md  에이전트 공통 지침 (Codex 등 / Claude Code)
bin/tpf.mjs           공장 CLI — MCP가 없는 에이전트도 같은 명령으로 조작
landing/govbizfund-template.html govbizfund.co.kr 실제 페이지에 슬롯만 붙인 템플릿(문구 63 + 후기 카드 8장) · landing/template.html 신청 유도형 랜딩 샘플(슬롯 50개 + 신청폼 · 선택 슬롯은 비우면 자동 숨김)
worker/               렌더·업로드 워커 (video/Short.tsx 진입 · news.tsx 언론사 레이아웃 · caption.tsx 자막 · layers.tsx 모션 레이어)
lib/video-style.ts    영상 스타일(프리셋·적용) · lib/motion-guide.ts Claude 디자인·모션 지침 · app/admin/styles 영상 스타일 화면
supabase/migrations/  001 → 002 → 003 → 004 → 005 → … → 016_site_tracking.sql 순서 (setup/supabase-all-in-one.sql 하나로 전부)
docs/                 SETUP · OPERATIONS(운영 SOP) · API-MCP
```

## 문서

- [docs/SETUP.md](docs/SETUP.md) — 설치 (Supabase → GitHub → Vercel → 채널 연결), 30분
- [docs/OPERATIONS.md](docs/OPERATIONS.md) — 매일 운영하는 법, 결정 방식·자유도 조정 기준, 성과를 SOP에 반영하는 법
- [docs/CHANNELS-EDITORIAL.md](docs/CHANNELS-EDITORIAL.md) — 채널 연결, 최종 점수 계산, 새로움 유지 편성(선별·흐름·순서)과 기획 연동
- [docs/SITE-TRACKING.md](docs/SITE-TRACKING.md) — 오늘의 정책자금 홈페이지 연동: 숏폼별 고유 코드·추적 링크, 정보글 자동 발행, DB 수 → 성과 점수
- [docs/DATA-SCORES.md](docs/DATA-SCORES.md) — 점수·태그, GitHub·구글 시트 데이터 저장, 점수 기반 결과물·SOP 최적화
- [docs/LEARNING-NOTIFY.md](docs/LEARNING-NOTIFY.md) — 좋은 결과물로 SOP 자동 보완, 수동 조절, 이메일 알림 설정과 내용
- [docs/AD-FACTORY.md](docs/AD-FACTORY.md) — 광고 제작: 참고 영상 대본 추출, 전부 자동 제작(Flow AI 영상 · 참고 사진), 광고 틀 편집, 보관함, Fish Audio 음성, 유튜브 · 인스타 광고 보내기, 구매심리 기반 세부 타겟별 5버전 자동 제작
- [docs/VIDEO-STYLE.md](docs/VIDEO-STYLE.md) — 언론사 템플릿 9종, 레퍼런스 캡처·링크로 영상 스타일 만들기, Claude 모션 레이어, 자막 세부 조정, 렌더 진행 상황(진행 바·%·단계·로그), 강제 중지·자동 정지
- [docs/AGENTS-SKILLS.md](docs/AGENTS-SKILLS.md) — Claude Code·Codex·오픈소스 에이전트 연결, 스킬 사용법, AI 제공자 전환, API 키 없이 진행하는 법
- [docs/API-MCP.md](docs/API-MCP.md) — REST API와 MCP 도구 목록, Claude 연결 방법
- [sop/README.md](sop/README.md) — SOP 작성 규칙과 단계별 파일

## 알아둘 제약

| 항목 | 내용 |
|---|---|
| 유튜브 공유·시청 지속률 | Analytics 권한이 필요 → 유튜브 채널 연결을 다시 해서 새 리프레시 토큰 저장. API 키만으로는 조회·좋아요·댓글만 |
| 인스타 인사이트 | insights 권한이 있는 토큰 필요 (Meta 앱 권한 심사가 필요할 수 있음) |
| 유튜브 **고정** 댓글 | 댓글 작성은 자동, "고정"은 API에 없어 스튜디오에서 1회 클릭 |
| 유튜브 API 감사 | 감사 통과 전 프로젝트로 올린 영상은 비공개로 잠김 → 운영 전 신청 |
| 인스타 캡션 링크 | 클릭 불가 → 프로필 링크를 `/l/today` 로 고정 |
| 오픈소스 모델 | Vercel이 접근할 수 있는 주소여야 함(내 PC localhost 불가). 조사 단계는 별도 검색 키 필요. 품질 편차가 커서 처음엔 사람 검수 권장 |
| 영상 검수 | AI는 영상을 보지 못함. 렌더 단계의 AI/자동 결정은 길이 등 규칙 검사만 수행 |
| Vercel 함수 시간 | 한 단계 = 생성 + AI 검수 + 재작업까지 한 요청. Pro 플랜(300초) 권장 |
| Remotion 라이선스 | 4인 이상 회사는 Company License 필요 |
| 이벤트 문구 | AI는 설정의 "제공 가능한 혜택" 안에서만 구성. 마감은 공고의 실제 날짜만 사용 |
| 신청 개인정보 | 랜딩 폼의 수집·이용 동의 문구와 보유기간을 실제 운영에 맞게 수정 |

## v37 — 정책자금 브리핑 9장면 · 자연스러운 한국어 대사
- 조사 → 기획 → 대사 → 디자인 → 렌더가 같은 9장면 틀(lib/motion-guide.ts `BRIEFING_BEATS`)로 고정:
  핵심·장점(속보) → 핵심 내용(기사 카드) → 요건·자격(공고문) → 최대 한도(큰 숫자) → 최저 금리·대상 사업자(3줄) → 받은 후기(인용) → 일반 대출과 차이(비교) → 접수 일정(타임라인) → 내 조건 확인(신청)
- 조사 `briefing` = 9장면 재료. 기획 = 콘티(장면별 screen · caption) → 관리자에서 9:16 카드로 표시
- 후기 장면은 등록된 실제 사례(case_id)만, 공장이 사례 원문으로 교체. 없으면 기관 인용
- 말투: lib/korean-voice.ts — AI 상투어 · 번역투 자동 검사(3개 이상이면 반려), 좋은 예/나쁜 예를 대사 프롬프트에 주입
- 설정 > 브리핑 장면 순서 (첫 · 마지막 고정). 예전 role 순서 설정은 자동 무시 → 기본 9장면
- SQL 추가 없음

## v38 — 언론사 브리핑체 · 자동 실행 결과 9장면 보장
- 말투: 방송 뉴스 브리핑체(경제부 기자 리포트, ~습니다/~입니다, 주어 → 사실 → 숫자). "~요" 체 2개 이상이면 경고
- 설정 `briefing_lock`(기본 켬): AI 가 장면을 빠뜨려도 조사(briefing)로 9장면 자동 보충(lib/briefing-fill.ts) · 언론사 네이비 스타일 강제 · '정책자금 브리핑' 하단 자막 · 장식 레이어 없음 · 장면당 자막 1줄
- 자동 승인(gate auto) 단계에서 규칙 오류가 나면 오류 내용을 지시로 1회 자동 재작업 → 자동 실행이 멈추지 않음

## v39 — 이벤트·오퍼 단계 삭제
- 공정: 조사 → 기획 → 대사 → **랜딩 문구** → 디자인 → 카피 → 정보글 → 렌더 → 업로드 (9단계, 번호 04~09 로 당김, sop 파일 이름도 같이)
- 랜딩 단계가 홈페이지 신청 영역 글(버튼 · 신청 절차 · FAQ · 유의 문구 · 마감 문구)까지 씀. 카운트다운 마감 = 조사의 공고 마감일
- 카피 · 정보글은 이벤트 대신 "내 조건으로 가능한지 무료 확인" 안내
- 예전 콘텐츠의 이벤트 산출물은 그대로 두고 홈페이지 랜딩에서 보조로만 사용. SQL 변경 없음

## v41 — 디자인을 기준 이미지(9장면)와 같게 고정
- 언론사 · 네이비 스타일: 바탕 #0A1120→#0D1525, 격자 없음, 왼쪽 위 빛 0.12 (chrome.glow) — 기준 이미지와 RGB 1~3 이내
- 공고문 카드: 강조 단어가 없으면 첫 두 줄 형광펜
- briefing_lock: AI 디자인의 els · bg · media(자료화면 외) · motion · layers 를 버리고 문구만 사용 → 실행할 때마다 같은 모양

## v42 — 목소리 · BGM · 스타일 불러오기 · 검토 화면 · 엔딩 카드 · 모바일
- 목소리: 설정 > AI 목소리에서 ElevenLabs 모델(계정 실시간 목록) · 내 보이스 · 공개 라이브러리(한국어) 검색 · 미리 듣기 · 추가. 작업대 08 렌더 · 편집기 [소리·엔딩]에서 **이 영상만** 다른 목소리(design.voice)
- AI 모델: Claude 계정에서 쓸 수 있는 모델 자동 표시 + 직접 입력, OpenAI 모델 목록 제안 (/api/models/list)
- BGM 라이브러리: 이름 · 종류 수정, 곡별 기본 음량, 켜기/끄기, 삭제(저장소 파일까지), 여러 곡 한 번에 올리기 — SQL 020 (bgm_tracks.volume · note)
- 05 디자인: [영상 스타일]에 저장한 스타일 불러오기(이 콘텐츠 첫 장면으로 미리보기) → 그 스타일로 디자인 다시 만들기
- 검토 화면: 단계 맨 위 판정 줄(규칙 · AI 점수 · 눈으로 확인할 것), 디자인 = 장면별 실제 최종 화면(Remotion Thumbnail), 랜딩 = 휴대폰 화면, 카피 = 유튜브 · 인스타 화면, 정보글 = 검색 결과 + 글 페이지
- 버그: 편집기에서 대사를 바꿔 다시 렌더해도 예전 목소리가 나오던 문제 — 목소리 파일 이름에 대사 지문 + 업로드 주소에 버전 꼬리표(CDN 캐시 회피)
- 편집기 [소리·엔딩] 탭: BGM 선택 · 미리 듣기 · 음량(빠른 버튼) · 이 영상 목소리 · 엔딩 카드
- 엔딩 카드: 영상 끝에 오늘의 정책자금 로고 + 사이트 주소 (설정 > 엔딩 카드, 영상별로 끄기 · 문구)
- 모바일: 작업대 단계 칩 가로 스크롤, 현황판 칸 넘기기, 표 가로 스크롤, 큰 터치 영역, 편집기 탭 스크롤

## v43 — 정보글: 홈페이지 디자인 그대로 미리보기
- 07 정보글 검토 화면 [사이트 디자인 그대로]: 사이트 관리자의 실제 발행 렌더러(renderDetailPage)로 그린 페이지를 모바일/PC 로 + 대표 이미지(목록 카드 · 공유) 그대로
- /api/site { action: 'preview' } → 사이트 관리자 /api/integration/preview (저장소에는 아무것도 쓰지 않음). 사이트 관리자 v35 필요

## v44 — 사이트 발행 점검 · 채널 카피 짧은 문구 + 링크 2개 · 편집기 슬라이드
- 공장 → 사이트 관리자 → 사이트 저장소를 모의 GitHub 로 끝까지 시험 (정보글 · 오늘의 랜딩 · 진행 중인 정책자금 · 숏폼 링크). buildLanding · postBody 를 순수 함수로 분리
- 사이트 관리자: shorts 테이블 저장이 실패해도 홈페이지 링크(data/shorts.json)는 올리고 경고로 알림, 오류 메시지 그대로 표시
- 채널 카피: AI 는 50자 이내 short 만, 공장이 "짧은 한 줄 + ✅ 내 조건 확인(랜딩) + 📖 자세한 정리(정보글)"로 조립. go.html?to=lp|post
- 편집기: 슬라이드 삭제 · 되살리기(design.scenes[].removed → 화면 · 목소리 제외), 슬라이드 종류별 입력 칸 · 예시(SceneForm), 한글 입력 보호(TextIn), 목록 · 비교 · 일정 줄 편집기, 종류 바꿀 때 문구 옮기기
