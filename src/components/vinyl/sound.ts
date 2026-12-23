// Surface noise for every record, plus a small original electric-piano loop for
// each of my own cuts. Only create the audio
// context from a user gesture, so opening the jacket stays silent.
export function createSound() {
  const context = new AudioContext();
  const bus = context.createGain();
  bus.gain.value = 0.16;
  bus.connect(context.destination);
  let timer: number | undefined;
  let voice: GainNode | undefined;
  let crackle: AudioBufferSourceNode | undefined;

  function stop() {
    window.clearInterval(timer);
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

  function start(song: number | null) {
    stop();
    void context.resume();
    const output = context.createGain();
    output.connect(bus);
    voice = output;
    crackle = context.createBufferSource();
    crackle.buffer = surface;
    crackle.loop = true;
    crackle.connect(output);
    crackle.start();
    if (song === null) return;
    const cut = song;
    const beat = 60 / [86, 78, 94, 82, 74, 90][cut];
    const chords = [
      [41, 57, 60, 64, 67], [40, 55, 59, 62, 67],
      [38, 53, 57, 60, 64], [36, 52, 55, 59, 62],
    ];
    let bar = 0;
    let next = context.currentTime + 0.04;

    function note(pitch: number, at: number, length: number, level: number) {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = pitch < 48 ? 'sine' : 'triangle';
      osc.frequency.value = 440 * 2 ** ((pitch + cut - 71) / 12);
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(level, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
      osc.connect(gain).connect(output);
      osc.start(at);
      osc.stop(at + length);
    }

    function schedule() {
      if (next > context.currentTime + 0.15) return;
      next = Math.max(next, context.currentTime);
      const [bass, ...keys] = chords[(bar + cut) % chords.length];
      note(bass, next, beat * 3, 0.8);
      note(bass + 7, next + beat * 2.5, beat * 1.5, 0.45);
      keys.forEach((key, i) => note(key, next + i * 0.035, beat * 4, 0.27));
      [1.5, 2, 3.5].forEach((step, i) => {
        note(keys[(i + cut + bar) % 4] + 12, next + beat * step, beat * 1.4, 0.18);
      });
      bar++;
      next += beat * 4;
    }
    schedule();
    timer = window.setInterval(schedule, 80);
  }

  return { start, stop, close() { stop(); void context.close(); } };
}
