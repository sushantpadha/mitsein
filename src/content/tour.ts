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

/** Before the welcome, for someone whose Character is still the one everybody gets. */
export const look = {
  title: "Pick your look",
  text: "This is how your friends will see you.",
  later: "You can change it, and add a hat, in Settings.",
  done: "That's me",
};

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
  { target: "desk", text: "This is you, at your own Desk. Keep the page open while you get on with your day, and your friends will see you're around." },
  { target: "tab-timer", text: "When you're ready to work, open Timer and start a Focus, or join a friend's. Things stay quiet until the time is up, and then your Break begins." },
  { target: "couch", text: "On a Break you're free to wander. Tap the floor to walk there, or tap something, like the Couch, to use it." },
  {
    target: "strip",
    text: "Tap a friend's Character to send them a Heart, a Hug or a fresh drink.",
    alone: { target: "strip", text: "It's just you for now. Tap Invite a friend by your name, send them your link, and they can come and join you." },
  },
  { target: "music", text: "Play or pause the music here. It only changes what you hear. And if you ever wonder how something works, the ? at the top has the answer." },
];

const hen = animals.find((a) => a.species === "hen")!.id;

/** One walkthrough for each section of the guide, by its title. */
export const walkthroughs: Record<string, Step[]> = {
  "Focus together": [
    { target: "tab-timer", text: "Choose how long your Focus and Break last. If you join a friend, you'll both finish at the same time." },
    { target: "strip", text: "Want to do whatever a friend is doing? Tap their Character and choose Follow. You'll join their Focus and Breaks, and go where they go. Their Break never cuts your own Focus short." },
  ],
  "Small gestures": [
    { target: "tab-send", text: "Pick a friend and send them a Smile, a Heart or a Marshmallow. For a Kiss, a Hug or a fresh drink, your Character walks over to them." },
    { target: "bell", text: "Whatever your friends send you is kept here, so you can look when you have a moment. The bell turns gold when there's something new." },
    { target: "refill", text: "Tap your Mug or Water Bottle to take a sip. When it runs low, fill it up here or at the water station." },
  ],
  "Breaks and minigames": [
    { target: "couch", text: "Tap a thing in the Room to spend your Break there. The Couch is a nice place to sit down together." },
    { target: "football", text: "Give the Football a tap to kick it around the Room." },
    { target: "arcade", text: "The Arcade has four minigames: the Tower, Desk Hop, Pool and Table Football, where two teams flick a ball into each other's goals. Your friends can join in or watch." },
  ],
  "Games table": [
    { target: "table", text: "Set out Othello or Drop four here. Play a turn when you pass by, and a mark over the table will tell you when your friend has played theirs." },
  ],
  Growing: [
    { target: "plot-1", text: "Tap an empty Plot and pick a seed to plant. Seeds are free, and nothing you grow will ever wilt." },
    { target: "pantry", text: "Your crops grow while anyone in the Room focuses. Once they're ripe, harvest them into the Pantry, which you all share." },
  ],
  "The Farm": [
    { target: `animal-${hen}`, text: "Walk close and the animals will come over to see you. Tap one to Pet it, or throw it a ball." },
    { target: "garden-gate", text: "The animals grow up as your Room focuses, and then they give you eggs, milk and wool. When you're done visiting, this Gate takes you back to the Garden." },
  ],
  "Getting close": [
    { target: "couch", text: "When a friend is sitting here with you, tap the Couch again to hold hands, lean in or share a blanket." },
    { target: `animal-${hen}`, text: "Pet an animal along with a friend, or give it a name with Rename. After five days of your company, it will follow you around." },
  ],
  Fishing: [{ target: "pond", text: "Press Cast and wait for a bite. Then tap whenever the fish swims over the light patch to pull it in. If it gets away, you can always cast again." }],
  Cooking: [
    { target: "campfire", text: "Put two or three things from the Pantry into the pot and see what you get. Try different mixes to discover new recipes." },
    { target: "pantry", text: "Your finished Dish is kept in here. Serve it at a friend's Desk from Send, or enjoy it yourself." },
  ],
  Letters: [{ target: "mailbox", text: "Write a friend a Letter, and tuck in something from the Pantry if you like. They can open it in the morning, and only they can read it." }],
  "The Merchant and Decorations": [
    { target: "merchant", text: "The Merchant is a snail with a shop on its shell. It visits on Wednesdays and Thursdays and trades decorations for things from your Pantry." },
    { target: "tab-timer", text: "Once the Room has a decoration, open Timer and choose Decorate to arrange it anywhere in the Room, the Garden or the Farm. The Room keeps every piece, so you can change your mind any time." },
  ],
  "Seasons and festivals": [{ target: "festival", text: "There's a festival in the Garden every weekend. Come by whenever suits you and take part, and the Room gets a keepsake to remember it by. Open Timer and choose Decorate to place it." }],
  "The Collection": [{ target: "book", text: "This tome remembers every crop, fish and Dish you've found together, and who found each one first. It has hints for the ones still out there." }],
  "Season goals and the scrapbook": [{ target: "book", text: "Open the tome to find this week's Season goals and your scrapbook. Each goal you reach together leaves a little mark to look back on." }],
  "Making it yours": [{ target: "gear", text: "Make yourself at home. ⋮ changes the Room's theme, and the gear on your own row changes your Character, the sounds and the text, and keeps your birthday." }],
};

/** What "Try it out" says at the Garden on a day with no festival on. */
export const noFestival = "The festival comes on Saturday and Sunday. Drop by the Garden then.";
