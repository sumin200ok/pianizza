"use strict";

const $ = selector => document.querySelector(selector);
const settings = $("#settings");
const bpm = $("#bpm");
const keys = $("#keys");
const cursor = $("#cursor");
const annotation = $(".annotation");
const caption = $(".caption");
const transitionMs = 1500;
const hintDelayMs = 2000;
const playNoteButton = $("#playNote");
const repeatButton = $("#repeat");
const repeatCue = $("#repeatCue");
const attempts = $("#attempts");
const stage = $(".stage");
const cues = {
  ready: ["repeatIcon", "Приготовься"],
  listen: ["sound", "Слушай"],
  respond: ["piano", "Повтори"],
  retry: ["cross", "Попробуй ещё"],
  hold: ["exactIcon", "Держи"],
  release: ["piano", "Отпусти остальные клавиши"],
  exact: ["check", "Вовремя", "✓"],
  early: ["earlyIcon", "Рано", "←"],
  late: ["lateIcon", "Поздно", "→"],
  wrong: ["cross", "С ошибкой", "×"]
};
const keyCodes = [..."ASDFGHJWETYU"].map(letter => "Key" + letter);
const blackKeys = [0, 1, 3, 4, 5]; // Degree to the left of each black key.
const keyOffsets = [...music.semitones, ...blackKeys.map(degree => music.semitones[degree] + 1)];
const held = new Map();
let session = null;
let repeat = null;
let note;
let pitches;
let chord;
let playing = null;
let animationId;
let noteFade = null;
let hintTimer;
let soundEnabled = true;
let audio;
let stopExample;
let midiAccess;

function makeChoice(parent, value, label, checked) {
  const wrapper = document.createElement("label");
  wrapper.className = "choice";
  wrapper.innerHTML = '<input type="checkbox" value="' + value + '"><span>' + label + '</span>';
  wrapper.firstChild.checked = checked;
  parent.append(wrapper);
}

for (const d of [1, 2, 4, 8, 16]) {
  makeChoice($("#durations"), d, '<svg data-glyph="note' + d + '"></svg>' + music.fraction(d), d === 4 || d === 8);
}
for (const [clef, octaves] of Object.entries(music.clefs)) {
  for (const o of octaves) {
    makeChoice($("#" + clef + "Octaves"), o, music.octaves[o],
      clef === "treble" ? o === 4 || o === 5 : o === 3);
  }
}
document.querySelectorAll("[data-glyph]").forEach(music.drawIcon);
const selected = group => Array.from(document.querySelectorAll("#" + group + " input:checked"), input => +input.value);

function getSettings() {
  const durations = selected("durations");
  const ranges = [];
  let invalidClef = false;
  for (const clef of Object.keys(music.clefs)) {
    const active = $("#" + clef).checked;
    const group = $("#" + clef + "Octaves");
    group.closest(".row").classList.toggle("inactive", !active);
    group.querySelectorAll("input").forEach(box => box.disabled = !active);
    if (!active) continue;
    const octaves = selected(group.id);
    if (!octaves.length) invalidClef = true;
    for (const octave of octaves) ranges.push({clef, octave});
  }
  let error = "";
  if (!bpm.validity.valid) error = "Введите целый темп от 20 до 300 ударов в минуту.";
  else if (!durations.length) error = "Выберите хотя бы одну длительность.";
  else if (invalidClef) error = "Выберите октаву для каждого включённого ключа.";
  else if (!ranges.length) error = "Выберите хотя бы один ключ.";
  $("#validation").textContent = error;
  $("#validation").hidden = !error;
  $("#start").disabled = !!error;
  return error ? null : {durations, ranges, whole: music.wholeMs(+bpm.value)};
}

function resetChord() {
  chord = note.tones ? {voices: new Map(), mistake: false, scored: false, finished: false} : null;
}

function keyFor(number) {
  return keys.children[keyOffsets.indexOf(number % 12)];
}

function showCaption(visible) {
  caption.hidden = !visible;
  for (const key of keys.children) key.classList.remove("target-key");
  if (visible) for (const pitch of pitches) keyFor(pitch).classList.add("target-key");
}

