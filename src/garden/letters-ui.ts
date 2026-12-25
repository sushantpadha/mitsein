// Letters' popups (the Mailbox, writing one, reading one) and the envelope by the Room's Door. Its own chunk: import it
// with `import()`. Whatever a Member wrote goes on the page as text.
import { client } from "../client";
import { itemOf } from "../content/items";
import { furniture, spriteSize } from "../assets";
import { h, svg } from "../dom";
import { draftKey, edited, emptyDraft, LETTER_MAX, recipientFor, type Draft, type Enclosed, type LetterBody, type LetterView } from "../letters";
import type { Popup, Popups } from "../popup";
import type { RoomView } from "../view-model";
import { ROOM_DOOR } from "./layout";
import { itemPicker } from "./ui";

export interface LettersUiOptions {
  roomId: string;
  popups: Popups;
  view(): RoomView | null;
  /** The scene element, for the envelope by the Door. */
  scene: HTMLElement;
}
export type LettersUi = ReturnType<typeof lettersUi>;

/** The Door envelope's tap box, in scene px. */
const TAP = 18;

/** "Thu 06:00", or "3 Mar" once it is a while ago; on this device's clock. */
const time = (at: number) => new Date(at).toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" });
const date = (at: number) => new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

export function lettersUi(o: LettersUiOptions) {
  /** The popup under way, redrawn as the Room changes. */
  let open: { popup: Popup; draw(): void } | undefined;
  /** Names of people who have left, which the view doesn't have. */
  const gone = new Map<string, string>();
  const me = () => o.view()?.members.find((m) => m.isMe)?.uid ?? "";
  const name = (uid: string) => {
    const m = o.view()?.members.find((x) => x.uid === uid);
    if (m) return m.isMe ? "you" : m.name;
    const known = gone.get(uid);
    if (known === undefined) {
      gone.set(uid, "someone");
      void client.profileName(uid).then((n) => (gone.set(uid, n), open?.draw()));
    }
    return known ?? "someone";
  };

  function show(title: string, content: HTMLElement, draw: () => void, focus?: HTMLElement | null) {
    let popup: Popup;
    const onclose = () => open?.popup === popup && (open = undefined);
    popup = o.popups.modal({ title, content, onclose, focus });
    open = { popup, draw };
    return popup;
  }

  /** Calls `make` again only when `key` changes, keeping the keyboard on the same button. */
  function live(body: HTMLElement, key: () => string, make: () => Node[]) {
    let shown: string | undefined;
    return () => {
      const next = key();
      if (next === shown) return;
      shown = next;
      const held = body.ownerDocument.activeElement as HTMLElement | null, inside = body.contains(held), act = held?.dataset.act;
      body.replaceChildren(...make());
      if (inside) ((act && body.querySelector<HTMLElement>(`[data-act="${act}"]`)) || body).focus({ preventScroll: true });
    };
  }

  function mailbox() {
    const body = h("div", { class: "letters", tabindex: -1, role: "group", "aria-label": "Your Letters" });
    const draw = live(
      body,
      () => JSON.stringify(o.view()!.letters.map((l) => [l.id, l.arrived, l.read, name(l.from)])),
      () => {
        const mail = o.view()!.letters;
        const coming = mail.filter((l) => !l.arrived).reverse(), arrived = mail.filter((l) => l.arrived);
        const alone = o.view()!.members.length < 2;
        const write = h("button", { type: "button", class: "btn primary", "data-act": "write", disabled: alone, onclick: () => compose() }, "Write a Letter");
        return [
          write,
          ...(alone ? [h("p", {}, "There's nobody to write to yet. Invite a friend and you can send them a Letter.")] : []),
          ...(coming.length ? [h("h3", {}, "On the way"), h("ul", {}, ...coming.map((l) => h("li", {}, `From ${name(l.from)}, opens ${time(l.opensAt)}`)))] : []),
          ...(arrived.length
            ? [
                h("h3", {}, "Letters"),
                h("ul", {}, ...arrived.map((l) => h("li", {}, h("button", { type: "button", class: "btn small", "data-act": `read-${l.id}`, "data-letter": l.id, onclick: () => read(l.id) }, `From ${name(l.from)} · ${date(l.opensAt)}${l.read ? "" : " · new"}`)))),
              ]
            : [h("p", {}, "No Letters to read yet.")]),
        ];
      },
    );
    draw();
    show("Mailbox", body, draw);
  }

  const key = () => draftKey(o.roomId, me());
  const loadDraft = (): Draft => {
    try {
      return { ...emptyDraft(), ...JSON.parse(localStorage.getItem(key()) ?? "{}") };
    } catch {
      return emptyDraft();
    }
  };
  /** Kept in memory too, for where storage is blocked. One object for as long as the screen is up. */
  let draft: Draft | undefined;
  const saveDraft = () => {
    try {
      if (draft?.text || draft?.item) localStorage.setItem(key(), JSON.stringify(draft));
      else localStorage.removeItem(key());
    } catch {}
  };

  /** A send under way, which a form closed and opened again must not repeat. */
  let sending = false;
  /** Tells whichever writing form is open how that send ended: a `note`, or sent to `reader`. */
  let settled: (note: string, reader?: string) => void = () => {};

  function compose() {
    const d = (draft ??= loadDraft());
    const others = () => o.view()!.members.filter((m) => !m.isMe);
    const to = h("select", { class: "input", "aria-label": "To" });
    const text = h("textarea", { class: "input", rows: 6, maxlength: LETTER_MAX, "aria-label": "Your Letter", placeholder: "Write something for their morning" });
    text.value = d.text;
    const count = h("p", { class: "muted" });
    const counted = () => (count.textContent = `${text.value.length} / ${LETTER_MAX}`);
    const picker = h("div", { class: "letter-pick" });
    const enclosing = h("summary", {}, "Enclose something from the Pantry");
    const more = h("details", {}, enclosing, picker);
    more.open = !!d.item;
    const status = h("p", { role: "status" }, sending ? "Sending…" : "");
    const send = h("button", { type: "submit", class: "btn primary" }, "Send");
    /** Held still while a send is under way. */
    const fields = h("fieldset", {}, h("label", {}, "To", to), text, count, more);
    const form = h("form", { class: "letters" }, fields, status, send);
    const ready = () => ((fields.disabled = sending), (send.disabled = sending || !text.value.trim() || !to.value));
    const change = (c: Partial<Draft>) => (Object.assign(d, edited(d, c, to.value)), saveDraft());
    let people = "", things = "";
    const chosen = new Set<string>();
    const draw = () => {
      const view = o.view()!;
      const ids = others().map((m) => m.uid), shown = recipientFor(d, ids);
      const nextPeople = JSON.stringify([others().map((m) => [m.uid, m.name]), shown]);
      if (nextPeople !== people) {
        people = nextPeople;
        to.replaceChildren(...(shown || !ids.length ? [] : [h("option", { value: "" }, "Choose who")]), ...others().map((m) => h("option", { value: m.uid }, m.name)));
        to.value = shown;
      }
      if (d.item && !sending && !view.pantry.some((x) => x.id === d.item)) {
        change({ item: undefined });
        status.textContent = "Someone used what you had enclosed. Your words are kept.";
      }
      chosen.clear();
      if (d.item) chosen.add(d.item);
      const nextThings = JSON.stringify([d.item, view.pantry.map((x) => [x.id, name(x.by)])]);
      if (nextThings !== things) {
        things = nextThings;
        const held = picker.ownerDocument.activeElement as HTMLElement | null;
        const at = picker.contains(held) ? [...picker.querySelectorAll("button")].indexOf(held as HTMLButtonElement) : -1;
        const pick = { max: 1, biggest: true, swap: true, chosen, onChange: () => (change({ item: [...chosen][0] }), draw()) };
        picker.replaceChildren(view.pantry.length ? itemPicker(view.pantry, pick) : h("p", {}, "The Pantry is empty."));
        if (at >= 0) (picker.querySelectorAll("button")[at] ?? enclosing).focus();
      }
      const item = view.pantry.find((x) => x.id === d.item);
      enclosing.textContent = item ? `Enclosing: ${itemOf(item.kind, item.size).name} (one thing)` : "Enclose something from the Pantry";
      ready();
    };
    to.addEventListener("change", () => (change({ to: to.value }), draw()));
    text.addEventListener("input", () => (change({ text: text.value }), counted(), ready()));
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (send.disabled) return;
      const sent = { to: to.value, text: text.value, item: d.item };
      const reader = name(sent.to);
      sending = true;
      status.textContent = "Sending…";
      ready();
      client.sendLetter(o.roomId, sent.to, sent.text, sent.item).then(
        (result) => {
          sending = false;
          if (result === "item-gone") {
            d.item = undefined;
            saveDraft();
            return settled("Someone used that first, so nothing was sent. Your words are kept.");
          }
          Object.assign(d, emptyDraft());
          saveDraft();
          settled("", reader);
        },
        (err) => {
          sending = false;
          console.warn("Letter not sent:", err);
          settled("That didn't send. Your words are kept.");
        },
      );
    });
    settled = (note, sentTo) => {
      if (!form.isConnected) return;
      if (sentTo === undefined) return (status.textContent = note), draw();
      const done = h("div", { class: "letters", tabindex: -1 }, h("p", { role: "status" }, `Sent. ${sentTo} can open it after their next 06:00 that is at least four hours away.`));
      form.replaceWith(done);
      done.focus();
    };
    counted();
    draw();
    show("Write a Letter", form, () => form.isConnected && draw(), text);
  }

  function enclosed(item: Enclosed) {
    const { name: what, art } = itemOf(item.kind, item.size);
    return h(
      "div",
      { class: "letter-item" },
      h("span", { class: "item-art", "aria-hidden": "true" }, svg(art)),
      h("span", {}, h("b", {}, what), item.size === undefined ? ` from ${item.gift ? "the welcome basket" : name(item.by)}, ${date(item.at)}` : `, ${item.size} cm, caught by ${name(item.by)}, ${date(item.at)}`),
    );
  }

  function read(id: string) {
    const letter = o.view()?.letters.find((l) => l.id === id);
    if (!letter) return;
    const body = h("div", { class: "letters", tabindex: -1, role: "group", "aria-label": "Letter" }, h("p", {}, "Opening…"));
    let content: LetterBody | "early" | "gone" | undefined, asked = 0, sure = false;
    const fetch = () => {
      asked = Date.now();
      client.readLetter(o.roomId, id).then(
        (result) => ((content = result), draw()),
        (e) => (console.warn("Letter not opened:", e), body.replaceChildren(h("p", { role: "status" }, "That didn't load. Close it and try again."))),
      );
    };
    const button = (act: string, label: string, onclick: () => void) => h("button", { type: "button", class: "btn small", "data-act": act, onclick }, label);
    const paint = live(
      body,
      () => JSON.stringify([content === undefined, content === "early", content === "gone", sure, name(letter.from)]),
      (): Node[] => {
        if (content === undefined) return [h("p", {}, "Opening…")];
        if (content === "early") return [h("p", { role: "status" }, "Not quite open yet.")];
        if (content === "gone") return [h("p", { role: "status" }, "This Letter is gone.")];
        const words = [h("p", { class: "muted" }, `From ${name(letter.from)}, sent ${date(letter.sentAt)}`), h("p", { class: "letter-text" }, content.text), ...(content.item ? [enclosed(content.item)] : [])];
        const remove = () => client.deleteLetter(o.roomId, id).then(() => popup.close(), (e) => console.warn("Letter not deleted:", e));
        return [
          ...words,
          ...(sure
            ? [h("p", {}, `Delete it for good?${content.item ? " What is enclosed goes too." : ""}`), button("keep", "Keep it", () => popup.close()), button("delete", "Delete for good", () => void remove())]
            : [button("keep", "Keep it", () => popup.close()), button("ask", "Delete", () => ((sure = true), draw(), body.querySelector<HTMLElement>('[data-act="keep"]')?.focus()))]),
        ];
      },
    );
    const draw = () => {
      // The server wasn't quite there: ask again in a while.
      if (content === "early" && Date.now() - asked > 5000) fetch();
      paint();
    };
    const popup = show(`Letter from ${name(letter.from)}`, body, draw, body);
    fetch();
  }

  // The small envelope by the Door, while a Letter waits unread. It opens the newest.
  const envelope = h("button", { type: "button", class: "door-letter", "data-name": "door letter", onclick: () => envelope.dataset.id && read(envelope.dataset.id) }, svg(furniture.envelope));

  return {
    mailbox,
    read,
    compose,
    /** Call with each new view. */
    update() {
      const view = o.view();
      if (!view) return;
      open?.draw();
      const fresh = view.letters.filter((l: LetterView) => l.arrived && !l.read);
      if (!fresh.length) return envelope.remove();
      envelope.dataset.id = fresh[0].id;
      envelope.setAttribute("aria-label", `Read the Letter from ${fresh[0].fromName}${fresh.length > 1 ? ` (${fresh.length} waiting)` : ""}`);
      const door = spriteSize(furniture.door);
      // Just right of the Door, on the wall: the sprite in a box big enough for a thumb (18 scene px is 36 CSS px on a phone).
      Object.assign(envelope.style, { left: `${Math.ceil(ROOM_DOOR.x + door.w / 2)}px`, top: `${ROOM_DOOR.y - door.h}px`, width: `${TAP}px`, height: `${TAP}px`, zIndex: "2" });
      if (!envelope.isConnected) o.scene.append(envelope);
    },
  };
}
