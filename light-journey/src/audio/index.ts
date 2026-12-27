export type Sound = 'click' | 'settle' | 'error' | 'step' | 'turn' | 'plate' | 'win';
type Tone = [frequency: number, duration: number, waveform: OscillatorType, volume: number, delay?: number];

const effects: Record<Exclude<Sound, 'step'>, Tone[]> = {
  click: [[740, .08, 'sine', .05], [1110, .1, 'sine', .025, .035]],
  settle: [[523, .26, 'sine', .05], [784, .35, 'sine', .04, .08]],
  error: [[140, .18, 'triangle', .07], [95, .2, 'sine', .05, .08]],
  turn: [[220, .3, 'sine', .04], [330, .25, 'sine', .04, .15]],
  plate: [440, 660, 880].map((f, i) => [f, .35, 'sine', .045, i * .08]),
  win: [523, 659, 784, 1046].map((f, i) => [f, .6, 'sine', .055, i * .13]),
};

const chords = [[48, 55, 60, 64], [45, 52, 57, 60], [53, 60, 65, 69], [43, 50, 55, 59]];
const melody = [76, null, 79, 76, 74, null, 72, null, 72, null, 76, 72, 71, null, 69, null,
  77, null, 81, 79, 76, null, 74, null, 74, null, 71, 67, 72, null, null, null];
const arpeggio = [0, 2, 1, 3, 0, 2, 1, 3];

export function createAudio() {
  let bus: GainNode | null = null;
  let timer: number | undefined;
  let next = 0;
  let beat = 0;
  let volume = 1;

  const audio = {
    ctx: null as AudioContext | null,
    master: null as GainNode | null,
    enabled: true,
    lastError: null as string | null,
    async unlock() {
      if (!audio.enabled) return false;
      try {
        if (!audio.ctx || audio.ctx.state === 'closed') {
          const fallback = (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          const Context = window.AudioContext ?? fallback;
          if (!Context) throw new Error('Web Audio unavailable');
          audio.ctx = new Context();
          audio.master = audio.ctx.createGain();
          audio.master.gain.value = .9 * volume;
          audio.master.connect(audio.ctx.destination);
          window.clearInterval(timer);
          bus = null;
          initMusic(audio.ctx, audio.master);
        }
        if (audio.ctx.state !== 'running') await audio.ctx.resume();
        music.set(music.enabled);
        music.schedule();
        audio.lastError = audio.ctx.state === 'running' ? null : audio.ctx.state;
        return audio.lastError === null;
      } catch (error) {
        audio.lastError = String(error);
        console.warn('Audio initialization failed', error);
        return false;
      }
    },
    play(effect: Sound) {
      if (effect === 'step') tone(340 + Math.random() * 70, .055, 'triangle', .014);
      else for (const note of effects[effect]) tone(...note);
    },
  };

  function tone(frequency: number, duration: number, waveform: OscillatorType, gain: number, delay = 0) {
    const { ctx, master } = audio;
    if (!audio.enabled || !ctx || !master || ctx.state !== 'running') return;
    const oscillator = ctx.createOscillator();
    const envelope = ctx.createGain();
    const start = ctx.currentTime + delay;
    oscillator.type = waveform;
    oscillator.frequency.setValueAtTime(frequency, start);
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(gain, start + .015);
    envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
    oscillator.connect(envelope).connect(master);
    oscillator.start(start);
    oscillator.stop(start + duration + .01);
    oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
  }

  function initMusic(ctx: AudioContext, master: GainNode) {
    bus = ctx.createGain();
    bus.gain.value = .52;
    bus.connect(master);
    const delay = ctx.createDelay(2);
    const feedback = ctx.createGain();
    const wet = ctx.createGain();
    delay.delayTime.value = .43;
    feedback.gain.value = .24;
    wet.gain.value = .16;
    bus.connect(delay).connect(feedback).connect(delay);
    delay.connect(wet).connect(master);
    next = ctx.currentTime + .12;
    timer = window.setInterval(() => music.schedule(), 100);
    music.schedule();
  }

  function pianoNote(ctx: AudioContext, output: GainNode, midi: number,
    start: number, duration: number, gain: number) {
    const frequency = 440 * Math.pow(2, (midi - 69) / 12);
    for (const [ratio, amplitude, decay] of [[1, 1, 1], [2, .27, .5], [3, .09, .28]]) {
      const osc = ctx.createOscillator();
      const envelope = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = frequency * ratio;
      osc.detune.value = ratio === 1 ? -1 : 1;
      envelope.gain.setValueAtTime(.0001, start);
      envelope.gain.exponentialRampToValueAtTime(gain * amplitude, start + .009);
      envelope.gain.exponentialRampToValueAtTime(.0001, start + duration * decay);
      osc.connect(envelope).connect(output);
      osc.start(start);
      osc.stop(start + duration + .05);
      osc.onended = () => { osc.disconnect(); envelope.disconnect(); };
    }
  }

  const music = {
    enabled: true,
    set(enabled: boolean) {
      music.enabled = enabled;
      if (bus && audio.ctx) bus.gain.setTargetAtTime(enabled && audio.enabled && !document.hidden ? .52 : 0, audio.ctx.currentTime, .18);
    },
    schedule() {
      const { ctx } = audio;
      if (!ctx || !bus || ctx.state !== 'running') return;
      if (!music.enabled || !audio.enabled || document.hidden) {
        next = ctx.currentTime + .12;
        return;
      }
      if (next < ctx.currentTime) next = ctx.currentTime + .08;
      while (next < ctx.currentTime + .25) {
        const b = beat % 32;
        const step = b % 8;
        pianoNote(ctx, bus, chords[Math.floor(b / 8)][arpeggio[step]], next, 2.4, step % 4 === 0 ? .085 : .055);
        if (melody[b] !== null) pianoNote(ctx, bus, melody[b], next + .025, 2.8, .065);
        beat++;
        next += .5;
      }
    },
  };

  function configure(enabled: boolean, musicEnabled: boolean, masterVolume: number) {
    audio.enabled = enabled;
    volume = masterVolume;
    if (audio.master && audio.ctx) audio.master.gain.setTargetAtTime(enabled ? .9 * volume : 0, audio.ctx.currentTime, .06);
    music.set(musicEnabled);
  }

  document.addEventListener('visibilitychange', () => music.set(music.enabled));
  return { audio, music, configure };
}