function showNote(next) {
  note = next;
  const tones = note.tones || [note];
  pitches = tones.map(music.pitch);
  resetChord();
  showCaption(!session);
  const anchor = music.drawStaff($("#staff"), note);
  annotation.style.left = anchor.x + "%";
  annotation.style.setProperty("--anchor", anchor.y + "%");
  annotation.classList.toggle("chord", !!chord);
  const treble = note.clef === "treble";
  annotation.classList.toggle("treble", treble);
  $("#symbol").textContent = note.symbol || "";
  $("#name").textContent = note.name || music.toneName(note);
  $("#chordNotes").textContent = chord ? tones.map(music.toneName).join(" – ") : "";
  for (const key of keys.children) {
    for (const animation of key.getAnimations({subtree: true})) animation.cancel();
    if (chord) key.setAttribute("aria-pressed", "false");
    else key.removeAttribute("aria-pressed");
  }
  $("#octave").textContent = treble ? music.octaves[note.octave].toLowerCase() : music.octaveName(note.octave);
  $("#fraction").textContent = music.fraction(note.duration);
}

function resetTimeline() {
  $("#target").style.width = 100 / note.duration + "%";
  cursor.style.left = "0%";
  cursor.classList.remove("over");
  updatePlayButton();
}

function preview() {
  stopNoteExample();
  const config = getSettings();
  if (!config) {
    updatePlayButton();
    return;
  }
  const range = config.ranges.find(r => r.clef === note?.clef && r.octave === note.octave)
    || config.ranges.find(r => r.octave === 4) || config.ranges[0];
  const duration = config.durations.includes(note?.duration) ? note.duration : config.durations[0];
  showNote(range.clef === "bass" ? music.triad(note?.symbol || "C", range.octave, duration)
    : {...range, degree: note?.degree ?? 4, duration});
  resetTimeline();
}

settings.addEventListener("input", preview);
function adjustTempo(delta) {
  bpm.value = Math.max(20, Math.min(300, Math.round(+bpm.value || 120) + delta));
  preview();
}
$("#slower").onclick = () => adjustTempo(-1);
$("#faster").onclick = () => adjustTempo(1);

function nextNote() {
  const pick = list => list[Math.floor(Math.random() * list.length)];
  const range = pick(session.ranges);
  if (range.clef === "bass") {
    showNote(music.triad(pick(music.chords), range.octave, pick(session.durations)));
    return;
  }
  const accidental = ++session.noteNumber % 4 === 0 ? pick([1, -1]) : 0;
  showNote({...range, degree: Math.floor(Math.random() * 7), duration: pick(session.durations), accidental});
}

function noteReady() {
  resetTimeline();
  hintTimer = setTimeout(() => { showCaption(true); }, hintDelayMs);
  if (repeatButton.getAttribute("aria-pressed") === "true") beginSeries();
}

function showPhase(phase) {
  repeat.phase = phase;
  stage.dataset.phase = phase;
  const [icon, label] = cues[phase];
  const silent = phase === "listen" && (!soundEnabled || !audio);
  $("#repeatCue use").setAttribute("href", "#" + (silent ? "muted" : icon));
  $("#repeatCue span").textContent = silent ? "Смотри" : label;
  Array.from(attempts.children).forEach((item, i) => {
    const result = repeat.results[i];
    const current = i === repeat.results.length && (!repeat.result || phase === "release");
    item.className = result || (current ? "current" : "");
    item.textContent = result ? cues[result][2] : "";
    item.title = (i + 1) + " из 3 · " + (result ? cues[result][1] : current ? "Сейчас" : "Впереди");
    item.setAttribute("aria-label", item.title);
  });
  updatePlayButton();
}

function beginSeries() {
  stopNoteExample();
  clearHeld();
  resetChord();
  repeat = {results: []};
  repeatCue.hidden = attempts.hidden = false;
  showPhase("ready");
  repeat.timer = setTimeout(demonstrate, 1000);
}

