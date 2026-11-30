'use client';
import { useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';

type S = { id?: number; title: string; body: string; note?: string | null; tags: string[] | string; source_url?: string | null; is_default?: boolean; active?: boolean; used_count?: number; last_used_at?: string | null; updated_at?: string };
const EMPTY: S = { title: '', body: '', note: '', tags: '', source_url: '', is_default: false, active: true };
const chars = (t: string) => t.replace(/\s/g, '').length;

/** 대사 샘플 — 좋은 대사를 저장해 두고 03 대사 단계가 그 말투 · 리듬대로 쓰게 */
export default function ScriptSamples() {
  const [list, setList] = useState<S[] | null>(null);
  const [edit, setEdit] = useState<S | null>(null);
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => api('/api/script-samples?all=1').then((r) => setList(r.samples)).catch((e) => setMsg(e.message));
  useEffect(() => { load(); }, []);

  const save = async (s: S) => {
    setBusy(true); setMsg('');
    try { await api('/api/script-samples', { action: 'save', sample: s }, 'POST'); setEdit(null); setMsg('저장했습니다'); await load(); }
    catch (e: any) { setMsg(e.message); }
    setBusy(false);
  };
  const del = async (s: S) => {
    if (!confirm(`'${s.title}' 샘플을 삭제할까요?`)) return;
    try { await api('/api/script-samples', { action: 'delete', id: s.id }, 'POST'); await load(); } catch (e: any) { setMsg(e.message); }
  };
  const shown = useMemo(() => (list || []).filter((s) => !q || `${s.title} ${s.body} ${(s.tags as string[]).join(' ')} ${s.note || ''}`.includes(q)), [list, q]);
  const defaults = (list || []).filter((s) => s.is_default && s.active).length;

  return (
    <>
      <h1>대사 샘플</h1>
      <p className="mute" style={{ marginTop: -12 }}>
        잘 된 숏폼 대사 · 따라 하고 싶은 말투를 저장해 두면, 03 대사 단계가 그 <b>말투 · 문장 길이 · 리듬 · 첫 문장 훅 · 마무리</b>대로 씁니다(숫자 · 조건은 조사 기준, 문장 복붙 없음).
        <b> 기본 적용</b>을 켠 샘플(최대 3개)은 모든 콘텐츠에 자동으로 쓰이고, 콘텐츠마다 대사 단계에서 다른 샘플을 골라 불러올 수도 있습니다.
      </p>
      <div className="row" style={{ margin: '6px 0 14px' }}>
        <button className="pri" onClick={() => setEdit({ ...EMPTY })}>＋ 새 샘플</button>
        <input placeholder="검색 (제목 · 내용 · 태그)" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 280 }} />
        <span className="mute">기본 적용 {defaults}/3 · 전체 {list?.length ?? 0}개</span>
        <span className="mute">{msg}</span>
      </div>
      {defaults > 3 && <p className="warnline">기본 적용 샘플이 3개를 넘습니다 — 최근에 고친 3개만 쓰입니다.</p>}

      {edit && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>{edit.id ? '샘플 수정' : '새 샘플'}</h2>
          <div className="grid2">
            <div>
              <label className="mute">제목</label>
              <input value={edit.title} placeholder="예: 질문형 훅 · 운전자금 · 반말 친근체" onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
              <label className="mute" style={{ display: 'block', marginTop: 10 }}>대사 전문 <span>(한 줄 = 한 장면/문장 · 공백 제외 {chars(edit.body)}자)</span></label>
              <textarea rows={12} value={edit.body} placeholder={'사장님, 매출은 있는데 통장은 왜 늘 비어 있을까요?\n이번 달 중진공 운전자금 1차 접수가 열립니다.\n…'} onChange={(e) => setEdit({ ...edit, body: e.target.value })} />
            </div>
            <div>
              <label className="mute">따라 할 점 (AI 에게 알려 줄 포인트)</label>
              <textarea rows={6} value={edit.note || ''} placeholder={'첫 문장은 사장님 고민을 질문으로\n숫자는 한 문장에 하나만\n마지막은 "설명란 링크에서 내 조건 확인"으로'} onChange={(e) => setEdit({ ...edit, note: e.target.value })} />
              <label className="mute" style={{ display: 'block', marginTop: 10 }}>태그 (쉼표로 구분)</label>
              <input value={Array.isArray(edit.tags) ? edit.tags.join(', ') : edit.tags} placeholder="질문형 훅, 운전자금, 40초" onChange={(e) => setEdit({ ...edit, tags: e.target.value })} />
              <label className="mute" style={{ display: 'block', marginTop: 10 }}>원본 영상 주소 (선택)</label>
              <input value={edit.source_url || ''} placeholder="https://youtube.com/shorts/…" onChange={(e) => setEdit({ ...edit, source_url: e.target.value })} />
              <div className="row" style={{ marginTop: 12 }}>
                <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={!!edit.is_default} onChange={(e) => setEdit({ ...edit, is_default: e.target.checked })} style={{ width: 'auto' }} /> 기본 적용 (모든 콘텐츠)</label>
                <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={edit.active !== false} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} style={{ width: 'auto' }} /> 사용</label>
              </div>
            </div>
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="pri" disabled={busy} onClick={() => save(edit)}>{busy ? '저장 중…' : '저장'}</button>
            <button onClick={() => setEdit(null)}>취소</button>
          </div>
        </div>
      )}

      {!list ? <p className="mute">불러오는 중…</p> : shown.length === 0 ? <div className="card mute">저장된 샘플이 없습니다. [＋ 새 샘플] 또는 콘텐츠 03 대사 단계의 [이 대사를 샘플로 저장]으로 만들 수 있습니다.</div> : (
        <div className="ss-grid">
          {shown.map((s) => (
            <div key={s.id} className={`card ss-card${s.active === false ? ' off' : ''}`}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <b>{s.title}</b>
                <span>{s.is_default && <span className="pill" style={{ background: '#1739a6', color: '#fff' }}>기본 적용</span>} {s.active === false && <span className="pill">꺼짐</span>}</span>
              </div>
              {(s.tags as string[]).length > 0 && <div className="rv-kw">{(s.tags as string[]).map((t) => <span key={t}>{t}</span>)}</div>}
              <pre className="ss-body">{s.body}</pre>
              {s.note && <p className="mute" style={{ margin: '6px 0', whiteSpace: 'pre-line' }}>👉 {s.note}</p>}
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span className="mute">{chars(s.body)}자 · 사용 {s.used_count || 0}회{s.source_url && <> · <a href={s.source_url} target="_blank" rel="noreferrer">원본</a></>}</span>
                <span className="row" style={{ gap: 6 }}>
                  <button onClick={() => save({ ...s, is_default: !s.is_default })}>{s.is_default ? '기본 해제' : '기본 적용'}</button>
                  <button onClick={() => setEdit({ ...s })}>수정</button>
                  <button className="danger-btn" onClick={() => del(s)}>삭제</button>
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
