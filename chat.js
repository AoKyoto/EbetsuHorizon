// The multiplayer chat box. Names and messages are only ever put on the page as plain text.
export function createChat({ text, color, onSend, onOpen }) {
  const el = (tag, id, parent, extra = {}) => { const e = Object.assign(document.createElement(tag), extra); e.id = id; parent.appendChild(e); return e; };
  const root = el('div', 'chat', document.body, { hidden: true });
  const button = el('button', 'chatButton', root, { type: 'button' });
  const log = el('div', 'chatLog', root); log.setAttribute('aria-live', 'polite');
  const form = el('form', 'chatForm', root, { hidden: true, autocomplete: 'off' });
  const input = el('input', 'chatInput', form, { maxLength: 120, enterKeyHint: 'send', autocomplete: 'off' });
  const send = el('button', 'chatSend', form, { type: 'submit' });
  const cancel = el('button', 'chatClose', form, { type: 'button', textContent: '✕' });
  let unread = 0;

  function label() {
    const t = text();
    button.textContent = unread ? `${t.chatTitle} (${unread})` : t.chatTitle;
    input.placeholder = t.say; input.setAttribute('aria-label', t.say); send.textContent = t.send; cancel.setAttribute('aria-label', t.cancel);
  }
  function open() {
    if (root.hidden) return;
    form.hidden = false; root.classList.add('typing'); unread = 0; label();
    onOpen();
    input.focus();                       // must happen during the tap for phones to show a keyboard
    log.scrollTop = log.scrollHeight;
  }
  function close() { form.hidden = true; root.classList.remove('typing'); input.blur(); }
  // who is null for notices such as someone joining.
  function add(who, message, id) {
    const line = document.createElement('p');
    if (who === null) line.className = 'notice';
    else { const name = document.createElement('b'); name.textContent = who + ': '; name.style.color = color(id); line.appendChild(name); }
    line.appendChild(document.createTextNode(message));
    log.appendChild(line);
    while (log.children.length > 40) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
    setTimeout(() => line.classList.add('old'), 12000);
    if (who !== null && form.hidden) { unread++; label(); }
  }
  button.addEventListener('click', () => form.hidden ? open() : close());
  cancel.addEventListener('click', close);
  form.addEventListener('submit', e => { e.preventDefault(); if (input.value.trim()) onSend(input.value); input.value = ''; close(); });
  input.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  return {
    open, close, add, label,
    // Shown only while in a room. Leaving clears it.
    show(value) {
      if (root.hidden === !value) return;
      root.hidden = !value;
      if (!value) { close(); log.textContent = ''; unread = 0; input.value = ''; }
      label();
    }
  };
}