function endSeries() {
  if (!repeat) return;
  clearTimeout(repeat.timer);
  repeat.demo?.cancel();
  stopNoteExample();
  repeat = null;
  delete stage.dataset.phase;
  repeatCue.hidden = attempts.hidden = true;
}

function demonstrate() {
  clearTimeout(repeat.timer);
  repeat.demo?.cancel();
  // Replaying after a mistake must also release any latched wrong keys.
  clearHeld();
  repeat.result = null;
  resetTimeline();
  showPhase("listen");
  if (document.hidden) return;
  playExample();
  // Keep the demonstration separate from the player's clock and score.
  const demo = cursor.animate({left: ["0%", 100 / note.duration + "%"]}, session.whole / note.duration);
  repeat.demo = demo;
  demo.onfinish = () => {
    if (repeat?.demo !== demo) return;
    repeat.demo = null;
    showPhase("respond");
  };
}

function acceptsInput() {
  return session && !noteFade && (!repeat || ["respond", "retry", "hold"].includes(repeat.phase));
}

function advanceExercise() {
  if (!repeat) return changeNote();
  clearHeld();
  resetChord();
  repeat.results.push(repeat.result);
  showPhase(repeat.result);
  if (repeat.results.length === attempts.children.length) {
    changeNote();
    return;
  }
  repeat.mistake = repeat.scored = false;
  repeat.timer = setTimeout(demonstrate, transitionMs);
}

repeatButton.onclick = event => {
  if (event.detail) repeatButton.blur();
  const enabled = repeatButton.getAttribute("aria-pressed") !== "true";
  repeatButton.setAttribute("aria-pressed", String(enabled));
  if (!session || noteFade) return;
  if (enabled) {
    unlockAudio();
    beginSeries();
  } else {
    const completed = !!repeat.result;
    endSeries();
    if (completed) changeNote();
    else resetTimeline();
  }
};

function stopNoteExample() {
  stopExample?.();
  stopExample = null;
}

function updatePlayButton() {
  const holding = !!playing || !!chord?.voices.size || !!(session && chord?.finished);
  repeatButton.disabled = holding || !!noteFade;
  playNoteButton.disabled = !soundEnabled || !!noteFade || holding || !!repeat?.result || $("#start").disabled;
  playNoteButton.title = soundEnabled ? (chord ? "Прослушать аккорд (пробел)" : "Прослушать ноту (пробел)")
    : "Включите звук, чтобы прослушать задание";
}

playNoteButton.onclick = () => {
  unlockAudio();
  if (repeat) demonstrate();
  else playExample();
};

function playExample() {
  stopNoteExample();
  if (!soundEnabled || !audio) return;
  const whole = session?.whole ?? music.wholeMs(+bpm.value);
  const duration = whole / note.duration;
  const start = audio.currentTime;
  const stops = pitches.map(pitch => playTone(pitch, 88, duration, start));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const progress = $(".preview-progress").animate(
    {transform: [reduced ? "scaleX(1)" : "scaleX(0)", "scaleX(1)"]}, duration
  );
  stopExample = () => {
    progress.cancel();
    stops.forEach(stop => stop?.());
  };
}

function fadeNotation(from, to, done, duration = transitionMs / 2) {
  const fade = $(".notation").animate({opacity: [from, to]}, {
    duration, easing: "ease-in-out", fill: "forwards"
  });
  noteFade = fade;
  fade.onfinish = () => {
    if (noteFade !== fade) return;
    fade.cancel();
    noteFade = null;
    done();
  };
}

function changeNote() {
  clearTimeout(hintTimer);
  repeatButton.disabled = true;
  playNoteButton.disabled = true;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    // Keep the same pause without changing opacity.
    fadeNotation(1, 1, () => {
      nextNote();
      noteReady();
    }, transitionMs);
    return;
  }
  fadeNotation(1, 0, () => {
    nextNote();
    fadeNotation(0, 1, noteReady);
  });
}

function score(category) {
  const counter = $("#" + category);
  counter.textContent = ++session.scores[category];
  document.querySelectorAll(".score.recent").forEach(el => el.classList.remove("recent"));
  counter.parentElement.classList.add("recent");
}

