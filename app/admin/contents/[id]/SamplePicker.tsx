'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

/**
 * 03 대사 단계: 참고 대사 샘플 고르기 · 불러오기 · 이 대사를 샘플로 저장
 *  고른 샘플이 없으면 '기본 적용' 샘플이 쓰입니다.
 */
export default function SamplePicker({ c, mayWork, onRerun, onChanged }: { c: any; mayWork: boolean; onRerun: (feedback: string) => void; onChanged: () => void }) {
  const [list, setList] = useState<any[] | null>(null);
  const [sel, setSel] = useState<number[]>(c.script_samples || []);
  const [open, setOpen] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { api('/api/script-samples').then((r) => setList(r.samples)).catch((e) => setMsg(e.message)); }, []);
  useEffect(() => { setSel(c.script_samples || []); }, [c.script_samples]);

  if (!list) return <div className="card mute">참고 대사 샘플 불러오는 중… {msg}</div>;
  const defaults = list.filter((s) => s.is_default).slice(0, 3);
  const using = sel.length ? list.filter((s) => sel.includes(s.id)) : defaults;
  const dirty = JSON.stringify([...sel].sort()) !== JSON.stringify([...(c.script_samples || [])].sort());
  const toggle = (id: number) => setSel((x) => (x.includes(id) ? x.filter((y) => y !== id) : x.length >= 3 ? [...x.slice(1), id] : [...x, id]));

  const persist = async () => { await api(`/api/contents/${c.id}`, { script_samples: sel.length ? sel : null }, 'PATCH'); onChanged(); };
  const saveSel = async () => { setBusy(true); try { await persist(); setMsg('이 콘텐츠의 참고 샘플을 저장했습니다'); } catch (e: any) { setMsg(e.message); } setBusy(false); };
  const rerun = async () => {
    setBusy(true);
    try {
      if (dirty) await persist();
      onRerun(`참고 대사 샘플(${using.map((s) => `'${s.title}'`).join(', ')})의 말투 · 문장 길이 · 리듬 · 첫 문장 훅 · 마무리를 그대로 따라 대사를 다시 쓰세요. 사실 · 숫자는 조사 기준, 샘플 문장 복붙 금지.`);
    } catch (e: any) { setMsg(e.message); }
    setBusy(false);
  };
  const saveAsSample = async () => {
    const body = (c.script?.scenes || []).map((x: any) => x.narration).filter(Boolean).join('\n');
    const title = prompt('샘플 제목', `${c.plan?.working_title || c.research?.topic || c.topic || '대사'}`.slice(0, 60));
    if (!title) return;
    const note = prompt('따라 할 점 (선택)', '') || '';
    try { await api('/api/script-samples', { action: 'save', sample: { title, body, note, tags: [c.research?.topic_category].filter(Boolean) } }, 'POST'); setMsg('이 대사를 샘플로 저장했습니다 — [대사 샘플]에서 기본 적용을 켤 수 있어요'); const r = await api('/api/script-samples'); setList(r.samples); }
    catch (e: any) { setMsg(e.message); }
  };

  return (
    <div className="card sp-box">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h2 style={{ margin: 0 }}>참고 대사 샘플</h2>
        <Link href="/admin/script-samples" className="mute">샘플 관리 →</Link>
      </div>
      <p className="mute" style={{ margin: 0 }}>
        지금 쓰는 샘플: {using.length ? using.map((s) => <b key={s.id}>{s.title} </b>) : '없음'}
        {!sel.length && defaults.length > 0 && ' (기본 적용)'} — 최대 3개, 대사를 만들 때 이 샘플의 말투 · 리듬대로 씁니다.
      </p>
      {list.length === 0 ? <p className="mute">저장된 샘플이 없습니다. <Link href="/admin/script-samples">대사 샘플</Link>에서 추가하거나, 아래 [이 대사를 샘플로 저장]을 쓰세요.</p> : (
        <div className="sp-list">
          {list.map((s) => {
            const on = sel.length ? sel.includes(s.id) : false;
            return (
              <div key={s.id}>
                <label className={`sp-item${on ? ' on' : ''}`}>
                  <input type="checkbox" checked={on} disabled={!mayWork || busy} onChange={() => toggle(s.id)} />
                  <span style={{ minWidth: 0 }}>
                    <b style={{ fontSize: 13.5 }}>{s.title}</b> {s.is_default && <span className="pill">기본</span>}
                    <small>{s.body.split('\n')[0]}</small>
                    <a className="mute" style={{ fontSize: 12 }} onClick={(e) => { e.preventDefault(); setOpen(open === s.id ? null : s.id); }}>{open === s.id ? '접기' : '전체 보기'}</a>
                  </span>
                </label>
                {open === s.id && <pre className="ss-body">{s.body}{s.note ? `\n\n👉 ${s.note}` : ''}</pre>}
              </div>
            );
          })}
        </div>
      )}
      {mayWork && (
        <div className="row">
          {dirty && <button disabled={busy} onClick={saveSel}>고른 샘플 저장</button>}
          <button className="pri" disabled={busy || !using.length} onClick={rerun}>{busy ? '…' : '이 샘플로 대사 다시 쓰기'}</button>
          {c.script?.scenes?.length > 0 && <button disabled={busy} onClick={saveAsSample}>이 대사를 샘플로 저장</button>}
          <span className="mute">{msg}</span>
        </div>
      )}
    </div>
  );
}
