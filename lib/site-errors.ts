/**
 * 홈페이지(사이트 관리자) 연결 오류 → 오류 코드 · 원인 · 해결 순서 (v47)
 * 서버·화면 공용 (서버 의존 없음). 공장이 관리자에 보낸 요청의 HTTP 상태 · 관리자 오류 이름 · 메시지로 판별.
 */
export type SiteErrInfo = { status: number; code?: string; message: string; path?: string; html?: boolean; net?: string };
export type Diag = { code: string; title: string; cause: string; steps: string[]; where: string; raw?: string };

export class SiteError extends Error {
  info: SiteErrInfo;
  constructor(info: SiteErrInfo) {
    super(`${info.path || ''} ${info.status || 'NET'}${info.code ? ` ${info.code}` : ''}: ${info.message}`.trim());
    this.info = info;
  }
}

const ADMIN_ENV = '사이트 관리자 Vercel(today-policy-admin) › Settings › Environment Variables';
const REDEPLOY = '저장 후 Deployments › 맨 위 배포 ⋯ › Redeploy (환경변수는 다시 배포해야 적용)';

/** 오류 코드 표 — 화면 [오류 코드 안내]에도 그대로 씀 */
export const CODES: Record<string, Omit<Diag, 'code' | 'raw'>> = {
  'SITE-CFG-1': {
    title: '홈페이지 관리자 주소가 비어 있음', where: '숏폼 공장 설정',
    cause: '공장이 글·랜딩을 보낼 사이트 관리자 주소를 모릅니다.',
    steps: ['공장 [설정 › 홈페이지 연동] › 관리자 주소에 today-policy-admin 의 주소 입력 (예: https://today-policy-admin.vercel.app)', 'Vercel › today-policy-admin › Domains 에 보이는 주소를 그대로 복사 (끝에 / 없이)', '[저장] → [연결 점검]'],
  },
  'SITE-CFG-2': {
    title: '연동 키(TPF_ADMIN_KEY)가 없거나 짧음', where: '숏폼 공장 연결·키',
    cause: '공장 → 관리자 요청에 붙일 비밀 키가 없습니다 (16자 이상 필요).',
    steps: ['영문·숫자 32자 정도 아무 값이나 만듭니다 (예: 비밀번호 생성기)', '공장 [연결·키 › 오늘의 정책자금 사이트] › TPF_ADMIN_KEY 에 붙여넣고 저장', `같은 값을 ${ADMIN_ENV} › FACTORY_API_KEY 로 추가`, REDEPLOY],
  },
  'SITE-NET': {
    title: '관리자 주소에 접속할 수 없음', where: '숏폼 공장 설정',
    cause: '주소가 틀렸거나(오타 · http · 없는 도메인) 관리자 배포가 꺼져 있습니다.',
    steps: ['공장 [설정 › 홈페이지 연동] › 관리자 주소를 브라우저 새 탭에 붙여 열어 봄 → 관리자 로그인 화면이 떠야 정상', '안 열리면 Vercel › today-policy-admin › Deployments 에서 최신 배포가 Ready 인지 확인', 'https:// 로 시작하는지, 홈페이지 주소(todaypolicyfund.co.kr)를 넣지 않았는지 확인'],
  },
  'SITE-TIMEOUT': {
    title: '관리자 응답 시간 초과', where: '사이트 관리자',
    cause: '관리자가 45초 안에 답하지 못했습니다 (GitHub 이 느리거나 대표 이미지 합성이 오래 걸림).',
    steps: ['1~2분 뒤 [다시 게시]', '반복되면 Vercel › today-policy-admin › Logs 에서 /api/integration 오류 확인'],
  },
  'SITE-PROTECT': {
    title: 'Vercel 배포 보호(로그인)가 막고 있음', where: '사이트 관리자 Vercel',
    cause: '관리자 대신 Vercel 로그인 페이지가 응답했습니다. Deployment Protection 이 켜져 있으면 공장이 들어갈 수 없습니다.',
    steps: ['Vercel › today-policy-admin › Settings › Deployment Protection', 'Vercel Authentication 을 "Only Preview Deployments" 로 바꾸거나 끔 (Production 은 보호 해제)', '관리자 주소가 Production 주소(…vercel.app 또는 연결한 도메인)인지 확인 — 미리보기 주소(…-git-…, 무작위 문자) 금지', '[연결 점검]'],
  },
  'SITE-404': {
    title: '관리자에 연동 API 가 없음', where: '사이트 관리자',
    cause: '관리자 주소가 다른 사이트를 가리키거나, 관리자가 예전 버전이라 /api/integration/… 이 없습니다.',
    steps: ['관리자 주소가 홈페이지(todaypolicyfund.co.kr)가 아니라 관리자(Vercel) 주소인지 확인', '최신 사이트 관리자 묶음(3_사이트관리자_…)을 관리자 GitHub 저장소에 올려 재배포', '[연결 점검]'],
  },
  'SITE-401': {
    title: '연동 키가 서로 다름', where: '공장 연결·키 ↔ 관리자 Vercel',
    cause: '공장의 TPF_ADMIN_KEY 와 관리자의 FACTORY_API_KEY 값이 다릅니다 (앞뒤 공백 · 따옴표 포함 주의).',
    steps: ['공장 [연결·키] › TPF_ADMIN_KEY [보이기]로 값 복사', `${ADMIN_ENV} › FACTORY_API_KEY 를 같은 값으로 수정 (따옴표 없이)`, REDEPLOY, '[연결 점검]'],
  },
  'SITE-503': {
    title: '관리자에 FACTORY_API_KEY 가 없음', where: '사이트 관리자 Vercel',
    cause: '관리자가 연동 키를 모르는 상태라 공장 요청을 받지 않습니다.',
    steps: [`${ADMIN_ENV} › Add › 이름 FACTORY_API_KEY, 값 = 공장 TPF_ADMIN_KEY 와 같은 값 (16자 이상) · Production 체크`, REDEPLOY, '[연결 점검]'],
  },
  'GH-ENV': {
    title: '관리자에 GitHub 설정이 없음', where: '사이트 관리자 Vercel',
    cause: '관리자가 홈페이지 저장소에 글을 커밋할 GitHub 정보가 없습니다.',
    steps: [`${ADMIN_ENV} 에 3개 추가: GITHUB_TOKEN(토큰), GITHUB_REPO(예: 계정이름/today-fund-site), GITHUB_BRANCH(main)`, REDEPLOY, '[연결 점검]'],
  },
  'GH-401': {
    title: 'GitHub 토큰이 만료·삭제됨', where: 'GitHub › 관리자 Vercel',
    cause: '관리자의 GITHUB_TOKEN 이 더 이상 유효하지 않습니다.',
    steps: ['github.com › Settings › Developer settings › Personal access tokens › Fine-grained tokens › Generate new token', 'Repository access: Only select repositories › 홈페이지 저장소 · Permissions › Contents: Read and write (Pages: Read 는 선택)', `새 토큰을 ${ADMIN_ENV} › GITHUB_TOKEN 에 교체`, REDEPLOY],
  },
  'GH-403': {
    title: 'GitHub 토큰 권한 부족', where: 'GitHub 토큰 설정',
    cause: '토큰이 홈페이지 저장소에 쓰기(Contents: Read and write) 권한이 없거나 저장소가 선택돼 있지 않습니다.',
    steps: ['github.com › Settings › Developer settings › Fine-grained tokens › 해당 토큰 › Edit', 'Repository access 에 홈페이지 저장소 추가 · Permissions › Contents: Read and write', '조직 저장소면 조직 Settings › Personal access tokens 에서 토큰 승인 필요', '토큰 값이 바뀌었으면 관리자 Vercel GITHUB_TOKEN 교체 후 Redeploy'],
  },
  'GH-404': {
    title: 'GitHub 저장소·브랜치를 찾을 수 없음', where: '사이트 관리자 Vercel',
    cause: 'GITHUB_REPO(계정/저장소) 또는 GITHUB_BRANCH 이름이 틀렸거나, 토큰이 그 저장소를 볼 수 없습니다.',
    steps: ['홈페이지 저장소 주소 github.com/계정/저장소 에서 "계정/저장소" 부분을 그대로 GITHUB_REPO 에', 'GITHUB_BRANCH 는 GitHub Pages 가 배포하는 브랜치(보통 main)', '토큰의 Repository access 에 그 저장소가 있는지 확인', REDEPLOY],
  },
  'GH-CONFLICT': {
    title: '동시에 다른 커밋이 들어와 충돌', where: '일시적',
    cause: '같은 순간 관리자 화면이나 다른 작업이 저장소에 커밋했습니다.',
    steps: ['10초 뒤 [다시 게시]'],
  },
  'SLUG-400': {
    title: '세부 주소를 쓸 수 없음', where: '작업 화면 › 세부 주소',
    cause: '주소 형식이 틀렸거나 다른 글·랜딩·사이트 고정 페이지가 이미 쓰고 있습니다.',
    steps: ['[세부 주소]에서 영문 소문자·숫자·하이픈 3~60자로 다른 주소 입력 (예: 주제-2026, 주제-apply)', '[주소 저장] → [다시 게시]'],
  },
  'DATA-400': {
    title: '보낸 내용이 부족함', where: '숏폼 공장 작업',
    cause: '정보글 제목·본문 또는 콘텐츠 코드가 비어 있습니다.',
    steps: ['07 SEO 정보글 단계를 실행해 산출물을 만든 뒤 다시 게시'],
  },
  'ADMIN-URL': {
    title: '관리자 SITE_URL 이 비어 있음', where: '사이트 관리자 Vercel',
    cause: '글 · 랜딩 주소를 만들 기준 홈페이지 주소를 관리자가 모릅니다.',
    steps: [`${ADMIN_ENV} › SITE_URL = https://todaypolicyfund.co.kr (끝에 / 없이)`, REDEPLOY],
  },
  'ADMIN-INDEX': {
    title: '정책자금 정보 목록 파일을 읽지 못함', where: '홈페이지 저장소',
    cause: '저장소의 data/notice.json 이 깨졌거나 형식이 다릅니다.',
    steps: ['GitHub 홈페이지 저장소 › data/notice.json 을 열어 내용 확인 (최근 커밋에서 되돌리기)', '사이트 전체 묶음을 올릴 때 data/ 폴더를 덮어쓰지 않았는지 확인'],
  },
  'DB-SHORTS': {
    title: '홈페이지 Supabase 숏폼 표가 없음 (게시는 가능)', where: '홈페이지 Supabase',
    cause: '숏폼 링크 · 신청 집계용 shorts 표가 없거나 관리자 Supabase 키가 틀렸습니다. 글 · 랜딩 게시에는 영향이 없습니다.',
    steps: ['홈페이지 Supabase › SQL Editor 에서 사이트 관리자 묶음의 sql/05 · sql/06 실행', `키가 의심되면 ${ADMIN_ENV} › SUPABASE_URL · SUPABASE_SERVICE_ROLE_KEY 확인 후 Redeploy`],
  },
  'SITE-500': {
    title: '관리자 내부 오류', where: '사이트 관리자',
    cause: '관리자 서버에서 예상하지 못한 오류가 났습니다.',
    steps: ['아래 원문 메시지를 확인', 'Vercel › today-policy-admin › Logs 에서 같은 시각 오류 확인', '[연결 점검]으로 어느 단계인지 확인 · 계속되면 원문을 전달'],
  },
};