function unlockAudio() {
  if (!soundEnabled || !window.AudioContext) return;
  audio ??= new AudioContext({latencyHint: "interactive"});
  if (audio.state === "suspended") audio.resume();
}

function playTone(number, velocity, durationMs, start) {
  if (!soundEnabled || !audio) return;
  return synthesizeTone(audio, number, velocity, durationMs, start);
}

// Schedule the example on the audio clock. Player notes end on key release.
function synthesizeTone(context, number, velocity, durationMs, now = context.currentTime) {
  const example = durationMs != null;
  const seconds = example ? durationMs / 1000 : Infinity;
  const end = now + seconds;
  const frequency = 440 * 2 ** ((number - 69) / 12);
  const output = context.createGain();
  output.connect(context.destination);
  const peak = 0.13 * Math.sqrt(velocity / 127);
  output.gain.setValueAtTime(0, now);
  output.gain.linearRampToValueAtTime(peak, now + 0.006);
  if (example) {
    output.gain.setValueAtTime(peak, end - Math.min(0.025, seconds * 0.2));
    output.gain.linearRampToValueAtTime(0, end);
  }
  const voices = [1, 0.46, 0.23, 0.12, 0.07, 0.04].map((level, i) => {
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.frequency.value = frequency * (i + 1);
    gain.gain.setValueAtTime(level, now);
    gain.gain.exponentialRampToValueAtTime(level * 0.32, now + 0.4 / (i + 1));
    // Keep the fundamental audible even for a whole note at 20 BPM.
    const sustain = i === 0 && example ? 0.12 : 0.0001;
    gain.gain.exponentialRampToValueAtTime(sustain, now + 12 / (i + 1));
    osc.connect(gain).connect(output);
    osc.start(now);
    if (example) osc.stop(end);
    return osc;
  });
  voices[0].onended = () => output.disconnect();
  return () => {
    const time = context.currentTime;
    if (time >= end) return;
    if (output.gain.cancelAndHoldAtTime) output.gain.cancelAndHoldAtTime(time);
    else output.gain.cancelScheduledValues(time);
    output.gain.setTargetAtTime(0, time, example ? 0.003 : 0.026);
    for (const osc of voices) osc.stop(Math.min(end, time + (example ? 0.02 : 0.18)));
  };
}

function positionCursor(elapsed) {
  const ratio = elapsed / session.whole;
  cursor.style.left = Math.max(0, Math.min(100, ratio * 100)) + "%";
  cursor.classList.toggle("over", ratio > 1);
}

function finishAtLimit() {
  // Grade at the end of the scale even if the browser delivered the frame late.
  finishTiming(session.whole);
  clearHeld();
  advanceExercise();
}

function moveCursor(time) {
  const elapsed = time - playing.start;
  if (elapsed >= session.whole) {
    finishAtLimit();
    return;
  }
  positionCursor(elapsed);
  animationId = requestAnimationFrame(moveCursor);
}

function markTone(number, active) {
  keyFor(number).classList.toggle("sounding", active);
  $('#staff [data-pitch="' + number + '"]').classList.toggle("sounding", active);
}

function tryStartChord(time) {
  if (playing || chord.finished || chord.voices.size !== pitches.length) return;
  for (const number of held.values()) if (!pitches.includes(number)) return;
  playing = {start: time};
  gradePitch();
  moveCursor(time);
}

function gradePitch() {
  const attempt = repeat || chord;
  if (!attempt?.scored) {
    score(attempt?.mistake ? "wrong" : "correct");
    if (attempt) attempt.scored = true;
  }
  if (repeat) showPhase("hold");
}

