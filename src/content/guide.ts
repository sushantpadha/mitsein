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

export const intro = "Mitsein is a cozy room you share with up to three friends, wherever they are. Get your work done side by side, then take a Break together and play something, grow something or go fishing.";

/** All a casual guest needs. */
export const basics: Topic = {
  title: "Just here to hang out?",
  about: "Then this is all you need. Make yourself comfortable, and leave the rest for whenever you're curious.",
  points: [
    "Keep the page open while you get on with your day. Your friends will see you at your Desk and know you're around.",
    "When you're ready to work, open Timer and start a Focus, or join a friend's. Things stay quiet until the time is up, and then your Break begins.",
    "On a Break you're free to wander. Tap the floor to walk there, and tap something, like the Couch or the Arcade, to use it.",
    "Tap a friend to send them a Heart, a Hug or a fresh drink.",
    "The two sound buttons on the Room screen are for your ears only. The notes play or pause the music, and the speaker turns the other sounds of the Room on or off.",
    "On a phone, tap the open tab or its arrow to tuck the panel away.",
  ],
};

const kept = (s: keyof typeof species) => list(animals.filter((a) => a.species === s).map((a) => a.name));
const c = Object.values(crops), seasonal = c.filter((x) => "seasons" in x).length;
/** Everything else, each on its own. */
export const quests: Topic[] = [
  {
    title: "Focus together",
    about: "It's easier to get going when a friend is working next to you.",
    points: [
      "Open Timer and choose 25 / 5, 50 / 10, or Custom for a length of your own. Pick No end if you'd like to work until you feel done, and press Take a Break when you are. If you join a friend's Focus, you'll both finish at the same time and share the same Break.",
      "Fill in \"Working on\" to tell your friends what you're up to. It shows with your name in the list, which on a phone you tap to open, and on a little sign at your Desk.",
      "Want to do whatever a friend is doing? Tap their Character and choose Follow. You'll join their Focus and Breaks, and go where they go. Their Break never cuts your own Focus short.",
      "Look at This week in Timer to see how much time you've spent focusing together.",
      "During a Focus you can still refill your drink, play music and chat. Everything else will be there on your Break.",
    ],
  },
  {
    title: "Small gestures",
    about: "Let a friend know you're thinking of them, without interrupting their work.",
    points: [
      "Tap a friend's Character and pick something to send. Smiles, Hearts and Marshmallows fly across the Room. For a Kiss, a Hug or a refill, your Character gets up and walks over.",
      "Whatever your friends send you is kept under the bell at the top, even if you were away. The bell turns gold when there's something new, and you can send a Reaction back.",
      "Tap your Mug or Water Bottle to take a sip. When it runs low, fill it up at the coffee machine or the water station.",
      "In Chat you can talk to each friend privately. Once there are three of you, there's a group chat as well.",
    ],
  },
  {
    title: "Breaks and minigames",
    about: "Tap something in the Room to spend your Break there. Your friends can come and join you.",
    points: [
      "Sit down together on the Couch, or kick the Football around the Room.",
      "Pick a track on the Radio, and everyone listening on their Break will hear it with you.",
      "The Arcade has minigames to play together. In the Tower, take turns pulling out a block and putting it on top, and see how high you get before it all comes down.",
      "In Desk Hop, hop across a busy office floor and stay ahead of the Roomba.",
      "Pool is a game of eight ball, Red against Blue. Point at the table to aim. Then hold the mouse button, or the strength slider on a phone, and let go at just the right moment to shoot.",
      "The first ball potted after the break decides who has the solids and who has the stripes. Pot one of yours and you shoot again. Clear them all, then pot the 8 ball to win. If you hit the wrong ball first or pot the white, the other team can put the white ball wherever they like.",
      "Table Football is two teams of three flicking one ball round a pitch with its corners cut off. On your turn, pull back from one of your players with the mouse or a finger and let go, and it shoots the other way, harder the further you pull. The number keys, arrows and Enter work too.",
      "Bank the ball off a corner to get round the other team. The first side to three goals wins, and anyone else on a Break can pick Table Football to watch.",
    ],
  },
  {
    title: "Games table",
    about: "Leave a game out in your Room, and play a turn whenever you pass by.",
    points: [
      "Tap the little table and choose Othello or Drop four. The game starts as soon as a friend sits down, and you don't need to be on a Break.",
      "You don't have to be there together. Make your move and get on with your day, and a mark over the table will let your friend know it's their turn.",
      "In Othello, tap a dot to trap your friend's pieces between yours and turn them over, and try to finish with the most. In Drop four, tap a column and be the first to line up four.",
      "Whoever went second gets to start the next game.",
    ],
  },
  {
    title: "Growing",
    about: "Step through the Door and you'll find a Garden, with six Plots waiting for something to grow.",
    points: [
      "Tap an empty Plot and pick a seed to plant. Seeds are free, so try whatever you like.",
      "Your crops grow while anyone in the Room focuses. Water each one once a day to help it along, and it helps a little more when you water a friend's. On rainy days that's done for you.",
      "When a crop is ripe, harvest it into the Pantry, the crate by the house that you all share. It will wait for you, however long you take.",
      `There are ${c.length} crops to grow. ${seasonal} of them can only be planted in their own season, so there's always something to look forward to.`,
    ],
  },
  {
    title: "The Farm",
    about: "Go through the Gate in the Garden's fence to meet the seven animals who live there.",
    points: [
      `${kept("hen")} are the hens, ${kept("cow")} are the cows, and ${kept("sheep")} are the sheep. Walk close and they'll come over to see you.`,
      "Tap an animal to Pet it, or choose Play to throw it a ball. Do it as often as you like.",
      `The animals grow up as your Room focuses. Then the hens lay an egg every ${species.hen.minutes} minutes of Focus, the cows give milk every ${species.cow.minutes}, and the sheep have wool every ${species.sheep.minutes}. Collect it for your Pantry whenever you're nearby.`,
      "Bring each animal a treat from the Pantry once a day, and its next gift comes sooner. Everyone has a favourite food that helps twice as much.",
      "Cook with the eggs and milk at the Campfire, and trade the wool with the Merchant.",
    ],
  },
  {
    title: "Getting close",
    about: "Some things are nicer side by side, on the Couch or out with the animals.",
    points: [
      "When you and a friend are both sitting on the Couch, tap the Couch again to Hold hands, Lean in or Share a blanket.",
      "Press Pet on the same animal at about the same time, and you'll pet it together.",
      "Give an animal a name of your own with Rename. Pet or play with it on five different days, and it will start following you around the Farm.",
    ],
  },
  {
    title: "Fishing",
    about: "Spend a quiet Break at the Pond in the Garden and see what's swimming around today.",
    points: [
      "Press Cast to throw out your line, then relax and wait. When something bites, tap to hook it.",
      "Tap whenever the fish swims over the light patch to pull it in. The gold middle counts as two pulls.",
      "Most fish take three pulls, and a strong one takes four. If it gets away, you can always cast again.",
      `There are ${Object.keys(fish).length} kinds of fish to find. Come back in a different season, in the rain or after dark to meet new ones.`,
      "If you'd like it gentler, turn on Easy mode under Accessibility in Settings. It also gives you a hand in the Tower, Desk Hop and Pool.",
    ],
  },
  {
    title: "Cooking",
    about: "Gather round the Campfire on a Break and make something from what you've grown and caught.",
    points: [
      "Put two or three things from the Pantry into the pot, in any order, and see what you get.",
      `There are ${Object.keys(dishes).filter((k) => k !== MYSTERY).length} recipes to discover. Any other mix turns into a Mystery stew.`,
      "Serve your Dish at a friend's Desk from Send, or enjoy it yourself.",
    ],
  },
  {
    title: "Letters",
    about: "Leave a friend something to wake up to. The Mailbox is in the Garden.",
    points: ["Write whatever you like, and tuck in something from the Pantry if you want to.", "Your friend can open it at their next 6 in the morning, as long as that's at least four hours away. Only they can read it."],
  },
  {
    title: "The Merchant and Decorations",
    about: "Every Wednesday and Thursday, a snail with a shop on its shell visits the Garden.",
    points: [
      "Trade things from the Pantry for decorations to keep in the Room. Small desk pieces can also go on your own Desk, and every friend can display the same one.",
      "To arrange things, open Timer and choose Decorate. Drag a piece anywhere in the Room, the Garden or the Farm, or pick one from the tray and tap where it should go, then Done when you're happy. Put a piece away and the Room keeps it for later.",
    ],
  },
  {
    title: "Seasons and festivals",
    about: "Every week brings a new season, and every weekend a festival in the Garden.",
    points: [
      `${list(Object.values(festivals).map((f) => f.name))} take turns. If you miss one, it comes round again four weeks later.`,
      "Come by whenever suits you that weekend and take part. The first time you celebrate each one, the Room gets a keepsake, which you can place from Decorate under Timer.",
      "The weather changes every day, and so do the fish. A new day starts at midnight in the Room's time zone, which you can change in Room settings, behind ⋮.",
    ],
  },
  {
    title: "The Collection",
    about: "Open the floating tome in the Room to look back at everything you've found together.",
    points: ["It remembers every crop, fish and Dish, everything the Farm gave you, and who found each one first. It has hints for the ones still out there.", "They say the tome is more than a book. Someone left a note about it on the first page, but half the words have rubbed out."],
  },
  {
    title: "Season goals and the scrapbook",
    about: "The tome also holds a little list for this week, and the story of your Room so far.",
    points: [
      "Open Goals on the first page to see what you can do together this week: grow, cook and fish for the Season, and keep each other company in Focus.",
      "Each goal you reach leaves a mark of that Season in the scrapbook, and the next week brings a fresh list.",
      "The scrapbook remembers your hours together, your longest day, your first catch and the day each of you joined.",
    ],
  },
  {
    title: "Making it yours",
    about: "Open the gear on your own row for your settings, or ⋮ at the top for the Room's, and make yourself at home.",
    points: [
      "Pick a look for your Room: Lofi night, the Punder Meowfflin office, Christmas, Beach, Doom Castle, a Rooftop at sunset or an Eclipse Observatory under a black sun. Everyone in the Room sees the change.",
      "Change your Character, the sounds, the font and the text size to suit you.",
      "Add your birthday, and there will be a cake on your Desk when the day comes.",
      "Turn on \"Highlight interactive items\" under Accessibility, and a soft glow shows you what you can use right now.",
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
