'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { can, pathBlock, type Me } from '@/lib/perms';
import { sbBrowser } from '@/lib/supabase/client';
import { STEP_DEFS } from '@/lib/steps';
import { MeCtx } from './MeContext';

type Item = { href: string; label: string; block: string };
/** 메뉴 묶음 — 권한 없는 항목은 숨기고, 항목이 하나도 없는 묶음도 숨김 */
const GROUPS: { title: string; items: Item[] }[] = [
  { title: '제작', items: [
    { href: '/admin', label: '현황판', block: 'board' },
    { href: '/admin/contents', label: '작업 목록', block: 'board' },
    { href: '/admin/ads', label: '광고 제작', block: 'ads' },
    { href: '/admin/editorial', label: '편성표', block: 'editorial' },
    { href: '/admin/program-changes', label: '공고 변경 확인', block: 'board' },
  ] },
  { title: '콘텐츠 자산', items: [
    { href: '/admin/phrases', label: '문구 보관함', block: 'script_samples' },
    { href: '/admin/script-samples', label: '대사 샘플', block: 'script_samples' },
    { href: '/admin/styles', label: '영상 스타일', block: 'styles' },
    { href: '/admin/references', label: '참고 영상', block: 'references' },
    { href: '/admin/cases', label: '실제 사례', block: 'landing_tpl' },
    { href: '/admin/landing', label: '랜딩 템플릿', block: 'landing_tpl' },
  ] },
  { title: '성과', items: [
    { href: '/admin/performance', label: '성과 한눈에', block: 'channels' },
    { href: '/admin/channels', label: '채널 성과', block: 'channels' },
    { href: '/admin/leads', label: '신청 내역', block: 'leads' },
    { href: '/admin/metrics', label: '작업 효율', block: 'metrics' },
    { href: '/admin/usage', label: 'API 사용량', block: 'metrics' },
  ] },
  { title: '설정', items: [
    { href: '/admin/sop', label: 'SOP · AI 제어', block: 'sop' },
    { href: '/admin/models', label: 'AI 모델', block: 'settings' },
    { href: '/admin/settings', label: '설정 · BGM', block: 'settings' },
    { href: '/admin/keys', label: '연결 · 키', block: 'keys' },
    { href: '/admin/members', label: '직원 · 권한', block: 'members' },
  ] },
];

const isOn = (href: string, path: string) =>
  href === '/admin' ? path === '/admin' : href === '/admin/contents' ? path === '/admin/contents' : path.startsWith(href);

/** 진행 중인 작업 바로가기 (사이드 메뉴 '작업 목록' 아래) */
function ActiveWork({ path }: { path: string }) {
  const [items, setItems] = useState<any[]>([]);
  const [open, setOpen] = useState(true);
  useEffect(() => {
    let alive = true;
    const load = () => fetch('/api/board', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (alive && d?.items) setItems(d.items); }).catch(() => {});
    load();
    const t = setInterval(load, 30000);
    return () => { alive = false; clearInterval(t); };
  }, []);
  const active = items.filter((c) => c.current_step && c.current_step !== 'done' && !c.published_at);
  const order = (c: any) => ({ review: 0, running: 1, failed: 2, rejected: 2, stale: 3 } as Record<string, number>)[c.steps?.[c.current_step]?.state] ?? 4;
  const list = [...active].sort((a, b) => order(a) - order(b)).slice(0, 8);
  if (!list.length) return null;
  return (
    <div className="nav-sub">
      <button className="nav-subhead" onClick={() => setOpen(!open)}>진행 중 {active.length} <span>{open ? '▾' : '▸'}</span></button>
      {open && list.map((c) => {
        const st = c.steps?.[c.current_step]?.state || 'pending';
        const d = STEP_DEFS.find((x) => x.key === c.current_step);
        const href = `/admin/contents/${c.id}`;
        return (
          <Link key={c.id} href={href} className={`nav-work ${path === href ? 'on' : ''}`} title={c.topic || c.slug}>
            <span className={`dot ${st}`} />
            <span className="nw-t">{c.topic || c.slug}</span>
            <small>{d ? `${d.no} ${d.label}` : ''}{st === 'review' ? ' · 결정 대기' : st === 'running' ? ' · 작업 중' : ''}</small>
          </Link>
        );
      })}
      {active.length > list.length && <Link href="/admin/contents" className="nav-more">전체 {active.length}개 보기 →</Link>}
    </div>
  );
}

