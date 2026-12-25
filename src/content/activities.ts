// What the menu after the tour offers: the optional things to do, in the order shown. Each has a line or two here and a short
// animation in src/tour-demos.ts, by `id`.
export interface Activity {
  id: string;
  name: string;
  /** Where it is, and what you do there. */
  text: string;
  /** More than one thing to do there: each has its own animation, by its own `id`, and the first shows first. */
  games?: Activity[];
}
export const menu = {
  title: "What would you like to see?",
  text: "That's all you need to get started. There's plenty more to do here when you feel like a break, so pick anything that catches your eye.",
  back: "Back to the list",
  tryIt: "Try it out",
  later: "Later",
  again: "Find this list again in the ? guide, under Things to do.",
};
export const activities: Activity[] = [
  {
    id: "arcade",
    name: "Arcade",
    text: "",
    games: [
      { id: "tower", name: "Tower", text: "Tap the Arcade in the Room on your Break and pick the Tower. Play it with friends, or see how steady your own hands are." },
      { id: "hop", name: "Desk Hop", text: "Race across the office on your own, or bring your friends and help each other along." },
      { id: "pool", name: "Pool", text: "It's a game of eight ball, Red against Blue. Anyone who isn't playing can watch." },
      { id: "football", name: "Table Football", text: "Two teams take turns to flick one player each. The first to three goals wins." },
    ],
  },
  { id: "games-table", name: "Games table", text: "A little table in your Room holds a game of Othello or Drop four. Play a turn when you pass by, and your friend will find it later." },
  { id: "garden", name: "Garden", text: "Step through the Door and you'll find six Plots waiting for something to grow. There's a different season every week, each with its own seeds." },
  { id: "farm", name: "Farm", text: "Go through the Gate in the Garden's fence to meet three hens, two cows and two sheep. They're always happy to see you." },
  { id: "fishing", name: "Fishing", text: "You'll find the Pond in the Garden, through the Door. Come by on a Break, cast your line and see what's swimming around today." },
  { id: "cooking", name: "Cooking", text: "The Campfire is in the Garden. Bring whatever you've grown, caught or collected, and try out a new mix." },
  { id: "letters", name: "Letters", text: "The Mailbox is in the Garden. Only your friend can read what you write, so say whatever's on your mind." },
  { id: "merchant", name: "Merchant", text: "Look for a snail with a shop on its shell in the Garden. It brings something different every week." },
  { id: "festivals", name: "Festivals", text: "There's one in the Garden every weekend, and it's a different one each time. Drop in whenever it suits you." },
  { id: "collection", name: "Collection", text: "The tome floats by the window in your Room. Open it any time to see how far you've come." },
];
