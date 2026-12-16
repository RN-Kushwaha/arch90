// A due date belongs to the configured study timezone, regardless of device timezone.
function calendar(timeZone: string) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return (time: number | Date) => {
    const parts = Object.fromEntries(
      formatter.formatToParts(time).map((part) => [part.type, part.value]),
    );
    return [parts.year, parts.month, parts.day].join("-");
  };
}

export function studyDate(timestamp: string, timeZone: string) {
  return calendar(timeZone)(new Date(timestamp));
}

export function endOfStudyDay(date: string, timeZone: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
    throw new RangeError("Invalid due date.");
  const midnight = Date.parse(date + "T00:00:00Z");
  if (
    !Number.isFinite(midnight) ||
    new Date(midnight).toISOString().slice(0, 10) !== date
  )
    throw new RangeError("Invalid due date.");

  const dayAt = calendar(timeZone);
  // Find the first instant of the next local date. This also handles DST days
  // with 23 or 25 hours and zones with offsets that include minutes.
  let low = midnight - 48 * 3600_000;
  let high = midnight + 48 * 3600_000;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (dayAt(middle) <= date) low = middle + 1;
    else high = middle;
  }
  if (dayAt(low - 1) !== date)
    throw new RangeError("This due date does not occur in the study timezone.");
  return new Date(low - 1).toISOString();
}
