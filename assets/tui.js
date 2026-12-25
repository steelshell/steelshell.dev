"use strict";

(() => {
  const LOGO = {
    large: ["000000000013310000000000", "000000001333333100000000", "000000023333333320000000", "000002333333333333200000", "000133133333333333331000", "003331001333333333333300", "033331000023333333333320", "033331000000233333333310", "033331000000013333332000", "033331002000000133310000", "033331003310000001000000", "003331000233000000000000", "000131000033100000200000", "010000002331000000232000", "133100003200233310233310", "033321000000122200233330", "033333200000000000233331", "033333332000000000233331", "033333333320000000233331", "033333333333200000233330", "003333333333331000233310", "000133333333333310331000", "000002333333333333200000", "000000023333333320000000", "000000001333332000000000", "000000000013310000000000"],
    small: ["00000133100000", "00002333320000", "00233333333200", "03300233333330", "23300013333330", "23300000133200", "13301310000000", "01300130001000", "11001311101310", "23200002211332", "23332000001332", "23333310001332", "03333333101330", "00133333332200", "00002333320000", "00000133100000"],
  };
  const SHADES = [null, "#1d6b4c", "#2fa877", "#3dd598"];
  const CHIPS = ["uptime", "df -h", "free -h", "ls"];

  const make = (tag, className, content) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (content !== undefined) element.append(...[content].flat());
    return element;
  };

  const paint = (canvas, size) => {
    const rows = LOGO[size];
    canvas.width = rows[0].length;
    canvas.height = rows.length;
    const context = canvas.getContext("2d");
    rows.forEach((row, y) => [...row].forEach((level, x) => {
      if (!SHADES[level]) return;
      context.fillStyle = SHADES[level];
      context.fillRect(x, y, 1, 1);
    }));
  };

  const clock = () => new Date().toTimeString().slice(0, 8);
  const stamp = (seconds) => {
    const date = new Date(Date.now() - seconds * 1000);
    return `${date.toString().slice(4, 10)} ${date.toTimeString().slice(0, 8)}`;
  };

  const answer = (host, command) => {
    switch (command.replace(/\s+/g, " ")) {
      case "help": return { dim: "This demo knows uptime, df -h, free -h, ls, pwd, whoami, hostname, uname -a, date, ss -tln, cat /etc/os-release, clear and exit" };
      case "uptime": return ` ${clock()} up ${host.up},  1 user,  load average: ${host.load}`;
      case "df -h": return `Filesystem      Size  Used Avail Use% Mounted on\n/dev/vda1       ${host.disk.map((part, index) => part.padStart([4, 6, 6, 5][index])).join("")} /`;
      case "free -h": return `               total        used        free   available\nMem:    ${host.memory.map((part) => part.padStart(12)).join("")}`;
      case "ls": return host.files;
      case "pwd": return host.user === "root" ? "/root" : `/home/${host.user}`;
      case "whoami": return host.user;
      case "hostname": return host.name;
      case "date": return new Date().toString().replace(/ GMT.*$/, "");
      case "uname -a": return `Linux ${host.name} ${host.kernel} #1 SMP PREEMPT_DYNAMIC x86_64 GNU/Linux`;
      case "cat /etc/os-release": return `PRETTY_NAME="${host.os}"`;
      case "ss -tln": return `State   Recv-Q  Send-Q  Local Address:Port\n${host.ports.map((port) => `LISTEN  0       ${port === 22 ? 128 : 511}     0.0.0.0:${port}`).join("\n")}`;
      case "journalctl -u api -n 4 --no-pager": {
        if (!host.ports.includes(8080)) return "-- No entries --";
        return [[96, "GET /v1/orders 200 35ms"], [61, "GET /v1/orders 200 42ms"], [24, "POST /v1/payments 201 118ms"], [3, "GET /health 200 1ms"]].map(([ago, line]) => `${stamp(ago)} ${host.name} node[2214]: ${line}`).join("\n");
      }
      case "sudo systemctl restart api && systemctl is-active api": return host.ports.includes(8080) ? "active" : { bad: "Failed to restart api.service: Unit api.service not found." };
      case "rm -rf /": return { bad: "rm: it is dangerous to operate recursively on '/'\nrm: use --no-preserve-root to override this failsafe" };
      default:
        if (/^sudo \S/.test(command)) return answer(host, command.slice(5).trim());
        return { bad: `${command.split(/\s+/)[0]}: command not found`, dim: "This is a demo with a few commands, type help to see them" };
    }
  };

  const mount = ({ root, vault, onExit }) => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const coarse = window.matchMedia("(pointer: coarse)");
    const state = { tab: "hosts", picked: { hosts: "prod-api-1", snippets: vault.snippets[0].name, agents: "prod-api-1" }, query: { hosts: "", snippets: "", agents: "" }, host: null, history: [], at: 0, run: 0 };

    const logo = make("canvas");
    paint(logo, "large");
    const word = make("p", "tui-word", "STEELSHELL");
    const tabs = [["hosts", "Hosts"], ["snippets", "Snippets"], ["agents", "AI agents"]].map(([id, label], index) => {
      const button = make("button", "", [make("b", "", String(index + 1)), label, make("em")]);
      button.type = "button";
      button.dataset.tab = id;
      return button;
    });
    const side = make("div", "tui-side", [logo, word, ...tabs, make("p", "", "max@steelshell.dev"), make("p", "tui-sync", [make("i"), "synced just now"])]);
    logo.setAttribute("aria-hidden", "true");
    word.setAttribute("aria-hidden", "true");

    const search = make("input");
    Object.assign(search, { type: "text", placeholder: "Search", autocomplete: "off", spellcheck: false });
    search.setAttribute("autocapitalize", "off");
    search.setAttribute("aria-label", "Search");
    const total = make("em");
    const find = make("label", "tui-find", [make("span", "", "›"), search, total]);
    const list = make("div", "tui-list");
    list.tabIndex = 0;
    list.setAttribute("role", "listbox");
    const main = make("div", "tui-main", [find, list]);
    const card = make("div", "tui-card");
    const shell = make("div", "tui-shell");
    const keys = make("div", "tui-keys");
    shell.hidden = true;
    root.append(side, main, card, shell, keys);

    const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, calm.matches ? 0 : ms); });
    const matches = (...parts) => parts.join(" ").toLowerCase().includes(state.query[state.tab].trim().toLowerCase());
    const items = () => {
      if (state.tab === "snippets") return vault.snippets.filter((snippet) => matches(snippet.name, snippet.command));
      return vault.hosts.filter((host) => matches(host.name, host.user, host.address, host.group || ""));
    };
    const current = () => {
      const shown = items();
      return shown.find((item) => item.name === state.picked[state.tab]) || shown[0] || null;
    };

    const row = (item, className, content) => {
      const element = make("div", `tui-row${className}`, content);
      element.dataset.name = item.name;
      element.id = `tui-${state.tab}-${vault[state.tab === "snippets" ? "snippets" : "hosts"].indexOf(item)}`;
      element.setAttribute("role", "option");
      const chosen = item === current();
      element.setAttribute("aria-selected", String(chosen));
      if (chosen) list.setAttribute("aria-activedescendant", element.id);
      return element;
    };

    const badge = (host) => (host.agents ? make("u", host.agents === "read" ? "read" : "", "AI") : "");
    const hostRow = (host) => row(host, host.fresh ? " fresh" : "", [make("b", "", host.name), make("span", "", `${host.user}@${host.address}`), badge(host)]);

    const drawHosts = () => {
      const shown = items();
      const out = shown.filter((host) => !host.group).map(hostRow);
      for (const group of vault.groups) {
        const inside = shown.filter((host) => host.group === group.name);
        if (!inside.length) continue;
        const head = make("h4", "", [make("i", `dot g-${group.tone}`), group.name.toUpperCase(), make("em", "", String(inside.length))]);
        head.setAttribute("role", "presentation");
        out.push(head, ...inside.map(hostRow));
      }
      return out;
    };

    const drawAgents = () => items().map((host) => {
      const level = make("span", `tui-level ${host.agents || "off"}`, host.agents || "off");
      return row(host, ` wide${host.agents ? "" : " idle"}`, [make("b", "", host.name), level]);
    });

    const drawSnippets = () => items().map((snippet) => row(snippet, " code", [make("b", "", snippet.name), make("span", "", snippet.command)]));

    const pairs = (rows) => make("dl", "", rows.flatMap(([name, value, tone]) => [make("dt", "", name), make("dd", tone || "", value)]));
    const guide = (rows) => make("div", "tui-guide", rows.map(([key, label, act]) => {
      const button = make("button", "", [make("kbd", "", key), label]);
      button.type = "button";
      button.dataset.act = act;
      button.tabIndex = -1;
      return button;
    }));

    const drawCard = () => {
      const item = current();
      if (state.tab === "agents") {
        const activity = [["15:47", "prod-api-1", "uptime && df -h /"], ["15:46", "staging-web", "/home/deploy"], ["15:41", "prod-api-1", "/srv/api/src/server.js"]];
        return [
          make("h3", "", "AI agents"),
          make("p", "", "Agents such as Claude Code work on the servers you share here. They never see passwords or keys, and every action is logged."),
          make("h4", "", "RECENT ACTIVITY"),
          ...activity.map(([time, host, what]) => make("p", "tui-log", [make("i", "", time), " ", make("u", "", "✓"), " ", make("b", "", host), ` ${what}`])),
        ];
      }
      if (!item) return [make("p", "", "Nothing matches. Esc clears the search.")];
      if (state.tab === "snippets") return [make("h3", "", item.name), make("pre", "", item.command), guide([["⏎", `Run on ${state.picked.hosts}`, "enter"]])];
      const level = item.agents === "full" ? ["full access", "ok"] : item.agents === "read" ? ["read only", "warn"] : ["off", "off"];
      return [
        make("h3", "", item.name),
        make("p", "", `${item.user}@${item.address}`),
        pairs([["Group", item.group || "none"], ["Sign-in", item.signIn], ["System", item.os], ["Host key", "✓ trusted here", "ok"], ["AI agents", ...level]]),
        guide([["⏎", "Open terminal", "enter"], ["a", "AI agent access", "access"]]),
      ];
    };

    const hint = (key, label, act, className = "") => {
      const button = make("button", className, key ? [make("kbd", "", key), label] : [label]);
      button.type = "button";
      button.dataset.act = act;
      return button;
    };

    const toast = make("output");
    let toastTimer = 0;
    const say = (text) => {
      toast.textContent = text;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toast.textContent = ""; }, 3600);
    };

    const drawKeys = () => {
      if (state.host) {
        keys.replaceChildren(hint("^D", "hosts", "leave"), ...CHIPS.map((command) => {
          const button = hint("", command, "chip", "chip");
          button.dataset.command = command;
          return button;
        }), toast, hint("esc", "close", "close", "last"));
        return;
      }
      const first = { hosts: hint("⏎", "terminal", "enter"), snippets: hint("⏎", "run", "enter"), agents: hint("←→", "access", "cycle") }[state.tab];
      keys.replaceChildren(first, hint("/", "search", "search"), hint("1 2 3", "tabs", "next", "wide"), toast, hint("esc", "close", "close", "last"));
    };

    const draw = () => {
      const counts = { hosts: vault.hosts.length, snippets: vault.snippets.length, agents: vault.hosts.filter((host) => host.agents).length };
      tabs.forEach((tab) => {
        tab.setAttribute("aria-current", String(tab.dataset.tab === state.tab));
        tab.querySelector("em").textContent = counts[tab.dataset.tab];
      });
      const labels = { hosts: "Hosts", snippets: "Snippets", agents: "AI agents" };
      total.textContent = state.tab === "agents" ? `${counts.agents} shared` : `${items().length} ${state.tab}`;
      if (search.value !== state.query[state.tab]) search.value = state.query[state.tab];
      list.setAttribute("aria-label", labels[state.tab]);
      list.removeAttribute("aria-activedescendant");
      list.replaceChildren(...{ hosts: drawHosts, snippets: drawSnippets, agents: drawAgents }[state.tab]());
      card.replaceChildren(...drawCard());
      drawKeys();
      const chosen = list.querySelector('[aria-selected="true"]');
      if (chosen && !root.hidden) chosen.scrollIntoView({ block: "nearest" });
    };

    const pick = (name) => {
      state.picked[state.tab] = name;
      draw();
    };

    const move = (step) => {
      const shown = state.tab === "hosts" ? [...list.querySelectorAll(".tui-row")].map((element) => element.dataset.name) : items().map((item) => item.name);
      if (!shown.length) return;
      const from = shown.indexOf(current().name);
      pick(shown[Math.min(shown.length - 1, Math.max(0, from + step))]);
    };

    const show = (tab) => {
      state.tab = tab;
      draw();
      list.focus({ preventScroll: true });
    };

    const cycle = (step) => {
      const host = current();
      if (!host) return;
      const levels = [null, "read", "full"];
      host.agents = levels[(levels.indexOf(host.agents) + step + 3) % 3];
      draw();
    };

    let input = null;
    const prompt = () => (state.host.user === "root" ? `root@${state.host.name}:~#` : `${state.host.user}@${state.host.name}:~$`);
    const print = (content, className = "") => {
      const line = make("div", className, content);
      shell.insertBefore(line, shell.lastElementChild);
      shell.scrollTop = shell.scrollHeight;
    };
    const echo = (command) => print([make("span", "ps", prompt()), ` ${command}`]);

    const leave = () => {
      if (!state.host) return;
      const { name } = state.host;
      state.host = null;
      state.run += 1;
      input = null;
      shell.hidden = true;
      shell.replaceChildren();
      for (const part of [side, main, card]) part.hidden = false;
      draw();
      say(`✓ Back from ${name}`);
      list.focus({ preventScroll: true });
    };

    const run = (command) => {
      const line = command.trim();
      echo(command);
      if (!line) return;
      state.history.push(line);
      state.at = state.history.length;
      if (line === "exit" || line === "logout") {
        const session = state.run;
        setTimeout(() => { if (session === state.run) leave(); }, 220);
        return;
      }
      if (line === "clear") {
        while (shell.childElementCount > 1) shell.firstElementChild.remove();
        return;
      }
      const result = answer(state.host, line);
      if (typeof result === "string") {
        if (result) print(result);
        return;
      }
      if (result.bad) print(result.bad, "err");
      if (result.dim) print(result.dim, "dim");
    };

    const type = async (command) => {
      if (!input) return;
      const session = state.run;
      const target = input;
      target.value = "";
      for (let length = 1; length <= command.length; length += 1) {
        target.value = command.slice(0, length);
        await wait(16);
        if (session !== state.run || !input) return;
      }
      await wait(130);
      if (session !== state.run || !input) return;
      target.value = "";
      run(command);
    };

    const connect = (host) => {
      state.host = host;
      state.history = [];
      state.at = 0;
      state.run += 1;
      host.fresh = false;
      for (const part of [side, main, card]) part.hidden = true;
      shell.hidden = false;
      input = make("input");
      Object.assign(input, { type: "text", autocomplete: "off", spellcheck: false });
      input.setAttribute("autocapitalize", "off");
      input.setAttribute("enterkeyhint", "send");
      input.setAttribute("aria-label", `Command on ${host.name}`);
      shell.replaceChildren(make("label", "", [make("span", "ps", prompt()), input]));
      print([make("span", "ps", "● "), "Connected to ", make("b", "", host.name), make("span", "dim", `  ${host.user}@${host.address}, exit or Ctrl+D brings you back`)]);
      print(`\nWelcome to ${host.os} (${host.kernel})\n `);
      drawKeys();
      if (coarse.matches) list.blur();
      else input.focus({ preventScroll: true });
    };

    const activate = async () => {
      const item = current();
      if (!item) return;
      if (state.tab === "agents") {
        cycle(1);
        return;
      }
      if (state.tab === "hosts") {
        state.picked.hosts = item.name;
        connect(item);
        return;
      }
      connect(vault.hosts.find((host) => host.name === state.picked.hosts) || vault.hosts[0]);
      await wait(260);
      await type(item.command);
    };

    const act = (name, source) => {
      if (name === "enter") activate();
      else if (name === "search") search.focus({ preventScroll: true });
      else if (name === "next") show({ hosts: "snippets", snippets: "agents", agents: "hosts" }[state.tab]);
      else if (name === "cycle") cycle(1);
      else if (name === "leave") leave();
      else if (name === "close") onExit();
      else if (name === "chip") {
        if (!coarse.matches) input.focus({ preventScroll: true });
        type(source.dataset.command);
      }
      else if (name === "access") {
        const host = current();
        if (host) state.picked.agents = host.name;
        show("agents");
      }
    };

    root.addEventListener("click", (event) => {
      const button = event.target.closest("[data-act]");
      if (button) {
        act(button.dataset.act, button);
        return;
      }
      const tab = event.target.closest("[data-tab]");
      if (tab) {
        show(tab.dataset.tab);
        return;
      }
      const chosen = event.target.closest(".tui-row");
      if (chosen) {
        const again = chosen.dataset.name === state.picked[state.tab] || event.pointerType === "touch";
        pick(chosen.dataset.name);
        list.focus({ preventScroll: true });
        if (again) activate();
        return;
      }
      if (input && shell.contains(event.target) && !window.getSelection().toString()) input.focus({ preventScroll: true });
    });

    search.addEventListener("input", () => {
      state.query[state.tab] = search.value;
      draw();
    });

    const sessionKey = (event) => {
      if (event.key === "Enter") {
        const { value } = input;
        input.value = "";
        run(value);
      } else if (event.ctrlKey && event.key === "d") {
        if (!input.value) {
          echo("logout");
          setTimeout(leave, 160);
        }
      } else if (event.ctrlKey && event.key === "c" && !window.getSelection().toString()) {
        echo(`${input.value}^C`);
        input.value = "";
      } else if (event.ctrlKey && event.key === "l") {
        run("clear");
      } else if (event.key === "ArrowUp" && state.history.length) {
        state.at = Math.max(0, state.at - 1);
        input.value = state.history[state.at];
      } else if (event.key === "ArrowDown" && state.history.length) {
        state.at = Math.min(state.history.length, state.at + 1);
        input.value = state.history[state.at] || "";
      } else {
        return;
      }
      event.preventDefault();
    };

    root.addEventListener("keydown", (event) => {
      if (event.isComposing) return;
      if (event.target === search) {
        if (event.key === "Escape" && !search.value) {
          event.preventDefault();
          event.stopPropagation();
          list.focus({ preventScroll: true });
        } else if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          state.query[state.tab] = "";
          draw();
        } else if (event.key === "Enter" || event.key === "ArrowDown") {
          event.preventDefault();
          list.focus({ preventScroll: true });
        }
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onExit();
        return;
      }
      if (state.host) {
        if (event.target === input) sessionKey(event);
        else if (event.key.length === 1 && event.key !== " " && !event.ctrlKey && !event.metaKey && !event.altKey) input.focus({ preventScroll: true });
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const steps = { ArrowDown: 1, j: 1, ArrowUp: -1, k: -1, PageDown: 8, PageUp: -8, Home: -99, End: 99 };
      const onButton = event.target.closest("button");
      if (event.key in steps) move(steps[event.key]);
      else if (event.key === "1") show("hosts");
      else if (event.key === "2") show("snippets");
      else if (event.key === "3") show("agents");
      else if (event.key === "/") search.focus({ preventScroll: true });
      else if (event.key === "q") onExit();
      else if (event.key === "a" && state.tab === "hosts") act("access");
      else if (event.key === "ArrowRight" && state.tab === "agents") cycle(1);
      else if (event.key === "ArrowLeft" && state.tab === "agents") cycle(-1);
      else if ((event.key === "Enter" || (event.key === "ArrowRight" && state.tab === "hosts")) && !onButton) activate();
      else return;
      event.preventDefault();
    });

    vault.onAdd((host) => {
      state.picked.hosts = host.name;
      if (!state.host) draw();
    });
    draw();

    return {
      focus() {
        if (state.host && input) input.focus({ preventScroll: true });
        else list.focus({ preventScroll: true });
      },
      reset() {
        leave();
        for (const tab of Object.keys(state.query)) state.query[tab] = "";
        state.tab = "hosts";
        toast.textContent = "";
        draw();
      },
      redraw: draw,
    };
  };

  window.SteelTui = { mount, paint, make };
})();
