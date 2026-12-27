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

  function drawStaff(svg, {clef, octave, degree, duration, accidental = 0}) {
    const step = position(clef, octave, degree);
    const y = -125 * step;
    // Leave room for the tall ascender of the flat and both ends of the sharp.
    const top = Math.min(-1000, y - (accidental ? 500 : 245));
    const bottom = Math.max(1000, y + (accidental > 0 ? 410 : 245));
    const width = (bottom - top) * 2.5;
    const left = -width / 2 + 20;
    const path = (key, x, y) => '<path transform="translate(' + x + ' ' + y + ')" d="' + glyphs[key] + '"/>';
    const line = (x, y, length, thickness) =>
      '<rect x="' + x + '" y="' + (y - thickness/2) + '" width="' + length + '" height="' + thickness + '"/>';
    svg.setAttribute("viewBox", [left - 20, top, width, bottom - top].join(" "));
    svg.setAttribute("aria-label", [
      clef === "treble" ? "Скрипичный ключ" : "Басовый ключ",
      noteName(degree, accidental), octaveName(octave), fraction(duration)
    ].join(", "));
    const head = duration === 1 ? "whole" : duration === 2 ? "half" : "black";
    const halfWidth = head === "whole" ? 211 : 147.5;
    // End the staff just beyond the head, leaving room for upward flags.
    const noteX = -width * 0.10;
    const right = noteX + (step < 0 && duration >= 8 ? 420 : halfWidth + 110);
    const parts = [];
    for (let i = -2; i <= 2; i++) parts.push(line(left, i * 250, right - left, 14));
    parts.push(path(clef, left + 190, clef === "treble" ? 250 : -250));
    const ledgerWidth = 2 * halfWidth + 200;
    for (const n of ledgerLines(step)) parts.push(line(noteX - ledgerWidth / 2, -125 * n, ledgerWidth, 22));
    parts.push('<g fill="var(--blue)" transform="translate(' + noteX + ' 0)">');
    if (accidental) {
      const gap = Math.abs(step) >= 6 ? 150 : 75;
      const sign = accidental > 0 ? "sharp" : "flat";
      const signWidth = accidental > 0 ? 249 : 226;
      parts.push(path(sign, -halfWidth - gap - signWidth, y));
    }
    parts.push(path(head, -halfWidth, y));
    if (duration !== 1) {
      const up = step < 0;
      const x = up ? halfWidth - 30 : -halfWidth;
      // Stems on distant ledger lines reach at least the middle line.
      const end = up ? Math.min(0, y - 875) : Math.max(0, y + 875);
      const join = y + (up ? -42 : 42);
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
  return { names, semitones, noteName, octaves, octaveName, clefs, midi, fraction, wholeMs, timing, position, ledgerLines, drawStaff, drawIcon };
})();
