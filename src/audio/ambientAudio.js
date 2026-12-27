// Zero-dependency procedural Web Audio API soundscape (muted until user toggles)
export function createAmbientAudio() {
  let ctx = null;
  let master = null;
  let enabled = false;
  let layers = null;

  const makeNoiseBuffer = (ac, seconds = 2) => {
    const len = ac.sampleRate * seconds;
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      // Soft pink/brown noise blend
      last = (last + 0.03 * white) / 1.03;
      data[i] = last * 3.0;
    }
    return buf;
  };

  const init = () => {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.0;
    master.connect(ctx.destination);

    const buf = makeNoiseBuffer(ctx, 3);

    const buildFilteredLayer = (type, freq, q = 1) => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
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

    // Layer 1: Forest Wind / Rain Wash
    const wind = buildFilteredLayer('bandpass', 420, 0.8);
    // Layer 2: Hearth Fireplace Warm Rumble
    const fire = buildFilteredLayer('lowpass', 240, 1.1);
    // Layer 3: Dam Waterfall Rush
    const water = buildFilteredLayer('bandpass', 680, 0.6);
    // Layer 4: Subtle Underground Bunker Air-Handling Hum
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

  const toggle = () => {
    init();
    if (!ctx) return false;
    if (ctx.state === 'suspended') ctx.resume();
    enabled = !enabled;
    master.gain.setTargetAtTime(enabled ? 0.28 : 0.0, ctx.currentTime, 0.25);
    return enabled;
  };

  const updateZone = (presetId, weather) => {
    if (!layers || !ctx || !enabled) return;
    const t = ctx.currentTime;
    const rainBoost = weather === 'rain' ? 1.85 : 1.0;

    let windT = 0.04;
    let fireT = 0.0;
    let waterT = 0.0;
    let humT = 0.0;

    if (presetId === 'library') {
      fireT = 0.55;
      windT = 0.06 * rainBoost;
    } else if (presetId === 'living') {
      fireT = 0.16;
      windT = 0.09 * rainBoost;
    } else if (presetId === 'energy_dam') {
      waterT = 0.72 * (weather === 'rain' ? 1.25 : 1.0);
      windT = 0.18;
    } else if (['basement', 'bedrooms', 'coldroom', 'battery', 'wifi'].includes(presetId)) {
      humT = presetId === 'coldroom' || presetId === 'battery' ? 0.18 : 0.09;
      windT = 0.0;
    } else {
      windT = 0.28 * rainBoost;
      waterT = 0.08;
    }

    layers.wind.gain.gain.setTargetAtTime(windT, t, 0.4);
    layers.fire.gain.gain.setTargetAtTime(fireT, t, 0.4);
    layers.water.gain.gain.setTargetAtTime(waterT, t, 0.4);
    layers.hum.gain.gain.setTargetAtTime(humT, t, 0.4);
  };

  return { toggle, updateZone, isEnabled: () => enabled };
}
