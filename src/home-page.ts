// The home page: the Room with two friends at their Desks, and a short list of what you can do here.
import { h } from "./dom";
import { demoRoom } from "./demo-room";

const FEATURES = [
  "Make a room and invite up to three friends with a link.",
  "Pick a cat, a dog or an octopus, and dress it up a little.",
  "Work side by side with a shared Focus timer and some lofi music, and see who's around.",
  "Send a friend a heart, bring them a coffee or walk over for a hug.",
  "Take your breaks together: play Pool, Football and more at the Arcade, sit on the Couch or go fishing.",
  "Grow a garden, look after a small farm and cook over the campfire.",
  "Write a letter for a friend to open in the morning, and drop by the festival every weekend.",
  "Choose where you all meet: a cozy night in, a beach, a rooftop at sunset, even a castle.",
];

export function homePage(cta: { label: string; go: () => void }) {
  const demo = demoRoom();
  const el = h(
    "main",
    { class: "home" },
    h("img", { class: "home-logo", src: "logo.svg", alt: "Mitsein", width: 328, height: 80 }),
    h("button", { class: "btn primary home-cta", onclick: cta.go }, cta.label),
    h("figure", { class: "home-demo frame" }, demo.el),
    h(
      "section",
      { class: "home-list frame", "aria-labelledby": "home-what" },
      h("h2", { id: "home-what" }, "What you can do here"),
      h("p", {}, "Spend the day with your friends, even when you're all in different cities. Up to four of you share a cozy room where you can get your work done and take your breaks together."),
      h("ul", {}, ...FEATURES.map((f) => h("li", {}, f))),
    ),
    h(
      "div",
      { class: "home-end" },
      h("button", { class: "btn primary home-cta", onclick: cta.go }, cta.label),
      h("p", { class: "muted" }, "Come on in. It's free, and you can install it on your phone too."),
      h("a", { class: "home-story", href: "changelog.html" }, "See how Mitsein grew"),
    ),
  );
  return { el, stop: demo.stop };
}
