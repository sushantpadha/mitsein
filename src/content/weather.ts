// Seasons and weather as plain tables; the rules that read them are in calendar.ts.
import type { RoomTheme } from "../room-client";

export type Season = "spring" | "summer" | "autumn" | "winter";
export type Weather = "clear" | "cloudy" | "rain" | "wind" | "snow";

/** One week each, in this order, over and over. */
export const seasons: readonly Season[] = ["spring", "summer", "autumn", "winter"];
export const seasonNames: Record<Season, string> = { spring: "Spring", summer: "Summer", autumn: "Autumn", winter: "Winter" };
export const weatherNames: Record<Weather, string> = { clear: "Clear", cloudy: "Cloudy", rain: "Rainy", wind: "Windy", snow: "Snowy" };

/** How likely each day's weather is, in relative weights. Winter has snow where the rest have rain. */
export const weatherWeights: Record<Season, Partial<Record<Weather, number>>> = {
  spring: { clear: 4, cloudy: 2, rain: 3, wind: 1 },
  summer: { clear: 6, cloudy: 2, rain: 1, wind: 1 },
  autumn: { clear: 3, cloudy: 3, rain: 2, wind: 3 },
  winter: { clear: 3, cloudy: 3, snow: 3, wind: 1 },
};

/** How a theme's window shows the weather. */
export interface WindowLook {
  cloud: string;
  /** Laid over the sky in grey weather. */
  veil: Record<"cloudy" | "rain" | "snow", string>;
  /** "falls": flakes in the window. "frost": no flakes, a pale cold sea and frost on the sand. */
  snow: "falls" | "frost";
}
export const windowLooks: Record<RoomTheme | "garden", WindowLook> = {
  eclipse: { cloud: "#8a6fa8", veil: { cloudy: "rgba(58,44,92,.5)", rain: "rgba(32,30,66,.65)", snow: "rgba(150,140,190,.4)" }, snow: "falls" },
  court: { cloud: "#778bb9", veil: { cloudy: "#14162844", rain: "#14162866", snow: "#ffffff33" }, snow: "falls" },
  lofi: { cloud: "#6d6794", veil: { cloudy: "rgba(78,74,112,.5)", rain: "rgba(40,44,74,.65)", snow: "rgba(150,152,190,.45)" }, snow: "falls" },
  office: { cloud: "#f2f4f6", veil: { cloudy: "rgba(150,162,176,.75)", rain: "rgba(78,92,112,.85)", snow: "rgba(176,190,208,.8)" }, snow: "falls" },
  christmas: { cloud: "#b9c6dc", veil: { cloudy: "rgba(110,124,152,.6)", rain: "rgba(40,54,82,.7)", snow: "rgba(150,170,200,.4)" }, snow: "falls" },
  garden: { cloud: "rgba(240,243,250,.72)", veil: { cloudy: "rgba(96,108,140,.22)", rain: "rgba(40,56,96,.3)", snow: "rgba(190,204,232,.25)" }, snow: "falls" },
  rooftop: { cloud: "#ffccaa", veil: { cloudy: "#684f7033", rain: "#553f6b55", snow: "#ffffff22" }, snow: "falls" },
  beach: { cloud: "#f7ece6", veil: { cloudy: "rgba(150,146,162,.55)", rain: "rgba(70,86,112,.6)", snow: "rgba(214,226,238,.75)" }, snow: "frost" },
};

/** What has gathered on the window ledge (or the tide line) each season: two colours. */
export const sillColors: Record<Season, [string, string]> = {
  spring: ["#f7a8c4", "#7fbf6a"],
  summer: ["#4f9e55", "#ffd34d"],
  autumn: ["#e0782f", "#a8452c"],
  winter: ["#f4f8ff", "#cfdcef"],
};