/** 오류(문자열·Error·SiteError) → 진단 */
export function diagnose(e: unknown): Diag {
  const info: SiteErrInfo = (e as any)?.info || { status: 0, message: String((e as any)?.message ?? e ?? '') };
  const m = `${info.code || ''} ${info.message || ''}`;
  const pick = (code: string): Diag => ({ code, ...CODES[code], raw: (e as any)?.message || info.message });
  if (info.code === 'CFG_ADMIN') return pick('SITE-CFG-1');
  if (info.code === 'CFG_KEY') return pick('SITE-CFG-2');
  if (/홈페이지 연동 미설정/.test(m)) return pick('SITE-CFG-1');
  if (/산출물이 없|코드를 만들 수 없|title 과 markdown|code\(영문/.test(m)) return pick('DATA-400');
  if (info.net || /fetch failed|ENOTFOUND|ECONNREFUSED|EAI_AGAIN|certificate|Invalid URL/i.test(m)) return /timeout|aborted|TimeoutError/i.test(m) ? pick('SITE-TIMEOUT') : pick('SITE-NET');
  if (/timeout|aborted|TimeoutError/i.test(m)) return pick('SITE-TIMEOUT');
  if (info.html || /Authentication Required|vercel\.com\/sso|_vercel_sso/i.test(m)) return pick(info.status === 404 ? 'SITE-404' : 'SITE-PROTECT');
  if (info.status === 503 || /NOT_CONFIGURED|FACTORY_API_KEY/.test(m)) return pick('SITE-503');
  if (info.status === 401 || /UNAUTHORIZED|연동 키가 올바르지/.test(m)) return pick('SITE-401');
  if (/GITHUB_TOKEN \/ GITHUB_REPO|환경변수가 설정되지/.test(m)) return pick('GH-ENV');
  if (/만료|Bad credentials|GitHub 401/i.test(m)) return pick('GH-401');
  if (/권한이 부족|Resource not accessible|GitHub 403/i.test(m)) return pick('GH-403');
  if (/저장소를 찾을 수 없|GitHub 404/i.test(m)) return pick('GH-404');
  if (/GitHub 4(09|22)|not a fast forward|Update is not a fast forward|커밋하지 못했/i.test(m)) return pick('GH-CONFLICT');
  if (/주소 '|주소를|세부 주소|쓸 수 없습니다|쓰고 있습니다|페이지가 이미 있습니다/.test(m)) return pick('SLUG-400');
  if (info.status === 404) return pick('SITE-404');
  if (info.status === 400 || /INVALID/.test(m)) return pick('DATA-400');
  return pick('SITE-500');
}

/** 연결 점검 항목(key) → 오류 코드 */
export function codeForCheck(key: string, msg: string): string {
  const map: Record<string, string> = { site: 'SITE-CFG-1', admin: 'SITE-CFG-1', tkey: 'SITE-CFG-2', gh_env: 'GH-ENV', site_url: 'ADMIN-URL', index: 'ADMIN-INDEX', db: 'DB-SHORTS' };
  if (key === 'gh_write') return /40[14]|Bad credentials/i.test(msg) ? diagnose(msg).code : 'GH-403';
  return map[key] || diagnose(msg).code;
}

/** 한 줄 요약 (단계 검사 결과 · 알림용) */
export const diagLine = (d: Diag) => `[${d.code}] ${d.title} — ${d.steps[0]}`;
