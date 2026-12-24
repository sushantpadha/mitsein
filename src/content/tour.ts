// The welcome and the walkthroughs, beside the guide they belong to. Each guide section (`basics` and every quest in
// content/guide.ts) has 1 to 3 steps here, keyed by its title; test/tour.test.ts fails for a section with none, and for a
// target that isn't a thing or a control the Room screen can point at. A step only points and explains.
import type { Side } from "../popup";
import type { ThingId } from "../things";
import { animals } from "./animals";

/** Controls the Room screen can point at, besides the things in `src/things.ts`. */
export const controls = ["tab-timer", "tab-send", "strip", "music", "help", "bell", "gear"] as const;
export type Control = (typeof controls)[number];
export type TourTarget = ThingId | Control;

export interface Step {
  target: TourTarget;
  text: string;
  side?: Side;
  /** What to say, and where to point, while nobody else is in the Room. */
  alone?: { target: TourTarget; text: string };
}

export const welcome = {
  title: "Welcome to Mitsein",
  lines: [
    "This is your place to spend the day with friends, even when you're all in different cities. Up to four of you share one cozy room, each with a desk of your own, and you can always see who's around.",
    "When there's work to do, start a Focus together and keep each other going. When it's time for a Break, play a round of pool, cook something over the campfire, go fishing, or see how the farm is doing.",
    "Come on in, settle down, and make yourself at home.",
  ],
  show: "Show me around",
  alone: "I'll look around myself",
};

/** The basics, about a minute. */
export const basicsSteps: Step[] = [
  { target: "desk", text: "This is you, at your Desk. Leaving the page open already counts as being here." },
  { target: "tab-timer", text: "To work together, open Timer and press Start Focus, or join someone's. It's quiet until the time is up, then your Break starts." },
  { target: "couch", text: "On a Break, tap the floor to walk there. Tap a thing, like the Couch, to use it." },
  {
    target: "strip",
    text: "Tap a friend's Character to open a menu: a Heart, a Hug or a fresh drink.",
    alone: { target: "gear", text: "Nobody else is here yet. Your invite link is in Settings, under Room. Send it to a friend." },
  },
  { target: "music", text: "Music plays or pauses here, just for you. The ? at the top has everything else." },
];

const hen = animals.find((a) => a.species === "hen")!.id;

/** One walkthrough for each section of the guide, by its title. */
export const walkthroughs: Record<string, Step[]> = {
  "Focus together": [
    { target: "tab-timer", text: "Set your own Focus and Break lengths here. Joining someone shares their end time." },
    { target: "strip", text: "Tap a friend's Character, then Follow, to join their Focus and Breaks and go where they go." },
  ],
  "Small gestures": [
    { target: "tab-send", text: "Tap a friend's Character, or pick one here, then send a Smile, a Heart or a Marshmallow. For a Kiss, a Hug or a fresh drink, your Character walks over." },
    { target: "bell", text: "The bell lists what friends sent you this session, and anything waiting for your Reaction. It turns gold when there's something new." },
    { target: "refill", text: "Tap your Mug or Water Bottle to sip. The Refill Machine and the Water Station fill them up." },
  ],
  "Breaks and minigames": [
    { target: "couch", text: "Tap a thing in the Room to spend your Break there. The Couch is for sitting down together." },
    { target: "football", text: "Tap the Football to kick it." },
    { target: "arcade", text: "The Arcade has four minigames: the Tower, Desk Hop, Pool and a penalty shootout. Play alone or with whoever joins." },
  ],
  Growing: [
    { target: "plot-1", text: "Tap an empty Plot and pick a seed. Seeds are free, and nothing ever wilts." },
    { target: "pantry", text: "Crops grow while everyone focuses. Ripe ones wait to be harvested into the Pantry, which you all share." },
  ],
  "The Farm": [
    { target: `animal-${hen}`, text: "Walk near and the animals come over. Tap one to Pet it, or throw it a ball." },
    { target: "garden-gate", text: "They grow while the Room focuses, then bring eggs, milk or wool for the Pantry. This Gate leads back to the Garden." },
  ],
  Fishing: [{ target: "pond", text: "On a Break, press Cast and wait. When something bites, tap while the fish is over the light patch. If it gets away, you lose nothing." }],
  Cooking: [
    { target: "campfire", text: "Put two or three things from the Pantry in the pot. The order doesn't matter, and any other mix makes a Mystery stew." },
    { target: "pantry", text: "Serve a Dish to a friend's Desk from Send, or eat it yourself." },
  ],
  Letters: [{ target: "mailbox", text: "Write to someone here, and tuck in something from the Pantry if you like. Only they can read it, and it opens later." }],
  "The Merchant and Decorations": [
    { target: "merchant", text: "The Merchant visits on Wednesdays and Thursdays. Trade things from the Pantry for pieces to decorate with." },
    { target: "tab-timer", text: "Once the Room owns a piece, Go to: Decorate in Timer puts it up or takes it down. Pieces are never lost." },
  ],
  "Seasons and festivals": [{ target: "festival", text: "Each weekend is a festival. Each of you can take part once, any time that weekend, and the Room gets a keepsake." }],
  "The Collection": [{ target: "book", text: "The tome shows every crop, fish and Dish the Room has found, who found each first, and hints for the rest." }],
  "Making it yours": [{ target: "gear", text: "Settings: your Character, the Room's theme, sounds, fonts and text size, your birthday, and alerts." }],
};
