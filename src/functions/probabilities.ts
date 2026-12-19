export const COLUMN_COUNT = 5;
export const WEEK_COUNT = 5;
export const UNITS_PER_PERCENT = 1_000_000;
export const TOTAL = 100 * UNITS_PER_PERCENT;
export const DEFAULT_RARITY = TOTAL / COLUMN_COUNT;

export type Week = { values: number[]; locked: boolean[] };

export function newWeeks(): Week[] {
  return Array.from({ length: WEEK_COUNT }, () => ({
    values: Array<number>(COLUMN_COUNT).fill(DEFAULT_RARITY),
    locked: Array<boolean>(COLUMN_COUNT).fill(false),
  }));
}

export function isSavedWeeks(data: unknown): data is Week[] {
  return (
    Array.isArray(data) &&
    data.length === WEEK_COUNT &&
    data.every(
      (week) =>
        week &&
        Array.isArray(week.values) &&
        week.values.length === COLUMN_COUNT &&
        week.values.every(
          (value: unknown) =>
            typeof value === "number" && Number.isInteger(value) && value >= 0,
        ) &&
        week.values.reduce((sum: number, value: number) => sum + value, 0) ===
          TOTAL &&
        Array.isArray(week.locked) &&
        week.locked.length === COLUMN_COUNT &&
        week.locked.every((locked: unknown) => typeof locked === "boolean"),
    )
  );
}

export function asPercent(units: number) {
  return units / UNITS_PER_PERCENT;
}

export function formatRarities(weeks: Week[]) {
  const rows = weeks.map(
    ({ values }) => `{${values.map(asPercent).join(", ")}}`,
  );
  const lines: string[] = [];
  for (let i = 0; i < rows.length; i += 3) {
    lines.push(`    ${rows.slice(i, i + 3).join(", ")}`);
  }
  return `{\n${lines.join(",\n")}\n};`;
}

export function availableWeight(week: Week) {
  return week.values.reduce(
    (remaining, value, index) =>
      week.locked[index] ? remaining - value : remaining,
    TOTAL,
  );
}

export function setProbability(week: Week, index: number, units: number) {
  const { values, locked } = week;
  let recipients = values
    .map((_, column) => column)
    .filter((column) => column !== index && !locked[column]);
  if (locked[index] || recipients.length === 0 || !Number.isFinite(units))
    return values;

  const available = availableWeight(week);
  const target = Math.min(available, Math.max(0, Math.round(units)));
  const delta = values[index] - target;
  if (delta === 0) return values;

  const next = [...values];
  next[index] = target;
  let remaining = Math.abs(delta);
  while (remaining > 0 && recipients.length > 0) {
    const share = Math.floor(remaining / recipients.length);
    if (delta < 0) {
      // Take only what's available from bars that hit zero, then split the
      // outstanding amount across the bars that can still contribute.
      const exhausted = recipients.find((column) => values[column] <= share);
      if (exhausted !== undefined) {
        remaining -= values[exhausted];
        next[exhausted] = 0;
        recipients = recipients.filter((column) => column !== exhausted);
        continue;
      }
    }

    // Distribute whole millionths so rounding never changes the total.
    const remainder = remaining % recipients.length;
    recipients.forEach((column, i) => {
      const adjustment = share + (i < remainder ? 1 : 0);
      next[column] += delta > 0 ? adjustment : -adjustment;
    });
    break;
  }
  return next;
}
