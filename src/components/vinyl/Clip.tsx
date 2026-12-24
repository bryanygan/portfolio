import { useEffect, useRef, useState } from 'react';
import { LuPlay } from 'react-icons/lu';

interface Props { src: string; poster: string; label: string; playing?: boolean; sound?: boolean; rate?: number; onError?: () => void }

// A looping video that stays in the page. iPhones open a video full screen
// unless it is marked inline before it loads, and some in-app browsers do it
// anyway. Those get backed out of, leaving the still with a play button.
export function Clip({ src, poster, label, playing = true, sound = false, rate = 1, onError }: Props) {
  const ref = useRef<HTMLVideoElement>(null);
  const [held, setHeld] = useState(false), asked = useRef(false), forced = useRef(false);
  useEffect(() => {
    const video = ref.current! as HTMLVideoElement & { webkitExitFullscreen?: () => void };
    for (const name of ['muted', 'playsinline', 'webkit-playsinline', 'disablepictureinpicture', 'disableremoteplayback']) video.setAttribute(name, '');
    video.muted = true;
    video.src = src;
    const refuse = () => {
      if (asked.current) return;
      forced.current = true;
      video.pause();
      video.webkitExitFullscreen?.();
      setHeld(true);
    };
    video.addEventListener('webkitbeginfullscreen', refuse);
    return () => { video.removeEventListener('webkitbeginfullscreen', refuse); video.pause(); video.removeAttribute('src'); video.load(); };
  }, [src]);
  // It speeds up and slows down with the platter, voices and all, and stops with it.
  const on = playing && rate > 0, speed = useRef(rate);
  useEffect(() => {
    const video = ref.current!;
    video.preservesPitch = false;
    let last = performance.now();
    const step = () => {
      const now = performance.now(), left = rate - speed.current;
      speed.current = Math.abs(left) < .004 ? rate : speed.current + left * (1 - Math.exp((last - now) / (rate ? 300 : 420)));
      last = now;
      if (speed.current < .1 && !rate) { speed.current = 0; video.pause(); }
      try { video.playbackRate = Math.max(.1, speed.current); } catch { /* Not every browser goes this slow. */ }
      if (speed.current === rate) window.clearInterval(timer);
    };
    const timer = window.setInterval(step, 40);
    step();
    return () => window.clearInterval(timer);
  }, [rate, src]);
  useEffect(() => {
    const video = ref.current!;
    video.muted = !sound;
    if (!playing) return video.pause();
    if (!on) return;
    if (forced.current) return;
    // Some browsers want a fresh tap before unmuted playback, or any at all.
    const start = async () => {
      try { await video.play(); } catch (e) {
        if ((e as Error).name !== 'NotAllowedError') return;
        video.muted = true;
        await video.play().catch(e => { if ((e as Error).name === 'NotAllowedError') setHeld(true); });
      }
    };
    void start();
  }, [playing, on, sound, src]);
  return (
    <div className="clip">
      <video ref={ref} poster={poster} loop playsInline preload="metadata" aria-label={label} onPlaying={() => { if (!forced.current) setHeld(false); }} onError={onError} />
      {held && on && <button aria-label={'Play ' + label} onClick={() => { asked.current = true; forced.current = false; void ref.current!.play().catch(() => {}); }}><LuPlay /></button>}
    </div>
  );
}
