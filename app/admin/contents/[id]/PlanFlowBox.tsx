'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { FLOW_META, beatOf, charRange, type FlowKind } from '@/lib/motion-guide';

/**
 * 작업대 › 02 기획 › 🎬 영상 구성
 *  ① 구성 종류: 공고 브리핑(신청 유도) · 팁 영상 · 정보·체크(신청 유도 없음) — 콘텐츠 유형을 바꿈
 *  ② 이 영상의 장면: 설정의 종류별 순서가 기본 · 여기서 빼고 · 더하고 · 순서 바꿔 이 영상에만 적용
 *  ③ [이 구성으로 기획 만들기] — 기획을 다시 생성 (대사 · 디자인은 기획을 따라감)
 */
const KIND_OF: Record<FlowKind, string> = { briefing: 'briefing', tip: 'tip', issue: 'issue', info: 'info', review: 'review' };
const MIN = 5;

export default function PlanFlowBox({ c, mayWork, onRun, onDone, busy, onResearch }: { c: any; mayWork: boolean; onRun: (feedback: string) => void; onDone: () => void; busy: boolean; onResearch?: boolean }) {
  const [d, setD] = useState<any>(null);
  const [fk, setFk] = useState<FlowKind>('briefing');
  const [order, setOrder] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [open, setOpen] = useState(true);
  const load = () => api(`/api/contents/${c.id}/flow-config`).then((x) => {
    setD(x); setFk(x.flow); setOrder(x.own || x.defaults[x.flow]); setDirty(false);
  }).catch((e) => setMsg({ ok: false, t: e.message }));
  useEffect(() => { load(); }, [c.id, c.content_kind]);
  if (!d) return msg ? <div className="card"><b>🎬 영상 구성</b> <span className="err" style={{ fontSize: 13 }}>{msg.t}</span></div> : null;

  const meta = FLOW_META[fk];
  const keys = meta.keys;
  const removed = keys.filter((k) => !order.includes(k));
  const kindChanged = fk !== d.flow;
  const custom = order.join() !== d.defaults[fk].join();
  const cr = charRange(order.length);
  const pickKind = (k: FlowKind) => { setFk(k); setOrder(d.own && k === d.flow ? d.own : d.defaults[k]); setDirty(k !== d.flow); setMsg(null); };
  const move = (i: number, dir: number) => { const j = i + dir; if (j < 1 || j > order.length - 2) return; const o = [...order]; [o[i], o[j]] = [o[j], o[i]]; setOrder(o); setDirty(true); };
  const del = (i: number) => { if (i === 0 || i === order.length - 1 || order.length <= MIN) return; setOrder(order.filter((_, j) => j !== i)); setDirty(true); };
  const add = (k: string) => { const base = keys.indexOf(k); const o = [...order]; let at = o.length - 1; for (let i = 1; i < o.length - 1; i++) if (keys.indexOf(o[i]) > base) { at = i; break; } o.splice(at, 0, k); setOrder(o); setDirty(true); };

  const save = async (andRun: boolean) => {
    setMsg(null);
    try {
      if (kindChanged) await api(`/api/contents/${c.id}`, { content_kind: KIND_OF[fk] }, 'PATCH');
      await api(`/api/contents/${c.id}`, { flow_order: custom ? order : null }, 'PATCH');
      setDirty(false);
      if (andRun && onResearch) {
        onRun(`영상 구성: ${meta.title}. ${fk === 'review' ? '고객 후기 영상용 조사(review: 등록된 실제 사례 하나를 골라 결과 · 어려움 · 계기 · 해결 · 달라진 삶 이야기로)로' : fk === 'info' ? '정보 · 체크 영상용 조사(info: 체크 3개 · 오해/사실 · 준비 순서)로' : fk === 'issue' ? '경제 이슈 영상용 조사(issue: 지금 화제인 소식 · 공식 통계 · 이유 · 연결되는 자금)로' : fk === 'tip' ? '팁 영상용 조사(tip: 팁 3개 · 사례 · 실수)로' : '진행 중 공고 브리핑 조사로'} 다시 조사하세요.`);
      } else if (andRun) {
        onRun(`영상 구성: ${meta.title} ${order.length}장면 (${order.map((k) => beatOf(k)?.label).join(' → ')}). 이 구성 그대로 기획하세요.${fk === 'info' ? ' 신청 유도 없이 정보 · 체크리스트로, 마지막은 저장 · 정보글 안내.' : fk === 'review' ? ' 고른 실제 사례의 대표님 1인칭 이야기로, 사례에 없는 사실은 쓰지 않음.' : ''}`);
      } else { setMsg({ ok: true, t: '구성을 저장했습니다 — [이 구성으로 기획 만들기]를 누르면 기획이 새로 만들어집니다' }); onDone(); load(); }
    } catch (e: any) { setMsg({ ok: false, t: e.message }); }
  };
  const needResearch = d.researchKind && d.researchKind !== fk;

  return (
    <div className="card pfb">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h2 style={{ margin: 0 }}>🎬 영상 구성 <span className="mute" style={{ fontWeight: 400, fontSize: 13 }}>{FLOW_META[d.flow as FlowKind].title} · {(d.own || d.defaults[d.flow]).length}장면{d.own ? ' · 이 영상만 조정됨' : ' · 설정 기본'}</span></h2>
        <button onClick={() => setOpen(!open)}>{open ? '접기' : '구성 바꾸기'}</button>
      </div>
      {d.dbMissing && <p className="pfb-warn" style={{ background: '#fdecec', color: '#a61b1b' }}>공장 DB 업데이트가 필요합니다 — Supabase SQL Editor 에서 setup/supabase-all-in-one.sql 을 Run 해야 유형 · 구성이 저장됩니다</p>}
      {open && (
        <>
          <div className="pfb-kinds">
            {(Object.keys(FLOW_META) as FlowKind[]).map((k) => (
              <button key={k} className={fk === k ? 'on' : ''} disabled={!mayWork} onClick={() => pickKind(k)}>
                <b>{FLOW_META[k].label}</b>
                <span>{d.defaults[k].map((x: string) => beatOf(x)?.label).join(' → ')}</span>
              </button>
            ))}
          </div>
          {kindChanged && <p className="pfb-warn">종류를 「{FLOW_META[fk].label}」(으)로 바꿉니다 — {fk === 'briefing' ? '랜딩 단계가 다시 켜집니다' : '랜딩 단계는 생략됩니다'}.{needResearch ? ' 지금 조사는 다른 종류 기준이라 장면 근거가 부족할 수 있습니다 → 01 조사 [다시 생성] 후 기획을 권장' : ''}</p>}
          {!kindChanged && needResearch && <p className="pfb-warn">지금 조사가 이 구성과 다른 종류 기준입니다 → 01 조사 [다시 생성]을 권장</p>}

          <b style={{ fontSize: 13, display: 'block', margin: '10px 0 4px' }}>이 영상의 장면 {order.length}개 <span className="mute" style={{ fontWeight: 400 }}>· 약 {cr.sec}초 · 내레이션 {cr.lo}~{cr.hi}자{custom ? ' · 설정 기본과 다름' : ''}</span></b>
          <ol className="pfb-list">
            {order.map((k, i) => { const b = beatOf(k)!; const fixed = i === 0 || i === order.length - 1; return (
              <li key={k}>
                <span><b>{b.label}</b> <span className="mute">{b.role} · {b.sec}초</span></span>
                {fixed ? <span className="mute" style={{ fontSize: 11 }}>고정</span> : mayWork && (
                  <span className="row" style={{ gap: 3 }}>
                    <button disabled={i <= 1} onClick={() => move(i, -1)}>▲</button>
                    <button disabled={i >= order.length - 2} onClick={() => move(i, 1)}>▼</button>
                    <button disabled={order.length <= MIN} onClick={() => del(i)} style={{ color: '#c62828' }}>✕</button>
                  </span>
                )}
              </li>
            ); })}
          </ol>
          {removed.length > 0 && mayWork && (
            <div className="row" style={{ gap: 4, flexWrap: 'wrap', margin: '6px 0' }}>
              <span className="mute" style={{ fontSize: 12 }}>빠진 장면:</span>
              {removed.map((k) => <button key={k} onClick={() => add(k)}>＋ {beatOf(k)?.label}</button>)}
            </div>
          )}
          {mayWork && (
            <div className="row" style={{ gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
              <button className="pri" disabled={busy} onClick={() => save(true)}>{onResearch ? '이 구성에 맞게 조사 다시 하기' : c.plan ? '이 구성으로 기획 다시 만들기' : '이 구성으로 기획 만들기'}</button>
              <button disabled={busy || !dirty} onClick={() => save(false)}>구성만 저장</button>
              {(custom || d.own) && <button disabled={busy} onClick={() => { setOrder(d.defaults[fk]); setDirty(true); }}>설정 기본으로</button>}
              <span className="mute" style={{ fontSize: 12 }}>이 영상에만 적용 · 모든 영상 기본은 설정 › 영상 장면 순서</span>
            </div>
          )}
        </>
      )}
      {msg && <p className={`msg ${msg.ok ? 'ok' : 'err'}`} style={{ fontSize: 13 }}>{msg.t}</p>}
      <style>{`
        .pfb .pfb-kinds{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:10px}
        .pfb .pfb-kinds button{display:grid;gap:4px;text-align:left;padding:10px;border-radius:10px;border:1px solid var(--line,#dde3ee);background:#fff;cursor:pointer}
        .pfb .pfb-kinds button span{font-size:11px;color:#64748b;line-height:1.4}
        .pfb .pfb-kinds button.on{border:2px solid var(--pri,#2b6cdf);background:#f3f7ff}
        .pfb .pfb-warn{font-size:12px;color:#8a5a00;background:#fff7e0;border-radius:6px;padding:6px 8px;margin:8px 0 0}
        .pfb .pfb-list{margin:0;padding-left:22px;display:grid;gap:3px;max-width:560px}
        .pfb .pfb-list li{font-size:13px}
        .pfb .pfb-list li{display:list-item}
        .pfb .pfb-list li > span:first-child{display:inline-block;min-width:260px}
        .pfb .pfb-list li > span.row{display:inline-flex}
        .pfb .pfb-list button{font-size:11px;padding:1px 6px}
        @media (max-width:760px){.pfb .pfb-kinds{grid-template-columns:1fr}}
      `}</style>
    </div>
  );
}
