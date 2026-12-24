// The guide, in the app ("?") and, printed by guideText, in docs/guide.md: first what someone who only came to hang out
// needs, then every side quest for whoever wants more. test/guide.test.ts keeps the file in step: `npx vitest run guide -u`.
import { animals, species } from "./animals";
import { festivals } from "./festivals";
import { crops } from "./crops";
import { fish } from "./fish";
import { dishes, MYSTERY } from "./recipes";

export interface Topic {
  title: string;
  /** What it is for, in a line. */
  about: string;
  points: string[];
}
const list = (xs: string[]) => new Intl.ListFormat("en-GB").format(xs);

export const intro = "Mitsein is a quiet room to get on with your day in, next to your people. The timer is the main thing. Everything else is there to pass a Break.";

/** All a casual guest needs. */
export const basics: Topic = {
  title: "Just here to hang out?",
  about: "This is all you need. You can't break anything, and nothing is lost if you never touch the rest.",
  points: [
    "Leave the page open. Your friends see your Character at your Desk, and that already counts as being there.",
    "To work together, open Timer and press Start Focus, or join someone's. It's quiet until the time is up, then your Break starts.",
    "On a Break, press Join when someone invites you, or tap the Couch, the Football or the Arcade.",
    "Tap the floor to walk there. Tap a thing to use it.",
    "Tap a friend, then Send, to give them a Heart, a Hug or a fresh drink.",
    "The music notes button in the corner of the Room plays or pauses music, any time, just for you.",
    "On a phone, tap the open tab or its arrow to hide the panel and see more of the Room.",
    "Want a walk through? Take the tour again, or press Show me under any heading here, and a bubble points it out. It only points: nothing is started, sent or spent.",
  ],
};

