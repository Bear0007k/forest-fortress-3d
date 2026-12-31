export function createHUD() {
  const hud = document.getElementById('hud');
  const btnShowHud = document.getElementById('btn-show-hud');
  const toastEl = document.getElementById('toast');
  const promptEl = document.getElementById('interact-prompt');
  const crosshairEl = document.getElementById('crosshair');
  const exploreHintEl = document.getElementById('explore-hint');
  const controlsModal = document.getElementById('controls-modal');
  const sleepVeil = document.getElementById('sleep-veil');
  const sleepText = document.getElementById('sleep-text');
  const energySubnav = document.getElementById('energy-subnav');
  const mainNav = document.getElementById('main-nav');
  const btnXray = document.getElementById('btn-xray');
  const refPanel = document.getElementById('ref-panel');
  const btnRef = document.getElementById('btn-ref');
  const telemetryPanel = document.getElementById('telemetry-panel');
  const btnTelemetry = document.getElementById('btn-telemetry');
  const btnAudio = document.getElementById('btn-audio');
  const btnControls = document.getElementById('btn-controls');
  const flightBadge = document.getElementById('flight-badge');

  let hudVisible = true;
  let currentMode = 'explore';
  let pointerLockHintWanted = true;
  let isFlying = false;
  let toastTimer = null;

  const syncOverlayVisibility = () => {
    if (crosshairEl) {
      crosshairEl.classList.toggle('hidden', currentMode !== 'explore' || !hudVisible);
    }
    if (exploreHintEl) {
      exploreHintEl.classList.toggle('hidden', currentMode !== 'explore' || !pointerLockHintWanted || !hudVisible);
    }
    if (flightBadge) {
      flightBadge.classList.toggle('hidden', !isFlying || !hudVisible);
    }
    if (!hudVisible && promptEl) {
      promptEl.classList.add('hidden');
    }
  };

  const showToast = (msg, dur = 2400) => {
    if (!msg || !toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add('hidden'), dur);
  };

  const setHudVisible = (vis) => {
    hudVisible = Boolean(vis);
    hud?.classList.toggle('hud-hidden', !hudVisible);
    btnShowHud?.classList.toggle('hidden', hudVisible);
    syncOverlayVisibility();
  };

  const setCaption = (eyebrow, title, subtitle) => {
    const eb = document.getElementById('hud-eyebrow');
    const ti = document.getElementById('hud-title');
    const su = document.getElementById('hud-sub');
    if (eb) eb.textContent = eyebrow;
    if (ti) ti.textContent = title;
    if (su) su.textContent = subtitle;
  };

  const setActiveNav = (presetId) => {
    const isEnergy = presetId.startsWith('energy_');
    energySubnav?.classList.toggle('hidden', !isEnergy);
    document.querySelectorAll('#main-nav .nav-pill').forEach((btn) => {
      const match = btn.dataset.id === presetId || (isEnergy && btn.dataset.id === 'energy_dam');
      btn.classList.toggle('active', match);
    });
    document.querySelectorAll('#energy-subnav .nav-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.id === presetId);
    });
  };

  const setActiveWeather = (mode) => {
    document.querySelectorAll('[data-weather]').forEach((b) => {
      b.classList.toggle('active', b.dataset.weather === mode);
    });
  };

  const setActiveMode = (mode) => {
    currentMode = mode;
    document.querySelectorAll('[data-mode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.mode === mode);
    });
    syncOverlayVisibility();
  };

  const setPointerLockHintVisible = (show) => {
    pointerLockHintWanted = Boolean(show);
    syncOverlayVisibility();
  };

  const setInteractPrompt = (text, active = false) => {
    if (!promptEl) return;
    if (text && hudVisible) {
      promptEl.textContent = text;
      promptEl.classList.remove('hidden');
    } else {
      promptEl.classList.add('hidden');
    }
    if (crosshairEl) {
      crosshairEl.classList.toggle('active', Boolean(active && text));
    }
  };

  const setFlightBadge = (flying) => {
    isFlying = Boolean(flying);
    syncOverlayVisibility();
  };

  const setSleepVeil = (opacity, text = 'Sleeping until morning…') => {
    if (!sleepVeil) return;
    sleepVeil.style.opacity = String(opacity);
    sleepVeil.style.pointerEvents = opacity > 0.05 ? 'auto' : 'none';
    if (sleepText) sleepText.textContent = text;
  };

  const updateTelemetry = (t) => {
    const set = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };
    set('t-hydro', `${t.hydro.toFixed(1)} kW`);
    set('t-wind', `${t.wind.toFixed(1)} kW`);
    set('t-solar', `${t.solar.toFixed(1)} kW`);
    set('t-bio', `${t.bio.toFixed(1)} kW`);
    set('t-soc', `${t.soc.toFixed(1)}% (480 kWh)`);
    set('t-water', `${t.water.toLocaleString()} L`);
  };

  const toggleControlsModal = (force = null) => {
    if (!controlsModal) return;
    const show = force === null ? controlsModal.classList.contains('hidden') : Boolean(force);
    controlsModal.classList.toggle('hidden', !show);
    btnControls?.classList.toggle('active', show);
  };

  const toggleRef = () => {
    if (!refPanel) return;
    refPanel.classList.toggle('hidden');
    btnRef?.classList.toggle('active', !refPanel.classList.contains('hidden'));
  };

  const toggleTelemetry = () => {
    if (!telemetryPanel) return;
    telemetryPanel.classList.toggle('hidden');
    btnTelemetry?.classList.toggle('active', !telemetryPanel.classList.contains('hidden'));
  };

  return {
    mainNav,
    energySubnav,
    btnXray,
    btnAudio,
    btnShowHud,
    btnTelemetry,
    btnRef,
    btnControls,
    showToast,
    setHudVisible,
    isHudVisible: () => hudVisible,
    setCaption,
    setActiveNav,
    setActiveWeather,
    setActiveMode,
    setPointerLockHintVisible,
    setInteractPrompt,
    setFlightBadge,
    setSleepVeil,
    updateTelemetry,
    toggleControlsModal,
    toggleRef,
    toggleTelemetry,
  };
}
