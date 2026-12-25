"use strict";

(() => {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const subtle = window.crypto && window.crypto.subtle;

  const bytes = (length) => crypto.getRandomValues(new Uint8Array(length));
  const base64 = (data) => {
    let text = "";
    for (const byte of data) text += String.fromCharCode(byte);
    return btoa(text);
  };
  const unbase64 = (text) => Uint8Array.from(atob(text), (character) => character.charCodeAt(0));
  const uuid = () => {
    const data = bytes(16);
    data[6] = (data[6] & 15) | 64;
    data[8] = (data[8] & 63) | 128;
    const hex = [...data].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
  };

  const now = Math.floor(Date.now() / 1000);
  const day = 86400;

  const groups = [
    { name: "Homelab", tone: "blue", icon: "home", color: "#5B9DFF" },
    { name: "Production", tone: "red", icon: "cloud", color: "#F2626A" },
    { name: "Staging", tone: "amber", icon: "flask", color: "#F5B544" },
  ];

  const hosts = [
    { name: "personal-vps", user: "max", address: "vps.example.org", group: null, signIn: "key personal-ed25519", agents: null, os: "Arch Linux", kernel: "6.17.9-arch1-1", up: "19 days,  6:27", load: "0.06, 0.04, 0.01", disk: ["40G", "17G", "21G", "45%"], memory: ["1.9Gi", "612Mi", "310Mi", "1.2Gi"], files: "dotfiles  notes  www", ports: [22, 80, 443] },
    { name: "homelab-nas", user: "admin", address: "192.168.1.40", group: "Homelab", signIn: "password", agents: null, os: "Debian GNU/Linux 12 (bookworm)", kernel: "6.1.0-26-amd64", up: "203 days,  9:51", load: "0.21, 0.17, 0.15", disk: ["7.3T", "4.9T", "2.1T", "71%"], memory: ["15Gi", "3.2Gi", "6.0Gi", "11Gi"], files: "media  photos  timemachine", ports: [22, 445, 5000] },
    { name: "router", user: "admin", address: "192.168.1.2", group: "Homelab", signIn: "password", agents: null, os: "OpenWrt 23.05.4", kernel: "5.15.162", up: "12 days,  4:03", load: "0.03, 0.04, 0.00", disk: ["14M", "2.1M", "12M", "15%"], memory: ["238Mi", "61Mi", "120Mi", "158Mi"], files: "", ports: [22, 53, 80] },
    { name: "prod-api-1", user: "deploy", address: "10.0.4.12", group: "Production", signIn: "key deploy-ed25519", agents: "full", os: "Ubuntu 24.04.1 LTS", kernel: "6.8.0-45-generic", up: "41 days,  3:12", load: "0.42, 0.38, 0.31", disk: ["78G", "31G", "44G", "42%"], memory: ["7.7Gi", "2.4Gi", "3.1Gi", "5.3Gi"], files: "deploy.sh  logs  package.json  src", ports: [22, 443, 8080] },
    { name: "prod-api-2", user: "deploy", address: "10.0.4.13", group: "Production", signIn: "key deploy-ed25519", agents: null, os: "Ubuntu 24.04.1 LTS", kernel: "6.8.0-45-generic", up: "41 days,  3:09", load: "0.31, 0.29, 0.27", disk: ["78G", "29G", "46G", "39%"], memory: ["7.7Gi", "2.1Gi", "3.4Gi", "5.6Gi"], files: "deploy.sh  logs  package.json  src", ports: [22, 443, 8080] },
    { name: "prod-db", user: "postgres", address: "10.0.4.20", group: "Production", signIn: "key deploy-ed25519", agents: null, os: "Debian GNU/Linux 12 (bookworm)", kernel: "6.1.0-26-amd64", up: "88 days, 17:40", load: "1.12, 0.97, 0.91", disk: ["480G", "212G", "244G", "47%"], memory: ["31Gi", "22Gi", "1.2Gi", "8.4Gi"], files: "backups  wal-archive", ports: [22, 5432, 9187] },
    { name: "staging-web", user: "deploy", address: "staging.example.dev", group: "Staging", signIn: "password", agents: "read", os: "Ubuntu 22.04.4 LTS", kernel: "5.15.0-122-generic", up: "6 days, 22:15", load: "0.08, 0.05, 0.01", disk: ["40G", "12G", "26G", "32%"], memory: ["3.8Gi", "1.1Gi", "1.6Gi", "2.5Gi"], files: "current  releases  shared", ports: [22, 80, 443] },
  ];

  const snippets = [
    { name: "Disk usage", command: "df -h" },
    { name: "Last api logs", command: "journalctl -u api -n 4 --no-pager" },
    { name: "Open ports", command: "ss -tln" },
    { name: "Restart api", command: "sudo systemctl restart api && systemctl is-active api" },
  ];

  const ids = { group: uuid(), key: uuid() };
  const hostPayload = (host, extra) => ({
    label: host.name,
    hostname: host.address,
    port: 22,
    username: host.user,
    ...extra,
    created: now - 212 * day,
  });

  const drafts = [
    ["host", "prod-api-1", 1418, hostPayload(hosts[3], { password: null, key: ids.key, group: ids.group, os: "ubuntu", osName: hosts[3].os, order: 3, favorite: true, lastConnected: now - 1260 })],
    ["host", "staging-web", 1416, hostPayload(hosts[6], { password: "otter-lamp-42-quiet", key: null, os: "ubuntu", osName: hosts[6].os, order: 6, favorite: false, lastConnected: now - 5400 })],
    ["key", "deploy", 1398, { label: "deploy-ed25519", type: "ssh-ed25519", passphrase: "seven-copper-kites", privateKey: `-----BEGIN OPENSSH ${"PRIVATE"} KEY-----\n${base64(bytes(96))}`, created: now - 212 * day }],
    ["snippet", "restart", 1377, { name: snippets[3].name, command: snippets[3].command, created: now - 90 * day }],
    ["host", "homelab-nas", 1365, hostPayload(hosts[1], { password: "Basement!shelf3", key: null, os: "debian", osName: hosts[1].os, order: 1, favorite: false, lastConnected: now - 2 * day })],
    ["group", "production", 1240, { name: "Production", icon: "cloud", color: "#F2626A", parent: null, created: now - 212 * day }],
    ["history", "prod-api-1", 1239, { host: "prod-api-1", entries: [["journalctl -u api -f", (now - 1500) * 1000, 14], ["sudo nginx -t && sudo systemctl reload nginx", (now - 9000) * 1000, 6], ["tail -f logs/error.log", (now - 1300) * 1000, 9]] }],
    ["proxy", "office", 1102, { label: "office", kind: "socks5", hostname: "gate.example.org", port: 1080, username: "max", password: "tin-roof-88", created: now - 140 * day }],
    ["setting", "font", 987, { key: "terminal.font", value: "JetBrains Mono" }],
  ];

  const associated = (record) => encoder.encode(`${record.kind}:${record.id}`);
  const secret = subtle ? subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]) : null;

  const seal = async (record, payload) => {
    const plain = encoder.encode(JSON.stringify(payload));
    if (!subtle) return base64(bytes(plain.length + 28));
    const nonce = bytes(12);
    const body = await subtle.encrypt({ name: "AES-GCM", iv: nonce, additionalData: associated(record), tagLength: 128 }, await secret, plain);
    const sealed = new Uint8Array(12 + body.byteLength);
    sealed.set(nonce);
    sealed.set(new Uint8Array(body), 12);
    return base64(sealed);
  };

  const fallback = new Map();

  const open = async (record) => {
    if (!subtle) return fallback.get(record.id);
    const sealed = unbase64(record.ciphertext);
    const body = await subtle.decrypt({ name: "AES-GCM", iv: sealed.slice(0, 12), additionalData: associated(record), tagLength: 128 }, await secret, sealed.slice(12));
    return decoder.decode(body);
  };

  const store = async (kind, id, revision, payload) => {
    const record = { kind, id, revision, ciphertext: "" };
    record.ciphertext = await seal(record, payload);
    if (!subtle) fallback.set(id, JSON.stringify(payload));
    return record;
  };

  const listeners = new Set();
  const known = { "host:prod-api-1": uuid(), "key:deploy": ids.key, "group:production": ids.group };
  let revision = drafts[0][2];
  let octet = 20 + Math.floor(Math.random() * 60);

  const records = Promise.all(drafts.map(([kind, slug, at, payload]) => store(kind, known[`${kind}:${slug}`] || uuid(), at, payload)));

  const add = async (wanted) => {
    let name = wanted;
    for (let copy = 2; hosts.some((host) => host.name === name); copy += 1) name = `${wanted}-${copy}`;
    octet += 1 + Math.floor(Math.random() * 6);
    revision += 1;
    const host = { name, user: "root", address: `203.0.113.${octet % 250}`, group: null, signIn: "key personal-ed25519", agents: null, fresh: true, ms: 18 + Math.floor(Math.random() * 60), os: "Ubuntu 24.04.1 LTS", kernel: "6.8.0-45-generic", up: "2 min", load: "0.12, 0.05, 0.01", disk: ["40G", "2.1G", "36G", "6%"], memory: ["3.8Gi", "240Mi", "3.2Gi", "3.5Gi"], files: "", ports: [22] };
    hosts.unshift(host);
    const record = await store("host", uuid(), revision, { ...hostPayload(host, { password: null, key: uuid(), group: null, order: hosts.length, favorite: false }), created: Math.floor(Date.now() / 1000) });
    for (const listener of listeners) listener(host, record);
    return host;
  };

  window.SteelVault = { groups, hosts, snippets, records, open, add, alphabet, genuine: Boolean(subtle), onAdd: (listener) => listeners.add(listener) };
})();
