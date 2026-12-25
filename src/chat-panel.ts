// The Chat panel: a selector with one tab per chat, the messages, and a box to write in.
// Pair Chats stream on their own listeners (they live outside the Room); the Group Chat
// and my lastRead come with the Room view.
import { h } from "./dom";
import { memberStyle } from "./theme";
import { client } from "./client";
import type { Panel } from "./panels";
import { CHAT_MAX, type RawChat } from "./room-client";
import { chatTabs, type RoomView } from "./view-model";

export function chatPanel(roomId: string, me: string, invite: Panel, onUnread: (on: boolean) => void, onMessage: (from: string, text: string, seen: boolean) => void = () => {}, /** Something lies over the panel, so nothing in it is read. */ covered: () => boolean = () => false): Panel & { dispose(): void } {
  let view: RoomView | null = null;
  let selected: string | null = null;
  const pairs: Record<string, RawChat | null> = {};
  const subs = new Map<string, () => void>();
  const names: Record<string, string> = {};
  const asked = new Set<string>();
  /** Writes in flight, so a render each second doesn't repeat them. */
  const marked = new Set<string>();
  /** Messages heard so far per chat; a chat's first load is history. */
  const heard: Record<string, number> = {};
  let selectorKey = "";
  let listKey = "";

  const selector = h("div", { class: "chat-tabs", role: "tablist", "aria-label": "Chats" });
  const list = h("ol", { class: "chat-list", "aria-live": "polite" });
  const input = h("input", { class: "input", maxLength: CHAT_MAX, "aria-label": "Message", autocomplete: "off" });
  const sendBtn = h("button", { class: "btn small", type: "submit" }, "Send");
  const form = h(
    "form",
    {
      class: "row chat-form",
      onsubmit: (e: Event) => {
        e.preventDefault();
        const text = input.value.trim();
        if (!text || !selected) return;
        input.value = "";
        client.sendChat(roomId, selected, text).catch((err) => {
          console.warn("Message not sent:", err);
          if (!input.value) input.value = text;
        });
      },
    },
    input,
    sendBtn,
  );
  const body = h("div", { class: "chat" }, selector, list, form);
  const el = h("section", { class: "panel-section chat-panel" }, invite.el, body);

  function render() {
    if (!view) return;
    const tabs = chatTabs(view, me, pairs, names);
    for (const t of tabs) {
      if (t.id !== "group" && !subs.has(t.id)) subs.set(t.id, client.watchChat(roomId, t.id, (c) => ((pairs[t.id] = c), render())));
    }
    // Names of Members who have left, for archived tabs and old Group messages.
    const leavers = new Set([...tabs.filter((t) => t.archived).flatMap((t) => t.id.split("_")), ...tabs.flatMap((t) => t.messages.map((m) => m.from))]);
    for (const uid of leavers) {
      if (asked.has(uid) || view.members.some((m) => m.uid === uid)) continue;
      asked.add(uid);
      client.profileName(uid).then((n) => ((names[uid] = n), render()), () => {});
    }
    // Not in another tab, nor in a folded panel or one under a game.
    const visible = el.getClientRects().length > 0 && !el.ownerDocument.hidden && !covered();
    if (!tabs.some((t) => t.id === selected)) selected = tabs[0]?.id ?? null;
    for (const t of tabs) {
      if (t.id !== "group" && pairs[t.id] === undefined) continue;
      const before = heard[t.id];
      heard[t.id] = t.seq;
      const last = t.messages[t.messages.length - 1];
      if (before !== undefined && t.seq > before && last) onMessage(last.from, last.text, visible && t.id === selected);
    }
    const current = tabs.find((t) => t.id === selected);
    // Every live pair gets a lastRead, so the chat is still found once archived.
    for (const t of tabs) {
      const open = t === current && visible;
      const read = view.lastRead[t.id];
      const want = open ? t.seq : read === undefined && !t.archived ? 0 : null;
      if (want === null || read === want || (read !== undefined && read > want) || marked.has(`${t.id}:${want}`)) continue;
      marked.add(`${t.id}:${want}`);
      client.markRead(roomId, t.id, want).catch(() => marked.delete(`${t.id}:${want}`));
    }
    onUnread(tabs.some((t) => t.unread && !(t === current && visible)));

    const alone = view.members.length < 2;
    invite.update(view);
    invite.el.hidden ||= !alone;
    body.hidden = alone;
    if (alone || !current) return;

    const tabsKey = JSON.stringify(tabs.map((t) => [t.id, t.label, t.archived]));
    if (tabsKey !== selectorKey) {
      selectorKey = tabsKey;
      selector.replaceChildren(
        ...tabs.map((t) =>
          h("button", { class: "btn small chat-tab", role: "tab", "data-chat": t.id, onclick: () => ((selected = t.id), render()) }, t.label, h("span", { class: "dot", "aria-hidden": "true" })),
        ),
      );
    }
    for (const b of selector.children as HTMLCollectionOf<HTMLButtonElement>) {
      const t = tabs.find((t) => t.id === b.dataset.chat)!;
      b.setAttribute("aria-selected", String(t === current));
      b.classList.toggle("archived", t.archived);
      b.classList.toggle("unread", t.unread && t !== current);
      b.setAttribute("aria-label", `${t.label}${t.archived ? " (archived)" : ""}${t.unread && t !== current ? ", unread" : ""}`);
    }

    const messagesKey = JSON.stringify([current.id, current.messages]);
    if (messagesKey !== listKey) {
      listKey = messagesKey;
      list.replaceChildren(
        ...(current.messages.length
          ? current.messages.map((m) =>
              h(
                "li",
                { class: `chat-msg${m.mine ? " mine" : ""}`, tabIndex: 0, style: memberStyle(view!.members, m.from) },
                h("span", { class: "chat-name" }, m.name),
                h("span", { class: "chat-text" }, m.text),
                h("time", { class: "chat-time", dateTime: new Date(m.at).toISOString() }, new Date(m.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })),
              ),
            )
          : [h("li", { class: "muted chat-none" }, current.archived ? "Nothing was said." : "Say hello.")]),
      );
      list.scrollTop = list.scrollHeight;
    }
    input.disabled = sendBtn.disabled = current.archived;
    input.placeholder = current.archived ? "Archived: they left the Room" : `Message ${current.label}`;
  }

  return {
    el,
    update(v) {
      view = v;
      render();
    },
    dispose() {
      for (const stop of subs.values()) stop();
    },
  };
}
