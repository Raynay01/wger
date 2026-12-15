'use client';

import { useEffect, useRef, useState } from 'react';

type Thumb = { kind: 'video' | 'image'; src: string; frames?: string[] };

/**
 * Small moving picture of an exercise in lists and search results: its video plays
 * muted in a loop, or its photos (start and end of the movement) take turns, while on screen
 */
export function ExerciseThumb({ thumb, size = 'h-14 w-14' }: { thumb?: Thumb | null; size?: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [visible, setVisible] = useState(false);
  const [frame, setFrame] = useState(0);
  const frames = thumb?.kind === 'image' ? (thumb.frames?.length ? thumb.frames : [thumb.src]) : [];

  useEffect(() => {
    const element = box.current;
    if (!element || !thumb) {
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: '100px' });
    observer.observe(element);
    return () => observer.disconnect();
  }, [thumb]);

  useEffect(() => {
    const element = video.current;
    if (!element) {
      return;
    }
    if (visible) {
      element.play().catch(() => {});
    } else {
      element.pause();
    }
  }, [visible]);

  useEffect(() => {
    if (!visible || frames.length < 2) {
      return;
    }
    const timer = setInterval(() => setFrame(current => (current + 1) % frames.length), 900);
    return () => clearInterval(timer);
  }, [visible, frames.length]);

  const classes = `${size} relative shrink-0 overflow-hidden rounded-lg bg-navy-100`;
  if (!thumb) {
    return (
      <span aria-hidden="true" className={`${classes} flex items-center justify-center text-lg text-navy-700/50`}>
        🏋
      </span>
    );
  }
  return (
    <span ref={box} aria-hidden="true" className={classes}>
      {thumb.kind === 'video' ? (
        visible && <video ref={video} src={thumb.src} muted loop playsInline autoPlay preload="metadata" className="h-full w-full object-cover" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={frames[frame] ?? thumb.src} alt="" loading="lazy" className="h-full w-full object-cover" />
      )}
    </span>
  );
}
