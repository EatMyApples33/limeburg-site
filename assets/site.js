// Limeburg Studio: the mini Munch, the wandering critters, the Munchers gallery, coins and sounds.
(() => {
  "use strict";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Browser storage can be missing or blocked: everything works without it.
  const store = {
    get(key, fallback) {
      try { const v = localStorage.getItem(key); return v === null ? fallback : v; } catch { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, value); } catch { /* not saved, that's fine */ }
    },
  };

  /* Audio: the game's menu music and tiny synth blips. Browsers only allow sound after a tap. */

  const soundButton = document.querySelector(".sfx-toggle");
  let soundOn = store.get("limeburg-sound", "on") === "on";
  let audio = null;

  function context() {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume();
    return audio;
  }

  // Music: "Snowfall Meadow" from Munch Isles, looped. It starts on the visitor's first tap anywhere.
  const MUSIC_URL = "assets/audio/snowfall-meadow.mp3";
  const MUSIC_LENGTH = 68.571429; // seconds: the loop's exact length (the mp3 may carry a little padding)
  const MUSIC_VOLUME = 0.3;
  const musicButton = document.querySelector(".music-toggle");
  let musicOn = store.get("limeburg-music", "on") === "on";
  let musicBuffer = null;
  let music = null; // { source, gain } while playing

  async function startMusic() {
    if (!musicOn || music || !musicButton) return;
    try {
      const ctx = context();
      if (!musicBuffer) {
        const data = await (await fetch(MUSIC_URL)).arrayBuffer();
        musicBuffer = await ctx.decodeAudioData(data);
      }
      if (!musicOn || music) return; // (turned off, or started twice, while it loaded)
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = musicBuffer;
      source.loop = true;
      source.loopEnd = Math.min(MUSIC_LENGTH, musicBuffer.duration);
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(MUSIC_VOLUME, ctx.currentTime + 1.5);
      source.connect(gain).connect(ctx.destination);
      source.start();
      music = { source, gain };
      musicButton.dataset.playing = "true";
    } catch { /* no music: the site works without it */ }
  }

  function stopMusic() {
    if (!music) return;
    const { source, gain } = music;
    music = null;
    delete musicButton.dataset.playing;
    const t = audio.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    source.stop(t + 0.45);
  }

  function syncMusicButton() {
    if (musicButton) musicButton.setAttribute("aria-pressed", String(musicOn));
  }
  syncMusicButton();
  musicButton?.addEventListener("click", () => {
    musicOn = !musicOn;
    store.set("limeburg-music", musicOn ? "on" : "off");
    syncMusicButton();
    if (musicOn) startMusic();
    else stopMusic();
  });
  const firstTap = () => {
    document.removeEventListener("pointerdown", firstTap);
    document.removeEventListener("keydown", firstTap);
    startMusic();
  };
  document.addEventListener("pointerdown", firstTap);
  document.addEventListener("keydown", firstTap);
  // Quiet while the tab is hidden.
  document.addEventListener("visibilitychange", () => {
    if (!audio) return;
    if (document.hidden) audio.suspend();
    else audio.resume();
  });

  function syncSoundButton() {
    if (soundButton) soundButton.setAttribute("aria-pressed", String(soundOn));
  }
  syncSoundButton();
  soundButton?.addEventListener("click", () => {
    soundOn = !soundOn;
    store.set("limeburg-sound", soundOn ? "on" : "off");
    syncSoundButton();
    if (soundOn) blip(700, 1000, 0.08);
  });

  function blip(from, to, length, type = "sine", volume = 0.18, delay = 0) {
    if (!soundOn) return;
    try {
      context();
      const t = audio.currentTime + delay;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.exponentialRampToValueAtTime(to, t + length);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(volume, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + length + 0.02);
    } catch { /* no audio: carry on silently */ }
  }
  const sfx = {
    munch: () => blip(520 + Math.random() * 120, 160, 0.12, "triangle", 0.22),
    chirp: () => blip(800 + Math.random() * 300, 1500, 0.1),
    nope: () => { blip(260, 200, 0.1, "square", 0.06); blip(220, 160, 0.12, "square", 0.06, 0.12); },
    win: () => [523, 659, 784, 1047].forEach((f, i) => blip(f, f * 1.01, 0.18, "triangle", 0.16, i * 0.11)),
  };

  /* Coins: earned by munching, kept between visits. */

  const coinLabel = document.getElementById("coins");
  let coins = parseInt(store.get("limeburg-coins", "0"), 10) || 0;
  if (coinLabel) coinLabel.textContent = coins.toLocaleString();

  function addCoins(amount) {
    coins += amount;
    store.set("limeburg-coins", String(coins));
    if (!coinLabel) return;
    coinLabel.textContent = coins.toLocaleString();
    const pill = coinLabel.closest(".coin-pill");
    pill.classList.remove("bump");
    void pill.offsetWidth;
    pill.classList.add("bump");
  }

  function critterImage(src) {
    const img = document.createElement("img");
    img.src = src;
    img.alt = "";
    return img;
  }

  /* Speech bubbles. */

  function say(host, text) {
    host.querySelector(".bubble")?.remove();
    const bubble = document.createElement("span");
    bubble.className = "bubble";
    bubble.textContent = text;
    host.appendChild(bubble);
    setTimeout(() => bubble.remove(), 1700);
  }

  /* The mini Munch: critters eat the bottom block of each column, if it's their colour. */

  const COLORS = { r: "#ef4a4a", p: "#ff8cc3", y: "#ffd23f", b: "#9a5a33", g: "#62c94a" };
  const COLOR_NAMES = { r: "red", p: "pink", y: "yellow", b: "brown", g: "green" };
  const CRITTER_NAMES = { r: "crab", p: "octopus", y: "chick", b: "hedgehog", g: "frog" };
  // Each sculpture: rows from the top, 7 columns, "." is empty. Every column stands on the ground.
  const SCULPTURES = [
    ["...r...", "..ppp..", ".ppppp.", ".yyyyy.", "bbbbbbb", "ppppppp", "bbbbbbb"],
    ["..yyy..", ".yyyyy.", "ggggggg", "bbbbbbb", "rrrrrrr", "yyyyyyy"],
    ["...p...", "..pgp..", "..ggg..", ".rrrrr.", ".yyyyy.", "ggggggg", "bpbpbpb"],
    ["..r.r..", ".ppppp.", "ybybyby", "ggggggg", "ppppppp", "rybgryb"],
  ];
  const WIDTH = 7;

  const stage = document.getElementById("stage");
  const sculptureEl = document.getElementById("sculpture");
  const tray = document.getElementById("tray");
  const statusEl = document.getElementById("game-status");

  if (stage && sculptureEl && tray && statusEl) {
    let columns = [];
    let busy = false;
    let munches = 0;
    let lastDesign = -1;

    const blockSize = () => parseFloat(getComputedStyle(stage).getPropertyValue("--b")) || 30;

    function fitStage() {
      const size = Math.max(18, Math.min(34, Math.floor(stage.clientWidth / 11)));
      stage.style.setProperty("--b", size + "px");
    }
    fitStage();
    if ("ResizeObserver" in window) new ResizeObserver(fitStage).observe(stage);

    function layoutColumn(column) {
      column.forEach((block, row) => block.el.style.setProperty("--row", row));
    }

    function build(dropIn = false) {
      let design;
      do { design = Math.floor(Math.random() * SCULPTURES.length); } while (design === lastDesign && SCULPTURES.length > 1);
      lastDesign = design;
      const rows = SCULPTURES[design];
      sculptureEl.replaceChildren();
      columns = Array.from({ length: WIDTH }, () => []);
      for (let r = rows.length - 1; r >= 0; r--) {
        [...rows[r]].forEach((key, c) => {
          if (key === ".") return;
          const el = document.createElement("span");
          el.className = dropIn ? "block drop-in" : "block";
          el.style.setProperty("--c", COLORS[key]);
          el.style.setProperty("--col", c);
          sculptureEl.appendChild(el);
          columns[c].push({ key, el });
        });
      }
      columns.forEach(layoutColumn);
      munches = 0;
      statusEl.textContent = "Tap a critter to start munching.";
    }

    function burst(x, y, color, count = 6) {
      for (let i = 0; i < count; i++) {
        const crumb = document.createElement("span");
        crumb.className = "crumb";
        crumb.style.left = x + "px";
        crumb.style.top = y + "px";
        crumb.style.setProperty("--c", color);
        crumb.style.setProperty("--dx", (Math.random() * 70 - 35).toFixed(0) + "px");
        crumb.style.setProperty("--dy", (Math.random() * -50 - 10).toFixed(0) + "px");
        stage.appendChild(crumb);
        setTimeout(() => crumb.remove(), 650);
      }
    }

    function munchColumn(c) {
      const column = columns[c];
      const block = column[0];
      if (!block) return;
      const stageBox = stage.getBoundingClientRect();
      const box = block.el.getBoundingClientRect();
      const x = box.left - stageBox.left + box.width / 2;
      const y = box.top - stageBox.top + box.height / 2;
      block.el.classList.add("pop");
      burst(x, y, COLORS[block.key]);
      const plus = document.createElement("span");
      plus.className = "plus";
      plus.textContent = "+1";
      plus.style.left = x - 8 + "px";
      plus.style.top = y - 20 + "px";
      stage.appendChild(plus);
      setTimeout(() => plus.remove(), 820);
      sfx.munch();
      addCoins(1);
      column.shift();
      setTimeout(() => {
        block.el.remove();
        layoutColumn(column);
      }, 300);
    }

    function cleared() {
      return columns.every((column) => column.length === 0);
    }

    function win() {
      const b = blockSize();
      const middle = sculptureEl.offsetLeft;
      Object.values(COLORS).forEach((color, i) => setTimeout(() => burst(middle, stage.clientHeight - 62 - b * 3, color, 10), i * 90));
      sfx.win();
      statusEl.textContent = `Feast cleared in ${munches} munch${munches === 1 ? "" : "es"}! Here comes another…`;
      // A new sculpture drops in by itself; the critters wait until it has landed.
      busy = true;
      setTimeout(() => {
        build(true);
        setTimeout(() => {
          sculptureEl.querySelectorAll(".drop-in").forEach((el) => el.classList.remove("drop-in"));
          busy = false;
        }, 1000);
      }, 1800);
    }

    function send(button) {
      if (busy) return;
      const key = button.dataset.color;
      const targets = columns.map((column, c) => (column[0]?.key === key ? c : -1)).filter((c) => c >= 0);
      if (targets.length === 0) {
        button.classList.remove("nope");
        void button.offsetWidth;
        button.classList.add("nope");
        sfx.nope();
        statusEl.textContent = cleared()
          ? "All eaten! Tap Another one for a new feast."
          : `No ${COLOR_NAMES[key]} blocks on the ground for the ${CRITTER_NAMES[key]} yet.`;
        return;
      }
      busy = true;
      munches++;
      tray.querySelectorAll("button").forEach((b) => (b.disabled = true));
      statusEl.textContent = `The ${CRITTER_NAMES[key]} is munching…`;

      const b = blockSize();
      const walkerWidth = b * 1.9;
      const left = sculptureEl.offsetLeft - (WIDTH * b) / 2; // (the sculpture is centred with translateX(-50%))
      const startX = left - walkerWidth - 6;
      const endX = left + WIDTH * b + 6;
      const speed = reduceMotion ? 4 : 0.22; // px per ms
      const duration = (endX - startX) / speed;

      const walker = document.createElement("div");
      walker.className = "walker flip";
      walker.style.width = walkerWidth + "px";
      walker.style.left = startX + "px";
      walker.style.transition = "none";
      walker.appendChild(critterImage(button.querySelector("img").getAttribute("src")));
      stage.appendChild(walker);
      void walker.offsetWidth;
      walker.style.transition = `left ${duration}ms linear`;
      walker.style.left = endX + "px";

      targets.forEach((c) => {
        const mouth = left + (c + 0.5) * b - walkerWidth * 0.6; // (walker's left when its front reaches the column)
        const at = Math.max(0, (mouth - startX) / speed);
        setTimeout(() => munchColumn(c), at);
      });

      setTimeout(() => {
        walker.remove();
        busy = false;
        tray.querySelectorAll("button").forEach((btn) => (btn.disabled = false));
        if (cleared()) win();
        else statusEl.textContent = `${munches} munch${munches === 1 ? "" : "es"} so far. Who's next?`;
      }, duration + 350);
    }

    tray.addEventListener("click", (event) => {
      const button = event.target.closest(".critter-btn");
      if (button) send(button);
    });
    build();
  }

  /* The meadow: critters wandering along the grass. Tap one to say hi. */

  const meadow = document.getElementById("meadow");
  const WANDERERS = [
    ["bee", "Bzzz!"], ["corgi", "Woof!"], ["duck", "Quack!"], ["penguin", "Waddle waddle."],
    ["snail", "No rush."], ["fox", "Got any cake?"], ["ladybug", "Hello!"], ["owl", "Hoo!"],
  ];
  if (meadow) {
    // (about one critter per 110px, so they don't pile up on a phone)
    const count = Math.max(3, Math.min(WANDERERS.length, Math.floor(meadow.clientWidth / 110)));
    const walkers = WANDERERS.slice(0, count).map(([name, line], i) => {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "wanderer";
      el.setAttribute("aria-label", `Say hi to the ${name}`);
      el.appendChild(critterImage(`assets/img/critters/${name}.webp`));
      el.addEventListener("click", () => {
        el.classList.remove("hop");
        void el.offsetWidth;
        el.classList.add("hop");
        say(el, line);
        sfx.chirp();
      });
      meadow.appendChild(el);
      return { el, x: 0, dir: i % 2 ? 1 : -1, speed: 0.02 + Math.random() * 0.03, restUntil: 0, placed: false };
    });

    function place(w) {
      w.el.style.transform = `translateX(${w.x.toFixed(1)}px)`;
      w.el.classList.toggle("flip", w.dir > 0);
    }

    const room = () => Math.max(0, meadow.clientWidth - 64);
    walkers.forEach((w, i) => {
      w.x = ((i + 0.5) / walkers.length) * room();
      place(w);
    });

    if (!reduceMotion) {
      let last = performance.now();
      const step = (now) => {
        const dt = Math.min(50, now - last);
        last = now;
        const max = room();
        for (const w of walkers) {
          if (now < w.restUntil) { w.el.classList.remove("walking"); continue; }
          w.el.classList.add("walking");
          w.x += w.dir * w.speed * dt;
          if (w.x <= 0 || w.x >= max) {
            w.x = Math.min(max, Math.max(0, w.x));
            w.dir *= -1;
          } else if (Math.random() < 0.002) {
            w.restUntil = now + 800 + Math.random() * 2200;
            if (Math.random() < 0.5) w.dir *= -1;
          }
          place(w);
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
  }

  /* Meet the Munchers: tap for a spin and a hello. */

  document.querySelectorAll(".muncher").forEach((card) => {
    card.addEventListener("click", () => {
      card.classList.remove("spin");
      void card.offsetWidth;
      card.classList.add("spin");
      say(card, card.dataset.say || "Hi!");
      sfx.chirp();
    });
  });
})();
