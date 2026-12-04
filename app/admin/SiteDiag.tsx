'use client';
import { CODES, type Diag } from '@/lib/site-errors';

export type CheckRow = { key: string; label: string; ok: boolean; msg: string; fix?: string; code?: string; title?: string; steps?: string[] };

/** 오류 한 건: 코드 · 원인 · 해결 순서 · 원문 */
export function DiagBox({ d, onRetry, retryLabel = '다시 시도' }: { d: Diag; onRetry?: () => void; retryLabel?: string }) {
  return (
    <div className="sdiag">
      <div className="sdiag-h"><span className="sdiag-code">{d.code}</span><b>{d.title}</b><span className="mute">· {d.where}</span></div>
      <p className="sdiag-cause">{d.cause}</p>
      <ol>{d.steps.map((x, i) => <li key={i}>{x}</li>)}</ol>
      {d.raw && <details><summary>원문 메시지</summary><code>{d.raw}</code></details>}
      {onRetry && <button onClick={onRetry}>{retryLabel}</button>}
    </div>
  );
}

/** 연결 점검 목록: 실패 줄은 코드와 해결 순서까지 펼침 */
export function CheckList({ rows, ok, repo }: { rows: CheckRow[]; ok: boolean; repo?: string | null }) {
  const firstBad = rows.find((x) => !x.ok && !['db', 'pages', 'gate'].includes(x.key));
  return (
    <ul className="schk">
      {rows.map((x) => {
        const soft = ['db', 'pages'].includes(x.key);
        return (
          <li key={x.key + x.label} className={x.ok ? 'ok' : soft ? 'soft' : 'bad'}>
            <span>{x.ok ? '✓' : soft ? '!' : '✕'}</span>
            <div>
              <b>{x.label}</b> <span className="mute">{x.msg}</span>
              {!x.ok && x.code && (
                <div className={`schk-fix ${x === firstBad ? 'first' : ''}`}>
                  <p><span className="sdiag-code">{x.code}</span> {x.title}{x === firstBad ? ' ← 먼저 이것부터' : ''}</p>
                  {x.steps && <ol>{x.steps.map((st, i) => <li key={i}>{st}</li>)}</ol>}
                </div>
              )}
              {!x.ok && !x.code && x.fix && <p className="schk-fix">→ {x.fix}</p>}
            </div>
          </li>
        );
      })}
      <li className={ok ? 'ok' : 'bad'}><span>{ok ? '✓' : '!'}</span><div><b>{ok ? '게시 준비 완료' : '✕ 표시를 위에서부터 고친 뒤 다시 점검하세요'}</b>{repo && <span className="mute"> · 저장소 {repo}</span>}</div></li>
    </ul>
  );
}

/** 오류 코드 전체 안내 (접어 두기) */
export function CodeGuide() {
  return (
    <details className="scodes">
      <summary>오류 코드 안내 ({Object.keys(CODES).length}개)</summary>
      <table><tbody>
        {Object.entries(CODES).map(([k, v]) => (
          <tr key={k}><td><span className="sdiag-code">{k}</span></td><td><b>{v.title}</b><br /><span className="mute">{v.where} · {v.steps[0]}</span></td></tr>
        ))}
      </tbody></table>
    </details>
  );
}
