import { useEffect, useRef, useState } from "react";
import ProbabilityChart from "../components/ProbabilityChart";
import type { Week } from "../functions/probabilities";
import {
  asPercent,
  availableWeight,
  DEFAULT_RARITY,
  formatRarities,
  isSavedWeeks,
  newWeeks,
  setProbability,
  UNITS_PER_PERCENT,
  WEEK_COUNT,
} from "../functions/probabilities";

// Keep the original keys so existing probabilities, locks, and selection load.
const WEEKS_STORAGE_KEY = "probability-tool-levels-v1";
const ACTIVE_WEEK_KEY = "probability-tool-active-level";

function readWeeks() {
  try {
    const saved: unknown = JSON.parse(
      localStorage.getItem(WEEKS_STORAGE_KEY) ?? "null",
    );
    if (isSavedWeeks(saved)) return saved;
  } catch {
    // The editor still works if browser storage is unavailable.
  }
  return newWeeks();
}

function readActiveWeek() {
  try {
    const week = Number(localStorage.getItem(ACTIVE_WEEK_KEY));
    if (Number.isInteger(week) && week >= 0 && week < WEEK_COUNT) {
      return week;
    }
  } catch {
    // Keep the first week selected when storage is unavailable.
  }
  return 0;
}

function ProbabilityField({
  index,
  value,
  max,
  locked,
  canEdit,
  onChange,
  onToggle,
}: {
  index: number;
  value: number;
  max: number;
  locked: boolean;
  canEdit: boolean;
  onChange: (units: number) => void;
  onToggle: () => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const name = `Bar ${index + 1}`;
  return (
    <div className="rounded-box border border-base-300 p-3">
      <label
        className="block text-sm font-medium"
        htmlFor={`probability-${index}`}
      >
        {name}
      </label>
      <div className="relative mt-2">
        <input
          id={`probability-${index}`}
          className="input input-sm input-bordered w-full pr-7 tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          aria-label={`${name} probability (%)`}
          type="number"
          inputMode="decimal"
          min={0}
          max={asPercent(max)}
          step={0.000001}
          disabled={locked || !canEdit}
          value={draft ?? asPercent(value)}
          onChange={(event) => setDraft(event.currentTarget.value)}
          onBlur={(event) => {
            const percent = event.currentTarget.valueAsNumber;
            if (draft !== null && Number.isFinite(percent)) {
              const bounded = Math.min(asPercent(max), Math.max(0, percent));
              onChange(Math.round(bounded * UNITS_PER_PERCENT));
            }
            setDraft(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
            if (event.key === "Escape") setDraft(null);
          }}
        />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs opacity-70">
          %
        </span>
      </div>
      <label className="mt-3 flex w-fit cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="checkbox-primary checkbox checkbox-sm"
          aria-label={`Lock ${name}`}
          checked={locked}
          onChange={onToggle}
        />
        Lock
      </label>
    </div>
  );
}

export default function ProbabilityTool() {
  const [weeks, setWeeks] = useState(readWeeks);
  const [active, setActive] = useState(readActiveWeek);
  const [clipboard, setClipboard] = useState<{
    source: number;
    values: number[];
  } | null>(null);
  const [message, setMessage] = useState("");
  const resetDialog = useRef<HTMLDialogElement>(null);
  const week = weeks[active];
  const available = availableWeight(week);
  const allLocked = week.locked.every(Boolean);
  const canEdit =
    week.locked.filter((locked) => !locked).length > 1 && available > 0;

  useEffect(() => {
    try {
      localStorage.setItem(WEEKS_STORAGE_KEY, JSON.stringify(weeks));
    } catch {
      // Storage is optional; the current session can still be edited.
    }
  }, [weeks]);

  useEffect(() => {
    try {
      localStorage.setItem(ACTIVE_WEEK_KEY, String(active));
    } catch {
      // The week selector still works for the current session.
    }
  }, [active]);

  function updateWeek(update: (week: Week) => Week) {
    setWeeks((previous) =>
      previous.map((entry, index) =>
        index === active ? update(entry) : entry,
      ),
    );
  }

  function changeValue(index: number, units: number) {
    updateWeek((entry) => ({
      ...entry,
      values: setProbability(entry, index, units),
    }));
  }

  function resetRarities() {
    setWeeks((previous) =>
      previous.map((entry) => ({
        ...entry,
        values: entry.values.map(() => DEFAULT_RARITY),
      })),
    );
    resetDialog.current?.close();
    setMessage(`Reset rarities for all ${weeks.length} weeks.`);
  }

  async function copyAllRarities() {
    try {
      await navigator.clipboard.writeText(formatRarities(weeks));
      setMessage(`Copied rarities for all ${weeks.length} weeks.`);
    } catch {
      setMessage(
        "Couldn't copy rarities. Check your browser's clipboard access.",
      );
    }
  }

  return (
    <section className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-8 sm:py-12">
      <header className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight">
          Groom My Room Probability Tool
        </h1>
        <p className="mt-2 text-base-content/75">
          Tune five probabilities for each week. The total is always 100%.
        </p>
      </header>

      <div className="card border border-base-300 bg-base-100 shadow-sm">
        <div className="card-body gap-4 p-4 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <label className="form-control">
              <span className="label-text mb-1 font-medium">Game week</span>
              <select
                className="select select-bordered select-sm min-w-32"
                value={active}
                onChange={(event) => {
                  setActive(Number(event.currentTarget.value));
                  setMessage("");
                }}
              >
                {weeks.map((_, index) => (
                  <option value={index} key={index}>
                    Week {index + 1}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setClipboard({ source: active, values: week.values });
                  setMessage(`Copied probabilities from Week ${active + 1}.`);
                }}
              >
                Copy
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={!clipboard}
                title="Paste replaces all values but keeps this week's lock settings."
                onClick={() => {
                  if (!clipboard) return;
                  updateWeek((entry) => ({
                    ...entry,
                    values: clipboard.values,
                  }));
                  setMessage(
                    `Pasted Week ${
                      clipboard.source + 1
                    } probabilities into Week ${active + 1}.`,
                  );
                }}
              >
                Paste{clipboard && ` Week ${clipboard.source + 1}`}
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={copyAllRarities}
              >
                Copy all rarities
              </button>
              <button
                type="button"
                className="btn btn-outline btn-error btn-sm"
                onClick={() => resetDialog.current?.showModal()}
              >
                Reset all rarities
              </button>
            </div>
          </div>
          <p role="status" className="min-h-5 text-sm text-base-content/75">
            {message}
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">
              Week {active + 1} distribution
            </h2>
            <div className="flex items-center gap-2">
              <span className="badge badge-success badge-outline">
                Total 100%
              </span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() =>
                  updateWeek((entry) => ({
                    ...entry,
                    locked: entry.locked.map(() => !allLocked),
                  }))
                }
              >
                {allLocked ? "Unlock all" : "Lock all"}
              </button>
            </div>
          </div>
          <p className="text-sm text-base-content/75">
            Drag a bar to adjust it. Dotted outlines show where the other bars
            will land when you release. The change is shared equally by the
            other unlocked bars, without taking any bar below zero.
          </p>
          {!canEdit && (
            <p className="text-sm font-medium">
              Unlock at least two bars with some available weight to edit this
              distribution.
            </p>
          )}

          <ProbabilityChart
            key={`chart-${active}`}
            week={week}
            canEdit={canEdit}
            onChange={changeValue}
          />

          <div
            key={active}
            className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5"
          >
            {week.values.map((value, index) => (
              <ProbabilityField
                key={index}
                index={index}
                value={value}
                max={available}
                locked={week.locked[index]}
                canEdit={canEdit}
                onChange={(units) => changeValue(index, units)}
                onToggle={() =>
                  updateWeek((entry) => ({
                    ...entry,
                    locked: entry.locked.map((locked, column) =>
                      column === index ? !locked : locked,
                    ),
                  }))
                }
              />
            ))}
          </div>
        </div>
      </div>
      <dialog
        ref={resetDialog}
        className="modal"
        aria-labelledby="reset-rarities-title"
        aria-describedby="reset-rarities-description"
      >
        <div className="modal-box">
          <h2 id="reset-rarities-title" className="text-lg font-bold">
            Reset all rarities?
          </h2>
          <p id="reset-rarities-description" className="mt-2">
            This sets every rarity to {asPercent(DEFAULT_RARITY)}% across all{" "}
            {weeks.length} weeks, including locked bars. Lock settings stay as
            they are.
          </p>
          <div className="modal-action">
            <form method="dialog">
              <button className="btn">Cancel</button>
            </form>
            <button
              type="button"
              className="btn btn-error"
              onClick={resetRarities}
            >
              Reset all rarities
            </button>
          </div>
        </div>
        <form method="dialog" className="modal-backdrop">
          <button aria-label="Cancel reset">Close</button>
        </form>
      </dialog>
    </section>
  );
}
