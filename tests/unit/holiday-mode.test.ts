import { describe, expect, it } from "vitest";
import { challengeEndDate, challengeProgress, completionForDay, createInitialState, getEffectiveDailyTargets, holidayForDate, isDayHabitComplete, restDayInWeek, statusForDay, validateHolidayPeriod } from "@/lib/soft-challenge";
import { createCloudRecords, recordsToState } from "@/lib/cloud-sync";
import { parseSoftState, serializeSoftState } from "@/lib/soft-state-io";
import { translate } from "@/lib/i18n";

const holiday = { id: "christmas", startDate: "2026-12-24", endDate: "2026-12-26", targets: { movementMinutes: 15, readingPages: 5, readingMinutes: 15, waterLiters: 2.5 } };
const singleDay = { id: "single", startDate: "2026-12-31", endDate: "2026-12-31", targets: { movementMinutes: 10 } };

function challenge() {
  const state = createInitialState();
  state.settings = { ...state.settings, active: true, startDate: "2026-12-01", holidayPeriods: [holiday, singleDay] };
  return state;
}

describe("date-specific holiday goals", () => {
  it("uses inclusive dates and restores normal goals after each independent period", () => {
    const { settings } = challenge();
    const normal = { movementMinutes: 30, readingPages: 10, readingMinutes: 30, waterLiters: 3 };
    expect(getEffectiveDailyTargets(settings, "2026-12-23")).toEqual(normal);
    for (const date of ["2026-12-24", "2026-12-25", "2026-12-26"]) {
      expect(getEffectiveDailyTargets(settings, date)).toEqual(holiday.targets);
    }
    expect(getEffectiveDailyTargets(settings, "2026-12-27")).toEqual(normal);
    expect(getEffectiveDailyTargets(settings, "2026-12-31")).toEqual({ ...normal, movementMinutes: 10 });
    expect(getEffectiveDailyTargets(settings, "2027-01-01")).toEqual(normal);
    expect(challengeEndDate(settings.startDate)).toBe("2027-02-13");
  });

  it("honours pages OR minutes, reduced movement and water, and unchanged other habits", () => {
    const { settings } = challenge();
    const date = holiday.startDate;
    settings.customHabits = [{ id: "habit", name: "Stretch", category: "Movement" }];
    const log = { exerciseMinutes: 15, readingPages: 5, water: 2.5, mindful: true, customHabits: { habit: true } };
    expect(isDayHabitComplete("reading", { readingMinutes: 15 }, settings, date)).toBe(true);
    expect(isDayHabitComplete("reading", { readingPages: 4, readingMinutes: 14 }, settings, date)).toBe(false);
    expect(completionForDay(log, settings, date)).toBe(100);
    expect(completionForDay({ ...log, mindful: false, customHabits: {} }, settings, date)).toBe(60);
    expect(completionForDay(log, settings, "2026-12-27")).toBe(40);
  });

  it("counts completed holidays, but rest days take priority and future days do not count", () => {
    const state = challenge();
    const log = { exerciseMinutes: 15, readingMinutes: 15, water: 2.5, mindful: true };
    state.logs = { "2026-12-23": log, "2026-12-24": log, "2026-12-25": { ...log, restDay: true }, "2026-12-31": log };
    const today = "2026-12-28";
    expect(statusForDay("2026-12-24", state.settings, state.logs, today)).toBe("complete");
    expect(statusForDay("2026-12-25", state.settings, state.logs, today)).toBe("rest");
    expect(statusForDay("2026-12-31", state.settings, state.logs, today)).toBe("future");
    expect(holidayForDate(state.settings, "2026-12-31")).toBe(singleDay);
    expect(restDayInWeek("2026-12-24", state.logs)).toBe("2026-12-25");
    expect(challengeProgress(state, today)).toMatchObject({ complete: 1, partial: 1, rest: 1, waterDays: 1 });
  });

  it("validates range boundaries, overlaps and adjusted goals", () => {
    const { settings } = challenge();
    expect(validateHolidayPeriod(settings, singleDay)).toBeNull();
    expect(validateHolidayPeriod(settings, { ...singleDay, startDate: "2026-12-26" })).toBe("overlap");
    expect(validateHolidayPeriod(settings, { ...singleDay, startDate: "2026-11-30" })).toBe("dates");
    expect(validateHolidayPeriod(settings, { ...singleDay, endDate: "2027-02-14" })).toBe("dates");
    expect(validateHolidayPeriod(settings, { ...singleDay, targets: { waterLiters: 3.1 } })).toBe("targets");
    expect(validateHolidayPeriod(settings, { ...singleDay, targets: { readingPages: 0 } })).toBe("targets");
  });

  it("round-trips JSON and cloud records while accepting older settings", () => {
    const state = challenge();
    expect(parseSoftState(serializeSoftState(state))?.settings).toEqual(state.settings);
    expect(recordsToState(createCloudRecords(state, "test-user", "test-client"))?.settings).toEqual(state.settings);
    const older = createInitialState();
    expect(parseSoftState(serializeSoftState(older))?.settings.holidayPeriods).toBeUndefined();
    expect(recordsToState(createCloudRecords(older, "test-user", "test-client"))?.settings.holidayPeriods).toBeUndefined();
    state.settings.waterTarget = 2;
    expect(parseSoftState(serializeSoftState(state))?.settings.holidayPeriods).toEqual([holiday, singleDay]);
    expect(getEffectiveDailyTargets(state.settings, holiday.startDate).waterLiters).toBe(2);
    state.settings.holidayPeriods = [holiday, { ...singleDay, startDate: holiday.endDate }];
    expect(parseSoftState(serializeSoftState(state))).toBeNull();
  });

  it("localizes the holiday indicator", () => {
    expect(translate("Ünnepi mód aktív", "hu")).toBe("Ünnepi mód aktív");
    expect(translate("Ünnepi mód aktív", "en")).toBe("Holiday mode active");
  });
});
