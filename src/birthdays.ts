// A birthday is "MM-DD", stored per Room. Pure; a day is "YYYY-MM-DD" in the Room's time zone (calendar.ts).

/** Days in each month, February's 29th included. */
export const monthDays = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function validBirthday(v: unknown): v is string {
  const m = typeof v === "string" ? /^(\d\d)-(\d\d)$/.exec(v) : null;
  return !!m && Number(m[2]) >= 1 && Number(m[2]) <= (monthDays[Number(m[1]) - 1] ?? 0);
}

const leap = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

/** Whether `day` celebrates `birthday`. 29 February is on the 28th in other years. */
export function isBirthday(birthday: string | undefined, day: string): boolean {
  if (!validBirthday(birthday)) return false;
  const today = day.slice(5);
  return today === birthday || (birthday === "02-29" && today === "02-28" && !leap(Number(day.slice(0, 4))));
}
