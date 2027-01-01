'use client';
import React from 'react';
import dynamic from 'next/dynamic';
import { beatOf } from '@/lib/motion-guide';
import { lookDef } from '@/lib/looks';
import { fontHrefs } from '@/lib/fonts';
import { NEWS_ROLE_LAYOUT } from '@/lib/motion-guide';
import { BUILTIN_STYLES, DEFAULT_STYLE_KEY, applyStyle } from '@/lib/video-style';
import { buildProps } from '@/worker/video/props';

const BoardFrame = dynamic(() => import('./BoardFrame'), { ssr: false, loading: () => <div style={{ width: 200, height: 356, borderRadius: 8, background: '#0B1424' }} /> });

/**
 * 콘티 보기 — 기획(structure.screen) · 대사(scenes.on_screen)를 실제 영상 틀(언론사 템플릿)처럼 9:16 카드로.
 * 영상 렌더와 같은 배치: 상단 채널 표시 · 날짜 · 진행선 / 가운데 장면 / 하단 '정책자금 브리핑' 자막
 */
type Sc = { id: string; beat?: string; role?: string; screen: any; caption?: string; narration?: string; seconds?: number; point?: string };

const C = { bg: '#0B1424', bg2: '#0F1D33', acc: '#2B6CDF', acc2: '#7FA5EC', alert: '#D6282E', sub: '#AAB6C8', line: 'rgba(255,255,255,.16)', hl: '#FFD54A' };

