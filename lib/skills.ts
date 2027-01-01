import fs from 'node:fs';
import path from 'node:path';

const memo = new Map<string, string>();
/** 저장소 skills/<이름>/SKILL.md 본문 — Claude Code 스킬과 공장 서버가 같은 문서를 읽음 (v65) */
export function skillText(name: string): string {
  if (!memo.has(name)) {
    let t = '';
    try { t = fs.readFileSync(path.join(process.cwd(), 'skills', name, 'SKILL.md'), 'utf8').replace(/^---\n[\s\S]*?\n---\n/, '').replace('{{COMMON}}', '').trim(); } catch { /* 파일 없음 */ }
    memo.set(name, t);
  }
  return memo.get(name)!;
}
