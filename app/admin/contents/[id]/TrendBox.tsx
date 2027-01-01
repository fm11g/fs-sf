'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { fmtViews, type Trend } from '@/lib/trend-core';

/** 작업대 › 조사 · 기획 · 대사: 지금 조회수가 나오는 쇼츠 · 흐름 분석 · 관심 키워드 (v65) */
export default function TrendBox({ c, mayWork, busy, step, onRun, onDone }: { c: any; mayWork: boolean; busy: boolean; step: string; onRun: (fb: string) => void; onDone: () => void }) {
  const t: Trend | null = c.trend || null;
  const [load, setLoad] = useState(false);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState('');
  const fit = c.plan?.trend_fit;
  const refresh = async () => { setLoad(true); setErr(''); try { await api(`/api/contents/${c.id}/trend`, {}); onDone(); } catch (e: any) { setErr(e.message); } finally { setLoad(false); } };
  const by = new Map((t?.studies || []).map((s) => [s.id, s]));
  return (
    <div className="card trend">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h2 style={{ margin: 0 }}>인기 영상 분석 <span className="mute" style={{ fontWeight: 400, fontSize: 13 }}>{t ? `검색어: ${t.queries.join(' · ')} · ${new Date(t.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} 기준` : '아직 없음 — 단계를 실행하면 자동으로 모읍니다'}</span></h2>
        {mayWork && <button disabled={load || busy} onClick={refresh}>{load ? '찾고 분석하는 중… (1~3분)' : t ? '다시 분석' : '지금 분석'}</button>}
      </div>
      {err && <p className="err">{err}</p>}
      {(t?.notes || []).map((n, i) => <p key={i} className="tr-note">{n}</p>)}
      {!!(t?.keywords.length || t?.suggestions.length) && <p className="tr-k">{[...new Set([...(t?.keywords || []), ...(t?.suggestions || [])])].slice(0, 18).map((k) => <span key={k}>{k}</span>)}</p>}
      {step !== 'research' && !!fit?.learned?.length && <p className="tr-fit"><b>이 기획에 가져온 방식</b> {fit.learned.map((x: any) => x?.what).filter(Boolean).join(' / ')}{fit.different ? ` · 우리만의 것: ${fit.different}` : ''}</p>}
      {!!t?.videos.length && (
        <div className="tr-list">{t.videos.map((v) => { const s = by.get(v.id); return (
          <div key={v.id} className="tr-v">
            <a href={v.url} target="_blank" rel="noreferrer">{v.thumb ? <img src={v.thumb} alt="" loading="lazy" /> : <i />}</a>
            <div>
              <a href={v.url} target="_blank" rel="noreferrer"><b>{v.title}</b></a>
              <div className="mute">조회 {fmtViews(v.views)} · 하루 평균 {fmtViews(v.vpd)} · {v.duration}초 · {v.channel}</div>
              {s && <div className="tr-h"><b>시작</b> {s.hook.line} <span className="mute">— {s.hook.device}</span></div>}
              {s && <div className="row" style={{ gap: 6, marginTop: 6 }}>
                <button onClick={() => setOpen(open === v.id ? '' : v.id)}>{open === v.id ? '흐름 접기' : '흐름 보기'}</button>
                {mayWork && step === 'plan' && <button disabled={busy} onClick={() => onRun(`인기 영상 [${v.id}] 의 시작 방식과 흐름을 기준으로 다시 기획하세요: ${s.hook.device} → ${s.beats.map((b) => b.role).join(' → ')}. 문장 · 사례 · 숫자는 가져오지 말고, 사실은 이번 조사만 씁니다.`)}>이 흐름으로 기획</button>}
              </div>}
              {s && open === v.id && <ol>{s.beats.map((b, i) => <li key={i}><b>{Math.round(b.from)}~{Math.round(b.to)}초 · {b.role}</b> {b.says}{b.technique && <em> {b.technique}</em>}</li>)}<li><b>통한 이유</b> {s.why}</li>{s.weak && <li><b>따라 하지 말 것</b> {s.weak}</li>}</ol>}
            </div>
          </div>); })}</div>
      )}
      {!!t?.ig.length && <div className="tr-ig"><b>인스타 인기 게시물</b>{t.ig.slice(0, 6).map((x) => <a key={x.url} href={x.url} target="_blank" rel="noreferrer">{x.first} <span className="mute">좋아요 {fmtViews(x.likes)}</span></a>)}</div>}
    </div>
  );
}
