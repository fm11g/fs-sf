'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { can } from '@/lib/perms';
import { SLOT_LABEL, kindLabel, type Phrase } from '@/lib/phrase-core';
import { beatOf } from '@/lib/motion-guide';
import { useMe } from '../MeContext';

const KINDS = ['briefing', 'tip', 'issue', 'info', 'review', 'ad'];
const SLOTS: [string, string][] = [['hook', '첫 문장'], ...Object.entries(SLOT_LABEL)];

/** 문구 보관함 — 영상에 실제로 들어간 최종 문구. 다음 기획 · 대사 · 디자인 · 카피 · 광고가 여기서 배움 */
export default function Phrases() {
  const me = useMe();
  const work = can(me, 'script_samples', 'work');
  const [f, setF] = useState({ kind: '', slot: 'hook', only: '', sort: 'best', q: '', page: 0 });
  const [word, setWord] = useState('');
  const [d, setD] = useState<any>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(0);
  const load = () => api(`/api/phrases?${new URLSearchParams(Object.entries(f).filter(([, v]) => v).map(([k, v]) => [k, String(v)]))}`).then((r) => { setD(r); }).catch((e) => setMsg(e.message));
  useEffect(() => { load(); }, [f]);
  useEffect(() => { const t = setTimeout(() => { if (word !== f.q) setF((x) => ({ ...x, q: word, page: 0 })); }, 350); return () => clearTimeout(t); }, [word]);
  const set = (k: string, v: string) => setF((x) => ({ ...x, [k]: v, page: 0 }));
  const mark = async (p: Phrase, patch: any) => { try { await api('/api/phrases', { action: 'set', id: p.id, ...patch }, 'POST'); load(); } catch (e: any) { setMsg(e.message); } };
  const sweep = async () => {
    setBusy(true); let offset: number | null = 0, v = 0, n = 0, err = '';
    try {
      for (let i = 0; offset != null && i < 60; i++) {
        const r: any = await api('/api/phrases', { action: 'sweep', offset }, 'POST');
        if (r.next !== offset) { v += r.videos; n += r.phrases; }
        offset = r.next; err = r.export_error || err; setMsg(`모으는 중… 영상 ${v}편`);
      }
      setMsg(`영상 ${v}편에서 문구 ${n}개를 모았습니다${err ? ` · GitHub 저장 실패(다음 동기화 때 다시 시도): ${err}` : ''}`); load();
    } catch (e: any) { setMsg(e.message); }
    setBusy(false);
  };
  const pages = d ? Math.ceil(d.total / d.size) : 0;
  return (
    <>
      <h1>문구 보관함</h1>
      <p className="mute" style={{ marginTop: -12 }}>
        영상이 완성될 때마다 실제로 들어간 대사 · 자막 · 화면 글 · 제목이 자동으로 쌓이고, 다음 기획 · 대사 · 디자인 · 카피 · 광고를 만들 때 좋은 것부터 참고합니다. 지난 영상의 숫자는 가리고 넘깁니다.
      </p>
      {d?.off && <p className="warnline">설정에서 문구 재사용을 꺼 두었습니다. 모으기만 하고 생성에는 쓰지 않습니다.</p>}
      <div className="row" style={{ margin: '6px 0 14px' }}>
        <select value={f.slot} onChange={(e) => set('slot', e.target.value)}><option value="">모든 문구</option>{SLOTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <select value={f.kind} onChange={(e) => set('kind', e.target.value)}><option value="">모든 종류</option>{KINDS.map((k) => <option key={k} value={k}>{kindLabel(k)}</option>)}</select>
        <select value={f.only} onChange={(e) => set('only', e.target.value)}><option value="">전체</option><option value="pinned">고정한 것</option><option value="edited">사람이 고친 것</option><option value="hidden">제외한 것</option></select>
        <select value={f.sort} onChange={(e) => set('sort', e.target.value)}><option value="best">성과 좋은 순</option><option value="new">최근 순</option></select>
        <input placeholder="문구 · 주제 검색" value={word} onChange={(e) => setWord(e.target.value)} style={{ maxWidth: 220 }} />
        {work && <button disabled={busy} onClick={sweep}>{busy ? '모으는 중…' : '지난 영상 모으기'}</button>}
        {d?.github && <a href={d.github} target="_blank" rel="noreferrer">GitHub 파일</a>}
      </div>
      {msg && <p className="mute">{msg}</p>}
      {!d ? (msg ? null : <p className="mute">불러오는 중…</p>) : !d.items.length ? <div className="card mute">{f.kind || f.only || f.q || f.slot !== 'hook' ? '조건에 맞는 문구가 없습니다.' : '아직 모은 문구가 없습니다. [지난 영상 모으기]를 누르면 이미 만든 영상에서 가져옵니다.'}</div> : (
        <div className="card ph-list">
          {(d.items as Phrase[]).map((p) => (
            <div key={p.id} className={`ph${p.pinned ? ' pin' : ''}`}>
              <div>
                <p className="ph-t">{p.text}</p>
                {p.before_text && <p className="ph-b">고치기 전: {p.before_text}</p>}
                <p className="mute">{kindLabel(p.kind)} · {SLOT_LABEL[p.slot]}{p.beat ? ` · ${beatOf(p.beat)?.label || p.beat}` : ''} · {p.source === 'content' ? <Link href={`/admin/contents/${p.ref_id}`}>{p.topic || p.slug}</Link> : p.topic}{p.score != null ? ` · 점수 ${p.score}` : ''}{p.leads ? ` · DB ${p.leads}건` : ''}{p.used_count ? ` · 참고 ${p.used_count}회` : ''}</p>
              </div>
              <div className="row">
                <button onClick={() => navigator.clipboard.writeText(p.text).then(() => { setCopied(p.id); setTimeout(() => setCopied(0), 1500); }).catch(() => setMsg('복사하지 못했습니다'))}>{copied === p.id ? '복사됨' : '복사'}</button>
                {work && !p.hidden && <button className={p.pinned ? 'pri' : ''} title="다음 생성에서 가장 먼저 참고" onClick={() => mark(p, { pinned: !p.pinned })}>{p.pinned ? '고정 해제' : '고정'}</button>}
                {work && <button title="생성에 쓰지 않음" onClick={() => mark(p, { hidden: !p.hidden })}>{p.hidden ? '다시 사용' : '제외'}</button>}
              </div>
            </div>
          ))}
        </div>
      )}
      {pages > 1 && <div className="row"><button disabled={!f.page} onClick={() => setF({ ...f, page: f.page - 1 })}>이전</button><span className="mute">{f.page + 1} / {pages} · 전체 {d.total}개</span><button disabled={f.page + 1 >= pages} onClick={() => setF({ ...f, page: f.page + 1 })}>다음</button></div>}
    </>
  );
}