function press(id, number, velocity, time) {
  if (!acceptsInput() || held.has(id)) return;
  held.set(id, number);
  if (chord?.finished) return;
  if (!pitches.includes(number)) {
    const attempt = repeat || chord;
    if (!attempt) score("wrong");
    else if (!attempt.scored) {
      attempt.mistake = true;
      if (repeat) showPhase("retry");
    }
    keyFor(number).querySelector("rect").animate({fill: ["#de4056", "#de4056", "currentColor"]}, 420);
    stage.animate([{backgroundColor:"#ffdadc"}, {backgroundColor:"transparent"}], {duration:520});
    return;
  }
  if (chord) {
    if (chord.voices.has(number)) return;
    stopNoteExample();
    chord.voices.set(number, playTone(number, velocity));
    markTone(number, true);
    if (repeat?.phase === "retry") showPhase("respond");
    tryStartChord(time);
    updatePlayButton();
    return;
  }
  if (playing) return;
  stopNoteExample();
  playing = {id, start: time, stop: playTone(number, velocity)};
  keyFor(number).classList.add("sounding");
  updatePlayButton();
  gradePitch();
  moveCursor(time);
}

function silence() {
  cancelAnimationFrame(animationId);
  if (playing && !chord) keyFor(pitches[0]).classList.remove("sounding");
  playing?.stop?.();
  playing = null;
}

function finishTiming(elapsed) {
  const timing = music.timing(elapsed, session.whole / note.duration);
  score(timing);
  if (repeat) repeat.result = repeat.mistake ? "wrong" : timing;
  silence();
  positionCursor(elapsed);
}

// Two devices can hold the same pitch. Only its last release stops the voice.
function releaseVoice(number) {
  if (!chord?.voices.has(number) || [...held.values()].includes(number)) return false;
  chord.voices.get(number)?.();
  chord.voices.delete(number);
  markTone(number, false);
  return true;
}

function release(id, time) {
  // A key-up can arrive after the deadline but before the next animation frame.
  if (playing && time - playing.start >= session.whole) {
    finishAtLimit();
    return;
  }
  const number = held.get(id);
  if (!held.delete(id) || !session || noteFade) return;
  if (!chord) {
    if (playing?.id !== id) return;
    finishTiming(time - playing.start);
    advanceExercise();
    return;
  }

  if (releaseVoice(number) && playing) {
    finishTiming(time - playing.start);
    chord.finished = true;
    if (repeat && held.size) showPhase("release");
  }
  tryStartChord(time);
  if (chord.finished && !held.size) advanceExercise();
  updatePlayButton();
}

function stopChordAudio() {
  if (!chord) return;
  for (const [number, stop] of chord.voices) {
    stop?.();
    chord.voices.set(number, null);
  }
}

function clearHeld(prefix = "") {
  for (const [id, number] of held) {
    if (!id.startsWith(prefix)) continue;
    held.delete(id);
    if (releaseVoice(number) || playing?.id === id) silence();
  }
  if (!prefix || prefix === "local") {
    for (const key of keys.querySelectorAll(".pressed")) {
      key.classList.remove("pressed");
      if (chord) key.setAttribute("aria-pressed", "false");
    }
  }
}

function clearInput(prefix = "") {
  // Losing a device or focus cancels the attempt without grading a key release.
  clearHeld(prefix);
  if (!session || noteFade || playing) return;
  if (chord?.finished) {
    if (!held.size) advanceExercise();
  } else if (acceptsInput()) {
    resetTimeline();
    if (repeat?.phase === "hold") showPhase("respond");
    if (chord) tryStartChord(performance.now());
  }
}