export default function Shell({ me, children }: { me: Me; children: React.ReactNode }) {
  const path = usePathname() || '/admin';
  const block = pathBlock(path);
  const allowed = !block || can(me, block);
  const [open, setOpen] = useState(false); // 모바일 메뉴
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('keydown', esc); document.body.style.overflow = ''; };
  }, [open]);
  const changePw = async () => {
    const pw = prompt('새 비밀번호 (영문+숫자 8자 이상)');
    if (!pw) return;
    if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return alert('영문과 숫자를 섞어 8자 이상으로 입력하세요');
    const { error } = await sbBrowser().auth.updateUser({ password: pw });
    alert(error ? error.message : '비밀번호를 바꿨습니다');
  };
  const logout = async () => { await sbBrowser().auth.signOut(); location.href = '/login'; };
  const cur = GROUPS.flatMap((g) => g.items).find((n) => isOn(n.href, path))?.label || (path.startsWith('/admin/contents/') ? '작업대' : '');

  return (
    <MeCtx.Provider value={me}>
      <div id="tpf-admin" className={open ? 'nav-open' : ''}>
        {/* 모바일 상단 바 */}
        <header className="mbar">
          <button className="burger" aria-label={open ? '메뉴 닫기' : '메뉴 열기'} aria-expanded={open} onClick={() => setOpen(!open)}>
            <span /><span /><span />
          </button>
          <b>오늘의 정책자금 공장</b>
          <span className="mbar-cur">{cur}</span>
        </header>
        <div className="nav-dim" onClick={() => setOpen(false)} />

        <nav>
          <div className="nav-top">
            <b>오늘의 정책자금 공장</b>
            <button className="nav-x" aria-label="메뉴 닫기" onClick={() => setOpen(false)}>✕</button>
          </div>
          <div className="nav-scroll">
            {GROUPS.map((g) => {
              const items = g.items.filter((n) => can(me, n.block));
              if (!items.length) return null;
              return (
                <div key={g.title} className="nav-group">
                  <div className="nav-gt">{g.title}</div>
                  {items.map((n) => (
                    <div key={n.href}>
                      <Link href={n.href} className={isOn(n.href, path) ? 'on' : ''}>{n.label}</Link>
                      {n.href === '/admin/contents' && <ActiveWork path={path} />}
                    </div>
                  ))}
                </div>
              );
            })}
            {me.role === 'owner' && (
              <div className="nav-group">
                <div className="nav-gt">홈페이지</div>
                <a href="/out/info" target="_blank" rel="noreferrer">정보글 사이트 ↗</a>
                <a href="/out/landings" target="_blank" rel="noreferrer">오늘의 랜딩 ↗</a>
              </div>
            )}
          </div>
          <div className="acct">
            <span title={me.username || me.email}>{me.name || me.username || me.email.split('@')[0]} <small className={`role ${me.role}`}>{me.role === 'owner' ? '대표' : '직원'}</small></span>
            <a href="#" onClick={(e) => { e.preventDefault(); changePw(); }}>비밀번호 변경</a>
            <a href="#" onClick={(e) => { e.preventDefault(); logout(); }}>로그아웃</a>
          </div>
        </nav>
        <main>
          {allowed ? children : (
            <div className="card locked">
              <h1>🔒 이 화면 권한이 없습니다</h1>
              <p className="mute">대표에게 필요한 권한 블록을 요청하세요. 메뉴에는 받은 권한만 보입니다.</p>
            </div>
          )}
        </main>
      </div>
    </MeCtx.Provider>
  );
}
