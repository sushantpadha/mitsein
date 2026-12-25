// The invitation: the link and the sender's name in it (`#/j/<key>?from=Alice`), where the invite shows, and the card
// with its buttons. The name is nothing more than what the link says, so it is checked on the way out and on the way in,
// and only ever shown as text.
import { h } from "./dom";
import type { RoomView } from "./view-model";

export const NAME_MAX = 20;
export const ROOM_SIZE = 4;

/** Hidden characters (direction changes among them), controls and line breaks. */
const BARRED = /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\p{Bidi_Control}\p{Default_Ignorable_Code_Point}]/u;
/** Hidden characters that emoji and some scripts are spelt with: the two joiners, emoji selectors and flag tags. */
const SPELLING = /[\u200C\u200D\uFE0E\uFE0F\u{E0020}-\u{E007F}]/gu;
const SEEN = /[\p{L}\p{N}\p{P}\p{S}]/u;

/** `raw` if it can be shown as a name: up to 20 letters as they are seen (an emoji is one). */
export function cleanName(raw: string | null | undefined): string | null {
  const name = raw?.trim() ?? "";
  if (BARRED.test(name.replace(SPELLING, "")) || !SEEN.test(name)) return null;
  // The second limit stops a few letters buried under piles of accents.
  return [...new Intl.Segmenter().segment(name)].length <= NAME_MAX && [...name].length <= NAME_MAX * 4 ? name : null;
}

/** The link to send, with the sender's first name where there is a usable one. */
export function inviteLink(base: string, joinKey: string, name?: string | null) {
  const first = cleanName(name?.trim().split(/\s+/)[0]);
  return `${base}#/j/${joinKey}${first ? `?from=${encodeURIComponent(first)}` : ""}`;
}

/** The link back to a Room for someone who is already a Member. */
export const roomLink = (base: string, roomId: string) => `${base}#/r/${roomId}`;

/** Whether to offer "Tell <name>" for the friend you're sending to. */
export const canTell = (member: { isMe: boolean; presence: string } | undefined) => !!member && !member.isMe && member.presence === "offline";

/** The ready words for telling an offline friend you're in the Room. */
export function tellText(roomName: string) {
  const where = roomName.trim() || "our Room";
  return `I'm in ${where} on Mitsein. Come join me when you're free.`;
}

/** The full message with its Room link, for copying or pasting. */
export const tellMessage = (roomName: string, link: string) => `${tellText(roomName)} ${link}`;

const decode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return null;
  }
};

