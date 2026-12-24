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

export const intro = "Mitsein is a cozy room you share with up to three friends, wherever they are. Work side by side with a Focus timer, then take a Break together and play something, grow something or go fishing.";

/** All a casual guest needs. */
export const basics: Topic = {
  title: "Just here to hang out?",
  about: "Then this is all you need to know. You can't break anything, and it's fine if you never try the rest.",
  points: [
    "Leave the page open while you get on with your day. Your friends can see your Character at your Desk, so they know you're around.",
    "When you want to work together, open Timer and press Start Focus, or join a friend who has already started. Things stay quiet until the time is up, and then your Break begins.",
    "On a Break, press Join when a friend invites you somewhere, or tap the Couch, the Football or the Arcade to start something yourself.",
    "Tap the floor to walk over there, and tap a thing to use it.",
    "Tap a friend to send them a Heart, a Hug or a fresh drink.",
    "The button with the music notes, in the corner of the Room, plays or pauses music. Only you hear the change.",
    "On a phone, tap the open tab or its arrow to tuck the panel away and see more of the Room.",
    "If you'd like to be shown around, take the tour again, or press Show me under any heading here. A bubble will point things out for you, and nothing gets started, sent or spent along the way.",
  ],
};

const kept = (s: keyof typeof species) => list(animals.filter((a) => a.species === s).map((a) => a.name));
const c = Object.values(crops), seasonal = c.filter((x) => "seasons" in x).length;
/** Everything else, each on its own. */
export const quests: Topic[] = [
  {
    title: "Focus together",
    about: "Getting things done is easier when a friend is doing it too.",
    points: [
      "Choose how long your Focus and Break last in Timer. If you join a friend's Focus, you both finish at the same time.",
      "Fill in \"Working on\" to tell your friends what you're up to. It shows next to your name and on a little sign at your Desk.",
      "Want to do whatever a friend is doing? Tap their Character and choose Follow. You'll join their Focus and Breaks, and go where they go.",
      "This week, in Timer, adds up all the time you've spent focusing together. The crops in the Garden grow from it too.",
      "You can still refill your drink, take a sip, play music and chat during a Focus. Walking around and playing games wait until your Break.",
    ],
  },
  {
    title: "Small gestures",
    about: "Sometimes you just want to let a friend know you're thinking of them.",
    points: [
      "Smiles, Hearts and Marshmallows fly across the Room. For a Kiss, a Hug or a refill, your Character gets up and walks over.",
      "Tap your Mug or Water Bottle to take a sip. When it runs low, tap the coffee machine or the water station, and your Character will pick it up from your Desk and fill it.",
      "Tap a friend's Character to see everything you can send them.",
      "The bell at the top keeps the last 20 things your friends sent you since you arrived. It turns gold and shows a number when there's something new. During a Focus you only see a small red dot, so you can keep going.",
      "If someone sent you something while you were away, it will be waiting when you get back, and you can send a Reaction.",
      "In Chat you can talk to each friend privately. Once there are three of you, there's a group chat as well.",
    ],
  },
  {
    title: "Breaks and minigames",
    about: "Tap a thing in the Room to start your Break there. Your friends can come and join you.",
    points: [
      "Sit down together on the Couch, or kick the Football around the Room.",
      "Tap the Radio to choose a track. Everyone who is on a Break and listening hears the same one.",
      "At the Arcade, the Tower is a wobbly stack of blocks. Take turns pulling one out and putting it on top, and see how high you get before it falls.",
      "Also at the Arcade, Desk Hop sends you hopping across a busy office floor with the Roomba right behind you. Play it alone or together.",
      "Pool, at the Arcade, is a game of eight ball between Red and Blue. Pick a team in the lobby and start when you're ready. The first ball anyone pots after the break decides who has the solids and who has the stripes. Pot one of your own and you get another shot. Once yours are all gone, pot the 8 ball to win, but pot it any sooner and you lose.",
      "Point at the Pool table to aim. With a mouse, hold the button down and let go to shoot. On a phone, hold the big strength slider and lift your finger. The slider swings up and down quickly, so timing is everything. On a keyboard, turn with the arrow keys, then hold Space and let go.",
      "In Pool, it's a foul if you hit the wrong ball first, miss everything or pot the white ball. The other team can then put the white ball wherever they like.",
      "Pool sounds (cue, ball hits ball, cushion, potted) are in Effects, under Sounds in Settings.",
      "Arcade, Penalty shootout: two teams, Red and Blue, take penalties. Join a team in the lobby, then start. The kicker taps where to aim and stops the power meter in the green, and a keeper from the other team taps where to dive. Both show at the same moment. Each team kicks 3 a round, a level round gets one more kick each, and the first to win 2 rounds wins. Anyone else on a Break can pick it to watch. Arrow keys and Space work too.",
      "Shootout sounds (whistle, goal, save, over the bar, full time) are in Effects, under Sounds in Settings.",
    ],
  },
  {
    title: "Growing",
    about: "Step through the Door to find a Garden with six Plots. It grows while you all focus.",
    points: [
      "Tap an empty Plot and pick a seed to plant. Seeds are free, so plant whatever you like.",
      "Every minute of Focus from anyone in the Room helps the crops grow. You can also water each one once a day, and it helps a little more when you water a friend's. When it rains, that's done for you.",
      "Nothing ever wilts. A ripe crop waits until someone harvests it into the Pantry, the crate by the house that you all share.",
      `There are ${c.length} crops to grow, and ${seasonal} of them can only be planted in their own season.`,
    ],
  },
  {
    title: "The Farm",
    about: "Go through the Gate in the Garden's fence to meet the seven animals who live there.",
    points: [
      `${kept("hen")} are the hens, ${kept("cow")} are the cows, and ${kept("sheep")} are the sheep. Walk close and they'll come over to see you.`,
      "Tap an animal to Pet it, or choose Play to throw it a ball. You can do both as often as you like. If it's off chasing the ball, give it a few seconds to come back.",
      `The animals grow up as your Room focuses. After that, a hen lays an egg every ${species.hen.minutes} minutes of Focus, a cow gives milk every ${species.cow.minutes}, and a sheep has wool every ${species.sheep.minutes}. It all goes into the Pantry.`,
      "You can give each animal a treat from the Pantry once a day. The next egg, milk or wool comes sooner, and a favourite food helps twice as much. You'll only be offered food that's safe for them.",
      "The animals never get hungry, ill or sad, so don't worry if you've been away. Whatever they have for you will keep until someone collects it.",
      "Use the eggs and milk in your cooking at the Campfire, and trade the wool with the Merchant for woollen decorations.",
    ],
  },
  {
    title: "Fishing",
    about: "Spend a quiet Break at the Pond and see what bites. You only need one button.",
    points: [
      "Press Cast and wait for a bite, then tap to hook it.",
      "The fish swims from side to side. Tap while it's over the net, the light patch, to pull it in. The gold middle counts as two pulls.",
      "Most fish take three pulls, and a strong one takes four. A miss costs you a little time. If the fish gets away, you lose nothing and can cast again.",
      `There are ${Object.keys(fish).length} kinds of fish. Which ones you meet depends on the season, the weather and the time of day.`,
      "If you'd like it gentler, turn on Easy catch under Accessibility in Settings. The net gets wider, the fish slow down and you have more time.",
    ],
  },
  {
    title: "Cooking",
    about: "Gather round the Campfire on a Break and make something from what you've grown and caught.",
    points: [
      "Put two or three things from the Pantry into the pot, in any order.",
      `There are ${Object.keys(dishes).filter((k) => k !== MYSTERY).length} recipes to discover. Any other mix turns into a Mystery stew.`,
      "Serve your Dish at a friend's Desk from Send, or keep it for yourself.",
    ],
  },
  {
    title: "Letters",
    about: "Leave a friend something to wake up to. The Mailbox is in the Garden.",
    points: ["Write whatever you like, and tuck in something from the Pantry if you want to.", "Your friend can open the Letter at their next 6 in the morning, as long as that's at least four hours away. Only they can read it."],
  },
  {
    title: "The Merchant and Decorations",
    about: "The Merchant is a snail who carries a shop on its shell. It visits the Garden every Wednesday and Thursday.",
    points: ["Trade things from the Pantry for decorations for the Room, the Garden and your own Desk.", "To put a decoration up or take it down, open Timer and choose Go to: Decorate. The Room keeps every piece it gets, so feel free to change your mind."],
  },
  {
    title: "Seasons and festivals",
    about: "Every week brings a new season, and the weather changes from day to day.",
    points: [
      `There's a festival every weekend. ${list(Object.values(festivals).map((f) => f.name))} take turns.`,
      "Head to the Garden any time that weekend to take part. Everyone can join in once, and the Room gets a keepsake the first time you celebrate each festival.",
      "If you miss one, it comes round again four weeks later.",
      "The Room's time zone decides when a new day starts. Anyone can change it in Settings, though that can also change today's garden, farm, visitors and festival.",
    ],
  },
  {
    title: "The Collection",
    about: "Open the floating tome in the Room to look back at everything you've found together.",
    points: ["It remembers every crop, fish and Dish, everything the Farm gave you, and who found each one first. For the ones you haven't found yet, there are hints."],
  },
  {
    title: "Making it yours",
    about: "Open Settings, the gear at the top, to make yourself and the Room look the way you like.",
    points: [
      "Change your Character, the Room's theme, the sounds, the font and the text size.",
      "Add your birthday, and there will be a cake on your Desk when the day comes.",
      "Under Accessibility, \"Highlight things you can use\" adds a soft glow to whatever you can use right now, and Easy catch makes fishing gentler. Both apply only to the device you're on.",
      "Turn on alerts if you'd like to know when a friend comes online or starts a Break. They arrive as long as Mitsein is open.",
    ],
  },
];

/** The same as Markdown. */
export const guideText = () => {
  const topic = (t: Topic, level: string) => `${level} ${t.title}\n\n${t.about}\n\n${t.points.map((p) => `- ${p}`).join("\n")}\n`;
  return [
    "<!-- Printed from src/content/guide.ts. Edit that, then run `npx vitest run guide -u`. -->",
    `# How to use Mitsein\n\n${intro}\n`,
    topic(basics, "##"),
    "## Side quests\n\nThere's plenty more to do here. Try whatever sounds fun, in any order you like.\n",
    ...quests.map((t) => topic(t, "###")),
  ].join("\n");
};
