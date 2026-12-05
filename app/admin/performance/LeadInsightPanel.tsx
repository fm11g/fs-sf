'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

const STEP_KO: Record<string, string> = { plan: '02 기획', script: '03 대사', copy: '06 채널 카피', post: '07 정보글' };
const KIND_KO: Record<string, string> = { briefing: '공고', tip: '팁', post_only: '글만' };

/** 성과 › 🧠 DB 분석 · SOP 학습 — 어떤 영상에서 DB 가 나왔고, 그 구성 · 대사 · 카피에서 무엇을 배웠는지 */
export default function LeadInsightPanel() {
  const [items, setItems] = useState<any[] | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => api('/api/lead-insight').then((r) => { setItems(r.items || []); if (r.error) setErr(r.error); }).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  const run = async (force = false) => {
    setBusy(true); setErr('');
    try { await api('/api/lead-insight', { force }, 'POST'); await load(); }
    catch (e: any) { setErr(e.message); }
    setBusy(false);
  };
  const cur = items?.[0];
  const rep = cur?.report || {};
  return (
    <div className="card li-card">
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <h2 style={{ margin: 0 }}>🧠 DB 분석 · SOP 자동 학습 <span className="mute" style={{ fontWeight: 400, fontSize: 13 }}>어떤 영상에서 DB 가 나왔는지 → 구성 · 대사 · 카피 비교 → SOP 보완</span></h2>
        <span className="row" style={{ gap: 6 }}>
          <button className="pri" disabled={busy} onClick={() => run(false)}>{busy ? '분석 중… (1~2분)' : 'DB 분석 · SOP 학습 지금'}</button>
          <button disabled={busy} title="영상 · DB 가 적어도 실행" onClick={() => run(true)}>적어도 실행</button>
        </span>
      </div>
      {err && <p className="bad" style={{ fontSize: 13 }}>{err}</p>}
      {items && !cur && !err && <p className="mute">아직 분석이 없습니다. 게시 · 조회 · DB 가 쌓이면 매일 크론이 주기(기본 7일)마다 자동으로 실행합니다.</p>}
      {cur && (
        <>
          <p className="mute" style={{ fontSize: 12, margin: '6px 0' }}>#{cur.id} · {new Date(cur.created_at).toLocaleString('ko-KR')} · 최근 {cur.period_days}일 영상 {cur.contents}편 · 숏폼 DB {cur.leads}건 · {cur.provider}</p>
          {cur.summary && <p style={{ margin: '6px 0 10px' }}><b>{cur.summary}</b></p>}
          <div className="li-grid">
            <div>
              <h3>DB 가 나온 영상</h3>
              <table className="li-rank"><tbody>
                {(cur.ranking || []).slice(0, 8).map((r: any) => (
                  <tr key={r.content_id}>
                    <td><b className={r.leads ? 'li-db' : 'mute'}>{r.leads}</b></td>
                    <td><Link href={`/admin/contents/${r.content_id}`}>{r.topic}</Link> <span className="mute">#{r.code} · {KIND_KO[r.kind] || r.kind}</span>
                      <div className="mute" style={{ fontSize: 11 }}>조회 {r.views?.toLocaleString?.() ?? r.views}{r.per_1k != null ? ` · 1천 조회당 ${r.per_1k}` : ''}{r.detail ? ` · ${r.detail}` : ''}</div></td>
                  </tr>
                ))}
              </tbody></table>
            </div>
            <div>
              {(rep.winning || []).length > 0 && <><h3>✅ DB 를 만든 패턴</h3><ul>{rep.winning.map((x: any, i: number) => <li key={i}>{x.pattern} <span className="mute">{(x.evidence || []).join(' ')}</span></li>)}</ul></>}
              {(rep.losing || []).length > 0 && <><h3>⚠ DB 가 없던 패턴</h3><ul>{rep.losing.map((x: any, i: number) => <li key={i}>{x.pattern} <span className="mute">{(x.evidence || []).join(' ')}</span></li>)}</ul></>}
              {rep.link_spots && <><h3>🔗 링크 자리</h3><p style={{ margin: '2px 0', fontSize: 13 }}>{rep.link_spots}</p></>}
              {(rep.hooks || []).length > 0 && <><h3>💬 DB 로 이어진 훅</h3><ul>{rep.hooks.map((x: string, i: number) => <li key={i}>“{x}”</li>)}</ul></>}
              {(rep.recommendations || []).length > 0 && <><h3>➡ 다음 영상에</h3><ul>{rep.recommendations.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></>}
            </div>
          </div>
          {(cur.proposals || []).length > 0 && (
            <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
              <span className="mute" style={{ fontSize: 12 }}>SOP 보완:</span>
              {cur.proposals.map((p: any) => (
                <Link key={p.step} href={`/admin/sop?step=${p.step}`} className={`tag ${p.auto_applied ? 'approved' : 'review'}`}>
                  {STEP_KO[p.step] || p.step} {p.error ? '실패' : p.auto_applied ? `자동 반영 ${p.auto_applied}줄` : `제안 ${p.changes}줄 · 검토`}
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
