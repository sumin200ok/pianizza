"use strict";

const $ = selector => document.querySelector(selector);
const settings = $("#settings");
const bpm = $("#bpm");
const keys = $("#keys");
const cursor = $("#cursor");
const caption = $(".caption");
const transitionMs = 1500;
const hintDelayMs = 2000;
const playNoteButton = $("#playNote");
const keyCodes = [..."ASDFGHJWETYU"].map(letter => "Key" + letter);
const blackKeys = [0, 1, 3, 4, 5]; // Degree to the left of each black key.
const keyOffsets = [...music.semitones, ...blackKeys.map(degree => music.semitones[degree] + 1)];
const held = new Set();
let session = null;
let note;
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

function showNote(next) {
  note = next;
  caption.hidden = !!session;
  const anchor = music.drawStaff($("#staff"), note);
  caption.style.left = anchor.x + "%";
  caption.style.top = anchor.y + "%";
  $("#name").textContent = music.noteName(note.degree, note.accidental);
  blackKeys.forEach((degree, i) => {
    keys.children[7 + i].firstChild.textContent = note.accidental < 0
      ? music.noteName(degree + 1, -1) : music.noteName(degree, 1);
  });
  $("#octave").textContent = music.octaveName(note.octave);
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
  showNote({...range, degree: note?.degree ?? 4, duration});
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
  const accidental = ++session.noteNumber % 4 === 0 ? pick([1, -1]) : 0;
  showNote({...pick(session.ranges), degree: Math.floor(Math.random() * 7), duration: pick(session.durations), accidental});
}

function noteReady() {
  resetTimeline();
  hintTimer = setTimeout(() => { caption.hidden = false; }, hintDelayMs);
}

function stopNoteExample() {
  stopExample?.();
  stopExample = null;
}

function updatePlayButton() {
  playNoteButton.disabled = !soundEnabled || !!noteFade || !!playing || $("#start").disabled;
  playNoteButton.title = soundEnabled ? "Прослушать ноту (пробел)" : "Включите звук, чтобы прослушать ноту";
}

playNoteButton.onclick = () => {
  unlockAudio();
  stopNoteExample();
  const pitch = music.midi(note.octave, note.degree, note.accidental);
  const whole = session?.whole ?? music.wholeMs(+bpm.value);
  stopExample = playTone(pitch, 88, whole / note.duration);
};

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

function playTone(number, velocity, durationMs) {
  if (!soundEnabled || !audio) return;
  return synthesizeTone(audio, number, velocity, durationMs);
}

// Schedule the example on the audio clock. Player notes end on key release.
function synthesizeTone(context, number, velocity, durationMs) {
  const now = context.currentTime;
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

function moveCursor() {
  const elapsed = performance.now() - playing.start;
  positionCursor(elapsed);
  if (elapsed <= session.whole) animationId = requestAnimationFrame(moveCursor);
}

function press(id, number, velocity, time) {
  if (!session || noteFade || held.has(id)) return;
  held.add(id);
  if (number !== music.midi(note.octave, note.degree, note.accidental)) {
    score("wrong");
    $(".stage").animate([{backgroundColor:"#ffdadc"}, {backgroundColor:"transparent"}], {duration:520});
    return;
  }
  if (playing) return;
  stopNoteExample();
  playing = {id, start: time, stop: playTone(number, velocity)};
  updatePlayButton();
  score("correct");
  moveCursor();
}

function silence() {
  cancelAnimationFrame(animationId);
  playing?.stop?.();
  playing = null;
}

function release(id, time) {
  held.delete(id);
  if (playing?.id !== id) return;
  const elapsed = time - playing.start;
  score(music.timing(elapsed, session.whole / note.duration));
  silence();
  positionCursor(elapsed);
  changeNote();
}

function clearInput(prefix = "") {
  for (const id of held) if (id.startsWith(prefix)) held.delete(id);
  if (playing?.id.startsWith(prefix)) {
    silence();
    resetTimeline();
  }
  if (!prefix || prefix === "local") keys.querySelectorAll(".pressed").forEach(k => k.classList.remove("pressed"));
}

function toggleGame() {
  stopNoteExample();
  if (session) {
    clearTimeout(hintTimer);
    caption.hidden = false;
    noteFade?.cancel();
    noteFade = null;
    clearInput();
    session = null;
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
    if (playing) {
      playing.stop?.();
      playing.stop = null;
    }
  }
  $("#volume use").setAttribute("href", soundEnabled ? "#sound" : "#muted");
  $("#volume").title = soundEnabled ? "Выключить звук" : "Включить звук";
  $("#volume").setAttribute("aria-label", $("#volume").title);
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

function localPress(i, id, event) {
  if (!session || noteFade) return;
  keys.children[i].classList.add("pressed");
  // B sharp and C flat sound in the neighbouring octave.
  const pitch = music.midi(note.octave, note.degree, note.accidental);
  press(id, pitch - pitch % 12 + keyOffsets[i], 96, event.timeStamp);
}
function localRelease(i, id, event) {
  keys.children[i].classList.remove("pressed");
  release(id, event.timeStamp);
}
keyCodes.forEach((code, i) => {
  const button = document.createElement("button");
  const black = i >= 7;
  const degree = black ? blackKeys[i - 7] : i;
  const label = music.noteName(degree, black ? 1 : 0);
  button.innerHTML = '<span>' + label + '</span><kbd>' + code.slice(-1) + '</kbd>';
  if (black) button.className = "black";
  button.style.gridColumn = (degree * 2 + (black ? 2 : 1)) + " / span 2";
  button.onpointerdown = e => {
    if (e.button !== 0) return;
    button.setPointerCapture(e.pointerId);
    localPress(i, "local:pointer:" + e.pointerId, e);
  };
  button.onpointerup = e => localRelease(i, "local:pointer:" + e.pointerId, e);
  button.onlostpointercapture = e => {
    const id = "local:pointer:" + e.pointerId;
    if (held.has(id)) clearInput(id);
    button.classList.remove("pressed");
  };
  keys.append(button);
  const hint = document.createElement("div");
  hint.className = button.className;
  hint.style.gridColumn = button.style.gridColumn;
  hint.innerHTML = button.innerHTML;
  $(".mapping").append(hint);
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
    if (!space && e.target.matches("nav button, .stepper button")) return;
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
    stopNoteExample();
    clearInput();
  }
});
preview();
$("#chromeHint").hidden = isChrome(navigator);
welcome.showModal();
