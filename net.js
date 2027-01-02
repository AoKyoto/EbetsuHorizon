// Multiplayer by room code. The host's browser is the hub: everyone connects to it and it passes
// positions on. PeerJS (WebRTC) carries the data. No three.js here, so it can be tested in node.
export const MAX_PLAYERS = 5;             // the host and four friends
const PREFIX = 'ebetsu-horizon-v1-';
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // no 0/O or 1/I to mix up
const PEERJS = 'https://unpkg.com/peerjs@1.5.5/dist/peerjs.min.js';
const SILENT = 30000;                      // drop a player who has said nothing for this long
// Strips control and text-direction characters, which could disguise a name or a message.
const plain = (text, length) => [...String(text ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069]/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, length).join('').trim();
export const cleanName = text => plain(typeof text === 'string' ? text : '', 16);
export const cleanText = text => plain(typeof text === 'string' ? text : '', 120);

export const cleanCode = text => String(text ?? '').toUpperCase().split('').filter(c => LETTERS.includes(c)).join('').slice(0, 5);
const newCode = () => Array.from({ length: 5 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');

// Everything from another computer is checked before it is used.
const LOOKS = {
  car: ['integra', 'silvia', 'ae86', 'supra', 'skyline', 'gt'],
  paint: ['factory', 'red', 'white', 'black', 'blue', 'yellow', 'purple', 'pink', 'green', 'silver'],
  rims: ['factory', 'silver', 'black', 'gold', 'white', 'red'],
  wing: ['off', 'on'], glow: ['off', 'blue', 'pink', 'green', 'purple', 'red', 'yellow']
};
export function cleanState(s) {
  if (!s || typeof s !== 'object') return null;
  const out = {};
  for (const [key, limit] of [['x', 2000], ['z', 2000], ['heading', 1e4], ['speed', 80], ['steer', 1], ['slip', 2]]) {
    if (!Number.isFinite(s[key])) return null;
    out[key] = Math.max(-limit, Math.min(limit, s[key]));
  }
  for (const [key, allowed] of Object.entries(LOOKS)) out[key] = allowed.includes(s[key]) ? s[key] : allowed[0];
  out.name = cleanName(s.name);
  out.signal = [-1, 0, 1, 2].includes(s.signal) ? s.signal : 0;
  return out;
}

function loadPeerJs() {
  if (globalThis.Peer) return Promise.resolve(globalThis.Peer);
  return new Promise((done, fail) => {
    const script = document.createElement('script');
    script.src = PEERJS;
    script.onload = () => globalThis.Peer ? done(globalThis.Peer) : fail(new Error('PeerJS missing'));
    script.onerror = () => { script.remove(); fail(new Error('PeerJS did not load')); };
    document.head.appendChild(script);
  });
}

// status: off | connecting | hosting | joined.  error: '' | notfound | full | lost | failed
export function createNet({ onChange = () => {}, onJoined = () => {}, onChat = () => {}, onArrive = () => {}, onLeft = () => {}, load = loadPeerJs, timeout = 15000 } = {}) {
  const players = new Map();               // slot number -> { state, heard }
  const links = new Map();                 // host: slot -> connection.  guest: 0 -> host
  let peer = null, status = 'off', error = '', code = '', slot = 0, attempt = 0, timer = null, myName = '', lastPublish = 0;
  const nameOf = id => players.get(id)?.state?.name || 'P' + (id + 1);

  function close(reason = '') {
    attempt++; clearTimeout(timer);
    const old = peer; peer = null;
    links.clear(); players.clear();
    status = 'off'; error = reason; code = ''; slot = 0;
    old?.destroy();
    onChange();
  }
  const send = (link, message) => { if (link.open) link.send(message); };
  const relay = (message, except) => { for (const [id, link] of links) if (id !== except) send(link, message); };
  // Remember a player's latest state, announcing them the first time and when their name changes.
  function heard(id, state) {
    const before = players.get(id)?.state;
    players.set(id, { state, heard: Date.now() });
    if (!before) onArrive(id, nameOf(id));
    if (!before || before.name !== state.name) onChange();
  }
  function forget(id) {
    const name = nameOf(id), known = players.get(id)?.state;
    if (!players.delete(id)) return;
    if (known) onLeft(id, name);
    onChange();
  }
  function drop(id) {
    const link = links.get(id);
    links.delete(id);
    link?.close();
    relay({ t: 'left', id });
    forget(id);
  }

  // Start a PeerJS connection and call `ready` once the matchmaking server answers.
  async function open(id, ready, mine) {
    let Peer;
    try { Peer = await load(); } catch { if (mine === attempt) close('failed'); return; }
    if (mine !== attempt) return;
    peer = id ? new Peer(id) : new Peer();
    peer.on('open', () => { if (mine === attempt) ready(); });
    peer.on('error', e => {
      if (mine !== attempt) return;
      if (e.type === 'unavailable-id' && status === 'connecting') { peer.destroy(); code = newCode(); open(PREFIX + code, ready, mine); }
      else if (e.type === 'peer-unavailable') close('notfound');
      else if (status === 'connecting') close('failed');
    });
    // Losing the matchmaking server does not end games already connected; try to get back.
    peer.on('disconnected', () => { if (mine === attempt && status === 'hosting' && !peer.destroyed) peer.reconnect(); });
  }

  function accept(link) {
    link.on('open', () => {
      let id = 1;
      while (links.has(id)) id++;
      if (id >= MAX_PLAYERS) { link.send({ t: 'full' }); setTimeout(() => link.close(), 500); return; }
      links.set(id, link);
      const recent = [];                  // when this player last chatted, to stop flooding
      players.set(id, { state: null, heard: Date.now() });
      link.send({ t: 'welcome', id });
      for (const [other, p] of players) if (other !== id && p.state) link.send({ t: 's', id: other, s: p.state });
      link.on('data', message => {
        if (links.get(id) !== link) return;
        if (message?.t === 'c') {
          const words = cleanText(message.text), now = Date.now();
          while (recent.length && now - recent[0] > 5000) recent.shift();
          if (!words || recent.length >= 5) return;
          recent.push(now);
          onChat(id, nameOf(id), words);
          relay({ t: 'c', id, text: words }, id);
          return;
        }
        if (message?.t !== 's') return;
        const state = cleanState(message.s);
        if (!state) return;
        heard(id, state);
        relay({ t: 's', id, s: state }, id);
      });
      const gone = () => { if (links.get(id) === link) drop(id); };
      link.on('close', gone); link.on('error', gone);
      onChange();
    });
  }

  function host() {
    close();
    const mine = attempt;
    status = 'connecting'; code = newCode(); onChange();
    timer = setTimeout(() => { if (mine === attempt) close('failed'); }, timeout);
    open(PREFIX + code, () => {
      clearTimeout(timer);
      if (status !== 'connecting') return;          // a reconnect
      status = 'hosting'; peer.on('connection', accept); onChange();
    }, mine);
  }

  function join(text) {
    const wanted = cleanCode(text);
    if (wanted.length !== 5) { close('notfound'); return; }
    close();
    const mine = attempt;
    status = 'connecting'; code = wanted; onChange();
    timer = setTimeout(() => { if (mine === attempt) close('failed'); }, timeout);
    open(null, () => {
      const link = peer.connect(PREFIX + wanted, { serialization: 'json' });
      links.set(0, link);
      const gone = () => { if (mine === attempt) close('lost'); };
      link.on('close', gone); link.on('error', gone);
      link.on('data', message => {
        if (mine !== attempt) return;
        if (message?.t === 'full') close('full');
        else if (message?.t === 'welcome' && [1, 2, 3, 4].includes(message.id)) {
          clearTimeout(timer); status = 'joined'; slot = message.id;
          players.set(0, { state: null, heard: Date.now() });
          onChange(); onJoined(slot);
        } else if (message?.t === 's' && message.id !== slot) {
          const state = cleanState(message.s);
          if (state && Number.isInteger(message.id) && message.id >= 0 && message.id < MAX_PLAYERS) heard(message.id, state);
        } else if (message?.t === 'c' && players.has(message.id)) {
          const words = cleanText(message.text);
          if (words) onChat(message.id, nameOf(message.id), words);
        } else if (message?.t === 'left') forget(message.id);
      });
    }, mine);
  }

  // Call this a few times a second with the local car.
  function publish(state) {
    const now = Date.now();
    // A phone that switched apps stops running for a while. Don't blame the others for that gap.
    if (now - lastPublish > 5000) for (const p of players.values()) p.heard = now;
    lastPublish = now; myName = cleanName(state.name);
    if (status === 'hosting') {
      if (peer?.disconnected && !peer.destroyed) peer.reconnect();
      for (const id of [...links.keys()]) if (now - players.get(id).heard > SILENT) drop(id);
      relay({ t: 's', id: 0, s: state });
    } else if (status === 'joined') {
      if (now - players.get(0).heard > SILENT) { close('lost'); return; }
      send(links.get(0), { t: 's', s: state });
    }
  }

  // Returns true if the message went out.
  function say(text) {
    const words = cleanText(text);
    if (!words || (status !== 'hosting' && status !== 'joined')) return false;
    if (status === 'hosting') relay({ t: 'c', id: 0, text: words });
    else send(links.get(0), { t: 'c', text: words });
    onChat(slot, myName || 'P' + (slot + 1), words);
    return true;
  }

  return {
    host, join, publish, say, nameOf, leave: () => close(), players,
    get status() { return status; }, get error() { return error; }, get code() { return code; }, get slot() { return slot; },
    get count() { return status === 'hosting' || status === 'joined' ? players.size + 1 : 0; }
  };
}
