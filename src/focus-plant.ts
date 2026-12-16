// The Focus Plant grows with the Room's total Focus time. Pure.
/** The hours of Focus at which each growth stage starts. */
export const STAGE_HOURS = [0, 1, 5, 15, 40, 100];

/** The growth stage, 0 (a sprout) to 5 (in flower), for a total in minutes. */
export function plantStage(minutes: number): number {
  let stage = 0;
  STAGE_HOURS.forEach((hours, i) => minutes >= hours * 60 && (stage = i));
  return stage;
}

/** The plant's label: "The Room's Focus Plant: 12h of Focus". */
export const plantLabel = (minutes: number) => `The Room's Focus Plant: ${Math.floor(minutes / 60)}h of Focus`;
