// The signed-out home page: the Room with two friends at their Desks, and a short list of what you can do here.
import { h } from "./dom";
import { demoRoom } from "./demo-room";

const FEATURES = [
  "Leave it open while you work: being there is enough. The rest is optional.",
  "Make a Room and invite up to three people with a link.",
  "Pick a cat, a dog or an octopus, with a colour and a few accessories.",
  "See who's around, who's focusing and who's taking a break.",
  "Send a smile or a heart, or walk over for a hug.",
  "Refill each other's Mugs and Water Bottles.",
  "Take breaks together on the Couch, or kick a ball around.",
  "Chat one to one, or all together.",
  "Keep your own focus timer.",
  "Switch between a few cozy themes.",
];

export function homePage(start: () => void) {
  const demo = demoRoom();
  const el = h(
    "main",
    { class: "home" },
    h("img", { class: "home-logo", src: "logo.svg", alt: "Mitsein", width: 328, height: 80 }),
    h("figure", { class: "home-demo frame" }, demo.el),
    h(
      "section",
      { class: "home-list frame", "aria-labelledby": "home-what" },
      h("h2", { id: "home-what" }, "What you can do here"),
      h("ul", {}, ...FEATURES.map((f) => h("li", {}, f))),
    ),
    h(
      "div",
      { class: "home-end" },
      h("button", { class: "btn primary home-cta", onclick: start }, "Sign in with Google"),
      h("p", { class: "muted" }, "You're very welcome to come in. It's free, and it installs on your phone too."),
    ),
  );
  return { el, stop: demo.stop };
}
