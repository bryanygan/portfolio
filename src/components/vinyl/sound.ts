// Surface noise for every record, plus a small original electric-piano loop for
// each of my own cuts. Only create the audio
// context from a user gesture, so opening the jacket stays silent.
export function createSound() {
  const context = new AudioContext();
  const bus = context.createGain();
  bus.gain.value = 0.16;
  bus.connect(context.destination);
  // Unlocked while still inside the tap that asked for it.
  void context.resume();
  let timer: number | undefined, rest: number | undefined;
  let voice: GainNode | undefined;
  let crackle: AudioBufferSourceNode | undefined;
  // How fast the platter turns, where 1 is the speed the record was cut at. It
  // bends the pitch of everything already sounding, in cents.
  let rate = 1, target = 1;
  const bend = context.createConstantSource();
  bend.offset.value = 0;
  bend.start();

  // With nothing to play the audio hardware is let go, once the sound has died away.
  function stop() {
    window.clearInterval(timer);
    window.clearTimeout(rest);
    rest = window.setTimeout(() => void context.suspend(), 500);
    crackle?.stop(context.currentTime + .15);
    crackle = undefined;
    if (voice) {
      const now = context.currentTime;
      voice.gain.setTargetAtTime(0, now, 0.02);
      const fading = voice;
      window.setTimeout(() => fading.disconnect(), 180);
      voice = undefined;
    }
  }

  // Two seconds of hiss with a few dozen clicks, looped.
  const surface = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const samples = surface.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() - .5) * .012;
  for (let n = 0; n < 34; n++) {
    const from = Math.floor(Math.random() * (samples.length - 90)), level = .06 + Math.random() ** 3 * .5;
    for (let i = 0; i < 90; i++) samples[from + i] += (Math.random() - .5) * level * Math.exp(-i / 14);
  }

  // Follows the platter as it gets up to speed or coasts to a stop.
  function follow(seconds: number) {
    rate += (target - rate) * (1 - Math.exp(-seconds / (target ? .3 : .42)));
    if (Math.abs(target - rate) < .004) rate = target;
    const now = context.currentTime, slow = Math.max(.02, rate);
    bend.offset.setTargetAtTime(1200 * Math.log2(slow), now, .02);
    crackle?.playbackRate.setTargetAtTime(slow, now, .02);
    voice?.gain.setTargetAtTime(Math.min(1, rate * 4), now, .02);
  }

  // One turn of the locked groove: the surface, and the thump where it closes.
  function closed(turn: number) {
    const loop = context.createBuffer(1, Math.round(context.sampleRate * turn), context.sampleRate), out = loop.getChannelData(0);
    for (let i = 0; i < out.length; i++) out[i] = samples[i % samples.length] * .5;
    for (let i = 0; i < context.sampleRate * .14; i++) {
      const t = i / context.sampleRate;
      out[i] += Math.sin(t * Math.PI * 2 * 62) * Math.exp(-t * 34) * .5 + (Math.random() - .5) * Math.exp(-t * 700) * .35;
    }
    return loop;
  }

  // `locked` is the length of a turn, once the music has run out.
  function start(song: number | null, locked?: number) {
    stop();
    window.clearTimeout(rest);
    void context.resume();
    const output = context.createGain();
    output.connect(bus);
    voice = output;
    crackle = context.createBufferSource();
    crackle.buffer = locked ? closed(locked) : surface;
    crackle.loop = true;
    crackle.connect(output);
    crackle.start();
    let last = context.currentTime;
    const tick = () => { const seconds = context.currentTime - last; last += seconds; follow(seconds); return seconds; };
    tick();
    if (song === null) { timer = window.setInterval(tick, 40); return; }
    const cut = song;
    const beat = 60 / [86, 78, 94, 82, 74, 90][cut];
    const chords = [
      [41, 57, 60, 64, 67], [40, 55, 59, 62, 67],
      [38, 53, 57, 60, 64], [36, 52, 55, 59, 62],
    ];
    // Notes wait in the groove, by the beat they fall on, for the needle to reach them.
    let bar = 0, needle = -.06;
    let groove: { on: number; pitch: number; length: number; level: number }[] = [];

    function note(pitch: number, at: number, length: number, level: number) {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = pitch < 48 ? 'sine' : 'triangle';
      osc.frequency.value = 440 * 2 ** ((pitch + cut - 71) / 12);
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(level, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
      bend.connect(osc.detune);
      osc.onended = () => { bend.disconnect(osc.detune); gain.disconnect(); };
      osc.connect(gain).connect(output);
      osc.start(at);
      osc.stop(at + length);
    }

    function schedule() {
      needle += tick() * rate / beat;
      if (needle > bar * 4 - 1) {
        const [bass, ...keys] = chords[(bar + cut) % chords.length], from = bar * 4;
        groove.push({ on: from, pitch: bass, length: 3, level: .8 }, { on: from + 2.5, pitch: bass + 7, length: 1.5, level: .45 },
          ...keys.map((pitch, i) => ({ on: from + i * .035 / beat, pitch, length: 4, level: .27 })),
          ...[1.5, 2, 3.5].map((step, i) => ({ on: from + step, pitch: keys[(i + cut + bar) % 4] + 12, length: 1.4, level: .18 })));
        bar++;
      }
      if (rate < .05) return;
      const ahead = .12 * rate / beat;
      for (const n of groove) if (n.on < needle + ahead) note(n.pitch, context.currentTime + Math.max(0, n.on - needle) * beat / rate, n.length * beat / rate, n.level);
      groove = groove.filter(n => n.on >= needle + ahead);
    }
    schedule();
    timer = window.setInterval(schedule, 40);
  }

  // With nothing playing there is nothing to slow down, so it is simply set.
  function setRate(to: number) { target = to; if (!voice) rate = to; }

  return { start, stop, setRate, close() { stop(); window.clearTimeout(rest); void context.close(); } };
}
