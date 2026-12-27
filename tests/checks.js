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
    verify(get("#welcome").open, "Подсказки при загрузке страницы");
    verify(get("#chromeHint").hidden === frame.isChrome(frame.navigator), "Подсказка о Chrome");
    verify(frame.isChrome({userAgentData: {brands: [{brand: "Google Chrome"}]}}), "Chrome");
    verify(!frame.isChrome({userAgentData: {brands: [{brand: "Chromium"}, {brand: "Microsoft Edge"}]}}), "Edge");
    verify(frame.isChrome({userAgent: "Chrome/130.0 Safari/537.36"}), "Chrome без Client Hints");
    verify(!frame.isChrome({userAgent: "Chrome/130.0 Safari/537.36 OPR/115.0"}), "Opera");
    verify(!frame.isChrome({userAgent: "Firefox/130.0"}), "Firefox");
    get("#welcome button").click();
    verify(!get("#welcome").open && !get("#settings").disabled, "Закрытие без старта игры");
    verify(get("#octave").textContent === "первая октава", "Октава в предпросмотре");
    verify(music.octaveName(1) === "контроктава", "Подпись контроктавы");

    const iframe = document.querySelector("iframe");
    const originalWidth = iframe.width;
    for (const width of [320, 351, 375, 960]) {
      iframe.width = width;
      for (const [clef, octave, degree, duration, accidental] of [
        ["treble", 4, 4, 16, 1], ["bass", 2, 4, 8, -1],
        ["bass", 1, 0, 1, 0], ["treble", 6, 6, 2, 0]
      ]) {
        frame.showNote({clef, octave, degree, duration, accidental});
        const head = get("#staff g").querySelectorAll("path")[accidental ? 1 : 0].getBoundingClientRect();
        const name = get("#name").getBoundingClientRect();
        const upper = get("#fraction").getBoundingClientRect();
        const lower = get("#octave").getBoundingClientRect();
        const middle = (name.top + name.bottom) / 2;
        const context = [width, clef, octave, degree].join(" ");
        verify(name.left > head.right && Math.abs(middle - (head.top + head.bottom) / 2) < 1, context + " подпись у ноты");
        verify(upper.top < middle && lower.top > middle && upper.left > name.right && lower.left > name.right, context + " индексы");
        verify(lower.right <= get(".stage").getBoundingClientRect().right && lower.bottom < get(".timeline").getBoundingClientRect().top, context + " видимость октавы");
      }
    }
    iframe.width = originalWidth;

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
    const examples = [];
    frame.synthesizeTone = (context, pitch, velocity, ms) => {
      if (ms == null) return;
      const example = {pitch, ms, stopped: false};
      examples.push(example);
      return () => { example.stopped = true; };
    };
    const play = get("#playNote");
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
    shortcut("Enter", play);
    shortcut("Enter", play, true);
    verify(get("#settings").disabled && caption.hidden, "Enter запускает игру без подписи и автоповтора");
    verify(examples.length === 1 && examples[0].stopped, "Старт прерывает предпросмотр без нового звука");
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
    verify(examples.length === 1 && examples[0].pitch === 60 && examples[0].ms === 500, "Play воспроизводит текущую ноту");
    play.click();
    verify(examples.length === 2 && examples[0].stopped, "Повторный Play перезапускает пример");
    verify(score("correct") === 0 && get("#cursor").style.left === "0%", "Пример не засчитывается как ответ");
    send(0x90, 48, 96, 0);
    send(0x80, 48, 0, 100);
    verify(score("wrong") === 1 && score("correct") === 0, "Правильная нота в неверной октаве");
    send(0x91, 60, 90, 1000);
    verify(examples[1].stopped && play.disabled, "Ответ останавливает пример");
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
    verify(examples.length === 2 && !play.disabled, "После смены ноты Play доступен без автовоспроизведения");
    await new Promise(resolve => setTimeout(resolve, 1700));
    verify(caption.hidden, "Подсказка не появляется по таймеру предыдущей ноты");
    await new Promise(resolve => setTimeout(resolve, 400));
    verify(!caption.hidden, "Подпись видна через 2 секунды после перехода");
    send(0x90, 60, 90, 2000);
    send(0x80, 60, 0, 2180);
    await finishChange();
    verify(caption.hidden, "Подпись снова скрыта на следующей ноте");
    send(0x90, 60, 90, 3000);
    send(0x80, 60, 0, 3800);
    await finishChange();
    verify(score("early") === 1 && score("late") === 1, "Рано и поздно");
    verify(get("#name").textContent === "До♯", "Диез на четвёртой ноте");
    play.click();
    verify(examples.at(-1).pitch === 61, "Высота примера с диезом");
    send(0x90, 60, 90, 4000);
    send(0x80, 60, 0, 4100);
    verify(score("wrong") === 2 && get("#name").textContent === "До♯", "Ошибка не сдвигает четвёртую ноту");
    send(0x90, 61, 90, 4200);
    send(0x80, 61, 0, 4700);
    await finishChange();
    verify(score("correct") === 4 && score("exact") === 2, "Приём диеза по MIDI");
    for (let n = 5; n <= 7; n++) {
      verify(get("#name").textContent === "До", "Натуральная нота " + n);
      if (n === 7) {
        const values = [0.9, 0, 0.2, 0];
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
    get("#start").click();
    verify(["wrong","correct","early","exact","late"].every(k => !score(k)), "Сброс результатов");
    verify(get("#octave").textContent === "малая октава", "Октава при смене диапазона");
    play.click();
    verify(examples.at(-1).pitch === 48, "Пример в малой октаве");
    verify(get("#name").textContent === "До", "Сброс порядка заданий");
    send(0x90, 48, 90, 5000);
    send(0x80, 48, 0, 5500);
    await finishChange();
    verify(score("correct") === 1 && score("exact") === 1, "Новый диапазон басового ключа");
    const typeKey = code => {
      for (const type of ["keydown", "keyup"]) {
        frame.document.body.dispatchEvent(new frame.KeyboardEvent(type, {code, bubbles:true}));
      }
    };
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
    frame.synthesizeTone = originalTone;
    frame.Math.random = originalRandom;
    result.textContent = "Все проверки пройдены (" + count + ").";
  } catch (error) {
    result.textContent = "Ошибка после " + count + " проверок. " + error.message;
    throw error;
  }
});