function toggleGame() {
  stopNoteExample();
  if (session) {
    endSeries();
    clearTimeout(hintTimer);
    showCaption(true);
    noteFade?.cancel();
    noteFade = null;
    session = null;
    clearInput();
    resetTimeline();
  } else {
    const config = getSettings();
    if (!config) return;
    unlockAudio();
    session = {...config, noteNumber: 0, scores: {correct:0, wrong:0, early:0, exact:0, late:0}};
    document.querySelectorAll(".score b").forEach(el => el.textContent = "0");
    document.querySelectorAll(".score").forEach(el => el.classList.remove("recent"));
    nextNote();
    noteReady();
  }
  settings.disabled = !!session;
  document.body.classList.toggle("running", !!session);
  $("#start span").textContent = session ? "Стоп" : "Старт";
  $("#start").title = session ? "Стоп (Enter)" : "Старт (Enter)";
  $("#start use").setAttribute("href", session ? "#stop" : "#play");
}
$("#start").onclick = toggleGame;
$("#volume").onclick = () => {
  soundEnabled = !soundEnabled;
  if (soundEnabled) unlockAudio();
  else {
    stopNoteExample();
    stopChordAudio();
    if (playing) {
      playing.stop?.();
      playing.stop = null;
    }
  }
  $("#volume use").setAttribute("href", soundEnabled ? "#sound" : "#muted");
  $("#volume").title = soundEnabled ? "Выключить звук" : "Включить звук";
  $("#volume").setAttribute("aria-label", $("#volume").title);
  if (repeat?.phase === "listen") {
    if (soundEnabled) demonstrate();
    else showPhase("listen");
  }
  updatePlayButton();
};

// Each input and channel owns its own key-up, even if several play the same pitch.
function midiMessage(event) {
  const [status, number, velocity] = event.data;
  const type = status & 0xf0;
  const id = "midi:" + event.currentTarget.id + ":" + (status & 15) + ":" + number;
  if (type === 0x90 && velocity > 0) press(id, number, velocity, event.timeStamp);
  else if (type === 0x80 || type === 0x90) release(id, event.timeStamp);
  else if (type === 0xb0 && (number === 120 || number === 123)) {
    clearInput("midi:" + event.currentTarget.id + ":" + (status & 15) + ":");
  }
}

function notice(message) {
  $("#notice").hidden = !message;
  $("#notice").textContent = message;
}
function syncInputs() {
  const inputs = [...midiAccess.inputs.values()].filter(port => port.state === "connected");
  for (const input of inputs) input.onmidimessage = midiMessage;
  $("#midi").classList.toggle("connected", !!inputs.length);
  $("#midi span").textContent = inputs.length ? "MIDI подключено" : "Подключить MIDI";
  $("#midi").setAttribute("aria-label", $("#midi span").textContent);
  $("#midi").title = inputs.map(i => i.name).join(", ");
  notice(inputs.length ? "" : "MIDI-клавиатура не найдена. Подключите устройство или используйте клавиши A S D F G H J.");
}
async function connectMidi() {
  if (!navigator.requestMIDIAccess) {
    notice("Web MIDI недоступен. Откройте тренажёр в Chrome на localhost или по HTTPS. Можно играть клавишами A S D F G H J.");
    return;
  }
  $("#midi").disabled = true;
  try {
    midiAccess ??= await navigator.requestMIDIAccess();
    midiAccess.onstatechange = ({port}) => {
      if (port.type !== "input") return;
      if (port.state === "disconnected") {
        port.onmidimessage = null;
        clearInput("midi:" + port.id + ":");
      }
      syncInputs();
    };
    syncInputs();
  } catch {
    notice("Нет доступа к MIDI. Разрешите его в настройках браузера и нажмите «Подключить MIDI» ещё раз.");
  } finally {
    $("#midi").disabled = false;
  }
}
$("#midi").onclick = connectMidi;
if (navigator.requestMIDIAccess && navigator.permissions) {
  navigator.permissions.query({name:"midi"}).then(p => {
    if (p.state === "granted") connectMidi();
  }).catch(() => {});
}