function Emph({ text, words }: { text: string; words?: string[] }) {
  const ws = (words || []).filter(Boolean);
  if (!ws.length) return <>{text}</>;
  const re = new RegExp(`(${ws.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g');
  return <>{text.split(re).map((p, i) => (ws.includes(p) ? <span key={i} style={{ color: C.hl }}>{p}</span> : <React.Fragment key={i}>{p}</React.Fragment>))}</>;
}
const L = (t?: string) => String(t || '').split('\n');

function Body({ s }: { s: any }) {
  const role = s.role === 'hook' ? 'breaking' : s.role;
  const o = s.screen || {};
  const src = o.source ? <div style={{ fontSize: 7, color: C.sub, marginTop: 8 }}>— 출처 · {o.source}</div> : null;
  const head = (fs: number, color = '#fff') => <div style={{ fontSize: fs, fontWeight: 800, color, lineHeight: 1.22, letterSpacing: '-0.02em', wordBreak: 'keep-all' }}>{L(o.headline).map((l, i) => <div key={i}><Emph text={l} words={o.emphasis} /></div>)}</div>;
  if (role === 'breaking') return (
    <>
      <div style={{ display: 'flex', gap: 5, alignItems: 'center', marginBottom: 7 }}>
        <span style={{ background: C.alert, color: '#fff', fontSize: 8, fontWeight: 800, padding: '2px 5px' }}>{o.tag || '속보'}</span>
        {o.kicker && <span style={{ fontSize: 7, color: C.sub }}>{o.kicker}</span>}
      </div>
      {head(19)}
      <div style={{ width: 28, height: 2, background: C.alert, margin: '8px 0' }} />
      {o.sub && <div style={{ fontSize: 9, color: C.sub }}>{o.sub}</div>}
      {src}
    </>
  );
  if (role === 'article') return (
    <div style={{ background: '#fff', color: '#0E1726', padding: 10, borderTop: `3px solid ${C.acc}`, borderRadius: 2 }}>
      {o.kicker && <div style={{ fontSize: 7, color: C.acc, fontWeight: 700, marginBottom: 4 }}>{o.kicker}</div>}
      {head(14, '#0E1726')}
      {o.sub && <><div style={{ height: 1, background: '#E5E7EB', margin: '6px 0' }} /><div style={{ fontSize: 8, color: '#4B5563', lineHeight: 1.45 }}>{o.sub}</div></>}
      {o.source && <div style={{ fontSize: 6, color: '#6B7280', marginTop: 5 }}>출처 · {o.source}</div>}
    </div>
  );
  if (role === 'document') return (
    <div style={{ background: '#FBFAF6', color: '#1F2937', padding: 10, transform: 'rotate(-1deg)', boxShadow: '0 6px 14px rgba(0,0,0,.4)' }}>
      <div style={{ display: 'flex', gap: 4, alignItems: 'center', marginBottom: 4 }}>
        <span style={{ background: C.alert, color: '#fff', fontSize: 7, fontWeight: 800, padding: '1px 4px' }}>{o.tag || '공고'}</span>
        {o.kicker && <span style={{ fontSize: 7, color: '#6B7280' }}>{o.kicker}</span>}
      </div>
      <div style={{ fontSize: 12, fontWeight: 800, lineHeight: 1.25, whiteSpace: 'pre-line' }}>{o.headline}</div>
      <div style={{ height: 1.5, background: '#111827', margin: '5px 0' }} />
      {(o.items || []).map((it: string, i: number) => {
        const mark = i === 0 || (o.emphasis || []).some((w: string) => w && it.includes(w));
        return <div key={i} style={{ fontSize: 8, lineHeight: 1.6, background: mark ? 'linear-gradient(transparent 55%, rgba(255,214,74,.6) 55%)' : undefined }}>· {it}</div>;
      })}
      {o.source && <div style={{ fontSize: 6, color: '#6B7280', marginTop: 4 }}>출처 · {o.source}</div>}
    </div>
  );
  if (role === 'stat') return (
    <>
      {o.kicker && <div style={{ fontSize: 8, color: C.sub, marginBottom: 3 }}>{o.kicker}</div>}
      <div style={{ fontSize: 11, fontWeight: 800 }}>{o.headline}</div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 3 }}>
        <span style={{ fontSize: 46, fontWeight: 900, letterSpacing: '-0.04em', lineHeight: 1 }}>{o.value || '—'}</span>
        <span style={{ fontSize: 16, fontWeight: 800, color: C.acc2 }}>{o.unit}</span>
      </div>
      <div style={{ height: 2, background: C.acc, margin: '6px 0' }} />
      {o.sub && <div style={{ fontSize: 8, color: C.sub }}>{o.sub}</div>}
      {src}
    </>
  );
  if (role === 'points' || role === 'list') return (
    <>
      {o.kicker && <div style={{ fontSize: 7, color: C.sub, marginBottom: 2 }}>{o.kicker}</div>}
      {head(13)}
      <div style={{ marginTop: 8 }}>
        {(o.items || []).map((it: string, i: number) => (
          <div key={i} style={{ borderTop: `1px solid ${C.line}`, padding: '5px 0', display: 'flex', gap: 6, fontSize: 9, fontWeight: 600 }}>
            <span style={{ color: C.acc2, fontWeight: 800 }}>{String(i + 1).padStart(2, '0')}</span><span><Emph text={it} words={o.emphasis} /></span>
          </div>
        ))}
      </div>
    </>
  );
  if (role === 'quote') return (
    <>
      <div style={{ fontSize: 40, color: C.alert, fontFamily: 'serif', fontWeight: 900, lineHeight: 0.8, height: 26 }}>“</div>
      {head(15)}
      {(o.sub || o.source) && <div style={{ fontSize: 8, color: C.sub, marginTop: 7 }}>— {o.sub || o.source}</div>}
      {o.case_id && <div style={{ fontSize: 7, color: '#86efac', marginTop: 4 }}>등록 사례 #{o.case_id}</div>}
    </>
  );
  if (role === 'compare') {
    const [a, b] = (o.items || []).map((x: string) => { const [l, ...r] = x.split('|'); return r.length ? { l, t: r.join('|') } : { l: '', t: l }; });
    const P = ({ v, hot }: { v?: { l: string; t: string }; hot?: boolean }) => v ? (
      <div style={{ background: hot ? C.acc : 'rgba(255,255,255,.06)', border: hot ? 'none' : `1px solid ${C.line}`, padding: 7 }}>
        {v.l && <div style={{ fontSize: 7, color: hot ? 'rgba(255,255,255,.85)' : C.sub }}>{v.l}</div>}
        <div style={{ fontSize: 10, fontWeight: 700 }}>{v.t}</div>
      </div>
    ) : null;
    return <>{head(13)}<div style={{ display: 'grid', gap: 4, marginTop: 8 }}><P v={a} /><div style={{ textAlign: 'center', fontSize: 7, color: C.sub }}>▼</div><P v={b} hot /></div></>;
  }
  if (role === 'timeline') return (
    <>
      {head(13)}
      <div style={{ marginTop: 8, paddingLeft: 12, borderLeft: `2px solid ${C.line}` }}>
        {(o.items || []).map((x: string, i: number, arr: string[]) => {
          const [d, ...r] = x.split('|'); const last = i === arr.length - 1;
          return (
            <div key={i} style={{ position: 'relative', padding: '3px 0' }}>
              <span style={{ position: 'absolute', left: -16, top: 6, width: 6, height: 6, borderRadius: 9, background: last ? C.alert : C.acc }} />
              <div style={{ fontSize: 9, fontWeight: 800, color: last ? '#f08a8d' : C.acc2 }}>{d}</div>
              <div style={{ fontSize: 9, fontWeight: last ? 700 : 500 }}>{r.join('|') || d}</div>
            </div>
          );
        })}
      </div>
    </>
  );
  if (role === 'apply' || role === 'cta') return (
    <>
      {o.kicker && <div style={{ fontSize: 7, color: C.sub, marginBottom: 2 }}>{o.kicker}</div>}
      {head(16)}
      <div style={{ marginTop: 8, background: '#fff', color: '#0E1726', borderLeft: `3px solid ${C.alert}`, padding: '5px 7px', fontSize: 9, fontWeight: 800 }}>{o.cta || '고정 댓글에서 확인'} ↓</div>
      {o.sub && <div style={{ fontSize: 7, color: C.sub, marginTop: 6 }}>{o.sub}</div>}
    </>
  );
  return head(14);
}

function Card({ s, date }: { s: Sc; date: string }) {
  return (
    <div style={{ width: 200, height: 356, position: 'relative', overflow: 'hidden', background: `linear-gradient(180deg, ${C.bg}, ${C.bg2})`, color: '#fff', fontFamily: 'Pretendard, "Noto Sans KR", sans-serif', borderRadius: 8, flex: 'none' }}>
      <div style={{ position: 'absolute', top: 16, left: 12, right: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ display: 'flex' }}><span style={{ width: 2, background: C.alert }} /><span style={{ background: C.acc, fontSize: 7, fontWeight: 800, padding: '2px 4px' }}>오늘의 정책자금</span></span>
        <span style={{ fontSize: 6, color: C.sub }}>{date}</span>
      </div>
      <div style={{ position: 'absolute', top: 34, left: 12, right: 12, height: 1, background: C.line }} />
      <div style={{ position: 'absolute', top: 52, bottom: 96, left: 13, right: 16, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}><Body s={s} /></div>
      {s.caption && (
        <div style={{ position: 'absolute', left: 12, right: 12, bottom: 58 }}>
          <span style={{ background: C.alert, fontSize: 6, fontWeight: 800, padding: '1px 4px' }}>정책자금 브리핑</span>
          <div style={{ background: 'rgba(11,18,32,.88)', borderLeft: `2px solid ${C.alert}`, padding: '4px 6px', fontSize: 9, fontWeight: 700 }}>{s.caption}</div>
        </div>
      )}
    </div>
  );
}

const kstDate = () => { const k = new Date(Date.now() + 9 * 36e5); return `${k.getUTCFullYear()}.${String(k.getUTCMonth() + 1).padStart(2, '0')}.${String(k.getUTCDate()).padStart(2, '0')} (${'일월화수목금토'[k.getUTCDay()]})`; };

export function fromPlan(p: any): Sc[] {
  return (p?.structure || []).map((x: any) => ({ id: x.id, beat: x.beat, role: x.role, screen: x.screen || { headline: x.point }, caption: x.caption, seconds: x.seconds, point: x.point }));
}
export function fromScript(sc: any, plan?: any): Sc[] {
  const sec = new Map((plan?.structure || []).map((x: any) => [x.id, x.seconds]));
  return (sc?.scenes || []).map((x: any) => ({ id: x.id, beat: x.beat, role: x.role, screen: x.on_screen || {}, caption: x.captions?.[0], narration: x.narration, seconds: sec.get(x.id) as number | undefined }));
}

export default function Storyboard({ scenes, title, hook }: { scenes: Sc[]; title?: string; hook?: string }) {
  if (!scenes.length) return null;
  const date = kstDate();
  // v65 화면 구성(look)이 정해진 콘티는 실제 렌더와 같은 그림으로
  const real = scenes.some((x) => x.screen?.look) ? (() => {
    try {
      const navy = BUILTIN_STYLES.find((x) => x.key === DEFAULT_STYLE_KEY)!;
      const d: any = applyStyle({ scenes: [] }, navy.style); d.caption = { ...d.caption, box: 'lower', label: '정책자금 브리핑' };
      return buildProps({ design: d, script: { scenes: scenes.map((x) => ({ id: x.id, role: x.role === 'hook' ? 'breaking' : x.role, on_screen: x.screen, captions: [x.caption || ''], narration: x.narration || x.point || '' })) } }, { brand: '오늘의 정책자금', dateLabel: date });
    } catch { return null; }
  })() : null;
  const total = scenes.reduce((n, x) => n + Number(x.seconds || 0), 0);
  return (
    <div style={{ marginBottom: 14 }}>
      {real && fontHrefs().map((hf) => <link key={hf} rel="stylesheet" href={hf} />)}
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
        <b>🎬 콘티 {title ? `— ${title}` : ''}</b>
        <span className="mute" style={{ fontSize: 12, marginLeft: 8 }}>{scenes.length}장면{total ? ` · ${total}초` : ''}</span>
      </div>
      {hook && <p style={{ margin: '0 0 8px' }}><span className="pill">훅</span> {hook}</p>}
      <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 6 }}>
        {scenes.map((s, i) => (
          <div key={s.id} style={{ width: 200, flex: 'none' }}>
            <div style={{ fontSize: 12, marginBottom: 4 }}><b>{i + 1}</b> {beatOf(s.beat)?.label || s.role}{s.seconds ? <span className="mute"> · {s.seconds}초</span> : null}</div>
            {real ? <BoardFrame props={real} index={i} /> : <Card s={s} date={date} />}
            {real && s.screen?.look && <div className="mute" style={{ fontSize: 11.5, marginTop: 4 }}>화면: {lookDef(NEWS_ROLE_LAYOUT[s.role || ''] || s.role, s.screen.look)?.label}</div>}
            {(s.narration || s.point) && <div style={{ fontSize: 12, marginTop: 5, lineHeight: 1.45 }}>{s.narration ? `🎙 ${s.narration}` : s.point}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}
