import assert from "node:assert/strict";
import { test } from "node:test";
import { endOfStudyDay, studyDate } from "@/features/checklist/study-date";

test("due dates round-trip in the study timezone including both DST transitions", () => {
  const cases = [
    ["2026-12-02", "America/Los_Angeles", "2026-12-03T07:59:59.999Z"],
    ["2026-12-02", "Asia/Kolkata", "2026-12-02T18:29:59.999Z"],
    ["2026-12-02", "Pacific/Kiritimati", "2026-12-02T09:59:59.999Z"],
    ["2026-03-08", "America/New_York", "2026-03-09T03:59:59.999Z"],
    ["2026-11-01", "America/New_York", "2026-11-02T04:59:59.999Z"],
  ];
  for (const [date, zone, expected] of cases) {
    assert.equal(endOfStudyDay(date, zone), expected);
    assert.equal(studyDate(expected, zone), date);
  }
  assert.throws(() => endOfStudyDay("2026-02-30", "UTC"), /Invalid/);
  assert.throws(
    () => endOfStudyDay("2011-12-30", "Pacific/Apia"),
    /does not occur/,
  );
});
