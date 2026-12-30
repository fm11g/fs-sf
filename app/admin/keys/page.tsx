'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

type K = { key: string; label: string; group: string; secret?: boolean; auto?: boolean; multiline?: boolean; help?: string; placeholder?: string; source: 'admin' | 'env' | 'none'; preview: string; updated_at: string | null };

const SRC = { admin: '관리자 입력', env: 'Vercel 환경변수', none: '비어 있음' };

export default function Keys() {
  const [d, setD] = useState<any>(null);
  // 값: 문자열 = 새 값, null = 지우기 (빈칸은 '변경 없음')
  const [vals, setVals] = useState<Record<string, string | null>>({});
  const [show, setShow] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const [q, setQ] = useState<URLSearchParams | null>(null);
  const load = () => api('/api/keys').then(setD).catch((e) => setNote(e.message));
  useEffect(() => { load(); setQ(new URLSearchParams(location.search)); }, []);

  const changes = () => Object.fromEntries(Object.entries(vals).filter(([, v]) => v === null || (typeof v === 'string' && v.trim() !== '')).map(([k, v]) => [k, v === null ? '' : v]));
  const dirty = Object.keys(changes());
  // 저장 안 한 값이 있으면 페이지를 떠날 때 경고
  useEffect(() => {
    if (!dirty.length) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty.length]);
  /** 저장 — 저장된 비밀값의 끝 4자리를 바로 보여 줌 (GitHub 에서 만든 값과 같은지 확인용) */
  const saveNow = async (quiet = false) => {
    const values = changes();
    if (!Object.keys(values).length) return true;
    const r = await api('/api/keys', { action: 'save', values });
    const tails = (r.tails || []).map((t: any) => `${t.key} …${t.tail}`).join(', ');
    setNote(`저장됨: ${r.saved.join(', ') || '-'}${tails ? ` (${tails})` : ''}${r.removed.length ? ` · 지움: ${r.removed.join(', ')}` : ''} — 바로 적용됩니다`);
    setVals({}); await load();
    return !quiet || true;
  };
  const save = async () => {
    setBusy('save');
    try { await saveNow(); } catch (e: any) { alert(e.message); }
    setBusy('');
  };
  const act = async (action: string, extra: any = {}) => {
    setBusy(action);
    try {
      // GitHub 버튼: 입력만 하고 저장 안 한 저장소·토큰이 있으면 먼저 저장 (예전 토큰으로 시험하지 않게)
      if ((action === 'test_github' || action === 'sync_github') && dirty.length) await saveNow(true);
      const r = await api('/api/keys', { action, ...extra });
      if (action === 'sync_github') setNote(`GitHub Secrets 등록 완료: ${r.done.join(', ')} — 이제 워커가 나머지 키를 여기서 읽습니다`);
      if (action === 'test_github') setNote(r.error ? `연결 실패: ${r.error}`
        : r.ok ? `✓ ${r.repo} 연결 OK · 토큰 ${r.token} · ${r.private ? '비공개' : '공개'} · 워크플로 ${r.workflows?.join(', ') || '없음'} · Secrets ${r.secrets?.join(', ') || '-'}`
        : `⚠ ${r.repo} 접속은 되지만 렌더 전에 고칠 것: ${(r.problems || []).join(' / ')}`);
      if (action === 'regen') { if (r.value) prompt('새 MCP 토큰 (지금만 보입니다)', r.value); else setNote('새 워커 비밀값 발급 — 워커는 다음 실행부터 자동으로 새 값을 씁니다'); load(); }
      if (action === 'reveal_mcp') prompt('MCP 토큰', r.value || '(없음)');
    } catch (e: any) { alert(e.message); }
    setBusy('');
  };

  if (!d) return <p>{note || '불러오는 중…'}</p>;
  const keys: K[] = d.keys;
  const welcome = q?.get('welcome');
  const yt = q?.get('yt');
  const aiReady = d.providers && (d.providers.claude.ready || d.providers.openai.ready || d.providers.oss.ready);

  return (
    <>
      <h1>연결 · 키</h1>
      {welcome && (
        <div className="card welcome">
          <b>대표 계정이 만들어졌습니다 🎉</b>
          <ol style={{ margin: '6px 0 0', lineHeight: 1.7 }}>
            <li><b>AI</b> 키를 하나 이상 입력 (Claude·OpenAI·오픈소스 중)</li>
            <li><b>워커(GitHub)</b> 저장소·토큰 입력 → 저장 → <b>[워커에 적용]</b> (GitHub Secrets 를 자동 등록)</li>
            <li>목소리·유튜브·인스타·이메일은 쓸 때 입력 — 저장하면 재배포 없이 바로 적용됩니다</li>
            <li>직원은 [직원 · 권한]에서 추가</li>
          </ol>
        </div>
      )}
      {yt === 'ok' && <div className="card ok">유튜브 계정 연결 완료 — 리프레시 토큰이 저장되었습니다.</div>}
      {yt === 'adsok' && <div className="card ok">구글 광고 계정 연결 완료 — [광고 제작 &gt; 광고 보내기]에서 광고 그룹이 보이는지 확인하세요.</div>}
      {yt === 'norefresh' && <div className="card bad">리프레시 토큰이 오지 않았습니다. Google 계정 → 보안 → 타사 앱 연결에서 이 앱을 해제한 뒤 다시 연결하세요.</div>}
      {yt === 'noclient' && (() => {
        const q = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
        const host = q.get('host'), miss = q.get('missing'), db = q.get('db');
        const here = typeof window !== 'undefined' ? window.location.host : '';
        const myDb = (d?.supabase_ref || '');
        return (
          <div className="card bad">
            <b>유튜브 연결 실패 — 서버가 {miss ? miss.split(',').map((k) => k === 'YT_CLIENT_ID' ? '클라이언트 ID' : '보안 비밀').join('·') : '클라이언트 ID·보안 비밀'}을(를) 못 읽음</b>
            {host && <div style={{ fontSize: 13, marginTop: 6 }}>연결을 시도한 사이트: <code>{host}</code>{db ? <> · DB <code>{db}</code></> : null}{myDb ? <> / 지금 이 화면의 DB <code>{myDb}</code></> : null}</div>}
            <ul style={{ fontSize: 13, margin: '6px 0 0', paddingLeft: 18 }}>
              {host && host !== here && <li>지금 보고 있는 주소(<code>{here}</code>)와 연결을 시도한 주소가 다릅니다 → <a href={`https://${host}/admin/keys`}><b>{host}</b> 의 [연결·키]</a>를 열어 클라이언트 ID·보안 비밀이 저장돼 있는지 보고, 없으면 거기에 저장하세요.</li>}
              {db && myDb && db !== myDb && <li><b>두 주소가 서로 다른 Supabase 를 씁니다.</b> Vercel → Settings → Environment Variables 에서 Production·Preview 의 NEXT_PUBLIC_SUPABASE_URL 이 같은지 확인하세요.</li>}
              <li>값이 저장돼 있는데도 이 문구가 보이면 주소창 끝의 <code>?yt=noclient…</code>를 지우고 새로고침한 뒤 [유튜브 계정 연결]을 다시 누르세요 (예전 실패 문구가 남아 있는 것일 수 있음).</li>
            </ul>
          </div>
        );
      })()}
      {yt === 'fail' && <div className="card bad">유튜브 연결 실패: {q?.get('msg')}</div>}
      {note && <div className="card">{note}</div>}

      <div className="card">
        <h2>상태</h2>
        <div className="row">
          <span className={`tag ${d.supabase.service ? 'approved' : 'rejected'}`}>Supabase {d.supabase.service ? '연결됨' : '키 없음'}</span>
          <span className={`tag ${aiReady ? 'approved' : 'rejected'}`}>AI {aiReady ? ['claude', 'openai', 'oss'].filter((p) => d.providers[p].ready).join(' → ') : '키 없음'}</span>
          <span className="mute">사이트 주소 {d.site}</span>
        </div>
        <p className="mute" style={{ marginBottom: 0 }}>
          Vercel 환경변수에는 <b>Supabase 3개만</b> 있으면 됩니다(NEXT_PUBLIC_SUPABASE_URL · NEXT_PUBLIC_SUPABASE_ANON_KEY · SUPABASE_SERVICE_ROLE_KEY).
          나머지는 전부 여기서 입력합니다. 같은 키가 Vercel 에도 있으면 <b>여기 입력한 값이 우선</b>입니다. 비밀값은 Supabase 에만 저장되고 브라우저로는 끝 4자리만 보입니다.
        </p>
      </div>

      {d.groups.map((g: any) => (
        <div className="card" key={g.group}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h2 style={{ margin: 0 }}>{g.group} <span className="mute" style={{ fontWeight: 400, fontSize: 13 }}>{g.desc}</span></h2>
            <div className="row">
              {g.group === '워커(GitHub)' && <>
                <button disabled={!!busy} onClick={() => act('test_github')}>{busy === 'test_github' ? '확인 중…' : dirty.length ? '저장하고 연결 확인' : '연결 확인'}</button>
                <button className="acc" disabled={!!busy} onClick={() => act('sync_github')}>{busy === 'sync_github' ? '등록 중…' : dirty.length ? '저장하고 워커에 적용' : '워커에 적용 (GitHub Secrets 자동 등록)'}</button>
              </>}
              {g.group === '유튜브' && <a href="/api/oauth/youtube"><button>유튜브 계정 연결</button></a>}
              {g.group === '유튜브 광고(Google Ads)' && <a href="/api/oauth/youtube?for=ads"><button>구글 광고 계정 연결</button></a>}
              {g.group === '이메일 알림' && <a href="/admin/settings"><button>알림 받을 주소·테스트 메일 →</button></a>}
              {g.group === '자동 생성' && <>
                <button disabled={!!busy} onClick={() => act('reveal_mcp')}>MCP 토큰 보기</button>
                <button disabled={!!busy} onClick={() => confirm('MCP 토큰을 새로 발급하면 기존 Claude Code·Codex 연결이 끊깁니다') && act('regen', { key: 'MCP_TOKEN' })}>MCP 토큰 재발급</button>
                <button disabled={!!busy} onClick={() => confirm('워커 비밀값을 새로 발급할까요? (워커는 자동으로 새 값을 씀)') && act('regen', { key: 'WORKER_SECRET' })}>워커 비밀값 재발급</button>
              </>}
            </div>
          </div>
          {g.group === '유튜브' && d.yt_redirect && (
            <div style={{ background: '#f4f7ff', border: '1px solid #c9d7f5', borderRadius: 8, padding: '10px 12px', margin: '10px 0 4px', fontSize: 13 }}>
              구글 OAuth 클라이언트 → <b>승인된 리디렉션 URI</b>에 이 주소를 그대로 등록하세요 (JavaScript 원본은 비워 둠):
              <div className="row" style={{ gap: 6, marginTop: 4 }}>
                <code style={{ background: '#fff', border: '1px solid #dde3ee', borderRadius: 6, padding: '4px 8px', fontSize: 12, userSelect: 'all' }}>{d.yt_redirect}</code>
                <button onClick={() => { navigator.clipboard.writeText(d.yt_redirect); setNote('리디렉션 URI 복사됨'); }}>복사</button>
              </div>
              <span className="mute">[유튜브 계정 연결]은 이 주소의 사이트에서 진행됩니다 (다른 주소로 접속해 있으면 자동으로 옮김 — 처음이면 그 주소에서 로그인 필요)</span>
            </div>
          )}
          {keys.filter((k) => k.group === g.group).map((k) => {
            const editingVal = vals[k.key];
            const Input: any = k.multiline ? 'textarea' : 'input';
            return (
              <div className="keyrow" key={k.key}>
                <div>
                  <b style={{ fontSize: 14 }}>{k.label}</b><br />
                  <code className="mute" style={{ fontSize: 11 }}>{k.key}</code>
                </div>
                <div>
                  <Input
                    type={k.secret && !show[k.key] && !k.multiline ? 'password' : 'text'}
                    placeholder={k.preview ? `${k.preview}  (바꾸려면 새 값 입력)` : k.placeholder || ''}
                    value={typeof editingVal === 'string' ? editingVal : ''}
                    rows={k.multiline ? 3 : undefined}
                    onChange={(e: any) => setVals({ ...vals, [k.key]: e.target.value })}
                    style={typeof editingVal === 'string' && editingVal.trim() ? { borderColor: '#e0a106', background: '#fffbeb' } : undefined}
                    autoComplete="off"
                  />
                  {typeof editingVal === 'string' && editingVal.trim() && <div style={{ fontSize: 12, marginTop: 2, color: '#b45309', fontWeight: 600 }}>● 아직 저장 안 됨{k.secret ? ` — 저장하면 끝 4자리가 …${editingVal.trim().slice(-4)} 로 바뀝니다` : ''}</div>}
                  {editingVal === null && <div style={{ fontSize: 12, marginTop: 2, color: '#c62828', fontWeight: 600 }}>● 저장하면 이 값이 지워집니다 <a href="#" onClick={(e) => { e.preventDefault(); const n = { ...vals }; delete n[k.key]; setVals(n); }}>취소</a></div>}
                  {k.help && <div className="mute" style={{ fontSize: 12, marginTop: 2 }}>{k.help}</div>}
                </div>
                <div style={{ display: 'grid', gap: 4, justifyItems: 'start' }}>
                  <span className={`src ${k.source}`}>{SRC[k.source]}</span>
                  <div className="row" style={{ gap: 4 }}>
                    {k.secret && !k.multiline && <a href="#" className="mute" style={{ fontSize: 12 }} onClick={(e) => { e.preventDefault(); setShow({ ...show, [k.key]: !show[k.key] }); }}>{show[k.key] ? '가리기' : '보이기'}</a>}
                    {k.source === 'admin' && !k.auto && <a href="#" className="mute" style={{ fontSize: 12 }} onClick={(e) => { e.preventDefault(); if (confirm(`${k.label} 값을 지울까요?`)) setVals({ ...vals, [k.key]: null }); }}>지우기</a>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ))}

      <div style={{ position: 'sticky', bottom: 12, display: 'flex', justifyContent: 'flex-end' }}>
        <button className="pri" disabled={!dirty.length || busy === 'save'} onClick={save} style={{ boxShadow: '0 6px 20px rgba(0,0,0,.15)' }}>
          {busy === 'save' ? '저장 중…' : `저장 (${dirty.length}개 변경)`}
        </button>
      </div>
    </>
  );
}
