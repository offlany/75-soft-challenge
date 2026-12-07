"use client";

import { CalendarDays, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { challengeEndDate, formatDate, formatNumber, getNormalDailyTargets, localDateString, makeId, validateHolidayPeriod, type ChallengeSettings, type DailyTargets, type HolidayPeriod } from "@/lib/soft-challenge";
import { useLanguage } from "./language-provider";

const fields = [
  ["movementMinutes", "Mozgás (perc)"],
  ["readingPages", "Olvasás (oldal)"],
  ["readingMinutes", "Olvasás (perc)"],
  ["waterLiters", "Víz (liter)"]
] as const;

const errors = {
  dates: "Válassz érvényes időszakot a kihívás 75 napján belül.",
  overlap: "Az ünnepi időszakok nem fedhetik egymást.",
  targets: "A cél legyen pozitív, és ne legyen magasabb a szokásos célnál."
} as const;

type HolidayDraft = Omit<HolidayPeriod, "targets"> & { targets: Partial<Record<keyof DailyTargets, string>> };

export default function HolidayModeSettings({ settings, onChange }: { settings: ChallengeSettings; onChange: (periods: HolidayPeriod[]) => void }) {
  const { t } = useLanguage();
  const [draft, setDraft] = useState<HolidayDraft | null>(null);
  const [error, setError] = useState("");
  const periods = settings.holidayPeriods ?? [];
  const lastDate = challengeEndDate(settings.startDate);
  const normal = getNormalDailyTargets(settings);

  const edit = (period?: HolidayPeriod) => {
    const date = [settings.startDate, localDateString(), lastDate].sort()[1];
    setError("");
    setDraft(period ? {
      ...period,
      targets: Object.fromEntries(fields.flatMap(([key]) => period.targets[key] === undefined ? [] : [[key, String(Math.min(normal[key], period.targets[key]))]]))
    } : { id: makeId("holiday"), startDate: date, endDate: date, targets: {} });
  };

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft) return;
    const targets: Partial<DailyTargets> = {};
    for (const [key] of fields) {
      const value = draft.targets[key];
      if (value) targets[key] = Number(value);
    }
    const period = { ...draft, targets };
    const issue = validateHolidayPeriod(settings, period);
    if (issue) {
      setError(t(errors[issue]));
      return;
    }
    onChange([...periods.filter((item) => item.id !== period.id), period].sort((first, second) => first.startDate.localeCompare(second.startDate)));
    setDraft(null);
    setError("");
  };

  return <section className="card settings-card holiday-settings">
    <div className="card-heading"><h3>{t("Ünnepi mód")}</h3><span className="round-icon"><CalendarDays size={19} /></span></div>
    {!periods.length && !draft ? <p className="muted">{t("Nincs ütemezett ünnepi időszak.")}</p> : null}
    {periods.length ? <ul className="holiday-periods">{periods.map((period) => <li key={period.id}>
      <strong>{formatDate(period.startDate)}{period.startDate !== period.endDate ? ` – ${formatDate(period.endDate)}` : ""}</strong>
      <small>{fields.flatMap(([key, label]) => period.targets[key] === undefined ? [] : [`${t(label)}: ${formatNumber(Math.min(normal[key], period.targets[key]))}`]).join(" · ") || t("Szokásos célok")}</small>
      <div className="holiday-actions"><button type="button" className="secondary-button" onClick={() => edit(period)}>{t("Szerkesztés")}</button><button type="button" className="secondary-button" onClick={() => {
        if (!window.confirm(t("Törlöd ezt az ünnepi időszakot?"))) return;
        onChange(periods.filter((item) => item.id !== period.id));
        if (draft?.id === period.id) { setDraft(null); setError(""); }
      }}>{t("Törlés")}</button></div>
    </li>)}</ul> : null}
    {draft ? <form className="holiday-form" onSubmit={save}>
      <div className="holiday-fields">
        <label className="field"><span>{t("Kezdő dátum")}</span><input type="date" required min={settings.startDate} max={lastDate} value={draft.startDate} onChange={(event) => {
          const startDate = event.target.value;
          setDraft({ ...draft, startDate, endDate: draft.endDate < startDate || draft.endDate === draft.startDate ? startDate : draft.endDate });
        }} /></label>
        <label className="field"><span>{t("Utolsó nap")}</span><input type="date" required min={draft.startDate || settings.startDate} max={lastDate} value={draft.endDate} onChange={(event) => setDraft({ ...draft, endDate: event.target.value })} /></label>
      </div>
      <p className="muted small">{t("Az üres mezők a szokásos célt használják.")}</p>
      <div className="holiday-fields">{fields.map(([key, label]) => <label className="field" key={key}><span>{t(label)}</span><input type="number" step={key === "waterLiters" ? "any" : 1} min={key === "waterLiters" ? 0.01 : 1} max={normal[key]} placeholder={formatNumber(normal[key])} value={draft.targets[key] ?? ""} onChange={(event) => setDraft({ ...draft, targets: { ...draft.targets, [key]: event.target.value } })} /></label>)}</div>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <div className="holiday-actions"><button type="submit" className="primary-button">{t("Mentés")}</button><button type="button" className="secondary-button" onClick={() => { setDraft(null); setError(""); }}>{t("Mégsem")}</button></div>
    </form> : <button type="button" className="secondary-button" onClick={() => edit()}><Plus size={17} /> {t("Ünnepi időszak hozzáadása")}</button>}
  </section>;
}