const kept = (s: keyof typeof species) => list(animals.filter((a) => a.species === s).map((a) => a.name));
const c = Object.values(crops), seasonal = c.filter((x) => "seasons" in x).length;
/** Everything else, each on its own. */
export const quests: Topic[] = [
  {
    title: "Focus together",
    about: "The heart of it: working side by side.",
    points: [
      "Set your own Focus and Break lengths in Timer. Joining someone shares their end time.",
      "\"Working on\" puts a short line on your chip and a sign on your Desk.",
      "Follow (tap a friend's Character, then Follow) joins their Focus and Breaks and goes where they go.",
      "This week, in Timer, adds up the time you focused together. Crops in the Garden grow with everyone's Focus.",
      "In a Focus you can still refill, sip, play music and chat. Walking and games wait for the Break.",
    ],
  },
  {
    title: "Small gestures",
    about: "Ways to say hi without talking.",
    points: [
      "Smiles, Hearts and Marshmallows fly across the Room. For a Kiss, a Hug or a refill your Character walks over.",
      "Tap your Mug or Water Bottle to sip. Tap the coffee machine or the water station to refill: your Character gets the drink from your Desk first.",
      "Tap a friend's Character to open a menu of what you can send. The side panel folds away meanwhile. The bell at the top lists the last 20 things sent to you this session and what waits for your Reaction; it turns gold and counts what is new, and a Focus gets only a red dot.",
      "Anything sent while you were away waits for you, and you can react to it.",
      "Chat has a private tab for each pair, and a group once there are three of you.",
    ],
  },
  {
    title: "Breaks and minigames",
    about: "Tap a thing to start a Break there, with whoever joins.",
    points: [
      "Couch: sit down together. Football: tap the ball to kick it.",
      "Radio: tap it to choose a track. On a Break, everyone listening hears the same one.",
      "Arcade, Tower: take turns pulling blocks out and stacking them on top.",
      "Arcade, Desk Hop: hop across the office floor, alone or together, ahead of the Roomba.",
      "Arcade, Pool: eight ball, Red against Blue on one table. Pick Pool at the Arcade, join a team in the lobby, then start. Point the mouse or a finger at the table to aim. With a mouse, press and hold to start the strength slider and let go to shoot. On a touchscreen, hold the big slider under (or beside) the table and lift your finger to shoot. The slider swings up and down fast, so let go when it is where you want it. Keys: the arrows turn, hold Space for power, let go to shoot. Whoever pots a ball first after the break picks a group, solids or stripes, and the other team gets the rest. Pot a ball of your group and you shoot again. Hit the wrong ball first or pot the white and the other team can put the white ball anywhere. Clear your group, then pot the 8 ball to win; pot it too early and you lose. One game is the whole match.",
      "Pool sounds (cue, ball hits ball, cushion, potted) are in Effects, under Sounds in Settings.",
      "Arcade, Penalty shootout: two teams, Red and Blue, take penalties. Join a team in the lobby, then start. The kicker taps where to aim and stops the power meter in the green, and a keeper from the other team taps where to dive. Both show at the same moment. Each team kicks 3 a round, a level round gets one more kick each, and the first to win 2 rounds wins. Anyone else on a Break can pick it to watch. Arrow keys and Space work too.",
      "Shootout sounds (whistle, goal, save, over the bar, full time) are in Effects, under Sounds in Settings.",
    ],
  },
  {
    title: "Growing",
    about: "Through the Door, six Plots that grow while you all focus.",
    points: [
      "Tap an empty Plot and pick a seed. Seeds are free.",
      "Crops grow with the whole Room's Focus time. Water each once a day (it helps more on someone else's). Rain waters them for you.",
      "Nothing wilts. A ripe crop waits until someone harvests it into the Pantry, the crate by the house, which you all share.",
      `There are ${c.length} crops. ${seasonal} of them can only be planted in their season.`,
    ],
  },
  {
    title: "The Farm",
    about: "Through the Gate in the Garden's fence, seven animals to visit.",
    points: [
      `${kept("hen")} are the hens, ${kept("cow")} the cows, and ${kept("sheep")} the sheep. Walk near and they come over.`,
      "Tap one to Pet it, or Play to throw it a ball to fetch. As often as you like, whenever you can walk; Pet and Play wait the few seconds a fetch takes.",
      `They grow with the whole Room's Focus time. Then a hen has an egg every ${species.hen.minutes} minutes, a cow milk every ${species.cow.minutes}, and a sheep wool every ${species.sheep.minutes}. It goes in the Pantry.`,
      "Feeding is a treat. Once a day each, something from the Pantry makes the next egg, milk or wool come sooner, and a favourite counts double. You are only offered food that is safe for that animal.",
      "They are never hungry, ill or sad. What one has for you waits until someone collects it.",
      "Eggs and milk go in the pot at the Campfire. The Merchant swaps wool for woollen pieces.",
    ],
  },
  {
    title: "Fishing",
    about: "At the Pond, on a Break. One button.",
    points: [
      "Press Cast and wait. When something bites, tap.",
      "The fish swims from side to side. Tap when it is over the net, the light patch. Each good tap pulls it in; the gold middle counts twice.",
      "Three pulls land most fish, four a strong one. Time is short, and a miss costs some of it. If the fish gets away, you lose nothing.",
      `There are ${Object.keys(fish).length} kinds. Which ones bite depends on the season, the weather and the time of day.`,
      "Easy catch, under Accessibility in Settings, gives a wider net, slower fish and more time.",
    ],
  },
  {
    title: "Cooking",
    about: "At the Campfire, on a Break.",
    points: [
      "Put two or three things from the Pantry in the pot. The order doesn't matter.",
      `There are ${Object.keys(dishes).filter((k) => k !== MYSTERY).length} recipes to find. Any other mix makes a Mystery stew.`,
      "Serve a Dish to someone's Desk from Send, or eat it yourself.",
    ],
  },
  {
    title: "Letters",
    about: "At the Mailbox in the Garden.",
    points: ["Write to someone, and tuck in something from the Pantry if you like.", "It opens at their next 6 in the morning, at least four hours later. Only they can read it."],
  },
  {
    title: "The Merchant and Decorations",
    about: "A snail with a shop, in the Garden on Wednesdays and Thursdays.",
    points: ["Trade things from the Pantry for pieces to decorate the Room, the Garden and your Desk.", "Once the Room owns a piece, use Go to: Decorate in Timer to put it up or take it down. Pieces are never lost."],
  },
  {
    title: "Seasons and festivals",
    about: "Each week is a new season, and each day has its own weather.",
    points: [
      `The weekend is a festival: ${list(Object.values(festivals).map((f) => f.name))}, in turn.`,
      "Each of you can take part once, any time that weekend, in the Garden. The Room gets a keepsake the first time.",
      "Missed one? It comes round again four weeks later.",
      "The Room's time zone sets when a day starts. Any of you can change it in Settings, which can change today's garden, farm, visitors and festival.",
    ],
  },
  {
    title: "The Collection",
    about: "The floating tome in the Room.",
    points: ["It shows every crop, fish and Dish the Room has found and what the Farm gave, who found each first, and hints for the rest."],
  },
  {
    title: "Making it yours",
    about: "In Settings, the gear at the top.",
    points: ["Change your Character, the Room's theme, sounds, fonts and text size.", "Add your birthday and your Desk gets a cake on the day.", "Under Accessibility, \"Highlight things you can use\" makes what you can use right now glow, and Easy catch makes fishing gentler. Both stay on this device.", "Turn on alerts to hear when someone comes online or starts a Break. They only arrive while Mitsein is open."],
  },
];

/** The same as Markdown. */
export const guideText = () => {
  const topic = (t: Topic, level: string) => `${level} ${t.title}\n\n${t.about}\n\n${t.points.map((p) => `- ${p}`).join("\n")}\n`;
  return [
    "<!-- Printed from src/content/guide.ts. Edit that, then run `npx vitest run guide -u`. -->",
    `# How to use Mitsein\n\n${intro}\n`,
    topic(basics, "##"),
    "## Side quests\n\nAll optional, in any order. Open what sounds fun.\n",
    ...quests.map((t) => topic(t, "###")),
  ].join("\n");
};
