"use strict";

(() => {
  const root = document.documentElement;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const vault = window.SteelVault;
  const { make, paint, mount: mountTui } = window.SteelTui;
  const one = (selector, scope = document) => scope.querySelector(selector);
  const all = (selector, scope = document) => [...scope.querySelectorAll(selector)];
  const both = (en, ru) => [make("span", "en", en), make("span", "ru", ru)];
  const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, calm.matches ? 0 : ms); });
  const icon = (name, className = "") => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    svg.setAttribute("class", `i ${className}`.trim());
    svg.setAttribute("aria-hidden", "true");
    use.setAttribute("href", `/assets/img/icons.svg#${name}`);
    svg.append(use);
    return svg;
  };

  const language = () => {
    const titles = { en: document.title, ru: "Steelshell: SSH-клиент в стальной оболочке" };
    const apply = () => {
      const tongue = root.classList.contains("ru") ? "ru" : "en";
      root.lang = tongue;
      document.title = titles[tongue];
    };
    for (const toggle of all("[data-lang-toggle]")) {
      toggle.addEventListener("click", () => {
        const russian = root.classList.toggle("ru");
        apply();
        try { localStorage.setItem("steelshell-lang", russian ? "ru" : "en"); } catch (error) { return; }
      });
    }
    apply();
  };

  const copying = () => {
    for (const button of all("[data-copy]")) {
      const labels = all("[data-copy-label]", button);
      const previous = labels.map((label) => label.textContent);
      let timer = 0;
      button.addEventListener("click", async () => {
        const source = document.getElementById(button.dataset.copy);
        try {
          await navigator.clipboard.writeText(source.textContent.trim());
        } catch (error) {
          window.getSelection().selectAllChildren(source);
          return;
        }
        labels.forEach((label) => { label.textContent = label.classList.contains("ru") ? "Скопировано" : "Copied"; });
        button.classList.add("done");
        clearTimeout(timer);
        timer = setTimeout(() => {
          labels.forEach((label, index) => { label.textContent = previous[index]; });
          button.classList.remove("done");
        }, 1600);
      });
    }
  };

  const downloads = () => {
    const suffixes = { setup: "-setup.exe", zip: "-windows-x64.zip", apk: "-android.apk", "deb-amd64": "_amd64.deb", "deb-arm64": "_arm64.deb" };
    const apply = (release, prefix, attribute) => {
      if (!release) return;
      all(`[${attribute}]`).forEach((element) => { element.textContent = release.tag_name.replace(prefix, ""); });
      for (const asset of release.assets || []) {
        for (const [key, suffix] of Object.entries(suffixes)) {
          if (!asset.name.endsWith(suffix)) continue;
          all(`[data-download="${key}"]`).forEach((link) => { link.href = asset.browser_download_url; });
          all(`[data-size="${key}"]`).forEach((size) => { size.textContent = Math.max(1, Math.round(asset.size / 1048576)); });
        }
      }
    };
    fetch("https://api.github.com/repos/steelshell/releases/releases?per_page=30", { headers: { Accept: "application/vnd.github+json" }, cache: "no-store" })
      .then((response) => (response.ok ? response.json() : []))
      .then((releases) => {
        const published = releases.filter((release) => !release.draft && !release.prerelease);
        apply(published.find((release) => /^v\d/.test(release.tag_name)), /^v/, "data-app-version");
        apply(published.find((release) => /^cli-v\d/.test(release.tag_name)), /^cli-v/, "data-cli-version");
      })
      .catch(() => {});
  };

  const metal = () => {
    document.addEventListener("pointermove", (event) => {
      if (event.pointerType === "touch" || !(event.target instanceof Element)) return;
      const button = event.target.closest(".btn");
      if (!button) return;
      const box = button.getBoundingClientRect();
      button.style.setProperty("--x", `${event.clientX - box.left}px`);
      button.style.setProperty("--y", `${event.clientY - box.top}px`);
    }, { passive: true });

    const plate = one("[data-plate]");
    plate.addEventListener("pointermove", (event) => {
      const box = plate.getBoundingClientRect();
      plate.style.setProperty("--x", `${event.clientX - box.left}px`);
      plate.style.setProperty("--y", `${event.clientY - box.top}px`);
      plate.style.setProperty("--shine", "1");
    }, { passive: true });
    plate.addEventListener("pointerleave", () => plate.style.setProperty("--shine", "0"));
  };

  const terminal = () => {
    const hero = one("[data-hero]");
    const stage = one("[data-stage]");
    const dialog = one("[data-tui]");
    const trigger = one("[data-open]");
    const outside = [...all("body > header, body > footer, body > .skip, main > section"), one(".hero-grid")].filter((element) => element !== hero);
    let isOpen = false;
    let shell = null;

    const reveal = () => {
      if (!isOpen) return;
      dialog.classList.add("is-on");
      tui.focus();
    };
    const settle = () => {
      if (isOpen) return;
      dialog.hidden = true;
      tui.reset();
      root.classList.remove("shell-open", "shell-locked");
      outside.forEach((element) => { element.inert = false; });
      trigger.focus({ preventScroll: true });
    };
    const open = () => {
      if (isOpen) return;
      isOpen = true;
      window.scrollTo({ top: 0, behavior: calm.matches ? "auto" : "smooth" });
      root.classList.add("shell-open", "shell-locked");
      outside.forEach((element) => { element.inert = true; });
      dialog.hidden = false;
      tui.redraw();
      if (shell) shell.open(dialog.getBoundingClientRect());
      else requestAnimationFrame(reveal);
    };
    const close = () => {
      if (!isOpen) return;
      isOpen = false;
      dialog.classList.remove("is-on");
      if (!shell) {
        root.classList.remove("shell-open");
        setTimeout(settle, calm.matches ? 0 : 240);
        return;
      }
      shell.close();
      setTimeout(() => { if (!isOpen) root.classList.remove("shell-open"); }, calm.matches ? 0 : 480);
    };

    const tui = mountTui({ root: dialog, vault, onExit: close });
    try {
      shell = window.SteelShell.mount({
        canvas: one("[data-shell]"),
        hero,
        stage,
        area: one("[data-stage-area]"),
        onOpened: reveal,
        onClosed: settle,
        onHover: (over) => stage.toggleAttribute("data-hot", over),
        onActivate: open,
      });
    } catch (error) {
      shell = null;
    }
    const still = one("[data-still]");
    if (shell) root.classList.add("has-shell");
    else still.src = still.dataset.still;

    trigger.addEventListener("click", open);
    window.addEventListener("resize", () => { if (isOpen && shell) shell.reframe(dialog.getBoundingClientRect()); });
    document.addEventListener("keydown", (event) => { if (event.key === "Escape") close(); });
  };

  const devices = () => {
    all("[data-pixels]").forEach((canvas) => paint(canvas, canvas.dataset.pixels));
    const form = one("[data-add]");
    const field = one("#add-name");
    const status = one("[data-add-status]");
    const ledge = one("[data-ledge]");

    const bump = (name) => all(`[data-count="${name}"]`).forEach((element) => { element.textContent = Number(element.textContent) + 1; });
    const row = (host) => make("div", "row host is-new", [
      make("span", "tile", icon("hosts")),
      make("span", "who", [make("b", "", host.name), make("code", "", `${host.user}@${host.address}`)]),
      make("span", "sys"),
      make("span", "ms", [make("i"), ...both(`${host.ms} ms`, `${host.ms} мс`)]),
      icon("more", "dots"),
    ]);
    const line = (host) => make("p", "is-new", [make("span", "", host.name), make("i", "", `${host.user}@${host.address}`)]);
    const place = {
      win: (host) => {
        one('[data-list="win"]').prepend(row(host));
        all('.win [data-count]').forEach((element) => { element.textContent = Number(element.textContent) + 1; });
      },
      phone: (host) => {
        one('[data-list="phone"]').prepend(row(host));
        all('.ph [data-count]').forEach((element) => { element.textContent = Number(element.textContent) + 1; });
      },
      tty: (host) => {
        one('[data-list="tty"]').prepend(line(host));
        bump("tty");
      },
    };

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const name = (field.value.trim().replace(/\s+/g, "-") || field.placeholder).slice(0, 20);
      field.value = "";
      const host = await vault.add(name);
      ledge.classList.remove("is-hot");
      ledge.getBoundingClientRect();
      ledge.classList.add("is-hot");
      const narrow = window.innerWidth <= 760;
      if (window.matchMedia("(pointer: coarse)").matches) field.blur();
      for (const device of narrow ? ["tty", "phone", "win"] : ["win", "phone", "tty"]) {
        place[device](host);
        if (narrow && device === "tty") one(".tty").scrollIntoView({ block: "start", behavior: calm.matches ? "auto" : "smooth" });
        await pause(560);
      }
      status.replaceChildren(...both(`${host.name} is now on all your devices`, `${host.name} уже на всех ваших устройствах`));
    });
  };

  const wall = () => {
    const board = one("[data-records]");
    const status = one("[data-wall-status]");
    const edge = 3;
    const rows = [];
    const view = { columns: 100, length: 100, wraps: false, unit: 9, left: 0, column: null, y: 0, hover: null, focus: null, pinned: null, shown: null, frame: 0, last: 0 };
    const ruler = document.createElement("canvas").getContext("2d");

    const measure = () => {
      if (!rows.length) return;
      const style = getComputedStyle(rows[0].body);
      ruler.font = `${style.fontSize} ${style.fontFamily}`;
      view.unit = ruler.measureText("0".repeat(100)).width / 100;
      const box = rows[0].body.getBoundingClientRect();
      view.left = box.left;
      view.wraps = window.innerWidth <= 760;
      view.columns = view.wraps ? Math.floor(box.width / view.unit) : Math.min(420, Math.ceil(box.width / view.unit));
      view.length = view.wraps ? view.columns * 9 : view.columns;
      rows.forEach((row) => { row.state = null; render(row); });
    };

    const values = (json) => {
      const bright = new Uint8Array(json.length);
      for (const match of json.matchAll(/"(?:\\.|[^"\\])*"(:)?|-?\d+(?:\.\d+)?|true|false|null/g)) {
        if (!match[1]) bright.fill(1, match.index, match.index + match[0].length);
      }
      return bright;
    };

    const noise = (length) => {
      let text = "";
      for (let index = 0; index < length; index += 1) text += vault.alphabet[Math.floor(Math.random() * 64)];
      return text;
    };

    const render = (row) => {
      const columns = view.length;
      if (row.plain) row.element.style.setProperty("--lines", Math.ceil(row.plain.length / view.columns));
      if (row.radius <= 0 || !row.plain) {
        if (row.state !== "sealed") row.body.textContent = row.record.ciphertext.slice(0, columns);
        row.state = "sealed";
        return;
      }
      const from = Math.max(0, Math.ceil(row.centre - row.radius));
      const to = Math.min(columns, Math.floor(row.centre + row.radius) + 1);
      if (from === 0 && to === columns) {
        if (row.state === "open") return;
        row.state = "open";
      } else {
        row.state = "partial";
      }
      const left = from > 0 ? Math.min(to, from + edge) : 0;
      const right = to < columns ? Math.max(left, to - edge) : columns;
      const cipher = row.record.ciphertext.padEnd(columns);
      const plain = row.plain.padEnd(columns);
      const parts = [cipher.slice(0, from), make("b", "", noise(left - from))];
      const shown = make("i");
      let at = left;
      while (at < right) {
        const bright = Boolean(row.bright[at]);
        let end = at + 1;
        while (end < right && Boolean(row.bright[end]) === bright) end += 1;
        const text = plain.slice(at, end);
        shown.append(bright ? text : make("s", "", text));
        at = end;
      }
      parts.push(shown, make("b", "", noise(to - right)), cipher.slice(to, columns));
      row.body.replaceChildren(...parts);
    };

    const unseal = async (row) => {
      if (row.asked) return;
      row.asked = true;
      row.plain = await vault.open(row.record);
      row.bright = values(row.plain);
      wake();
    };

    const active = (row) => [view.hover, view.focus, view.pinned, view.shown].includes(row);
    const goal = (row) => {
      if (active(row)) return Math.max(row.centre, view.length - row.centre) + edge + 1;
      if (view.column === null) return 0;
      const drop = Math.abs(row.middle - view.y);
      return drop < 84 ? Math.sqrt(84 * 84 - drop * drop) / view.unit : 0;
    };

    const tick = (now) => {
      view.frame = 0;
      const delta = Math.min(0.05, view.last ? (now - view.last) / 1000 : 0.016);
      view.last = now;
      let busy = false;
      for (const row of rows) {
        if (view.column !== null && row !== view.focus && row !== view.shown) row.centre = view.column;
        const target = goal(row);
        if (target > 0 && !row.plain) {
          unseal(row);
          continue;
        }
        if (target === 0 && row.radius === 0) continue;
        const gap = target - row.radius;
        const step = Math.max(80, Math.abs(gap) * 9) * delta;
        row.radius = calm.matches || Math.abs(gap) <= step ? target : row.radius + Math.sign(gap) * step;
        render(row);
        row.element.classList.toggle("is-open", row.state === "open");
        row.element.classList.toggle("is-full", view.wraps && active(row));
        if (row.radius !== target || row.state === "partial") busy = true;
      }
      if (busy) wake();
      else view.last = 0;
    };
    const wake = () => { if (!view.frame) view.frame = requestAnimationFrame(tick); };

    const build = (record) => {
      const body = make("span", "rec-body");
      const element = make("div", "rec", [make("span", "", record.kind), make("span", "", `${record.id.slice(0, 8)}…`), make("span", "", String(record.revision)), body]);
      element.setAttribute("role", "button");
      element.setAttribute("aria-label", `${record.kind} ${record.id.slice(0, 8)}`);
      element.tabIndex = -1;
      return { record, element, body, plain: "", bright: [], asked: false, centre: 0, radius: 0, state: null, middle: 0 };
    };
    const rowOf = (target) => rows.find((row) => row.element.contains(target)) || null;
    const arrange = () => rows.forEach((row, index) => { row.element.tabIndex = index === 0 ? 0 : -1; });
    const aim = (event) => {
      const top = board.getBoundingClientRect().top;
      view.column = (event.clientX - view.left) / view.unit;
      view.y = event.clientY - top;
      rows.forEach((row) => { row.middle = row.element.offsetTop - board.offsetTop + row.element.offsetHeight / 2; });
    };

    board.addEventListener("pointermove", (event) => {
      if (event.pointerType === "touch") return;
      view.touched = true;
      view.shown = null;
      aim(event);
      view.hover = rowOf(event.target);
      wake();
    }, { passive: true });
    board.addEventListener("pointerleave", (event) => {
      if (event.pointerType === "touch") return;
      view.column = null;
      view.hover = null;
      wake();
    });
    board.addEventListener("click", (event) => {
      const row = rowOf(event.target);
      if (!row || event.pointerType !== "touch") return;
      view.touched = true;
      view.shown = null;
      row.centre = Math.max(0, (event.clientX - view.left) / view.unit);
      view.pinned = view.pinned === row ? null : row;
      wake();
    });
    board.addEventListener("focusin", async (event) => {
      const row = rowOf(event.target);
      if (!row || !row.element.matches(":focus-visible")) return;
      row.centre = 0;
      view.focus = row;
      wake();
      await unseal(row);
      status.textContent = await vault.open(row.record);
    });
    board.addEventListener("focusout", () => {
      view.focus = null;
      status.textContent = "";
      wake();
    });
    board.addEventListener("keydown", (event) => {
      const at = rows.findIndex((row) => row.element === event.target);
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (at < 0 || !step || !rows[at + step]) return;
      event.preventDefault();
      rows[at + step].element.focus();
    });

    let hinted = false;
    let seen = false;
    const hint = async () => {
      if (hinted || !seen || !rows.length || view.hover || view.pinned) return;
      hinted = true;
      const row = rows.find((item) => item.fresh) || rows[0];
      if (row.fresh) row.element.classList.add("is-new");
      row.fresh = false;
      await pause(500);
      if (calm.matches || view.hover) return;
      row.centre = 0;
      view.shown = row;
      wake();
      await pause(2600);
      if (view.shown === row) view.shown = null;
      wake();
    };

    vault.records.then((records) => {
      for (const record of records) {
        const row = build(record);
        rows.push(row);
        board.append(row.element);
      }
      arrange();
      measure();
      one("[data-wall-note]").hidden = !vault.genuine;
      hint();
    });
    vault.onAdd((host, record) => {
      const row = build(record);
      row.fresh = true;
      rows.unshift(row);
      one(".rec-head", board).after(row.element);
      arrange();
      measure();
      hinted = false;
      hint();
    });
    new IntersectionObserver((entries) => {
      seen = entries[0].isIntersecting;
      hint();
    }, { threshold: 0.4 }).observe(board);
    new ResizeObserver(measure).observe(board);
    document.fonts.ready.then(measure);
  };

  const agents = () => {
    const sheet = one("[data-sheet]");
    const rest = one("[data-talk-rest]");
    const waiting = one("[data-wait]");
    const again = one("[data-again]");
    const toast = one("[data-ask-toast]");
    const until = { "15m": ["until 13:03", "до 13:03"], "1h": ["until 13:48", "до 13:48"], "24h": ["until 12:48 tomorrow", "до 12:48 завтра"] };
    let round = 0;

    const groups = all('[role="radiogroup"]', sheet).map((group) => {
      const options = all('[role="radio"]', group);
      const choose = (option) => options.forEach((other) => {
        const chosen = other === option;
        other.setAttribute("aria-checked", String(chosen));
        other.tabIndex = chosen ? 0 : -1;
      });
      const initial = options.find((option) => option.getAttribute("aria-checked") === "true");
      choose(initial);
      group.addEventListener("click", (event) => {
        const option = event.target.closest('[role="radio"]');
        if (option) choose(option);
      });
      group.addEventListener("keydown", (event) => {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        const next = options[(options.indexOf(document.activeElement) + step + options.length) % options.length];
        choose(next);
        next.focus();
      });
      return { value: () => options.find((option) => option.getAttribute("aria-checked") === "true").dataset, reset: () => choose(initial) };
    });

    const call = (name, args) => make("p", "call", [make("b", "", name), ` ${args}`]);
    const out = (text, className = "") => make("p", `out ${className}`.trim(), text);
    const reply = (en, ru) => make("p", "reply", both(en, ru));

    const endings = {
      full: (span) => [
        [260, out(`approved, full access ${until[span][0]}`, "good")],
        [760, call("run_command", "cp -p src/server.js src/server.js.bak")],
        [820, call("write_file", "/srv/api/src/server.js")],
        [160, out("- import router from './router.js'", "bad")],
        [120, out("+ import router from './routes/index.js'", "good")],
        [900, call("run_command", "node --check src/server.js && sudo -n systemctl restart api")],
        [1000, call("run_command", "curl -fsS localhost:8080/health")],
        [420, out("ok")],
        [700, reply("The deploy moved router.js to routes/index.js, but server.js still imported the old path. Line 4 is fixed, api is restarted and /health answers ok. The previous version is in src/server.js.bak.", "После деплоя router.js переехал в routes/index.js, а server.js импортировал его по старому пути. Строка 4 исправлена, api перезапущен, /health отвечает ok. Прежняя версия файла лежит в src/server.js.bak.")],
      ],
      read: (span) => [
        [260, out(`approved, read only ${until[span][0]}`, "good")],
        [1000, reply("Access stays read only, so nothing was changed. The fix is one line: in /srv/api/src/server.js, line 4, import ./routes/index.js instead of ./router.js, then restart api.", "Доступ остался только на чтение, поэтому на сервере ничего не изменилось. Починить можно одной строкой: в /srv/api/src/server.js, строка 4, замените ./router.js на ./routes/index.js и перезапустите api.")],
      ],
      deny: () => [
        [260, out("denied", "bad")],
        [1000, reply("Access was denied, so nothing was changed. If you want to fix it yourself: in /srv/api/src/server.js, line 4, import ./routes/index.js instead of ./router.js, then restart api.", "Доступ не выдан, на сервере ничего не изменилось. Если хотите починить сами: в /srv/api/src/server.js, строка 4, замените ./router.js на ./routes/index.js и перезапустите api.")],
      ],
    };
    const notices = {
      full: (span) => both(`prod-api-1: full access ${until[span][0]}`, `prod-api-1: полный доступ ${until[span][1]}`),
      read: (span) => both(`prod-api-1: read only ${until[span][0]}`, `prod-api-1: только чтение ${until[span][1]}`),
      deny: () => both("Claude Code got no access", "Claude Code не получил доступ"),
    };

    const settle = async (ending, span, keyboard) => {
      const turn = ++round;
      sheet.classList.add("is-down");
      toast.replaceChildren(...notices[ending](span));
      toast.classList.add("is-on");
      waiting.hidden = true;
      const box = waiting.parentElement.getBoundingClientRect();
      if (box.bottom < 80 || box.bottom > window.innerHeight) rest.scrollIntoView({ block: "center", behavior: calm.matches ? "auto" : "smooth" });
      for (const [delay, element] of endings[ending](span)) {
        await pause(delay);
        if (turn !== round) return;
        rest.append(element);
      }
      await pause(500);
      if (turn !== round) return;
      again.hidden = false;
      if (keyboard) again.focus({ preventScroll: true });
    };

    sheet.addEventListener("click", (event) => {
      const answer = event.target.closest("[data-answer]");
      if (!answer) return;
      const [level, span] = groups.map((group) => group.value());
      settle(answer.dataset.answer === "deny" ? "deny" : level.level, span.span, event.detail === 0);
    });
    again.addEventListener("click", (event) => {
      round += 1;
      rest.replaceChildren();
      waiting.hidden = false;
      again.hidden = true;
      toast.classList.remove("is-on");
      sheet.classList.remove("is-down");
      groups.forEach((group) => group.reset());
      if (event.detail === 0) one('[data-level][aria-checked="true"]', sheet).focus({ preventScroll: true });
    });
  };

  for (const part of [language, copying, downloads, metal, terminal, devices, wall, agents]) part();
})();
