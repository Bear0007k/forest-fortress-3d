// Zero-dependency procedural Web Audio API soundscape + footstep & door SFX
export function createAmbientAudio() {
  let ctx = null;
  let master = null;
  let noiseBuf = null;
  let enabled = false;
  let sleepDucked = false;
  let layers = null;
  let lastZone = 'exterior';
  let lastWeather = 'night';

  const makeNoiseBuffer = (ac, seconds = 2.5) => {
    const len = Math.floor(ac.sampleRate * seconds);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03;
      data[i] = last * 3.0;
    }
    return buf;
  };

  const makeWhiteBuffer = (ac, seconds = 0.25) => {
    const len = Math.floor(ac.sampleRate * seconds);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  };

  let whiteBuf = null;

  const init = () => {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.0;
    master.connect(ctx.destination);

    noiseBuf = makeNoiseBuffer(ctx, 3);
    whiteBuf = makeWhiteBuffer(ctx, 0.35);

    const buildFilteredLayer = (type, freq, q = 1) => {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      filter.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(filter);
      filter.connect(g);
      g.connect(master);
      src.start();
      return { gain: g, filter };
    };

    const wind = buildFilteredLayer('bandpass', 420, 0.8);
    const fire = buildFilteredLayer('lowpass', 240, 1.1);
    const water = buildFilteredLayer('bandpass', 680, 0.6);

    const humOsc = ctx.createOscillator();
    humOsc.type = 'sine';
    humOsc.frequency.value = 58;
    const humGain = ctx.createGain();
    humGain.gain.value = 0;
    humOsc.connect(humGain);
    humGain.connect(master);
    humOsc.start();

    layers = { wind, fire, water, hum: { gain: humGain } };
  };

  const applyMasterGain = (tau = 0.25) => {
    if (!ctx || !master) return;
    const target = enabled ? (sleepDucked ? 0.05 : 0.28) : 0.0;
    master.gain.setTargetAtTime(target, ctx.currentTime, tau);
  };

  const toggle = () => {
    init();
    if (!ctx) return false;
    if (ctx.state === 'suspended') ctx.resume();
    enabled = !enabled;
    applyMasterGain(0.25);
    if (enabled) updateZone(lastZone, lastWeather);
    return enabled;
  };

  const setSleepDuck = (ducked) => {
    sleepDucked = Boolean(ducked);
    applyMasterGain(0.6);
  };

  const updateZone = (zoneId, weather) => {
    lastZone = zoneId || 'exterior';
    lastWeather = weather || 'night';
    if (!layers || !ctx || !enabled) return;
    const t = ctx.currentTime;
    const rainBoost = lastWeather === 'rain' ? 1.85 : 1.0;

    let windT = 0.04;
    let fireT = 0.0;
    let waterT = 0.0;
    let humT = 0.0;

    if (lastZone === 'library') {
      fireT = 0.55;
      windT = 0.05 * rainBoost;
    } else if (lastZone === 'living') {
      fireT = 0.18;
      windT = 0.08 * rainBoost;
    } else if (lastZone === 'stairshaft') {
      fireT = 0.06;
      humT = 0.08;
      windT = 0.0;
    } else if (lastZone === 'energy_dam') {
      waterT = 0.72 * (lastWeather === 'rain' ? 1.25 : 1.0);
      windT = 0.18;
    } else if (['basement', 'bedrooms', 'coldroom', 'battery', 'wifi'].includes(lastZone)) {
      humT = lastZone === 'coldroom' || lastZone === 'battery' ? 0.19 : 0.09;
      windT = 0.0;
    } else {
      windT = 0.28 * rainBoost;
      waterT = 0.08;
    }

    layers.wind.filter.frequency.setTargetAtTime(lastWeather === 'rain' ? 760 : 420, t, 0.5);
    layers.wind.gain.gain.setTargetAtTime(windT, t, 0.4);
    layers.fire.gain.gain.setTargetAtTime(fireT, t, 0.4);
    layers.water.gain.gain.setTargetAtTime(waterT, t, 0.4);
    layers.hum.gain.gain.setTargetAtTime(humT, t, 0.4);
  };

  const playFootstep = (surface = 'concrete', sprinting = false) => {
    if (!ctx || !master || !enabled || !whiteBuf) return;
    const t = ctx.currentTime;
    const vol = sprinting ? 0.45 : 0.26;
    const jitter = 0.88 + Math.random() * 0.24;

    const src = ctx.createBufferSource();
    src.buffer = whiteBuf;
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();

    if (surface === 'wood') {
      filter.type = 'bandpass';
      filter.frequency.value = 260 * jitter;
      filter.Q.value = 2.4;
      g.gain.setValueAtTime(vol * 1.1, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
    } else if (surface === 'soil') {
      filter.type = 'bandpass';
      filter.frequency.value = 620 * jitter;
      filter.Q.value = 0.9;
      g.gain.setValueAtTime(vol * 0.72, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    } else if (surface === 'metal') {
      filter.type = 'bandpass';
      filter.frequency.value = 1280 * jitter;
      filter.Q.value = 4.2;
      g.gain.setValueAtTime(vol * 0.55, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    } else {
      // concrete / stone
      filter.type = 'bandpass';
      filter.frequency.value = 840 * jitter;
      filter.Q.value = 1.6;
      g.gain.setValueAtTime(vol * 0.78, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    }

    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t);
    src.stop(t + 0.14);

    // Subtle heel thump
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime((surface === 'wood' ? 115 : 85) * jitter, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.07);
    const og = ctx.createGain();
    og.gain.setValueAtTime(vol * (surface === 'soil' ? 0.25 : 0.48), t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    osc.connect(og);
    og.connect(master);
    osc.start(t);
    osc.stop(t + 0.08);
  };

  const playDoorSound = (type = 'latch', pitch = 1.0) => {
    if (!ctx || !master || !enabled || !whiteBuf) return;
    const t = ctx.currentTime;
    if (type === 'latch') {
      const src = ctx.createBufferSource();
      src.buffer = whiteBuf;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 2100 * pitch;
      f.Q.value = 3.8;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.32, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      src.connect(f);
      f.connect(g);
      g.connect(master);
      src.start(t);
      src.stop(t + 0.06);
    } else if (type === 'creak') {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(210 * pitch, t);
      osc.frequency.linearRampToValueAtTime(165 * pitch, t + 0.36);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 460 * pitch;
      f.Q.value = 5.0;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.09, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(f);
      f.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + 0.4);
    } else if (type === 'slide') {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(180 * pitch, t);
      f.frequency.linearRampToValueAtTime(290 * pitch, t + 0.7);
      f.Q.value = 1.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.32, t + 0.12);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.95);
      src.connect(f);
      f.connect(g);
      g.connect(master);
      src.start(t);
      src.stop(t + 1.0);
    } else {
      // 'thud'
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(92 * pitch, t);
      osc.frequency.exponentialRampToValueAtTime(34, t + 0.14);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.55, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + 0.17);
    }
  };

  return {
    toggle,
    updateZone,
    setSleepDuck,
    playFootstep,
    playDoorSound,
    isEnabled: () => enabled,
  };
}
