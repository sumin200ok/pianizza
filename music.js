"use strict";

const music = (() => {
  const names = ["До", "Ре", "Ми", "Фа", "Соль", "Ля", "Си"];
  const semitones = [0, 2, 4, 5, 7, 9, 11];
  const octaves = ["Субконтроктава", "Контроктава", "Большая", "Малая", "Первая", "Вторая", "Третья"];
  const octaveName = octave => octaves[octave].toLowerCase() + (octave < 2 ? "" : " октава");
  const clefs = { treble: [3, 4, 5, 6], bass: [1, 2, 3, 4] };
  const midi = (octave, degree, accidental = 0) => (octave + 1) * 12 + semitones[degree] + accidental;
  const noteName = (degree, accidental = 0) => names[degree] + (accidental > 0 ? "♯" : accidental < 0 ? "♭" : "");
  const fraction = duration => duration === 1 ? "1" : "1/" + duration;
  const wholeMs = bpm => 240000 / bpm;
  const chords = ["C", "F", "G", "Am", "Dm", "Em", "D", "A", "E", "Cm", "Gm", "Fm"];
  const pitch = tone => midi(tone.octave, tone.degree, tone.accidental);
  const toneName = tone => noteName(tone.degree, tone.accidental);

  function triad(symbol, octave, duration) {
    const root = "CDEFGAB".indexOf(symbol[0]);
    const minor = symbol.endsWith("m");
    // Spell by diatonic thirds first, then adjust the pitch (e.g. C minor uses E♭).
    const tones = [0, minor ? 3 : 4, 7].map((interval, i) => {
      const step = root + i * 2;
      const degree = step % 7;
      const register = octave + Math.floor(step / 7);
      const accidental = midi(octave, root) + interval - midi(register, degree);
      return {octave: register, degree, accidental};
    });
    const name = names[root] + (minor ? " минор" : " мажор");
    return {clef: "bass", octave, duration, symbol, name, tones};
  }

  function timing(elapsed, expected) {
    const tolerance = Math.max(40, expected * 0.1);
    if (elapsed < expected - tolerance) return "early";
    if (elapsed > expected + tolerance) return "late";
    return "exact";
  }

  // Positions are diatonic steps from the middle line (B4 or D3).
  function position(clef, octave, degree) {
    return 7 * octave + degree - (clef === "treble" ? 34 : 22);
  }

  function ledgerLines(step) {
    const lines = [];
    for (let i = 6; i <= Math.abs(step); i += 2) lines.push(i * Math.sign(step));
    return lines;
  }

  function drawStaff(svg, note) {
    const {clef, octave, duration} = note;
    const tones = note.tones || [note];
    const steps = tones.map(t => position(clef, t.octave, t.degree));
    const ys = steps.map(step => -125 * step);
    const low = ys[0], high = ys.at(-1);
    const y = (low + high) / 2;
    const up = y > 0;
    const end = up ? Math.min(0, high - 875) : Math.max(0, low + 875);
    const stemEnd = duration === 1 ? 0 : end;
    const top = Math.min(-1000, stemEnd - 35, ...tones.map((t, i) => ys[i] - (t.accidental ? 500 : 245)));
    const bottom = Math.max(1000, stemEnd + 35, ...tones.map((t, i) => ys[i] + (t.accidental > 0 ? 410 : 245)));
    const width = (bottom - top) * 2.5;
    const left = -width / 2 + 20;
    const path = (key, x, y) => '<path transform="translate(' + x + ' ' + y + ')" d="' + glyphs[key] + '"/>';
    const line = (x, y, length, thickness) =>
      '<rect x="' + x + '" y="' + (y - thickness/2) + '" width="' + length + '" height="' + thickness + '"/>';
    svg.setAttribute("viewBox", [left - 20, top, width, bottom - top].join(" "));
    svg.setAttribute("aria-label", [
      clef === "treble" ? "Скрипичный ключ" : "Басовый ключ",
      note.symbol, tones.map(toneName).join(" – "), octaveName(octave), fraction(duration)
    ].filter(Boolean).join(", "));
    const head = duration === 1 ? "whole" : duration === 2 ? "half" : "black";
    const halfWidth = head === "whole" ? 211 : 147.5;
    // End the staff just beyond the head, leaving room for upward flags.
    const noteX = -width * 0.10;
    const right = noteX + (up && duration >= 8 ? 420 : halfWidth + 110);
    const parts = [];
    for (let i = -2; i <= 2; i++) parts.push(line(left, i * 250, right - left, 14));
    parts.push(path(clef, left + 190, clef === "treble" ? 250 : -250));
    const ledgerWidth = 2 * halfWidth + 200;
    for (const n of new Set(steps.flatMap(ledgerLines))) parts.push(line(noteX - ledgerWidth / 2, -125 * n, ledgerWidth, 22));
    parts.push('<g fill="var(--blue)" transform="translate(' + noteX + ' 0)">');
    tones.forEach((tone, i) => {
      parts.push('<g data-pitch="' + pitch(tone) + '">');
      if (tone.accidental) {
        const gap = Math.abs(steps[i]) >= 6 ? 150 : 75;
        const sharp = tone.accidental > 0;
        parts.push(path(sharp ? "sharp" : "flat", -halfWidth - gap - (sharp ? 249 : 226), ys[i]));
      }
      parts.push(path(head, -halfWidth, ys[i]), "</g>");
    });
    if (duration !== 1) {
      const x = up ? halfWidth - 30 : -halfWidth;
      const join = up ? low - 42 : high + 42;
      parts.push('<rect x="' + x + '" y="' + Math.min(join, end) + '" width="30" height="' + Math.abs(join - end) + '"/>');
      if (duration >= 8) {
        const flag = (duration === 8 ? "eighth" : "sixteenth") + (up ? "Up" : "Down");
        parts.push(path(flag, x, end));
      }
    }
    parts.push("</g>");
    svg.innerHTML = parts.join("");
    // Relative coordinates stay aligned when the SVG scales or adds ledger lines.
    return { x: 50 + 100 * right / width, y: 100 * (y - top) / (bottom - top) };
  }

  function drawIcon(svg) {
    const key = svg.dataset.glyph;
    const boxes = {
      treble: "-270 -1150 1210 1860", bass: "-130 -490 950 1340",
      note1: "-170 -530 800 1060", note2: "-225 -895 800 1060",
      note4: "-234 -895 800 1060", note8: "-117 -895 800 1060", note16: "-110 -895 800 1060"
    };
    svg.setAttribute("viewBox", boxes[key]);
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = '<path fill="currentColor" d="' + glyphs[key] + '"/>';
  }
  return { names, semitones, noteName, octaves, octaveName, clefs, midi, fraction, wholeMs, timing, position, ledgerLines, drawStaff, drawIcon,
    chords, triad, pitch, toneName };
})();
