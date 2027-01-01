'use client';
import { useState } from 'react';
import { FLOW_META, beatOf, charRange, flowOrder, type FlowKind } from '@/lib/motion-guide';

/** 설정 > 브리핑 장면 순서 — 다음 기획·대사가 따르는 9장면 순서. 편집기에서 장면을 옮겨 저장해도 여기 바뀜 */
export default function NewsOrderPanel({ v, setV, onSave }: { v: any; setV: (x: any) => void; onSave: () => void }) {
  const [fk, setFk] = useState<FlowKind>('briefing');
  const meta = FLOW_META[fk];
  const BEAT_KEYS = meta.keys;
  const BRIEFING_BEATS = meta.beats;
  const order = flowOrder(v[meta.setting], fk);
  const custom = order.join() !== BEAT_KEYS.join();
  const set = (o: string[]) => setV({ ...v, [meta.setting]: o });
  const move = (i: number, d: number) => {
    const o = [...order]; const j = i + d;
    if (i === 0 || i === o.length - 1 || j <= 0 || j >= o.length - 1) return; // 첫(핵심·장점) · 마지막(내 조건 확인) 고정
    [o[i], o[j]] = [o[j], o[i]]; set(o);
  };
  const removed = BEAT_KEYS.filter((k) => !order.includes(k));
  const MIN = 5;
  const del = (i: number) => {
    if (i === 0 || i === order.length - 1) return;
    if (order.length <= MIN) return alert(`장면은 최소 ${MIN}개가 있어야 합니다`);
    set(order.filter((_, j) => j !== i));
  };
  // 다시 넣을 땐 기본 순서에서 원래 있던 자리 근처(마지막 '내 조건 확인' 앞까지)에 넣음
  const add = (k: string) => {
    const base = BEAT_KEYS.indexOf(k);
    const o = [...order];
    let at = o.length - 1;
    for (let i = 1; i < o.length - 1; i++) if (BEAT_KEYS.indexOf(o[i]) > base) { at = i; break; }
    o.splice(at, 0, k); set(o);
  };
  const cr = charRange(order.length);
  return (
    <div className="card">
      <h2>📰 영상 장면 순서 <span className="mute" style={{ fontWeight: 400, fontSize: 13 }}>{custom ? `운영자 지정 · ${order.length}장면` : '기본 9장면'} — 다음 기획 · 대사 · 디자인이 영상 종류별로 이 순서로 장면을 짭니다</span></h2>
      <div className="row" style={{ gap: 6, margin: '0 0 10px', flexWrap: 'wrap' }}>
        {(Object.keys(FLOW_META) as FlowKind[]).map((k) => (
          <button key={k} className={fk === k ? 'pri' : ''} onClick={() => setFk(k)}>{FLOW_META[k].label}</button>
        ))}
      </div>
      {fk === 'info' && <p className="mute" style={{ marginTop: -4 }}>정보 · 체크 영상은 영상 안에서 신청을 권하지 않습니다: 질문 → 체크 항목 → 헷갈리는 것 → 준비 순서 → 체크리스트 → <b>저장해 두세요</b>(정보글 안내)로 끝납니다. 연결된 정보글 끝에는 무료 확인 신청 안내가 들어갑니다.</p>}
      {fk === 'review' && <p className="mute" style={{ marginTop: -4 }}>고객 후기 영상은 <b>실제 사례</b> 메뉴에 등록된 사례 한 건을 그 대표님 1인칭 이야기로 만듭니다: 결과 훅 → 겪은 어려움 → 가장 힘든 순간 → 다 해봤지만 → 알게 된 계기 · 상담 → 정책자금이라 가능했던 것 → 지금 달라진 것 → 다른 대표님께 한마디. 사례의 「후기 영상용 이야기」 칸을 채울수록 자연스러워집니다.</p>}
      {fk === 'issue' && <p className="mute" style={{ marginTop: -4 }}>경제 이슈 영상: 무슨 일 → 숫자 → 이유 → 내 사업에는 → 다른 선택 → 연결되는 자금 → 조건 → 할 일 → 내 조건 확인. 소식의 통계는 공식 발표만 씁니다.</p>}
      {fk === 'tip' && <p className="mute" style={{ marginTop: -4 }}>팁 영상: 팁 3개 + 사례 · 실수 → 마지막은 정보글의 무료 진단으로 연결합니다.</p>}
      <label className="row" style={{ gap: 8, margin: '4px 0 10px', fontWeight: 600 }}>
        <input type="checkbox" checked={v.briefing_lock !== false} onChange={(e) => setV({ ...v, briefing_lock: e.target.checked })} />
        자동 실행 결과를 브리핑 틀로 고정 (권장) <span className="mute" style={{ fontWeight: 400, fontSize: 12 }}>AI 가 장면을 빠뜨려도 조사 내용으로 정한 장면을 모두 채우고, 언론사 · 네이비 스타일 · '정책자금 브리핑' 하단 자막 · 장식 레이어 없음으로 렌더</span>
      </label>
      <p className="mute" style={{ marginTop: -6 }}>첫 장면({beatOf(BEAT_KEYS[0])?.label})과 마지막({beatOf(BEAT_KEYS[BEAT_KEYS.length - 1])?.label})은 고정입니다. 가운데 장면은 ✕ 로 빼고 아래에서 다시 넣을 수 있습니다(뺀 장면은 기획·대사·디자인에서 만들지 않음). 남은 장면은 근거가 부족해도 빼지 않고 '근거가 없을 때' 방식(기관 인용 · 공고 표현 그대로)으로 채웁니다.</p>
      <ol style={{ margin: 0, paddingLeft: 0, listStyle: 'none', display: 'grid', gap: 4, maxWidth: 640 }}>
        {order.map((k, i) => {
          const b = beatOf(k)!;
          const fixed = i === 0 || i === order.length - 1;
          return (
            <li key={k} className="row" style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '6px 10px', justifyContent: 'space-between' }}>
              <span><b>{i + 1}</b> {b.label} <span className="mute" style={{ fontSize: 12 }}>{b.role} · {b.sec}초 · {b.screen}</span></span>
              {fixed ? <span className="mute" style={{ fontSize: 11 }}>고정</span> : (
                <span className="row" style={{ gap: 4, flex: 'none' }}>
                  <button disabled={i <= 1} onClick={() => move(i, -1)}>▲</button>
                  <button disabled={i >= order.length - 2} onClick={() => move(i, 1)}>▼</button>
                  <button disabled={order.length <= MIN} title={order.length <= MIN ? `최소 ${MIN}장면` : '이 장면 빼기'} onClick={() => del(i)} style={{ color: '#c62828' }}>✕ 삭제</button>
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {removed.length > 0 && (
        <div style={{ margin: '10px 0 0', maxWidth: 640 }}>
          <b style={{ fontSize: 13 }}>뺀 장면 — 눌러서 다시 추가</b>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
            {removed.map((k) => { const b = beatOf(k)!; return <button key={k} onClick={() => add(k)} title={`${b.role} · ${b.sec}초 · ${b.screen}`}>＋ {b.label}</button>; })}
          </div>
        </div>
      )}
      <p className="mute" style={{ fontSize: 12, margin: '8px 0 0' }}>지금 {order.length}장면 · 약 {cr.sec}초 · 내레이션 {cr.lo}~{cr.hi}자 기준 (공백 제외) · 최소 {MIN}장면</p>
      <div className="row" style={{ marginTop: 10 }}>
        <button className="pri" onClick={onSave}>저장</button>
        {custom && <button onClick={() => setV({ ...v, [meta.setting]: [] })}>기본 9장면으로 되돌리기 (뺀 장면 모두 복원)</button>}
      </div>
      <p className="mute" style={{ fontSize: 12, marginTop: 8 }}>기본: {BRIEFING_BEATS.map((b) => b.label).join(' → ')}</p>
      {fk === 'briefing' && !!v.news_flow_history?.length && (
        <details style={{ marginTop: 10 }}>
          <summary className="mute">순서 변경 이력 ({v.news_flow_history.length})</summary>
          <ul style={{ fontSize: 12, margin: '6px 0 0' }}>
            {v.news_flow_history.map((h: any, i: number) => (
              <li key={i}>{new Date(h.at).toLocaleString('ko-KR')} · {h.by}{h.from ? ` · ${h.from} 편집에서` : ''} — {h.order.map((r: string) => beatOf(r)?.label || r).join(' → ')} {flowOrder(h.order).join() === h.order.join() && <a href="#" onClick={(e) => { e.preventDefault(); set(h.order); }}>이 순서로</a>}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
