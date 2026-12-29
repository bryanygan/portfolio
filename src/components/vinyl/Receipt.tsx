import { useEffect, useRef } from 'react';
import { LuX } from 'react-icons/lu';
import { artistCount, desk, nights, scrobbles, sets } from './catalog';

// Scan the barcode and the till prints one.
export function Receipt({ records, close }: { records: number; close: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { box.current?.showModal(); }, []);
  const rows = [
    ['Projects', desk.sides[0].tracks.length], ['Nights out', nights], ['Artists seen', artistCount],
    ['Sets on film', sets.filter(s => s.track.clip).length], ['LPs in the crate', records || null], ['Plays on Last.fm', scrobbles],
  ].filter(([, n]) => n !== null);
  return (
    <dialog ref={box} className="receipt" aria-labelledby="receipt-title" onClose={close} onKeyDown={e => e.stopPropagation()}
      onClick={e => { if (e.target === box.current) box.current.close(); }}>
      <div>
        <button aria-label="Close receipt" onClick={() => box.current?.close()}><LuX /></button>
        <h2 id="receipt-title">Off the Clock</h2>
        <p>Philadelphia, PA<br />{new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}</p>
        <dl>{rows.map(([label, n]) => <div key={label}><dt>{label}</dt><dd>{n!.toLocaleString('en-US')}</dd></div>)}</dl>
        <dl><div><dt>Total</dt><dd>Worth it</dd></div></dl>
        <span className="barcode" />
        <p>BG–001<br />Thanks for digging. No returns.</p>
      </div>
    </dialog>
  );
}
