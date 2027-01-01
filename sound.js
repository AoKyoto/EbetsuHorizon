// Car noises made in the browser with Web Audio, so there are no sound files to download.
export function createSound() {
  let ctx = null, sirenTone, sirenGain, master, engine, engineGain, filter, squeal, wind, noise, muted = false, lastCrash = 0, gear = 0;

  const loop = (type, frequency, q) => {
    const source = ctx.createBufferSource(); source.buffer = noise; source.loop = true;
    const band = ctx.createBiquadFilter(); band.type = type; band.frequency.value = frequency; band.Q.value = q;
    const gain = ctx.createGain(); gain.gain.value = 0;
    source.connect(band).connect(gain).connect(master); source.start();
    return gain.gain;
  };
  // Browsers only allow audio after a key press, click or touch.
  function unlock() {
    if (!ctx) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      ctx = new Audio();
      master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 500; filter.Q.value = 2;
      engineGain = ctx.createGain(); engineGain.gain.value = .12;
      filter.connect(engineGain).connect(master);
      engine = [['sawtooth', 1, .6], ['square', .5, .45], ['sawtooth', 2.01, .18]].map(([type, ratio, level]) => {
        const osc = ctx.createOscillator(), gain = ctx.createGain();
        osc.type = type; osc.frequency.value = 45 * ratio; gain.gain.value = level;
        osc.connect(gain).connect(filter); osc.start();
        return { osc, ratio };
      });
      sirenTone = ctx.createOscillator(); sirenTone.type = 'triangle';
      sirenGain = ctx.createGain(); sirenGain.gain.value = 0;
      sirenTone.connect(sirenGain).connect(master); sirenTone.start();
      squeal = loop('bandpass', 1900, 9);
      wind = loop('lowpass', 700, .5);
    }
    if (ctx.state === 'suspended') ctx.resume();
  }
  for (const type of ['pointerdown', 'keydown', 'touchend']) addEventListener(type, unlock);

  function update({ speed, throttle, slip, quiet, siren }) {
    if (!ctx) return;
    const now = ctx.currentTime, v = Math.abs(speed);
    // The two-note wail of a Japanese patrol car.
    sirenTone.frequency.setTargetAtTime(Math.floor(now / .65) % 2 ? 770 : 960, now, .04);
    sirenGain.gain.setTargetAtTime(siren ? .14 : 0, now, .1);
    master.gain.setTargetAtTime(muted || quiet ? 0 : .8, now, .05);
    // Five gears: the revs climb, then drop at each shift.
    const tops = [9, 15, 21, 28, 40];
    while (gear < 4 && v > tops[gear]) gear++;
    while (gear > 0 && v < tops[gear - 1] - 1.5) gear--;
    const low = gear ? tops[gear - 1] * .55 : 0;
    const rpm = Math.min(1, Math.max(0, (v - low) / (tops[gear] - low)));
    const pitch = 42 + rpm * 105 + gear * 6 + (throttle && v < 3 ? 35 : 0);
    for (const { osc, ratio } of engine) osc.frequency.setTargetAtTime(pitch * ratio, now, .06);
    filter.frequency.setTargetAtTime(350 + rpm * 900 + (throttle ? 900 : 0), now, .08);
    engineGain.gain.setTargetAtTime(throttle ? .2 : .11, now, .08);
    squeal.setTargetAtTime(Math.min(1, slip) * .16, now, .05);
    wind.setTargetAtTime(Math.min(1, v / 35) ** 2 * .22, now, .2);
  }

  // impact: speed in m/s that went into whatever was hit.
  function crash(impact) {
    if (!ctx || muted || ctx.currentTime - lastCrash < .3) return;
    const now = lastCrash = ctx.currentTime, power = Math.min(1, .25 + impact / 22);
    const burst = (type, frequency, level, length) => {
      const source = ctx.createBufferSource(); source.buffer = noise;
      const band = ctx.createBiquadFilter(); band.type = type; band.frequency.value = frequency;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(level * power, now); gain.gain.exponentialRampToValueAtTime(.001, now + length);
      source.connect(band).connect(gain).connect(ctx.destination); source.start(now, Math.random()); source.stop(now + length);
    };
    burst('lowpass', 900, .9, .45);          // body crunch
    burst('highpass', 3200, .35, .25);       // glass and trim
    const thump = ctx.createOscillator(), gain = ctx.createGain();
    thump.frequency.setValueAtTime(120, now); thump.frequency.exponentialRampToValueAtTime(35, now + .25);
    gain.gain.setValueAtTime(.8 * power, now); gain.gain.exponentialRampToValueAtTime(.001, now + .3);
    thump.connect(gain).connect(ctx.destination); thump.start(now); thump.stop(now + .3);
  }

  return { unlock, update, crash, mute(value) { muted = value; }, get state() { return ctx?.state; } };
}
