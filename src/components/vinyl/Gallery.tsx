import { useEffect, useRef, useState } from 'react';
import { art } from './art';
import { Clip } from './Clip';
import { LuChevronLeft, LuChevronRight, LuPause, LuPlay, LuX } from 'react-icons/lu';

const prints = [
  ['1255', 'Under the lights', true],
  ['6800', 'Above the clouds', true],
  ['1505', 'Gov Ball NYC', true],
  ['4773', 'At the aquarium', false],
  ['1910', 'In the spotlight', true],
  ['4802', 'Twice encore', true],
  ['2085', 'Front row glow', true],
  ['2389', 'By the water', false],
  ['7887', 'Through the haze', true],
  ['543c', 'Graduation day', false],
  ['8252', 'At sunset', true],
  ['dji', 'On the ridge', true],
] as const;

export function Gallery({ strip }: { strip?: boolean }) {
  const viewer = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState<number | null>(null);
  const [motion, setMotion] = useState(false);
  const [failed, setFailed] = useState(false);
  const [id, title, live] = prints[index ?? 0];

  function show(next: number) {
    setIndex((next + prints.length) % prints.length);
    setMotion(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    setFailed(false);
  }
  useEffect(() => {
    if (index !== null && !viewer.current?.open) viewer.current?.showModal();
  }, [index]);

  return (
    <>
      {strip ? <div className="roll">{prints.map(([id, title], i) => <button key={id} onClick={() => show(i)} aria-label={'Open photo, ' + title}><img src={art('/vinyl/photos/' + id + '.webp')} alt="" loading="lazy" width="96" height="96" /></button>)}</div>
        : <button className="snapshots" onClick={() => show(0)} aria-label="Open photo album">
          <img src={art('/vinyl/photos/1255.webp')} alt="" loading="lazy" />
          <span>Camera roll ↗</span>
        </button>}
      <dialog ref={viewer} className="photo-viewer" aria-label="Camera roll"
        onClose={() => setIndex(null)}
        onKeyDown={event => {
          event.stopPropagation();
          if (event.key === 'ArrowLeft') show((index ?? 0) - 1);
          if (event.key === 'ArrowRight') show((index ?? 0) + 1);
        }}>
        {index !== null && (
          <>
            <div className="print-line">
              <span>Camera roll &nbsp; / &nbsp; {String(index + 1).padStart(2, '0')} of {prints.length}</span>
              <button aria-label="Close photos" onClick={() => viewer.current?.close()}><LuX /></button>
            </div>
            <div className="photo">
              {live && motion && !failed ?
                <Clip key={id} src={art('/vinyl/photos/' + id + '.mp4')} poster={art('/vinyl/photos/' + id + '.webp')} label={title} onError={() => setFailed(true)} />
                : <img src={art('/vinyl/photos/' + id + '.webp')} alt={title} />}
              {live && !failed && <button onClick={() => setMotion(!motion)}>
                {motion ? <LuPause /> : <LuPlay />} Live Photo
              </button>}
            </div>
            <div className="photo-nav">
              <button aria-label="Previous photo" onClick={() => show(index - 1)}><LuChevronLeft /></button>
              <strong aria-live="polite">{title}</strong>
              <button aria-label="Next photo" onClick={() => show(index + 1)}><LuChevronRight /></button>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