/** What the address says. A join key is letters and digits, so whatever a chat app tacks on after it is left off. */
export function readHash(hash: string): { kind: "j" | "r" | null; id: string; from: string | null } {
  const room = hash.match(/^#\/r\/([^/?]+)/);
  if (room) return { kind: "r", id: room[1], from: null };
  const join = hash.match(/^#\/j\/([A-Za-z0-9]+)(.*)$/s);
  if (!join) return { kind: null, id: "", from: null };
  let rest = join[2];
  // Some chat apps escape the whole end of the link.
  if (!rest.includes("?")) rest = rest.replace(/%3F/gi, "?").replace(/%3D/gi, "=").replace(/%26/g, "&").replace(/%25/g, "%");
  const from = rest.split(/[?&]/).find((p) => p.startsWith("from="));
  return { kind: "j", id: join[1], from: from ? cleanName(decode(from.slice(5))) : null };
}

/** The signed-out page's heading, in two parts so the name can be set apart from the English around it. */
export const inviteHeadline = (from: string | null): [string, string] => [from ?? "A friend", " saved you a Desk"];

/** Where the invite shows. `settings` is how many more the Room holds, and 0 shows none there. */
export function invitePlaces(view: { members: readonly unknown[] }) {
  const n = view.members.length;
  const open = n > 0 && n < ROOM_SIZE;
  return { strip: n === 1, cards: n === 1, settings: open ? ROOM_SIZE - n : 0, plus: open && n > 1 };
}

const JUST_YOU = "It's just you for now. Send your friend the link and they can come and sit with you.";
const roomFor = (n: number) => `There's room for ${["one", "two", "three"][n - 1]} more. Anyone with the link can join.`;
const COPIED = "Link copied. Paste it into your chat with them.";
const MESSAGE_COPIED = "Message copied. Paste it into your chat with them.";
const manualCopy = (what: string, phone: boolean) =>
  `Your browser wouldn't copy it. ${phone ? `Press and hold the ${what} above, then choose Copy.` : `Select the ${what} above and copy it.`}`;
// The window of the tap: after Pop out the opener's clipboard and share menu don't work from the mini window.
const winOf = (e: Event) => (e.currentTarget as Element).ownerDocument.defaultView ?? window;

async function copyText(win: Window, text: string, onCopied: () => void, onFailed: () => void) {
  try {
    await win.navigator.clipboard.writeText(text);
    onCopied();
  } catch {
    onFailed();
  }
}

async function shareOrCopy(win: Window, data: ShareData, text: string, onCopied: () => void, onFailed: () => void) {
  if (win.navigator.share) {
    try {
      await win.navigator.share(data);
      return;
    } catch (e) {
      // Closed by them: nothing to say.
      if ((e as Error).name === "AbortError") return;
    }
  }
  await copyText(win, text, onCopied, onFailed);
}

/** A link in a field, selected on focus, to copy by hand. */
export function linkField(link: string, label: string) {
  return h("input", { class: "input invite-link", readOnly: true, value: link, "aria-label": label, onfocus: (e: Event) => (e.target as HTMLInputElement).select() });
}

/**
 * The buttons and what they say. On a phone "Send invite" opens the share menu beside "Copy link"; with a mouse there
 * is one "Copy invite link". `shown` keeps the link on screen; otherwise it appears when the clipboard refuses.
 */
export function inviteButtons(link: () => string, { shown = false, after = [] as Node[] } = {}) {
  const phone = matchMedia("(pointer: coarse)").matches;
  const field = linkField(link(), "Invite link");
  field.hidden = !shown;
  const said = h("p", { class: "muted", role: "status" });
  const copied = () => void (said.textContent = COPIED);
  const failed = () => {
    field.value = link();
    field.hidden = false;
    said.textContent = manualCopy("link", phone);
  };
  const copy = (win: Window) => copyText(win, link(), copied, failed);
  const send = (win: Window) => {
    said.textContent = "";
    return shareOrCopy(win, { url: link() }, link(), copied, failed);
  };
  const buttons = phone
    ? [
        h("button", { class: "btn small primary", type: "button", onclick: (e: Event) => void send(winOf(e)) }, "Send invite"),
        h("button", { class: "btn small", type: "button", onclick: (e: Event) => void copy(winOf(e)) }, "Copy link"),
      ]
    : [h("button", { class: "btn small primary", type: "button", onclick: (e: Event) => void copy(winOf(e)) }, "Copy invite link")];
  return {
    el: h("div", { class: "invite" }, field, h("div", { class: "invite-buttons" }, ...buttons, ...after), said),
    /** The link changed: what was said of the old one goes. */
    reset() {
      field.value = link();
      field.hidden = !shown;
      said.textContent = "";
    },
  };
}

/** A sentence and the buttons. `room` says how many more can come, even while I'm alone. */
export function inviteCard(shareLink: (joinKey: string) => string, say: "alone" | "room" = "alone") {
  let key = "";
  const text = h("p", {});
  const buttons = inviteButtons(() => shareLink(key));
  const el = h("div", { class: "invite-card" }, text, buttons.el);
  return {
    el,
    update(view: RoomView) {
      const left = invitePlaces(view).settings;
      el.hidden = !left;
      if (!left) return;
      if (view.joinKey !== key) {
        key = view.joinKey;
        buttons.reset();
      }
      const next = say === "alone" && view.members.length === 1 ? JUST_YOU : roomFor(left);
      if (text.textContent !== next) text.textContent = next;
    },
  };
}

/** A "Tell <name>" button shown when the friend you're sending to is offline. */
export function tellCard(roomUrl: (roomId: string) => string) {
  let key = "";
  let data: ShareData = {};
  let message = "";
  const phone = matchMedia("(pointer: coarse)").matches;
  const hint = h("p", { class: "muted" });
  const field = linkField("", "Message");
  field.hidden = true;
  const said = h("p", { class: "muted", role: "status" });
  const btn = h("button", {
    class: "btn small primary",
    type: "button",
    onclick: (e: Event) => {
      said.textContent = "";
      void shareOrCopy(
        winOf(e),
        data,
        message,
        () => void (said.textContent = MESSAGE_COPIED),
        () => {
          field.value = message;
          field.hidden = false;
          said.textContent = manualCopy("message", phone);
        },
      );
    },
  });
  const el = h("div", { class: "invite tell-card", hidden: true }, h("hr", { class: "divider" }), hint, field, h("div", { class: "invite-buttons" }, btn), said);
  return {
    el,
    update(view: RoomView, roomId: string, to: string | null) {
      const recv = view.members.find((m) => m.uid === to);
      const show = canTell(recv);
      el.hidden = !show;
      if (!show || !recv) {
        key = "";
        return;
      }
      const url = roomUrl(roomId);
      const nextKey = `${roomId}:${recv.uid}:${recv.name}:${view.name}`;
      const nextMsg = tellMessage(view.name, url);
      if (nextKey !== key || nextMsg !== message) {
        key = nextKey;
        data = { text: tellText(view.name), url };
        message = nextMsg;
        field.value = message;
        field.hidden = true;
        said.textContent = "";
        hint.textContent = `${recv.name} is offline. Send a message so they hear from you.`;
        field.setAttribute("aria-label", `Message for ${recv.name}`);
        btn.textContent = `Tell ${recv.name}`;
      }
    },
  };
}
