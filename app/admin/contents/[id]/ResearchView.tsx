'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { currentIndex, type Pick } from '@/lib/research-picks';

const dday = (iso?: string) => {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return null;
  const end = Date.parse(`${iso.slice(0, 10)}T23:59:59+09:00`);
  const d = Math.floor((end - Date.now()) / 864e5);
  return d < 0 ? { t: '마감 지남', cls: 'past' } : { t: d === 0 ? 'D-DAY' : `D-${d}`, cls: d <= 3 ? 'soon' : '' };
};
const host = (u?: string) => { try { return new URL(String(u)).hostname.replace(/^www\./, ''); } catch { return ''; } };

/**
 * 01 조사 결과 보기 — 정리된 공고 · 후보 3개 카드 · 고른 후보로 진행
 *  · 이번 조사 주제를 고르면: 승인하고 다음 단계로
 *  · 다른 후보 1개만 고르면: 이 콘텐츠를 그 후보로 다시 조사
 *  · 여러 개 고르면: 이 콘텐츠는 (이번 주제면) 계속 진행, 나머지는 각각 새 콘텐츠로 만들어 조사까지 바로 실행
 */
export default function ResearchView({ c, r, state, mayWork, onApproveGo, onRerun }: {
  c: any; r: any; state: string; mayWork: boolean;
  onApproveGo: () => void; onRerun: (pick: Pick) => void;
}) {
  const cands: any[] = (r?.candidates || []).slice(0, 3);
  const cur = useMemo(() => currentIndex(r), [r]);
  const [picked, setPicked] = useState<number[]>(cur >= 0 ? [cur] : []);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<any[] | null>(null);
  const [msg, setMsg] = useState('');
  const p = r?.program || {};
  const approved = state === 'approved';
  const toggle = (i: number) => setPicked((x) => (x.includes(i) ? x.filter((y) => y !== i) : [...x, i]));

  const others = picked.filter((i) => i !== cur);
  const keepCurrent = cur >= 0 && picked.includes(cur);
  // 이 콘텐츠가 할 일: 이번 주제 포함 → 승인·계속 / 아니면 첫 번째 고른 후보로 다시 조사 (조사가 이미 승인됐으면 새 콘텐츠로만)
  const reuse = !approved && !keepCurrent && others.length ? others[0] : null;
  const branch = others.filter((i) => i !== reuse);
  const plan = [
    keepCurrent && !approved && '이 콘텐츠: 이번 조사 주제로 승인하고 다음 단계 진행',
    reuse != null && `이 콘텐츠: '${cands[reuse]?.topic}' 로 다시 조사`,
    branch.length && `새 콘텐츠 ${branch.length}개: ${branch.map((i) => `'${cands[i]?.topic}'`).join(', ')} 각각 조사 시작`,
  ].filter(Boolean) as string[];

  const go = async () => {
    if (!plan.length) return;
    if (!confirm(plan.join('\n') + '\n\n진행할까요?')) return;
    setBusy(true); setMsg(''); setMade(null);
    const toPick = (i: number): Pick => ({ topic: cands[i].topic, program: cands[i].program, agency: cands[i].agency, amount: cands[i].amount, why: cands[i].why, deadline_iso: cands[i].deadline_iso, url: cands[i].url, status: cands[i].status });
    // 새 콘텐츠 조사는 뒤에서 (끝나면 목록 표시) — 이 콘텐츠 작업과 동시에
    const br = branch.length
      ? api('/api/research/branch', { fromId: c.id, picks: branch.map(toPick) }, 'POST').then((x) => setMade(x.created || [])).catch((e) => setMsg(`새 콘텐츠 조사 실패: ${e.message}`))
      : Promise.resolve();
    if (branch.length) setMsg(`새 콘텐츠 ${branch.length}개를 만들고 조사 중입니다 (1~3분) — 이 화면을 닫지 마세요`);
    if (keepCurrent && !approved) onApproveGo();
    else if (reuse != null) onRerun(toPick(reuse));
    await br;
    setBusy(false);
  };

  const dl = dday(p.deadline_iso);
  return (
    <div className="rv">
      {/* 이번 조사 요약 */}
      <div className="rv-head">
        <div>
          <span className="pill">{r?.topic_category || '정책자금'}</span>{' '}
          {p.status && <span className={`pill st ${/예정/.test(p.status) ? 'soon' : ''}`}>{p.status}</span>}{' '}
          {dl && <span className={`pill dd ${dl.cls}`}>{dl.t}</span>}
          <h3>{r?.topic}</h3>
          {r?.angle && <p className="mute" style={{ margin: 0 }}>{r.angle}</p>}
        </div>
      </div>

      {r?.briefing && (() => {
        const b = r.briefing;
        const rows: [string, string][] = [
          ['1 핵심·장점', [b.hook?.benefit, b.hook?.target].filter(Boolean).join(' · ')],
          ['2 핵심 내용', [b.core?.title, b.core?.summary].filter(Boolean).join(' — ')],
          ['3 요건·자격', [b.notice_no, ...(b.eligibility || [])].filter(Boolean).join(' / ')],
          ['4 최대 한도', b.limit?.value ? `${b.limit.label ? b.limit.label + ' ' : ''}${b.limit.value}${b.limit.unit || ''}${b.limit.note ? ` (${b.limit.note})` : ''}` : ''],
          ['5 금리·대상', [b.rate?.min, (b.businesses || []).join(', '), b.preference].filter(Boolean).join(' · ')],
          ['6 후기·인용', b.quote?.text ? `“${b.quote.text}” — ${b.quote.by || ''} (등록 사례가 있으면 사례 우선)` : '등록 사례에서 고름'],
          ['7 일반 대출과 차이', b.vs_loan?.policy ? `${b.vs_loan.loan || '일반 대출'} → ${b.vs_loan.policy}` : ''],
          ['8 접수 일정', (b.schedule || []).filter((x: any) => x?.date).map((x: any) => `${x.date} ${x.label}`).join(' → ')],
          ['9 내 조건 확인', b.apply_where || '고정 댓글 링크 → 홈페이지 신청폼'],
        ];
        return (
          <div style={{ marginBottom: 12 }}>
            <h4>숏폼 9장면 재료</h4>
            <table className="rv-kv"><tbody>{rows.map(([k, v]) => <tr key={k}><th style={{ whiteSpace: 'nowrap' }}>{k}</th><td>{v || <span className="mute">공고에 없음 — 공고 표현 · 기관 인용으로 대체</span>}</td></tr>)}</tbody></table>
          </div>
        );
      })()}

      <div className="rv-grid">
        <div>
          <h4>공고 한눈에</h4>
          <table className="rv-kv"><tbody>
            {([['공고', p.name], ['기관', p.agency], ['한도', p.amount], ['금리', p.rate], ['접수 기간', p.period], ['마감', p.deadline || p.deadline_iso], ['신청 방법', p.how_to_apply]] as [string, any][])
              .filter(([, v]) => v).map(([k, v]) => <tr key={k}><th>{k}</th><td>{v}</td></tr>)}
            {Array.isArray(p.eligibility) && p.eligibility.length > 0 && <tr><th>대상</th><td><ul>{p.eligibility.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></td></tr>}
            {p.url && <tr><th>원문</th><td><a href={p.url} target="_blank" rel="noreferrer">{host(p.url) || '공고 원문'} ↗</a></td></tr>}
          </tbody></table>
          {Array.isArray(p.changes) && p.changes.filter((x: any) => x?.what).length > 0 && (
            <div className="warnline" style={{ marginTop: 8 }}>정정 · 변경: {p.changes.filter((x: any) => x?.what).map((x: any, i: number) => <span key={i}>{x.what}{x.url && <> <a href={x.url} target="_blank" rel="noreferrer">링크</a></>}{x.date ? ` (${x.date})` : ''} </span>)}</div>
          )}
        </div>
        <div>
          <h4>근거 {r?.facts?.length || 0}개</h4>
          <ol className="rv-facts">
            {(r?.facts || []).map((f: any, i: number) => (
              <li key={i}>{f.claim} <span className="mute">— {f.source_url ? <a href={f.source_url} target="_blank" rel="noreferrer">{f.source_title || host(f.source_url)}</a> : '출처 없음'}{f.date ? ` · ${f.date}` : ''}</span></li>
            ))}
          </ol>
          {(r?.risk_notes || []).length > 0 && <><h4>확인 필요</h4><ul className="rv-risk">{r.risk_notes.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></>}
          {(r?.keywords || []).length > 0 && <div className="rv-kw">{r.keywords.map((k: string) => <span key={k}>{k}</span>)}</div>}
        </div>
      </div>

      {/* 후보 3개 */}
      {cands.length > 0 && (
        <>
          <h4 style={{ marginTop: 18 }}>후보 {cands.length}개 <span className="mute" style={{ fontWeight: 400 }}>— 진행할 후보를 고르세요 (여러 개 가능)</span></h4>
          <div className="rv-cands">
            {cands.map((x, i) => {
              const d = dday(x.deadline_iso);
              const on = picked.includes(i);
              const isCur = i === cur;
              return (
                <label key={i} className={`rv-cand${on ? ' on' : ''}${d?.cls === 'past' ? ' past' : ''}`}>
                  <input type="checkbox" checked={on} disabled={!mayWork || busy || (approved && isCur) || d?.cls === 'past'} onChange={() => toggle(i)} />
                  <div className="rv-cand-top">
                    {isCur ? <span className="pill cur">{approved ? '진행 중' : '이번 조사'}</span> : <span className="pill">후보 {i + 1}</span>}
                    {x.status && <span className="pill">{x.status}</span>}
                    {d && <span className={`pill dd ${d.cls}`}>{d.t}</span>}
                  </div>
                  <b>{x.topic}</b>
                  {(x.program || x.agency) && <div className="mute">{[x.program, x.agency].filter(Boolean).join(' · ')}</div>}
                  {x.amount && <div className="rv-amt">{x.amount}</div>}
                  {x.why && <p>{x.why}</p>}
                  <div className="rv-cand-foot">
                    {x.score != null && <span className="rv-score" title={`점수 ${x.score}`}><i style={{ width: `${Math.max(0, Math.min(100, Number(x.score) > 10 ? Number(x.score) : Number(x.score) * 10))}%` }} />{x.score}</span>}
                    {x.url && <a href={x.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>원문 ↗</a>}
                  </div>
                </label>
              );
            })}
          </div>
          {mayWork && (
            <div className="rv-act">
              <div className="mute">{plan.length ? plan.map((t, i) => <div key={i}>• {t}</div>) : approved ? '이미 진행 중인 주제 외에 다른 후보를 고르면 새 콘텐츠로 만들어 조사합니다.' : '후보를 고르세요.'}</div>
              <button className="ok" disabled={busy || !plan.length} onClick={go}>{busy ? '진행 중…' : picked.length > 1 ? `고른 ${picked.length}개 진행 ▶` : '고른 후보로 진행 ▶'}</button>
            </div>
          )}
          {msg && <p className="mute">{msg}</p>}
          {made && (
            <div className="rv-made">
              <b>새로 만든 콘텐츠</b>
              <ul>{made.map((m: any, i: number) => (
                <li key={i}>{m.id ? <Link href={`/admin/contents/${m.id}`}>{m.topic}</Link> : m.topic} — <span className={`tag ${m.state === 'failed' ? 'rejected' : m.state === 'approved' ? 'approved' : 'review'}`}>{m.state === 'failed' ? '조사 실패' : m.state === 'approved' ? '조사 승인됨' : '조사 완료 · 검수 대기'}</span>{m.error && <span className="mute"> {m.error}</span>}</li>
              ))}</ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
