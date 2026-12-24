// What the menu after the tour offers: the optional things to do, in the order shown. Each has a line or two here and a short
// animation in src/tour-demos.ts, by `id`.
export interface Activity {
  id: string;
  name: string;
  /** Where it is, and what you do there. */
  text: string;
}
export const menu = {
  title: "What would you like to see?",
  text: "That's all you need to get started. There's plenty more to do here when you feel like a break, so pick anything that catches your eye.",
  back: "Back to the list",
  done: "Start exploring",
};
export const activities: Activity[] = [
  {
    id: "fishing",
    name: "Fishing",
    text: "You'll find the Pond in the Garden, through the Door. Come by on a Break, cast your line and see what's swimming around today.",
  },
];
