import { hydrateEnv, normRepo } from './secrets';
import { WORKER_VERSION } from '@/worker/video/version';

/**
 * 렌더 저장소(GITHUB_REPO)의 워커 코드가 이 사이트보다 예전인지. 예전이면 할 일, 괜찮거나 확인할 수 없으면 ''
 * 사이트 저장소와 렌더 저장소가 따로라서 한쪽만 올리면 렌더가 시작되지 않는 문제를 미리 잡음
 */
export async function oldWorker(repo: string, token: string): Promise<string> {
  const r = await fetch(`https://api.github.com/repos/${repo}/contents/worker/video/version.ts`, {
    cache: 'no-store', signal: AbortSignal.timeout(10000), headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github.raw+json', 'X-GitHub-Api-Version': '2022-11-28' },
  }).catch(() => null);
  if (!r || (!r.ok && r.status !== 404)) return '';
  if (r.status === 404) { // 저장소를 볼 권한이 없는 404 와 구분
    const seen = await fetch(`https://api.github.com/repos/${repo}`, { cache: 'no-store', signal: AbortSignal.timeout(10000), headers: { Authorization: `Bearer ${token}` } }).catch(() => null);
    if (!seen?.ok) return '';
  }
  const v = r.ok ? Number((await r.text()).match(/WORKER_VERSION = (\d+)/)?.[1] || 0) : 0;
  return v >= WORKER_VERSION ? '' : `렌더 저장소 ${repo} 의 코드가 예전 것입니다${v ? ` (${v}, 필요 ${WORKER_VERSION})` : ''}. 사이트와 같은 코드를 ${repo} 저장소의 기본 브랜치에도 올린 뒤 다시 누르세요`;
}

/** GitHub Actions 워커 호출 (repository_dispatch) */
export async function dispatch(event: 'render' | 'publish' | 'factory' | 'channels' | 'reference' | 'ad_render', payload: Record<string, any>) {
  await hydrateEnv();
  const repo = normRepo(process.env.GITHUB_REPO || '');
  const token = process.env.GITHUB_TOKEN;
  if (!repo || !token) throw new Error('GitHub 저장소·토큰이 없습니다 — 관리자 [연결·키]에서 입력하세요');
  const res = await fetch(`https://api.github.com/repos/${repo}/dispatches`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    body: JSON.stringify({ event_type: event, client_payload: payload }),
  });
  if (!res.ok) {
    const body = await res.text();
    const hint = res.status === 404 ? `저장소 '${repo}' 를 찾을 수 없거나 토큰이 이 저장소에 접근 못 함 — [연결·키]의 저장소(owner/repo)와 토큰의 대상 저장소를 확인하세요`
      : res.status === 401 ? `토큰 값이 틀렸거나 만료·재발급됨(…${token.slice(-4)}) — 권한 문제가 아님. [연결·키]에 GitHub 에서 방금 받은 토큰을 다시 붙여넣으세요`
      : res.status === 403 ? '토큰 권한 부족 — Fine-grained 토큰에 이 저장소의 Contents: Read and write 권한이 필요합니다'
      : '';
    throw new Error(`GitHub 렌더 요청 실패 ${res.status}${hint ? ' — ' + hint : ''} (${body.slice(0, 120)})`);
  }
}
