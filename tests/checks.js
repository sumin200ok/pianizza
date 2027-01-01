"use strict";

// Serve the project root and open /tests/ in a browser. No MIDI device required.
window.addEventListener("load", async () => {
  const result = document.querySelector("#result");
  const frame = document.querySelector("iframe").contentWindow;
  const get = selector => frame.document.querySelector(selector);
  let count = 0;
  function verify(ok, message) {
    if (!ok) throw new Error(message);
    count++;
  }

  try {
    verify(get("#keys").children.length === 12, "Экранная клавиатура содержит 12 клавиш");
    verify(get("#instructions .mapping")?.children.length === 12, "Схема клавиш в справке загружена полностью");
    verify(get("#welcome").open, "Подсказки при загрузке страницы");
    verify(get("#chromeHint").hidden === frame.isChrome(frame.navigator), "Подсказка о Chrome");
    verify(frame.isChrome({userAgentData: {brands: [{brand: "Google Chrome"}]}}), "Chrome");
    verify(!frame.isChrome({userAgentData: {brands: [{brand: "Chromium"}, {brand: "Microsoft Edge"}]}}), "Edge");
    verify(frame.isChrome({userAgent: "Chrome/130.0 Safari/537.36"}), "Chrome без Client Hints");
    verify(!frame.isChrome({userAgent: "Chrome/130.0 Safari/537.36 OPR/115.0"}), "Opera");
    verify(!frame.isChrome({userAgent: "Firefox/130.0"}), "Firefox");
    get("#welcome button").click();
    verify(!get("#welcome").open && !get("#settings").disabled, "Закрытие без старта игры");
    verify(get("#octave").textContent === "первая", "Короткая подпись октавы в скрипичном ключе");
    const keyHint = get("#keys");
    verify(keyHint.textContent === "ASDFGHJWETYU" && !get("#keys [title]"), "На клавишах только буквы управления");
    verify(get("#instructions .mapping span").textContent === "До", "В справке остались названия нот");
    verify(keyHint.children.length === 12 && keyHint.querySelectorAll(".black").length === 5, "На схеме одна октава");
    verify(music.octaveName(1) === "контроктава", "Подпись контроктавы");

    get("#toggleKeys").click();
    verify(keyHint.hidden, "Скрытие клавиатуры");
    get("#toggleKeys").click();
    verify(!keyHint.hidden && get("#keys .target-key"), "Возврат клавиатуры с текущей подсказкой");
    const iframe = document.querySelector("iframe");
    const originalWidth = iframe.width;
    for (const width of [320, 351, 375, 381, 481, 671, 720, 721, 960]) {
      iframe.width = width;
      const listen = get("#playNote");
      const listenBox = listen.getBoundingClientRect();
      const startBox = get("#start").getBoundingClientRect();
      const repeatBox = get("#repeat").getBoundingClientRect();
      verify(startBox.left >= 0 && startBox.right < listenBox.left && listenBox.right < repeatBox.left
        && repeatBox.right <= width && listen.scrollWidth <= listen.clientWidth
        && get("#repeat").scrollWidth <= get("#repeat").clientWidth, "Кнопки тренировки помещаются при ширине " + width);
      for (const [clef, octave, degree, duration, accidental] of [
        ["treble", 4, 4, 16, 1], ["bass", 2, 4, 8, -1],
        ["bass", 1, 0, 1, 0], ["treble", 6, 6, 2, 0], ["treble", 3, 0, 8, -1]
      ]) {
        frame.showNote({clef, octave, degree, duration, accidental});
        const head = get("#staff g").querySelectorAll("path")[accidental ? 1 : 0].getBoundingClientRect();
        const name = get("#name").getBoundingClientRect();
        const upper = get("#fraction").getBoundingClientRect();
        const lower = get("#octave").getBoundingClientRect();
        const middle = (name.top + name.bottom) / 2;
        const context = [width, clef, octave, degree].join(" ");
        const diagram = keyHint.getBoundingClientRect();
        const field = get(".stage").getBoundingClientRect();
        if (clef === "treble") {
          verify(name.left > head.right && name.bottom <= upper.top && upper.bottom <= lower.top
            && name.left === upper.left && name.left === lower.left, context + " три строки подсказки");
          verify(diagram.top > get(".timeline").getBoundingClientRect().bottom && diagram.width > 0
            && diagram.right <= field.right && diagram.left >= field.left && diagram.bottom <= field.bottom,
            context + " клавиатура под шкалой в пределах поля");
        } else {
          verify(name.left > head.right && Math.abs(middle - (head.top + head.bottom) / 2) < 1, context + " подпись у ноты");
          verify(upper.top < middle && lower.top > middle && upper.left > name.right && lower.left > name.right, context + " индексы");
        }
        verify(lower.right <= get(".stage").getBoundingClientRect().right && lower.bottom < get(".timeline").getBoundingClientRect().top, context + " видимость октавы");
      }
      for (const [symbol, octave] of [["Gm", 2], ["Fm", 1], ["Am", 4], ["D", 3]]) {
        frame.showNote(music.triad(symbol, octave, 16));
        verify(keyHint.querySelectorAll(".target-key").length === 3, "Подсказка трёх клавиш аккорда");
        const label = get(".annotation").getBoundingClientRect();
        const field = get(".stage").getBoundingClientRect();
        verify(label.left > get("#staff [data-pitch]").getBoundingClientRect().right && label.right <= field.right
          && label.top >= field.top && label.bottom < get(".timeline").getBoundingClientRect().top,
          width + " видимость подсказки " + symbol);
      }
    }
    iframe.width = originalWidth;
    for (const [degree, semitone] of [0, 2, 4, 5, 7, 9, 11].entries()) {
      for (const accidental of [-1, 0, 1]) {
        frame.showNote({clef: "treble", octave: 4, degree, duration: 4, accidental});
        const targets = keyHint.querySelectorAll(".target-key");
        const pitchClass = (semitone + accidental + 12) % 12;
        const index = [0, 7, 1, 8, 2, 3, 9, 4, 10, 5, 11, 6][pitchClass];
        verify(targets.length === 1 && targets[0] === keyHint.children[index],
          "Клавиша для " + music.noteName(degree, accidental));
      }
    }
    frame.showNote({clef: "treble", octave: 4, degree: 4, duration: 4});

    verify(music.midi(4, 0) === 60 && music.midi(4, 5) === 69, "До и ля первой октавы");
    verify(music.midi(4, 0, 1) === 61 && music.midi(4, 1, -1) === 61, "До-диез и ре-бемоль");
    verify(music.midi(4, 0, -1) === 59 && music.midi(4, 6, 1) === 72, "Переход через границу октавы");
    verify(music.midi(4, 2, 1) === 65 && music.midi(4, 3, -1) === 64, "Ми-диез и фа-бемоль");
    verify(music.position("treble", 4, 4) === -2, "Соль на второй линейке");
    verify(music.position("bass", 3, 3) === 2, "Фа на четвёртой линейке");
    verify(music.position("treble", 4, 0) === -6, "До первой октавы под скрипичным станом");
    verify(music.position("bass", 4, 0) === 6, "До первой октавы над басовым станом");
    verify(music.ledgerLines(-9).join() === "-6,-8", "Добавочные линейки снизу");
    verify(music.ledgerLines(10).join() === "6,8,10", "Добавочные линейки сверху");
    verify(music.wholeMs(60) === 4000 && music.wholeMs(120) === 2000, "Темп");
    verify(music.timing(449, 500) === "early" && music.timing(450, 500) === "exact"
      && music.timing(550, 500) === "exact" && music.timing(551, 500) === "late", "Границы допуска");

    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    for (const [clef, octaves] of Object.entries(music.clefs)) {
      for (const octave of octaves) {
        for (let degree = 0; degree < 7; degree++) {
          for (const duration of [1, 2, 4, 8, 16]) {
            music.drawStaff(svg, {clef, octave, degree, duration});
            const group = svg.querySelector("g");
            const step = music.position(clef, octave, degree);
            const stem = group.querySelector("rect");
            const context = [clef, octave, degree, duration].join(" ");
            verify(!svg.innerHTML.match(/NaN|undefined/), context + " координаты");
            verify(group.querySelectorAll("path").length === (duration >= 8 ? 2 : 1), context + " флажки");
            verify(duration === 1 ? !stem : !!stem && (+stem.getAttribute("x") > 0) === (step < 0), context + " штиль");
            const y = -125 * step;
            const box = svg.viewBox.baseVal;
            verify(y - 125 >= box.y && y + 125 <= box.y + box.height, context + " видимость головки");
            for (const accidental of [1, -1]) {
              music.drawStaff(svg, {clef, octave, degree, duration, accidental});
              const sign = svg.querySelector("g path");
              const view = svg.viewBox.baseVal;
              verify(sign.getAttribute("d") === (accidental > 0 ? glyphs.sharp : glyphs.flat)
                && sign.transform.baseVal.getItem(0).matrix.f === y, context + " знак перед нотой");
              verify(view.y <= y - (accidental > 0 ? 350 : 439)
                && view.y + view.height >= y + (accidental > 0 ? 348 : 175), context + " видимость знака");
            }
          }
        }
      }
    }

    const spellings = {
      C: "До Ми Соль", F: "Фа Ля До", G: "Соль Си Ре", Am: "Ля До Ми", Dm: "Ре Фа Ля", Em: "Ми Соль Си",
      D: "Ре Фа♯ Ля", A: "Ля До♯ Ми", E: "Ми Соль♯ Си", Cm: "До Ми♭ Соль", Gm: "Соль Си♭ Ре", Fm: "Фа Ля♭ До"
    };
    verify(music.chords.length === 12 && Object.keys(spellings).every(s => music.chords.includes(s)), "Набор трезвучий");
    for (const symbol of music.chords) {
      for (const octave of music.clefs.bass) {
        for (const duration of [1, 2, 4, 8, 16]) {
          const task = music.triad(symbol, octave, duration);
          const [root, third, fifth] = task.tones.map(music.pitch);
          verify(task.tones.map(music.toneName).join(" ") === spellings[symbol], "Состав " + symbol);
          verify(task.tones[0].octave === octave && third - root === (symbol.endsWith("m") ? 3 : 4)
            && fifth - root === 7, "Интервалы " + symbol);
          music.drawStaff(svg, task);
          const heads = [...svg.querySelectorAll("[data-pitch] path:last-child")];
          const head = duration === 1 ? "whole" : duration === 2 ? "half" : "black";
          verify(heads.length === 3 && heads.every((path, i) => path.getAttribute("d") === glyphs[head]
            && path.transform.baseVal.getItem(0).matrix.f === -125 * (music.position("bass", octave, task.tones[0].degree) + 2*i)),
            "Высоты и головки " + symbol);
          verify(svg.querySelectorAll("g rect").length === (duration === 1 ? 0 : 1)
            && svg.querySelectorAll("svg > g > path").length === (duration >= 8 ? 1 : 0), "Общий штиль и флажок " + symbol);
          const lines = [...svg.querySelectorAll("svg > rect")].map(r => r.getAttribute("y"));
          verify(new Set(lines).size === lines.length, "Общие добавочные линии " + symbol);
        }
      }
    }

    // Render the actual Web Audio signal without sending sound to the speakers.
    const sampleRate = 24000;
    for (const duration of [1, 2, 4, 8, 16]) {
      const ms = music.wholeMs(120) / duration;
      const end = ms * sampleRate / 1000;
      const context = new OfflineAudioContext(1, end + 480, sampleRate);
      frame.synthesizeTone(context, 69, 88, ms);
      const samples = (await context.startRendering()).getChannelData(0);
      verify(samples.subarray(end - 120, end).some(x => Math.abs(x) > 0.001), "Звучание до конца " + ms + " мс");
      verify(samples.subarray(end).every(x => x === 0), "Тишина после " + ms + " мс");
      let fundamental = 0;
      for (let i = 0; i < end; i++) fundamental += samples[i] * Math.sin(2 * Math.PI * 440 * i / sampleRate);
      verify(fundamental / end > 0.01, "Ля первой октавы, 440 Гц");
    }

    // Fix the exercise at C4 quarter notes. MIDI messages use real status bytes
    // and controlled timestamps so the tests do not depend on frame rate.
    const originalRandom = frame.Math.random;
    frame.Math.random = () => 0;
    const originalTone = frame.synthesizeTone;
    const examples = [], voices = [];
    frame.synthesizeTone = (context, pitch, velocity, ms, start) => {
      const example = {pitch, ms, start, stopped: false};
      (ms == null ? voices : examples).push(example);
      return () => { example.stopped = true; };
    };
    const play = get("#playNote");
    const progress = () => get(".preview-progress").getAnimations()[0];
    const caption = get(".caption");
    const shortcut = (code, target = frame.document.body, repeat = false) => {
      const event = new frame.KeyboardEvent("keydown", {code, bubbles:true, cancelable:true, repeat});
      target.dispatchEvent(event);
      return event.defaultPrevented;
    };
    frame.preview();
    verify(examples.length === 0, "Предпросмотр без автовоспроизведения");
    verify(shortcut("Space", get("#start")), "Пробел отменяет стандартное нажатие кнопки");
    verify(examples.length === 1 && examples[0].ms === 500 && !get("#settings").disabled, "Пробел до старта");
    verify(progress()?.effect.getTiming().duration === 500, "Индикатор длительности примера на кнопке");
    shortcut("Enter", play);
    shortcut("Enter", play, true);
    verify(get("#settings").disabled && caption.hidden, "Enter запускает игру без подписи и автоповтора");
    verify(examples.length === 1 && examples[0].stopped && !progress(), "Старт прерывает предпросмотр без нового звука");
    examples.length = 0;
    const send = (status, pitch, velocity, ms, id = "test") => frame.midiMessage({
      currentTarget: {id}, data: new Uint8Array([status, pitch, velocity]), timeStamp: ms
    });
    const score = category => +get("#" + category).textContent;
    const reducedMotion = frame.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const currentFade = () => get(".notation").getAnimations()[0];
    function finishPhase(fade, fast = true) {
      return new Promise(resolve => {
        fade.addEventListener("finish", resolve, {once:true});
        if (fast) fade.finish();
      });
    }
    async function finishChange() {
      await finishPhase(currentFade());
      if (!reducedMotion) await finishPhase(currentFade());
    }
    verify(get("#name").textContent === "До" && get("#target").style.width === "25%", "Старт и таймлайн");
    shortcut("Space");
    shortcut("Space", get("#start"), true);
    verify(examples.length === 1 && examples[0].pitch === 60 && examples[0].ms === 500, "Прослушивание текущей ноты");
    const previousProgress = progress();
    play.click();
    verify(examples.length === 2 && examples[0].stopped && progress() !== previousProgress
      && previousProgress.playState === "idle", "Повторное нажатие перезапускает пример и индикатор");
    verify(score("correct") === 0 && get("#cursor").style.left === "0%", "Пример не засчитывается как ответ");
    send(0x90, 48, 96, 0);
    send(0x80, 48, 0, 100);
    verify(score("wrong") === 1 && score("correct") === 0, "Правильная нота в неверной октаве");
    send(0x91, 60, 90, 1000);
    verify(examples[1].stopped && play.disabled && !progress(), "Ответ останавливает пример");
    send(0x91, 60, 90, 1010);
    send(0x80, 60, 0, 1020);
    send(0x81, 60, 0, 1030, "another");
    verify(score("correct") === 1 && score("early") === 0, "Повтор и чужое отпускание");
    send(0x91, 60, 0, 1500);
    if (reducedMotion) {
      verify(currentFade().effect.getTiming().duration === 1500, "Пауза 1,5 секунды без анимации");
      await finishChange();
    } else {
      const fadeOut = currentFade();
      verify(fadeOut.effect.getTiming().duration === 750 && play.disabled, "Исчезновение за 750 мс");
      verify(fadeOut.effect.getKeyframes()[0].opacity === "1" && get("#cursor").style.left === "25%", "Фиксация курсора при отпускании");
      send(0x90, 60, 90, 1510);
      send(0x80, 60, 0, 1520);
      verify(score("correct") === 1, "Повторное нажатие во время перехода");
      await finishPhase(fadeOut, false);
      const fadeIn = currentFade();
      verify(fadeIn.effect.getTiming().duration === 750 && play.disabled && caption.hidden, "Появление за 750 мс без подписи");
      verify(fadeIn.effect.getKeyframes()[0].opacity === "0" && get("#cursor").style.left === "25%", "Курсор остаётся на месте до конца появления");
      await finishPhase(fadeIn, false);
    }
    verify(score("exact") === 1 && get("#cursor").style.left === "0%", "Note On с нулевой скоростью");
    verify(examples.length === 2 && !play.disabled, "После смены ноты прослушивание доступно без автовоспроизведения");
    await new Promise(resolve => setTimeout(resolve, 1700));
    verify(caption.hidden && !get("#keys .target-key"), "Текст и схема не появляются раньше времени");
    await new Promise(resolve => setTimeout(resolve, 400));
    verify(!caption.hidden && get("#keys .target-key"), "Подпись и схема видны через 2 секунды после перехода");
    verify(examples.length === 2 && !progress(), "Подсказка не запускает воспроизведение");
    send(0x90, 60, 90, 2000);
    verify(get("#keys .sounding"), "Схема отмечает верное нажатие");
    send(0x80, 60, 0, 2180);
    verify(!get("#keys .sounding"), "При отпускании подсветка возвращается к исходной");
    await finishChange();
    send(0x90, 60, 90, 3000);
    send(0x80, 60, 0, 3800);
    await finishChange();
    verify(score("early") === 1 && score("late") === 1, "Рано и поздно");
    verify(get("#name").textContent === "До♯", "Диез на четвёртой ноте");
    play.click();
    verify(examples.at(-1).pitch === 61, "Высота примера с диезом");
    send(0x90, 60, 90, 4000);
    verify(!get("#keys .sounding") && get("#keys rect").getAnimations().length, "Вспышка при ошибке");
    send(0x80, 60, 0, 4100);
    verify(score("wrong") === 2 && get("#name").textContent === "До♯", "Ошибка не сдвигает четвёртую ноту");
    send(0x90, 61, 90, 4200);
    send(0x80, 61, 0, 4700);
    await finishChange();
    verify(score("correct") === 4 && score("exact") === 2, "Приём диеза по MIDI");
    for (let n = 5; n <= 7; n++) {
      verify(get("#name").textContent === "До", "Натуральная нота " + n);
      if (n === 7) {
        const values = [0, 0.9, 0.2, 0];
        frame.Math.random = () => values.shift() ?? 0;
      }
      send(0x90, 60, 90, n * 1000);
      send(0x80, 60, 0, n * 1000 + 500);
      await finishChange();
    }
    verify(get("#name").textContent === "Ре♭", "Бемоль на восьмой ноте");
    play.click();
    verify(examples.at(-1).pitch === 61, "Высота примера с бемолем");
    send(0x90, 61, 90, 8000);
    send(0x80, 61, 0, 8500);
    await finishChange();
    verify(score("correct") === 8 && get("#name").textContent === "До", "Приём бемоля по MIDI");
    send(0x90, 60, 90, 9000);
    get("#start").click();
    send(0x80, 60, 0, 9500);
    verify(score("exact") === 6, "Стоп во время ноты");
    get("#treble").click();
    verify(get("#symbol").textContent === "C" && get("#chordNotes").textContent === "До – Ми – Соль", "Предпросмотр трезвучия");
    get("#start").click();
    verify(["wrong","correct","early","exact","late"].every(k => !score(k)), "Сброс результатов");
    verify(get("#octave").textContent === "малая октава", "Октава при смене диапазона");
    play.click();
    const exampleChord = examples.slice(-3);
    verify(progress()?.effect.getTiming().duration === 500, "Общий индикатор длительности аккорда");
    verify(exampleChord.map(e => e.pitch).join() === "48,52,55" && exampleChord.every(e => e.ms === 500
      && e.start === exampleChord[0].start), "Одновременное звучание примера в малой октаве");
    const green = () => [...frame.document.querySelectorAll("#staff .sounding")].map(el => el.dataset.pitch).join();
    const down = (pitch, time, id) => send(0x90, pitch, 90, time, id);
    const up = (pitch, time, id) => send(0x80, pitch, 0, time, id);
    verify(caption.hidden && get("#symbol").getBoundingClientRect().width > 0, "Сразу видно только буквенное обозначение");
    down(55, 4100);
    verify(keyHint.children[4].classList.contains("sounding") && !get("#keys .target-key"), "MIDI показывает нажатую ноту до подсказки");
    verify(green() === "55" && exampleChord.every(e => e.stopped) && play.disabled, "Первое нажатие прерывает весь пример");
    up(55, 4200);
    verify(!green() && !score("wrong") && !currentFade() && !play.disabled, "Свободная сборка до запуска");
    down(52, 4300);
    down(48, 4450);
    verify(green() === "48,52" && !score("correct") && get("#cursor").style.left === "0%", "Две клавиши без отсчёта");
    down(55, 5000);
    verify(score("correct") === 1 && green() === "48,52,55", "Запуск при полном аккорде");
    up(52, 5500);
    verify(score("exact") === 1 && !currentFade() && green() === "48,55" && voices.at(-3).stopped
      && !voices.at(-2).stopped && !voices.at(-1).stopped, "Первое отпускание останавливает только свой голос и таймлайн");
    up(48, 6400);
    verify(!currentFade() && get("#cursor").style.left === "25%", "Фиксация длительности до последнего отпускания");
    up(55, 6500);
    await finishChange();
    verify(score("correct") === 1 && score("exact") === 1 && voices.every(v => v.stopped), "Переход после всех отпусканий");
    down(48, 7000);
    const voiceCount = voices.length;
    down(60, 7050);
    down(51, 7100);
    verify(voices.length === voiceCount && green() === "48", "Лишние клавиши и другая октава не звучат");
    down(52, 7200);
    down(55, 7300);
    up(51, 7400);
    verify(score("wrong") === 0 && score("correct") === 1 && get("#cursor").style.left === "0%", "Лишняя клавиша блокирует таймлайн");
    up(60, 8000);
    verify(score("wrong") === 1 && score("correct") === 1, "Ошибочный аккорд засчитан один раз");
    up(48, 8100);
    up(52, 8500);
    up(55, 8700);
    await finishChange();
    verify(score("early") === 1 && score("wrong") === 1, "Длительность считается от отпускания лишней клавиши");
    down(48, 9000);
    down(48, 9005, "second");
    up(48, 9010, "second");
    verify(green() === "48" && !voices.at(-1).stopped, "Два источника одного звука");
    send(0xb0, 123, 0, 9050);
    verify(!green() && voices.at(-1).stopped, "Сброс MIDI во время сборки");
    const tap = i => get("#keys").children[i].click();
    [0,2,4].forEach(tap);
    verify(green() === "48,52,55" && score("correct") === 2, "Фиксация экранных клавиш");
    const nextF = [0, 0.1, 0];
    frame.Math.random = () => nextF.shift() ?? 0;
    [2,0,4].forEach(tap);
    await finishChange();
    verify(get("#symbol").textContent === "F" && !get("#keys .pressed"), "Четвёртый аккорд без случайного знака");
    const keyUp = code => frame.document.body.dispatchEvent(new frame.KeyboardEvent("keyup", {code, bubbles:true}));
    for (const code of ["KeyA","KeyF","KeyH"]) shortcut(code);
    verify(green() === "53,57,60" && score("correct") === 3, "Фа мажор через границу октавы");
    ["KeyA","KeyF","KeyH"].forEach(keyUp);
    await finishChange();
    get("#start").click();
    get("#treble").click();
    get("#bass").click();
    get("#start").click();
    const typeKey = code => {
      for (const type of ["keydown", "keyup"]) {
        frame.document.body.dispatchEvent(new frame.KeyboardEvent(type, {code, bubbles:true}));
      }
    };
    typeKey("KeyA");
    await finishChange();
    typeKey("KeyA");
    await finishChange();
    typeKey("KeyA");
    await finishChange();
    verify(get("#name").textContent === "До♯", "Четвёртая нота после перезапуска");
    typeKey("KeyW");
    verify(score("correct") === 4 && score("wrong") === 0, "Чёрная клавиша W");
    shortcut("Enter", get("#start"));
    verify(!currentFade() && !caption.hidden && !get("#settings").disabled && get("#cursor").style.left === "0%", "Enter отменяет переход и останавливает игру");
    get("#start").click();
    typeKey("KeyA");
    if (!reducedMotion) await finishPhase(currentFade());
    get("#start").click();
    verify(!currentFade() && frame.getComputedStyle(get(".notation")).opacity === "1", "Стоп отменяет появление ноты");
    get("#bpm").value = "60";
    get("#start").click();
    play.click();
    verify(examples.at(-1).ms === 1000, "Длительность примера при 60 ударах в минуту");
    get("#volume").click();
    verify(examples.at(-1).stopped, "Выключение звука прерывает пример");
    const beforeMuted = examples.length;
    play.click();
    typeKey("KeyA");
    await finishChange();
    verify(examples.length === beforeMuted, "При выключенном звуке примеры не звучат");
    get("#volume").click();
    typeKey("KeyA");
    await finishChange();
    play.click();
    get("#start").click();
    verify(examples.length === beforeMuted + 1 && examples.at(-1).stopped, "Стоп прерывает пример");
    get("#bpm").value = "120";
    get('#durations input[value="4"]').click();
    get("#bass").click();
    get("#treble").click();
    const nextD = [0, 0.53, 0];
    frame.Math.random = () => nextD.shift() ?? 0;
    get("#start").click();
    verify(get("#symbol").textContent === "D" && caption.hidden, "Обозначение Ре мажора до подсказки");
    down(50, 10000);
    await new Promise(resolve => setTimeout(resolve, 2100));
    verify(!caption.hidden && get("#name").textContent === "Ре мажор" && get("#chordNotes").textContent === "Ре – Фа♯ – Ля", "Отложенное название и состав аккорда");
    send(0x90, 49, 90, 12100);
    up(49, 12200);
    down(54, 12300);
    down(57, 12400);
    verify(green() === "50,54,57" && play.disabled, "При удержании аккорда прослушивание недоступно");
    get("#volume").click();
    verify(voices.every(v => v.stopped), "Отключение звука глушит весь аккорд");
    get("#volume").click();
    get("#start").click();
    verify(!green() && !play.disabled, "После остановки можно прослушать аккорд");
    shortcut("Space");
    verify(examples.slice(-3).map(e => e.pitch).join() === "50,54,57" && progress()?.effect.getTiming().duration === 250,
      "Пробел воспроизводит восьмой аккорд со знаком");
    // Alternate clefs and check that only treble exercises advance the accidental counter.
    get("#treble").click();
    const mixed = [0,0,0, 0,0,0, 0,0,0, 0.99,0.78,0, 0,0,0,0];
    frame.Math.random = () => mixed.shift() ?? 0;
    get("#start").click();
    for (let i = 0; i < 3; i++) {
      verify(!get("#symbol").textContent && get("#name").textContent === "До", "Одиночная нота в смешанном режиме");
      typeKey("KeyA");
      await finishChange();
    }
    verify(get("#symbol").textContent === "Cm" && caption.hidden && get("#chordNotes").textContent === "До – Ми♭ – Соль", "До минор между одиночными нотами");
    [0,8,4].forEach(tap);
    verify(green() === "48,51,55" && get("#keys .black.pressed").getAttribute("aria-pressed") === "true", "Экранный Ми-бемоль");
    [4,8,0].forEach(tap);
    await finishChange();
    verify(get("#name").textContent === "До♯" && !get("#symbol").textContent && !get("#keys [aria-pressed]"),
      "Четвёртая одиночная нота со знаком после аккорда");
    get("#start").click();
    // Let the real animation clock run to the end of the four-beat scale.
    get("#bpm").value = "300";
    get("#start").click();
    down(60, frame.performance.now());
    await new Promise(resolve => setTimeout(resolve, 300));
    verify(!currentFade() && !score("late") && !voices.at(-1).stopped, "Конец синего отрезка не запускает переход");
    await new Promise(resolve => setTimeout(resolve, 600));
    verify(currentFade() && score("late") === 1 && get("#cursor").style.left === "100%"
      && voices.at(-1).stopped, "Автопереход на четвёртой доле у одиночной ноты");
    await finishChange();
    up(60, frame.performance.now());
    verify(!currentFade() && score("late") === 1 && get("#cursor").style.left === "0%", "Позднее отпускание не меняет новое задание");
    get("#start").click();
    get("#treble").click();
    get('#durations input[value="1"]').click();
    get('#durations input[value="8"]').click();
    get("#start").click();
    [0,2,4].forEach(tap);
    await new Promise(resolve => setTimeout(resolve, 900));
    verify(currentFade() && score("exact") === 1 && !green() && !get("#keys .pressed")
      && !get('#keys [aria-pressed="true"]') && voices.slice(-3).every(v => v.stopped), "Целый аккорд отпускается автоматически");
    await finishChange();
    [48,52,55].forEach(p => down(p, 20000));
    up(52, 20800);
    verify(currentFade() && score("exact") === 2 && !green(), "Отпускание на границе шкалы до следующего кадра");
    await finishChange();
    up(48, 21000);
    up(55, 21000);
    verify(!currentFade() && !green() && score("correct") === 2 && score("exact") === 2, "Автопереход не дублирует оценки");
    get("#start").click();
    // Keep the real delay between repetitions, but finish demonstrations on demand.
    const repeat = get("#repeat");
    const dots = get("#attempts");
    const phase = () => get(".stage").dataset.phase;
    const demo = () => get("#cursor").getAnimations()[0];
    async function waitPhase(expected) {
      const until = performance.now() + 3500;
      while (phase() !== expected && performance.now() < until) {
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      verify(phase() === expected, "Ожидался этап " + expected + ", получен " + phase());
    }
    verify(repeat.getAttribute("aria-pressed") === "false" && dots.hidden, "Повтор изначально выключен");
    repeat.click();
    const beforeSeries = examples.length;
    get("#start").click();
    down(48, 0);
    up(48, 50);
    verify(phase() === "ready" && !dots.hidden && dots.children[0].className === "current"
      && !green() && examples.length === beforeSeries, "Подготовка к повтору без ввода и звука");
    await waitPhase("listen");
    verify(examples.length === beforeSeries + 3 && examples.slice(-3).map(e => e.pitch).join() === "48,52,55"
      && demo().effect.getTiming().duration === 800, "Автоматический пример аккорда на целую ноту");
    down(48, 500);
    up(48, 600);
    tap(2);
    verify(!green() && !score("correct") && !score("wrong"), "Во время примера нажатия игнорируются");
    shortcut("Space");
    verify(examples.length === beforeSeries + 6 && examples.at(-4).stopped, "Пробел перезапускает весь пример");
    await finishPhase(demo());
    verify(phase() === "respond" && !demo() && get("#cursor").style.left === "0%", "Курсор готов к ответу");
    [48,52,55].forEach(p => down(p, 1000));
    verify(phase() === "hold" && play.disabled && repeat.disabled, "Удержание трезвучия");
    up(52, 1750);
    verify(phase() === "release" && green() === "48,55" && score("exact") === 1, "Ожидание остальных клавиш");
    up(48, 2000);
    up(55, 2050);
    verify(!currentFade() && phase() === "exact" && dots.children[0].className === "exact", "Первая отметка без смены задания");
    typeKey("KeyA");
    verify(!green() && score("correct") === 1, "Пауза не принимает ответы");
    await waitPhase("listen");
    verify(!caption.hidden && dots.children[1].className === "current", "Подсказка остаётся на втором повторе");
    await finishPhase(demo());
    [0,2,4,0,2,4].forEach(tap);
    verify(phase() === "early" && dots.children[1].className === "early" && !currentFade(), "Раннее отпускание экранного аккорда");
    await waitPhase("listen");
    await finishPhase(demo());
    typeKey("KeyS");
    typeKey("KeyF");
    tap(1);
    verify(phase() === "retry" && !score("wrong"), "Ошибку можно исправить");
    play.click();
    verify(!get("#keys .pressed"), "Повтор примера отпускает ошибочную экранную клавишу");
    await finishPhase(demo());
    [48,52,55].forEach(p => down(p, 3000));
    up(48, 3800);
    verify(currentFade() && dots.children[2].className === "wrong" && score("correct") === 2
      && score("wrong") === 1 && score("early") === 1 && score("exact") === 2,
      "Три оценки за три повтора с исправлениями, прослушиванием и автозавершением");
    await finishChange();
    verify(phase() === "ready" && caption.hidden && !get("#attempts .wrong"), "Новая серия без старых отметок");
    get("#start").click();
    get("#treble").click();
    get("#bass").click();
    get('#durations input[value="4"]').click();
    get('#durations input[value="1"]').click();
    get("#volume").click();
    const mutedCount = examples.length;
    get("#start").click();
    await waitPhase("listen");
    verify(get("#repeatCue span").textContent === "Смотри" && examples.length === mutedCount
      && demo().effect.getTiming().duration === 200 && demo().effect.getKeyframes().at(-1).left === "25%",
      "Без звука курсор показывает четверть в заданном темпе");
    await waitPhase("respond");
    typeKey("KeyS");
    typeKey("KeyS");
    typeKey("KeyA");
    verify(score("wrong") === 1 && !score("correct") && phase() === "wrong", "Одна ошибка за повтор одиночной ноты");
    const nextTreble = [0, 0.2, 0];
    frame.Math.random = () => nextTreble.shift() ?? 0;
    await waitPhase("respond");
    down(60, 4000);
    verify(get("#keys .target-key.sounding"), "Подсветка клавиши в режиме повтора");
    up(60, 4200);
    verify(!currentFade() && phase() === "exact" && score("exact") === 1
      && !caption.hidden && !score("late"), "Та же нота и точная длительность на втором повторе");
    await waitPhase("respond");
    down(60, 5000);
    up(60, 5800);
    verify(currentFade() && phase() === "late" && score("late") === 1 && score("correct") === 2
      && score("wrong") === 1 && nextTreble.length === 3,
      "Автозавершение третьей ноты и одна оценка за каждое исполнение");
    await finishChange();
    verify(get("#name").textContent === "Ре" && phase() === "ready" && caption.hidden,
      "Новая случайная нота появляется только после третьего исполнения");
    get("#volume").click();
    shortcut("Space");
    await finishPhase(demo());
    typeKey("KeyS");
    repeat.click();
    await finishChange();
    verify(dots.hidden && !phase() && get("#repeatCue").hidden, "Возврат к обычной игре из паузы");
    typeKey("KeyA");
    verify(currentFade() && score("correct") === 4, "Обычная игра после выключения повтора");
    await finishChange();
    repeat.click();
    shortcut("Space");
    verify(phase() === "listen" && get("#name").textContent === "До♯" && examples.at(-1).pitch === 61,
      "При включении повтора сохраняется знак четвёртой ноты, сами повторы не сдвигают счётчик");
    get("#start").click();
    verify(!demo() && !phase() && dots.hidden && examples.at(-1).stopped, "Стоп отменяет показ и звук");
    frame.synthesizeTone = originalTone;
    frame.Math.random = originalRandom;
    result.textContent = "Все проверки пройдены (" + count + ").";
  } catch (error) {
    result.textContent = "Ошибка после " + count + " проверок. " + error.message;
    throw error;
  }
});
