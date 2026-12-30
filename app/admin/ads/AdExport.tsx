'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { copyProblems, CTAS, EMPTY_COPY, LIMITS, width, type AdCopy } from '@/lib/ad-copy';
import { unsafeParts, type AdSpec } from '@/worker/video/ad-core';
import MediaPicker, { uploadMedia } from './MediaPicker';

type P = 'youtube' | 'instagram';
const NAME: Record<P, string> = { youtube: '유튜브 광고', instagram: '인스타 광고' };

/** 완성 광고(원본 · 버전)를 유튜브 · 인스타 광고로. 항상 일시중지 상태로 만들어짐 */
export default function AdExport({ ad, kids, spec, work, onSafe }: { ad: any; kids: any[]; spec: AdSpec; work: boolean; onSafe: () => void }) {
  const list = [ad, ...(ad.parent_id ? [] : kids)].filter((a) => a.status === 'done' && a.video_url);
  const key = list.map((a) => a.id).join(',');
  const [sel, setSel] = useState<string[]>([ad.id]);
  const [copies, setCopies] = useState<Record<string, AdCopy>>({});
  const [exps, setExps] = useState<any[]>([]);
  const [tg, setTg] = useState<any>(null);
  const [dst, setDst] = useState<Record<P, string>>({ youtube: '', instagram: '' });
  const [open, setOpen] = useState(ad.id);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [lib, setLib] = useState(false);
  const cref = useRef(copies); cref.current = copies;
  const load = () => (key ? api(`/api/ads/export?ids=${key}`).then((r) => { setExps(r.exports); setCopies((c) => ({ ...Object.fromEntries(r.ads.map((a: any) => [a.id, { ...EMPTY_COPY, business: spec.logo.t, ...(a.copy || {}) }])), ...c })); }).catch((e) => setMsg(`⚠ ${e.message}`)) : undefined);
  useEffect(() => { load(); }, [key]);
  useEffect(() => { api('/api/ads/export?targets=1').then(setTg).catch((e) => setMsg(`⚠ ${e.message}`)); }, []);
  if (!list.length) return <div className="card"><h2>광고 보내기</h2><p className="mute">완성된 영상이 있어야 보낼 수 있습니다. 먼저 위쪽 [영상 만들기]를 눌러 주세요.</p></div>;
  const chosen = list.filter((a) => sel.includes(a.id));
  const save = (id: string, c: AdCopy) => api('/api/ads/export', { action: 'save_copy', id, copy: c });
  const set = (id: string, p: Partial<AdCopy>) => setCopies((c) => ({ ...c, [id]: { ...(c[id] || EMPTY_COPY), ...p } }));
  /** 주소 · 버튼 · 업체 이름 · 로고는 고른 광고 전체에 같이 적용 */
  const common = (p: Partial<AdCopy>) => setCopies((c) => { const n = { ...c }; for (const a of list) n[a.id] = { ...(n[a.id] || EMPTY_COPY), ...p }; return n; });
  const flush = async () => { for (const a of list) if (cref.current[a.id]) await save(a.id, cref.current[a.id]); };
  const run = async (b: string, f: () => Promise<any>) => { setBusy(b); setMsg(''); try { await f(); } catch (e: any) { setMsg(`⚠ ${e.message}`); } setBusy(''); };
  const write = () => run('copy', async () => { await flush(); const w: string[] = []; for (const [i, a] of chosen.entries()) { setMsg(`광고 문구 쓰는 중 ${i + 1}/${chosen.length}`); const r = await api('/api/ads/export', { action: 'copy', id: a.id }); setCopies((c) => ({ ...c, [a.id]: r.copy })); if (r.checks.length) w.push(`${a.name}: ${r.checks.join(', ')}`); } setMsg(w.length ? `⚠ 확인할 점\n${w.join('\n')}` : '문구를 썼습니다. 읽어 보고 고쳐 주세요.'); });
  const mkLogo = () => run('logo', async () => {
    const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d')!;
    if (spec.logo.url) { // 영상에 넣은 로고를 정사각형 흰 바탕 가운데에
      const r = await fetch(spec.logo.url), im = new Image(); if (!r.ok) throw new Error('영상 로고를 읽지 못했습니다');
      const u = URL.createObjectURL(await r.blob()); im.src = u; await im.decode().catch(() => { throw new Error('영상 로고를 읽지 못했습니다'); });
      const w0 = im.naturalWidth || 512, h0 = im.naturalHeight || 512, k = Math.min(440 / w0, 440 / h0), w = w0 * k, h = h0 * k;
      x.fillStyle = '#fff'; x.fillRect(0, 0, 512, 512); x.drawImage(im, (512 - w) / 2, (512 - h) / 2, w, h); URL.revokeObjectURL(u);
    } else { x.fillStyle = spec.badge.c2; x.fillRect(0, 0, 512, 512); x.scale(512 / 76, 512 / 76); x.fillStyle = '#fff'; for (const [a, b, h] of [[14, 42, 14], [28, 34, 22], [42, 26, 30]]) x.fillRect(a, b, 9, h); x.fillStyle = '#ffee1f'; x.beginPath(); x.arc(59, 18, 7, 0, 7); x.fill(); }
    const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('로고를 만들지 못했습니다'))), 'image/png'));
    common({ logo_url: (await uploadMedia(new File([blob], '광고 로고 정사각형.png', { type: 'image/png' }))).url });
  });
  const pickLogo = (url: string) => run('logo', async () => { const i = new Image(); i.src = url; await i.decode().catch(() => { throw new Error('이미지를 읽지 못했습니다'); }); if (Math.abs(i.naturalWidth / i.naturalHeight - 1) > 0.01 || i.naturalWidth < 128) throw new Error(`정사각형 128px 이상이어야 합니다 (지금 ${i.naturalWidth}×${i.naturalHeight})`); if (!/\.(png|jpe?g|gif)(\?|$)/i.test(url)) throw new Error('PNG 또는 JPG 로고만 됩니다'); common({ logo_url: url }); setLib(false); });
  const T = (p: P) => (p === 'youtube' ? tg?.youtube : tg?.instagram);
  const send = (p: P) => {
    const t = T(p)?.list.find((x: any) => x.id === dst[p]) || null;
    const bad = chosen.flatMap((a) => copyProblems(cref.current[a.id] || EMPTY_COPY, p, !!t).map((m) => `${a.name}: ${m}`));
    if (bad.length) { setMsg(`⚠ ${bad.join('\n')}`); return; }
    const what = t ? `"${t.name}"에 광고 ${chosen.length}개를 일시중지 상태로 만듭니다.` : p === 'youtube' ? `유튜브 채널에 영상 ${chosen.length}개를 일부 공개로 올립니다.` : `Meta 광고 계정에 영상 ${chosen.length}개를 올립니다.`;
    if (!confirm(`${what}\n\n${chosen.map((a) => `· ${a.name}`).join('\n')}\n\n계속할까요?`)) return;
    run(p, async () => {
      await flush(); const fail: string[] = [], warn: string[] = [];
      for (const [i, a] of chosen.entries()) { setMsg(`${NAME[p]}로 보내는 중 ${i + 1}/${chosen.length}: ${a.name}`); try { const r = await api('/api/ads/export', { action: 'send', id: a.id, platform: p, target: t }); if (r.warn) warn.push(r.warn); } catch (e: any) { fail.push(`${a.name}: ${e.message}`); } }
      await load();
      setMsg(fail.length ? `⚠ ${chosen.length - fail.length}개 완료, ${fail.length}개 실패\n${fail.join('\n')}` : `${warn[0] ? `⚠ ${warn[0]}\n` : ''}${chosen.length}개를 보냈습니다.${t ? ' 광고 관리자에서 예산과 타겟을 확인한 뒤 켜 주세요.' : ''}`);
    });
  };
  const c0 = copies[ad.id] || EMPTY_COPY, unsafe = unsafeParts(spec);
  return (
    <>
      <fieldset className="card ad-form" disabled={!work || !!busy}>
        <h2>보낼 광고</h2>
        {list.map((a) => <label key={a.id} className="row"><input type="checkbox" checked={sel.includes(a.id)} onChange={(e) => setSel((s) => (e.target.checked ? [...s, a.id] : s.filter((x) => x !== a.id)))} /> {a.id === ad.id ? `${a.name} (이 광고)` : a.name}</label>)}
        {unsafe.length > 0 && <div className="warnline">릴스 광고에서는 위 14%와 아래 35%가 앱 화면에 가려질 수 있습니다. 지금 걸치는 것: {unsafe.join(', ')}. <button type="button" onClick={onSafe}>안전 배치 적용</button><br />적용한 뒤 영상을 다시 만들어야 반영됩니다.</div>}
      </fieldset>
      <fieldset className="card ad-form" disabled={!work || !!busy}>
        <div className="row" style={{ justifyContent: 'space-between' }}><h2>광고 문구</h2><button type="button" className="pri" disabled={!chosen.length} onClick={write}>{busy === 'copy' ? '쓰는 중…' : `고른 ${chosen.length}개 문구 쓰기`}</button></div>
        <label className="af"><span>연결할 페이지 (신청 받을 주소). 유튜브 · 인스타 구분값이 자동으로 붙습니다</span><input id="ad-link" type="url" value={c0.link} placeholder="https://todaypolicyfund.co.kr/landing-1.html" onChange={(e) => common({ link: e.target.value })} /></label>
        <div className="ad-r">
          <label className="af"><span>버튼 (인스타)</span><select value={c0.cta} onChange={(e) => common({ cta: e.target.value })}>{CTAS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label className="af"><span>업체 이름 (유튜브)</span><input value={c0.business} onChange={(e) => common({ business: e.target.value })} /></label>
        </div>
        <div className="row">{c0.logo_url ? <img src={c0.logo_url} alt="광고 로고" width={44} height={44} style={{ borderRadius: 8 }} /> : <span className="mute">정사각형 로고 (유튜브 필수)</span>}<button type="button" onClick={mkLogo}>{spec.logo.url ? '영상 로고로 만들기' : '기본 아이콘으로 만들기'}</button><button type="button" onClick={() => setLib(!lib)}>보관함에서 고르기</button></div>
        {lib && <MediaPicker kinds={['image']} onPick={(x) => pickLogo(x.url)} />}
        {chosen.map((a) => { const c = copies[a.id] || EMPTY_COPY; return (
          <details key={a.id} open={open === a.id} onToggle={(e) => { if (e.currentTarget.open) setOpen(a.id); }}>
            <summary>{a.name}{c.headline1 ? '' : ' · 문구 없음'}</summary>
            <div style={{ display: 'grid', gap: 10, marginTop: 8 }}>
              {LIMITS.filter(([k]) => k !== 'business').map(([k, l, m, w]) => { const n = width(c[k]); return <label key={k} className="af"><span className={n > m ? 'over' : ''}>{l} ({w}) {Math.ceil(n / 2)}/{Math.floor(m / 2)}자</span><input value={c[k]} onChange={(e) => set(a.id, { [k]: e.target.value })} onBlur={() => save(a.id, cref.current[a.id]).catch((x) => setMsg(`⚠ ${x.message}`))} /></label>; })}
              <label className="af"><span>본문 (인스타)</span><textarea style={{ minHeight: 100 }} value={c.message} onChange={(e) => set(a.id, { message: e.target.value })} onBlur={() => save(a.id, cref.current[a.id]).catch((x) => setMsg(`⚠ ${x.message}`))} /></label>
            </div>
          </details>); })}
      </fieldset>
      {msg && <p className={msg.startsWith('⚠') ? 'over' : 'warnline'} role="status" style={{ whiteSpace: 'pre-line' }}>{msg}</p>}
      {(['youtube', 'instagram'] as P[]).map((p) => { const t = T(p), mine = exps.filter((x) => x.platform === p && list.some((a) => a.id === x.ad_id && a.video_url === x.video_url)); return (
        <fieldset key={p} className="card ad-form" disabled={!work || !!busy}>
          <h2>{NAME[p]}</h2>
          {!tg ? <p className="mute">연결을 확인하는 중…</p> : <>
            {t.error && <p className="over" style={{ margin: 0 }}>{t.error}</p>}
            {t.ready ? <label className="af"><span>{p === 'youtube' ? '넣을 광고 그룹 (디맨드젠 캠페인)' : '넣을 광고 세트'}</span><select id={`dst-${p}`} value={dst[p]} onChange={(e) => setDst({ ...dst, [p]: e.target.value })}><option value="">{p === 'youtube' ? '영상만 등록 (광고는 나중에 직접)' : '영상만 올리기 (광고는 나중에 직접)'}</option>{t.list.map((x: any) => <option key={x.id} value={x.id}>{x.name}{x.on ? ' · 켜짐' : ' · 꺼짐'}{x.ig ? ` · ${x.ig}` : ''}</option>)}</select></label>
              : !t.error && <p className="mute" style={{ margin: 0 }}>{p === 'youtube' && t.upload ? '구글 광고 계정이 연결되지 않아 유튜브에 일부 공개로 올리는 것까지만 됩니다. ' : ''}<Link href="/admin/keys">연결 · 키</Link>에서 {t.missing.join(', ')} 입력</p>}
            {t.ready && !t.list.length && <p className="mute" style={{ margin: 0 }}>{p === 'youtube' ? 'Google Ads 에 디맨드젠 캠페인과 광고 그룹을 먼저 만들어 주세요.' : 'Meta 광고 관리자에서 캠페인과 광고 세트를 먼저 만들어 주세요.'}</p>}
            <div className="row"><button type="button" className="pri" disabled={!chosen.length || (p === 'youtube' ? !t.upload : !t.ready)} onClick={() => send(p)}>{busy === p ? '보내는 중…' : `고른 ${chosen.length}개 ${NAME[p]}로 보내기`}</button><span className="mute">일시중지 상태로 만들어져 바로 돈이 나가지 않습니다</span></div>
          </>}
          {mine.map((x) => <div key={x.id} className="row" style={{ fontSize: 13 }}><span className={`tag ${x.status === 'done' ? 'approved' : x.status === 'running' ? 'running' : 'failed'}`}>{x.status === 'done' ? (x.ids?.ad_id ? '광고 만들어짐' : '영상 올림') : x.status === 'running' ? '보내는 중' : '멈춤'}</span><span>{list.find((a) => a.id === x.ad_id)?.name}</span>{x.target?.name && x.ids?.ad_id && <span className="mute">{x.target.name}</span>}{p === 'youtube' && x.ids?.video_id && <a href={`https://youtu.be/${x.ids.video_id}`} target="_blank" rel="noreferrer">유튜브에서 보기</a>}{x.error && <span className="over">{x.error}</span>}</div>)}
        </fieldset>); })}
    </>
  );
}
