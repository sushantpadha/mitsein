// The signed-out home page: what Mitsein is, a live demo Room, and one button to start.
import { actionIcon } from "./room-scene";
import { h } from "./dom";
import { demoRoom } from "./demo-room";

const STEPS = [
  ["Make a Room", "Sign in with Google and give your Room a name."],
  ["Send the link", "Up to three people join with one invite link."],
  ["Sit together", "Open it whenever you work. They'll see you're there."],
];

const FEATURES: [icon: string, title: string, text: string][] = [
  ["smile", "Quiet presence", "See who's online, focused, on a break or asleep at their Desk."],
  ["heart", "Little gestures", "Send a heart, refill their Mug, or walk over for a hug."],
  ["hug", "Breaks together", "Start a Break and hang out on the Couch or kick a ball around."],
  ["marshmallow", "Your own space", "A private chat for each pair, focus timers and four themes."],
];

export function homePage(start: () => void) {
  const demo = demoRoom();
  const how = h(
    "section",
    { class: "home-steps", "aria-labelledby": "home-how" },
    h("h2", { id: "home-how" }, "How it works"),
    h("ol", {}, ...STEPS.map(([t, d], i) => h("li", { class: "frame" }, h("span", { class: "home-step-n" }, String(i + 1)), h("b", {}, t), h("p", {}, d)))),
  );
  const startBtn = (label: string) => h("button", { class: "btn primary home-cta", onclick: start }, label);
  const el = h(
    "main",
    { class: "home" },
    h("header", { class: "home-top" }, h("img", { class: "home-logo", src: "logo.svg", alt: "Mitsein", width: 328, height: 80 }), h("button", { class: "btn quiet", onclick: start }, "Sign in")),
    h(
      "section",
      { class: "home-hero" },
      h(
        "div",
        { class: "home-pitch" },
        h("h1", {}, "Keep someone company, from anywhere."),
        h("p", {}, "A tiny pixel room where you and your people work side by side. No calls, no pressure. Just being there."),
        h("div", { class: "row" }, startBtn("Make a Room. It's free"), h("button", { class: "btn quiet", onclick: () => how.scrollIntoView({ behavior: "smooth" }) }, "How it works")),
      ),
      h("figure", { class: "home-demo frame" }, demo.el, h("figcaption", { class: "muted" }, "Live demo: Ana and Kai, working in their Room.")),
    ),
    how,
    h(
      "section",
      { class: "home-features", "aria-label": "Features" },
      ...FEATURES.map(([icon, t, d]) => h("div", { class: "home-feature" }, actionIcon(icon), h("b", {}, t), h("p", { class: "muted" }, d))),
    ),
    h(
      "blockquote",
      { class: "home-quote" },
      h("p", {}, "Mitsein is German for “being-with”. You can be with someone without talking, without doing the same thing, even from another city."),
    ),
    h("div", { class: "home-end" }, startBtn("Make your Room"), h("p", { class: "muted" }, "Free, and installs on your phone. ", h("a", { href: "https://github.com/sushantpadha/mitsein" }, "Code on GitHub"), ".")),
  );
  return { el, stop: demo.stop };
}
