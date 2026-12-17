/** 外部アセットなしの WebAudio 効果音 */
let ctx: AudioContext | null = null;
let muted = false;

export function setMuted(m: boolean) {
  muted = m;
}

function ac(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = "sine", gain = 0.15, slideTo?: number) {
  const a = ac();
  if (!a || muted) return;
  const t0 = a.currentTime + start;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function noise(start: number, dur: number, gain = 0.08) {
  const a = ac();
  if (!a || muted) return;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource();
  src.buffer = buf;
  const g = a.createGain();
  g.gain.value = gain;
  const f = a.createBiquadFilter();
  f.type = "highpass";
  f.frequency.value = 1200;
  src.connect(f).connect(g).connect(a.destination);
  src.start(a.currentTime + start);
}

export const sfx = {
  unlock: () => ac(),
  click: () => tone(880, 0, 0.06, "square", 0.05),
  ratchet: () => {
    for (let i = 0; i < 10; i++) noise(i * 0.075, 0.03, 0.12);
  },
  drop: () => {
    tone(320, 0, 0.12, "triangle", 0.2, 140);
    tone(260, 0.18, 0.1, "triangle", 0.14, 120);
    tone(220, 0.3, 0.08, "triangle", 0.1, 110);
  },
  tension: () => {
    for (let i = 0; i < 8; i++) tone(300 + i * 60, i * 0.09, 0.08, "sawtooth", 0.05);
  },
  pop: () => {
    noise(0, 0.12, 0.2);
    tone(1200, 0, 0.15, "sine", 0.15, 300);
  },
  fanfare: (level: number) => {
    const base = [523.25, 659.25, 783.99, 1046.5];
    base.forEach((f, i) => tone(f, i * 0.09, 0.35, "triangle", 0.12));
    if (level >= 3) {
      [1318.5, 1567.98, 2093].forEach((f, i) => tone(f, 0.4 + i * 0.08, 0.5, "sine", 0.1));
    }
    if (level >= 4) {
      for (let i = 0; i < 12; i++) tone(1500 + Math.random() * 1800, 0.7 + i * 0.05, 0.25, "sine", 0.05);
    }
  },
  stamp: () => {
    tone(90, 0, 0.18, "sine", 0.4, 50);
    noise(0, 0.08, 0.15);
  },
};
