// Car, train and nature noises made in the browser with Web Audio, so there are no sound files to download.
export function createSound() {
  let ctx = null, master, engine, engineGain, filter, squeal, wind, noise, muted = false, lastCrash = 0, gear = 0;
  let bed = null, nextClack = 0, nextHorn = 0, nextChirp = 0, wasWaiting = null;

  const loop = (type, frequency, q, output = master) => {
    const source = ctx.createBufferSource(); source.buffer = noise; source.loop = true;
    const band = ctx.createBiquadFilter(); band.type = type; band.frequency.value = frequency; band.Q.value = q;
    const gain = ctx.createGain(); gain.gain.value = 0;
    source.connect(band).connect(gain).connect(output); source.start(0, Math.random() * 2);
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
      squeal = loop('bandpass', 1900, 9);
      wind = loop('lowpass', 700, .5);
      // The train can be panned to the side it is on.
      const side = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
      side.connect(master);
      bed = {
        side,
        rumble: loop('lowpass', 220, .7, side), hiss: loop('bandpass', 1100, .6, side), brakes: loop('bandpass', 3100, 14, side),
        sea: loop('lowpass', 520, .4), foam: loop('highpass', 2600, .3), stream: loop('bandpass', 1500, 2.5),
        grass: loop('bandpass', 3800, .8), thud: loop('lowpass', 300, 1), breeze: loop('bandpass', 5200, .7), splash: loop('bandpass', 900, .7)
      };
    }
    if (ctx.state === 'suspended') ctx.resume();
  }
  for (const type of ['pointerdown', 'keydown', 'touchend']) addEventListener(type, unlock);

  // One short sound: a filtered hiss, or a tone, that fades away.
  function note(output, when, length, level, setup) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(.0001, when); gain.gain.linearRampToValueAtTime(level, when + Math.min(.04, length / 4));
    gain.gain.setValueAtTime(level, when + length * .6); gain.gain.exponentialRampToValueAtTime(.0001, when + length);
    gain.connect(output);
    const source = setup(gain); source.start(when); source.stop(when + length + .05);
  }
  const tone = (frequency, type, through) => gain => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = frequency; o.connect(through || gain); if (through) through.connect(gain); return o; };
  const burst = (type, frequency, q = 1) => gain => {
    const source = ctx.createBufferSource(); source.buffer = noise; source.loop = true;
    const band = ctx.createBiquadFilter(); band.type = type; band.frequency.value = frequency; band.Q.value = q;
    source.connect(band).connect(gain); return source;
  };
  // A two-tone horn. Far away it is quieter and duller, but still there.
  function horn(distance, when) {
    const far = Math.max(0, 1 - distance / 900);
    if (!far) return;
    const muffle = ctx.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 600 + far ** 3 * 2600; muffle.connect(bed.side);
    for (const [start, length] of [[0, .55], [.75, 1.1]]) for (const frequency of [311, 370])
      note(muffle, when + start, length, .16 * far ** 1.3, tone(frequency, 'sawtooth'));
  }
  // The station's own little tune, and the doors.
  function chime(distance, when, notes) {
    const near = Math.max(0, 1 - distance / 450) ** 1.5;
    if (!near) return;
    notes.forEach((frequency, i) => note(bed.side, when + i * .22, .45, .2 * near, tone(frequency, 'triangle')));
    note(bed.side, when + notes.length * .22 + .2, .7, .25 * near, burst('highpass', 2500));
  }

  // place comes from world.soundscape(); train is the moving train.
  function surroundings(place, train) {
    const now = ctx.currentTime, set = (param, value, time = .15) => param.setTargetAtTime(value, now, time);
    const d = place.distance, near = Math.max(0, 1 - d / 750) ** 1.4, moving = Math.min(1, train.speed / 18);
    if (bed.side.pan) set(bed.side.pan, place.pan * .8);
    set(bed.rumble, moving * near * 2);
    set(bed.hiss, moving * Math.max(0, 1 - d / 250) ** 2 * .35);
    set(bed.brakes, train.braking && train.speed < 12 ? Math.max(0, 1 - d / 300) ** 2 * .5 : 0, .3);
    // Wheels over the rail joints.
    if (train.speed > 1 && near > .01 && now >= nextClack) {
      for (const gap of [0, .12, .34, .46]) note(bed.side, now + gap, .09, near * .5, burst('bandpass', 420, 2));
      nextClack = now + Math.max(.6, 15.6 / train.speed);
    }
    const waiting = train.wait > 0;
    if (wasWaiting !== null && waiting !== wasWaiting) {
      if (waiting) chime(d, now, [988, 784, 659, 784]);
      else { chime(d, now, [659, 784, 988, 1319]); horn(d, now + 1.6); nextHorn = now + 12; }
    }
    wasWaiting = waiting;
    if (train.speed > 3 && now >= nextHorn) { horn(d, now); nextHorn = now + 14; }

    // Waves roll in and out; foam hisses as each one breaks.
    const swell = .55 + .3 * Math.sin(now * .9) + .15 * Math.sin(now * 2.3 + 1);
    set(bed.sea, place.sea * swell * .75, .25);
    set(bed.foam, place.sea * Math.max(0, Math.sin(now * .9 - .8)) ** 3 * .14, .2);
    // Water running through the rice fields, with the odd drip.
    set(bed.stream, place.paddy * (.45 + .14 * Math.sin(now * 7) * Math.sin(now * 3.1)), .1);
    if (place.paddy > .1 && now >= nextChirp) {
      const pitch = 700 + Math.random() * 900;
      note(master, now, .09, place.paddy * .06, gain => { const o = tone(pitch, 'sine')(gain); o.frequency.setValueAtTime(pitch, now); o.frequency.exponentialRampToValueAtTime(pitch * 1.8, now + .08); return o; });
      nextChirp = now + .15 + Math.random() * .5;
    }
    set(bed.splash, place.splash * .7, .08);
    // Tyres through grass: a crackling swish over soft thumps.
    set(bed.grass, place.grass * (.22 + Math.random() * .2), .03);
    set(bed.thud, place.grass * (.3 + Math.random() * .4), .04);
    // Wind in the grass, coming in gusts.
    set(bed.breeze, place.verge * Math.max(0, .35 + .4 * Math.sin(now * .6) + .25 * Math.sin(now * 1.7)) * .28, .4);
  }

  function update({ speed, throttle, slip, quiet, place, train }) {
    if (!ctx) return;
    const now = ctx.currentTime, v = Math.abs(speed);
    master.gain.setTargetAtTime(muted || quiet ? 0 : .8, now, .05);
    // Seven gears: the revs climb, then drop at each shift.
    const tops = [9, 15, 21, 28, 40, 55, 72];
    while (gear < tops.length - 1 && v > tops[gear]) gear++;
    while (gear > 0 && v < tops[gear - 1] - 1.5) gear--;
    const low = gear ? tops[gear - 1] * .55 : 0;
    const rpm = Math.min(1, Math.max(0, (v - low) / (tops[gear] - low)));
    const pitch = 42 + rpm * 105 + gear * 4 + (throttle && v < 3 ? 35 : 0);
    for (const { osc, ratio } of engine) osc.frequency.setTargetAtTime(pitch * ratio, now, .06);
    filter.frequency.setTargetAtTime(350 + rpm * 900 + (throttle ? 900 : 0), now, .08);
    engineGain.gain.setTargetAtTime(throttle ? .2 : .11, now, .08);
    squeal.setTargetAtTime(Math.min(1, slip) * .16, now, .05);
    wind.setTargetAtTime(Math.min(1, v / 35) ** 2 * .22, now, .2);
    if (place && !quiet && !muted) surroundings(place, train);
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
