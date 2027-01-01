'use client';
import type { ShortProps } from '@/worker/video/Short';
import { FrameThumb, frameOf } from './Frames';

/** 콘티 한 장 — 렌더와 같은 컴포지션 */
export default function BoardFrame({ props, index }: { props: ShortProps; index: number }) {
  return <FrameThumb props={props} frame={frameOf(props, index)} width={200} />;
}