function updateLocalKey(i) {
  const active = [...held].some(([id, number]) => id.startsWith("local:") && number % 12 === keyOffsets[i]);
  keys.children[i].classList.toggle("pressed", active);
  if (chord) keys.children[i].setAttribute("aria-pressed", String(active));
}
function localPress(i, id, event) {
  if (!acceptsInput()) return;
  // One row of keys covers the whole chord, even when it crosses C.
  const number = pitches.find(p => p % 12 === keyOffsets[i]) ?? pitches[0] - pitches[0] % 12 + keyOffsets[i];
  press(id, number, 96, event.timeStamp);
  updateLocalKey(i);
}
function localRelease(i, id, event) {
  release(id, event.timeStamp);
  updateLocalKey(i);
}
const keyMapping = $("#instructions .mapping");
keyCodes.forEach((code, i) => {
  const button = document.createElement("button");
  const black = i >= 7;
  const degree = black ? blackKeys[i - 7] : i;
  const shortcut = document.createElement("kbd");
  shortcut.textContent = code.slice(-1);
  button.append(shortcut);
  if (black) button.className = "black";
  button.style.setProperty("--position", degree + (black ? 1 : 0));
  const face = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  face.setAttribute("aria-hidden", "true");
  face.innerHTML = '<rect width="100%" height="100%" rx="4"/>';
  button.append(face);
  let pressedChord;
  button.onpointerdown = e => {
    pressedChord = acceptsInput() || chord?.finished ? chord : null;
    if (e.button !== 0 || chord) return;
    button.setPointerCapture(e.pointerId);
    localPress(i, "local:pointer:" + e.pointerId, e);
  };
  button.onpointerup = e => {
    if (!chord) localRelease(i, "local:pointer:" + e.pointerId, e);
  };
  button.onclick = e => {
    // A long press can outlive the exercise that received the pointer-down.
    if (!chord || (e.detail && pressedChord !== chord)) return;
    const id = "local:latch:" + i;
    if (held.has(id)) localRelease(i, id, e);
    else localPress(i, id, e);
  };
  button.onlostpointercapture = e => {
    if (chord) return;
    const id = "local:pointer:" + e.pointerId;
    if (held.has(id)) clearInput(id);
    updateLocalKey(i);
  };
  keys.append(button);
  if (!keyMapping) return;
  const hint = document.createElement("div");
  hint.className = button.className;
  hint.style.gridColumn = (degree * 2 + (black ? 2 : 1)) + " / span 2";
  const label = document.createElement("span");
  label.textContent = music.noteName(degree, black ? 1 : 0);
  hint.append(label, shortcut.cloneNode(true));
  keyMapping.append(hint);
});

$("#toggleKeys").onclick = () => {
  if (!keys.hidden) clearInput("local");
  keys.hidden = !keys.hidden;
  $("#toggleKeys").setAttribute("aria-expanded", String(!keys.hidden));
};
function isChrome(browser) {
  const brands = browser.userAgentData?.brands;
  if (brands?.length) return brands.some(({brand}) => brand === "Google Chrome");
  const ua = browser.userAgent;
  return /\b(Chrome|CriOS)\//.test(ua)
    && !/\b(Edg|EdgA|EdgiOS|OPR|YaBrowser|SamsungBrowser|Vivaldi|Chromium|Electron)\/|; wv\)/.test(ua)
    && !browser.brave;
}

const welcome = $("#welcome");
const guide = $("#instructions");
$("#guide").onclick = () => guide.showModal();
$("#close").onclick = () => guide.close();
guide.onclick = e => {
  if (e.target !== guide) return;
  const box = guide.getBoundingClientRect();
  if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) guide.close();
};
window.addEventListener("keydown", e => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing || welcome.open || guide.open) return;
  const space = e.code === "Space";
  if (space || e.code === "Enter" || e.code === "NumpadEnter") {
    if (space && e.target.matches("input")) return;
    if (!space && e.target.matches("nav button, .stepper button, #repeat")) return;
    e.preventDefault();
    if (!e.repeat) (space ? playNoteButton : $("#start")).click();
    return;
  }
  if (e.target === bpm) return;
  const i = keyCodes.indexOf(e.code);
  if (i !== -1 && !e.repeat) localPress(i, "local:" + e.code, e);
});
window.addEventListener("keyup", e => {
  const i = keyCodes.indexOf(e.code);
  if (i !== -1) localRelease(i, "local:" + e.code, e);
});
window.addEventListener("blur", () => clearInput("local"));
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (repeat?.demo) {
      repeat.demo.cancel();
      repeat.demo = null;
    }
    stopNoteExample();
    clearInput();
  } else if (repeat?.phase === "listen") demonstrate();
});
preview();
$("#chromeHint").hidden = isChrome(navigator);
welcome.showModal();
