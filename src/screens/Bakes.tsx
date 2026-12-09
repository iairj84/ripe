import { useEffect, useState } from 'react';
import type { AppData, Bake, Recipe } from '../types';
import { Empty, Icon, NumField, Sheet, Stars, TextField, Toggle, type IconName } from '../components/ui';
import { bakeProgress, bakeStepCount, lastFedFlour } from '../lib/derive';
import { authoredBulkHours, authoredRetardHours, buildBakePlan, hasRetardStep, type PlanRowKind } from '../lib/plan';
import { doughAtOne, pieceScale, recipePieces } from '../lib/batch';
import { bulkEstimate, grams } from '../lib/calc';
import { cFromF, fFromC, formatTemp, localizeTemps, tempFromF, tempSuffix, tempToF } from '../lib/temp';
import { makeBake } from '../lib/store';
import {
  HOUR,
  countdownLabel,
  dayLabel,
  duration,
  fromLocalInput,
  relative,
  timeOfDay,
  toLocalInput,
} from '../lib/time';

const PLAN_ICON: Record<PlanRowKind, IconName> = {
  feed: 'wheat',
  mix: 'jar',
  step: 'clock',
  retard: 'clock',
  oven: 'flame',
  out: 'bread',
};

const PLAN_ICON_TONE: Record<PlanRowKind, string> = {
  feed: 'is-wheat',
  mix: 'is-sage',
  step: 'is-sage',
  retard: 'is-sage',
  oven: 'is-crust',
  out: 'is-crust',
};

/** What the plan makes, for the bake's name: "Four 220 g balls" and the like. */
function pieceName(count: number): string {
  if (count === 1) return 'One piece';
  if (count === 2) return 'Two pieces';
  if (count === 3) return 'Three pieces';
  if (count === 4) return 'Four pieces';
  return `${count} pieces`;
}

function piecesTitle(plan: { recipe: Recipe; pieces?: { count: number; grams: number } }): string {
  const pieces = plan.pieces;
  if (!pieces || pieces.count < 1) return plan.recipe.name;
  if (pieces.count === 1) return pieces.grams > 0 ? `${plan.recipe.name} · ${Math.round(pieces.grams)} g` : plan.recipe.name;
  return `${plan.recipe.name} · ${Math.round(pieces.grams)} g × ${pieces.count}`;
}

function pieceLabel(count: number): string {
  if (count === 1) return 'One piece';
  if (count === 2) return 'Two pieces';
  if (count === 3) return 'Three pieces';
  if (count === 4) return 'Four pieces';
  return `${count} pieces`;
}

/** The recipe's own retard length, rounded down to whole hours as a starting point. */
function retardDefault(recipe: Recipe): number {
  return Math.max(0, Math.floor(authoredRetardHours(recipe)));
}

/** Planned times land on tidy five-minute marks. */
const PLAN_STEP_MS = 5 * 60_000;

/** A clock that ticks every second, but only while `active` (a bake sheet is open). */
function useTicker(active: boolean): number {
  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setTick(Date.now());
    const timer = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active]);
  return tick;
}

export function Bakes({
  data,
  now,
  notificationsOn,
  onAdd,
  onUpdate,
  onDelete,
  onSaveRecipe,
}: {
  data: AppData;
  now: number;
  notificationsOn: boolean;
  onAdd: (bake: Bake) => void;
  onUpdate: (bake: Bake) => void;
  onDelete: (id: string) => void;
  onSaveRecipe: (recipe: Recipe) => void;
}) {
  const [newOpen, setNewOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [recipeId, setRecipeId] = useState('');
  const [startedAt, setStartedAt] = useState(toLocalInput(new Date()));
  const [notes, setNotes] = useState('');
  const [remind, setRemind] = useState(notificationsOn);

  const [planOpen, setPlanOpen] = useState(false);
  const [planRecipeId, setPlanRecipeId] = useState('');
  const [planStart, setPlanStart] = useState('');
  const [planStartTouched, setPlanStartTouched] = useState(false);
  const [planRetard, setPlanRetard] = useState(12);
  const [planOvenMinutes, setPlanOvenMinutes] = useState(45);
  const [planOvenTempF, setPlanOvenTempF] = useState(0);
  const [planLead, setPlanLead] = useState(5);
  const [planDoughF, setPlanDoughF] = useState(75);
  const [planKitchenF, setPlanKitchenF] = useState(70);
  const [planBulkScale, setPlanBulkScale] = useState(1);
  const [planStarter, setPlanStarter] = useState<number | null>(null);
  const [planPieces, setPlanPieces] = useState<{ count: number; grams: number } | null>(null);
  const unit = data.tempUnit ?? 'f';
  const [planRemind, setPlanRemind] = useState(notificationsOn);

  useEffect(() => {
    if (!newOpen) return;
    setTitle('');
    setRecipeId('');
    setStartedAt(toLocalInput(new Date()));
    setNotes('');
    setRemind(notificationsOn);
  }, [newOpen, notificationsOn]);

  // A feed now with a ripe levain at mix is the default: the start sits one feed lead out.
  const planStartForLead = (leadHours: number) => {
    const base = Date.now() + leadHours * HOUR + PLAN_STEP_MS;
    return toLocalInput(new Date(Math.ceil(base / PLAN_STEP_MS) * PLAN_STEP_MS));
  };

  const openPlan = () => {
    const first = data.recipes[0] ?? null;
    setPlanRecipeId(first?.id ?? '');
    setPlanRetard(first ? retardDefault(first) : 0);
    setPlanStart(planStartForLead(5));
    setPlanStartTouched(false);
    setPlanOvenMinutes(first?.bakeMinutes ?? 45);
    setPlanOvenTempF(first?.bakeTempF ?? 0);
    setPlanLead(5);
    setPlanDoughF(75);
    setPlanKitchenF(70);
    setPlanBulkScale(1);
    setPlanStarter(null);
    setPlanPieces(null);
    setPlanRemind(notificationsOn);
    setPlanOpen(true);
  };

  const pickPlanRecipe = (next: Recipe) => {
    setPlanRecipeId(next.id);
    setPlanRetard(retardDefault(next));
    setPlanOvenMinutes(next.bakeMinutes ?? 45);
    setPlanOvenTempF(next.bakeTempF ?? 0);
    setPlanBulkScale(1);
    setPlanStarter(null);
    setPlanPieces(null);
  };

  const bakes = [...data.bakes].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const bake = data.bakes.find((entry) => entry.id === detailId) ?? null;
  const tick = useTicker(bake !== null);
  const nextIndex = bake ? bake.steps.findIndex((step) => !step.done) : -1;
  const nextStep = bake && nextIndex >= 0 ? bake.steps[nextIndex] : null;
  const nextAt = nextStep ? new Date(nextStep.at).getTime() : null;
  const followingStep = bake && nextIndex >= 0 ? (bake.steps[nextIndex + 1] ?? null) : null;
  const selectedRecipe = data.recipes.find((recipe) => recipe.id === recipeId) ?? null;

  const create = () => {
    const next = makeBake({
      title: title.trim() || selectedRecipe?.name || 'Sourdough bake',
      startedAt: fromLocalInput(startedAt),
      recipe: selectedRecipe,
      hydration: selectedRecipe?.hydration ?? 75,
      notes: notes.trim(),
      remind,
    });
    onAdd(next);
    setNewOpen(false);
    setDetailId(next.id);
  };

  const toggleStep = (target: Bake, stepId: string) => {
    onUpdate({
      ...target,
      steps: target.steps.map((step) => (step.id === stepId ? { ...step, done: !step.done } : step)),
    });
  };

  const planRecipe = data.recipes.find((entry) => entry.id === planRecipeId) ?? null;
  const authoredBulk = planRecipe ? authoredBulkHours(planRecipe) : 0;
  const planStarterPct = planStarter ?? planRecipe?.starterPercent ?? 20;
  const planStarterChanged = planRecipe !== null && Math.abs(planStarterPct - planRecipe.starterPercent) > 0.05;
  const savedPieces = planRecipe ? recipePieces(planRecipe) : null;
  const activePieces = planPieces ?? savedPieces;
  const planFlour = planRecipe
    ? planRecipe.flourTotal * pieceScale(planRecipe, activePieces ?? { count: 1, grams: doughAtOne(planRecipe, planStarterPct) }, planStarterPct)
    : 0;
  const bulk =
    authoredBulk > 0
      ? bulkEstimate({ doughC: cFromF(planDoughF), kitchenC: cFromF(planKitchenF), authoredHours: authoredBulk })
      : null;
  const plan = planRecipe
    ? buildBakePlan({
        recipe: planRecipe,
        startAt: new Date(planStart).getTime(),
        retardHours: planRetard,
        bakeMinutes: planOvenMinutes,
        feedLeadHours: planLead,
        starter: { name: data.starter.name, flour: lastFedFlour(data) },
        now,
        bulkScale: planBulkScale,
        starterPercent: planStarterPct,
        pieces: planPieces ?? savedPieces ?? undefined,
      })
    : null;

  const starterNow = plan?.starterPercent ?? planStarterPct;

  const savePlanStarter = () => {
    if (!planRecipe) return;
    // Only the starter percentage changes here, and only when you press the button.
    onSaveRecipe({ ...planRecipe, starterPercent: starterNow });
    setPlanStarter(null);
  };

  const createPlannedBake = () => {
    if (!plan) return;
    const next = makeBake({
      title: piecesTitle(plan),
      startedAt: new Date(plan.startAt).toISOString(),
      recipe: plan.recipe,
      hydration: plan.recipe.hydration,
      notes: `Planned from a ${timeOfDay(new Date(plan.startAt))} mix${
        plan.pieces.count > 1
          ? ` — ${plan.pieces.count} × ${Math.round(plan.pieces.grams)} g (${Math.round(plan.flour)} g flour)`
          : ''
      }${plan.retardHours > 0 ? ` with a ${plan.retardHours} h cold retard` : ''} — out of the oven at ${timeOfDay(
        new Date(plan.ovenOutAt),
      )}.`,
      remind: planRemind,
    });
    onAdd(next);
    setPlanOpen(false);
    setDetailId(next.id);
  };

  return (
    <div className="screen">
      <div className="btn-row">
        <button type="button" className="btn btn-primary" onClick={() => setNewOpen(true)}>
          <Icon name="plus" size={18} /> Start a bake
        </button>
        <button type="button" className="btn btn-ghost" onClick={openPlan}>
          <Icon name="clock" size={18} /> Plan a bake
        </button>
      </div>

      {bakes.length === 0 ? (
        <Empty
          icon="bread"
          title="No bakes yet"
          text="Pick a recipe, start a bake and every step lands on a reminder."
        />
      ) : (
        <div className="stack-tight">
          {bakes.map((entry) => {
            const progress = bakeProgress(entry.steps);
            return (
              <button type="button" className="bake-card" key={entry.id} onClick={() => setDetailId(entry.id)}>
                <div className="bake-top">
                  <span className="bake-title">{entry.title}</span>
                  <span className="bake-date">
                    {dayLabel(entry.startedAt)} · {timeOfDay(new Date(entry.startedAt))}
                  </span>
                </div>
                <div className="bake-meta">
                  <span>{entry.hydration}% hydration</span>
                  {progress.total > 0 && (
                    <span>
                      {progress.done}/{progress.total} steps
                    </span>
                  )}
                  {entry.remind && (
                    <span className="bake-remind">
                      <Icon name="clock" size={13} /> reminders
                    </span>
                  )}
                  {entry.rating > 0 && <span className="stars-inline">{'★'.repeat(entry.rating)}</span>}
                </div>
                {progress.total > 0 && (
                  <div className="progress">
                    <div className="progress-bar" style={{ width: `${progress.percent}%` }} />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      <Sheet
        open={newOpen}
        onClose={() => setNewOpen(false)}
        title="Start a bake"
        subtitle="Steps and reminders come from the recipe"
        footer={
          <div className="sheet-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setNewOpen(false)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={create}>
              <Icon name="bread" size={18} /> Start
            </button>
          </div>
        }
      >
        <div className="field">
          <span className="field-label">Recipe</span>
          <div className="chips">
            <button
              type="button"
              className={`chip${recipeId === '' ? ' active' : ''}`}
              onClick={() => {
                setRecipeId('');
                setTitle('');
              }}
            >
              Freestyle
            </button>
            {data.recipes.map((recipe) => (
              <button
                key={recipe.id}
                type="button"
                className={`chip${recipeId === recipe.id ? ' active' : ''}`}
                onClick={() => {
                  setRecipeId(recipe.id);
                  setTitle(recipe.name);
                }}
              >
                {recipe.name}
              </button>
            ))}
          </div>
        </div>

        <TextField label="Name" value={title} onChange={setTitle} placeholder="Sunday country loaf" />

        <div className="grid-2">
          <label className="field">
            <span className="field-label">Started</span>
            <input
              className="field-input"
              type="datetime-local"
              value={startedAt}
              onChange={(event) => setStartedAt(event.target.value)}
            />
          </label>
          <label className="field">
            <span className="field-label">Hydration</span>
            <span className="field-control">
              <input className="field-input" type="number" value={selectedRecipe?.hydration ?? 75} readOnly />
              <span className="input-suffix">%</span>
            </span>
          </label>
        </div>

        <p className="hint-line">
          {selectedRecipe
            ? `${bakeStepCount(selectedRecipe.steps)} steps will be scheduled from the start time.`
            : 'Freestyle bakes have no steps — add a recipe to get a timeline and reminders.'}
        </p>

        <TextField label="Notes" value={notes} onChange={setNotes} placeholder="Flour, kitchen temperature, anything to remember" multiline rows={2} />

        <Toggle
          label="Remind me at each step"
          hint="Native notifications on Android, browser notifications otherwise"
          checked={remind}
          onChange={setRemind}
        />
      </Sheet>

      <Sheet
        open={planOpen}
        onClose={() => setPlanOpen(false)}
        title="Plan a bake"
        subtitle="Every step forward from the mix"
        footer={
          <div className="sheet-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setPlanOpen(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!plan || plan.startInPast}
              onClick={createPlannedBake}
            >
              <Icon name="bread" size={18} /> Start this bake
            </button>
          </div>
        }
      >
        <div className="field">
          <span className="field-label">Recipe</span>
          <div className="chips">
            {data.recipes.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={`chip${planRecipeId === entry.id ? ' active' : ''}`}
                onClick={() => pickPlanRecipe(entry)}
              >
                {entry.name}
              </button>
            ))}
          </div>
        </div>

        <div className="grid-2">
          <label className="field">
            <span className="field-label">Start (mix)</span>
            <input
              className="field-input"
              type="datetime-local"
              value={planStart}
              onChange={(event) => {
                setPlanStart(event.target.value);
                setPlanStartTouched(true);
              }}
            />
          </label>
          <NumField
            label="In the oven"
            value={planOvenMinutes}
            suffix="min"
            onChange={(value) => setPlanOvenMinutes(Math.max(0, value))}
            hint="From the recipe; adjust for your oven."
          />
        </div>

        <NumField
          label="Oven temperature"
          value={planOvenTempF ? tempFromF(planOvenTempF, unit) : 0}
          suffix={tempSuffix(unit)}
          onChange={(value) => setPlanOvenTempF(tempToF(Math.max(0, value), unit))}
          hint="From the recipe. Change it here and the plan shows your unit."
        />

        {planRecipe && hasRetardStep(planRecipe) ? (
          <NumField
            label="Cold retard"
            value={planRetard}
            suffix="h"
            onChange={(value) => setPlanRetard(Math.max(0, value))}
            hint="Hours in the fridge. Set it to 0 to skip the retard and let the bake slide forward."
          />
        ) : (
          <p className="hint-line">
            This recipe has no cold-retard step, so the plan runs from shaping straight into the bake.
          </p>
        )}

        <div className="grid-2">
          <NumField
            label="Pieces"
            value={(planPieces ?? savedPieces)?.count ?? 1}
            min={1}
            onChange={(value) =>
              setPlanPieces({
                count: Math.max(1, Math.round(value)),
                grams: (planPieces ?? savedPieces)?.grams ?? planFlour,
              })
            }
            hint={
              ((planPieces ?? savedPieces)?.count ?? 1) === 1
                ? 'One piece. Set more for balls, rolls or baguettes.'
                : `${pieceLabel((planPieces ?? savedPieces)?.count ?? 1)} of dough.`
            }
          />
          <NumField
            label="Grams each"
            value={(planPieces ?? savedPieces)?.grams ?? planFlour}
            suffix="g"
            onChange={(value) =>
              setPlanPieces({
                count: (planPieces ?? savedPieces)?.count ?? 1,
                grams: Math.max(0, value),
              })
            }
            hint="Weight of one piece. Flour, starter and water scale to this total."
          />
        </div>

        <NumField
          label="Feed the starter before"
          value={planLead}
          suffix="h"
          onChange={(value) => {
            const lead = Math.max(0, value);
            setPlanLead(lead);
            if (!planStartTouched) setPlanStart(planStartForLead(lead));
          }}
          hint="How long it needs after a feed to be ripe — about 5 h in a warm kitchen. Cold starter can be taken out and fed straight away; set 0 if it is already ripe."
        />

        <div className="grid-2">
          <NumField
            label="Dough temp"
            value={tempFromF(planDoughF, unit)}
            suffix={tempSuffix(unit)}
            onChange={(value) => setPlanDoughF(tempToF(Math.max(0, value), unit))}
            hint="Taken after mixing."
          />
          <NumField
            label="Kitchen temp"
            value={tempFromF(planKitchenF, unit)}
            suffix={tempSuffix(unit)}
            onChange={(value) => setPlanKitchenF(tempToF(Math.max(0, value), unit))}
            hint="Where the dough sits."
          />
        </div>

        {bulk && (
          <div className="result-card">
            <h3>Bulk ferment</h3>
            <div className="summary-box">
              <div className="result-row">
                <span className="result-key">Recipe gives</span>
                <span className="result-val">{duration(authoredBulk * HOUR)}</span>
              </div>
              <div className="result-row is-strong">
                <span className="result-key">At {formatTemp(fFromC(bulk.tempC), unit)}</span>
                <span className="result-val">{duration(bulk.hours * HOUR)}</span>
              </div>
            </div>
            <div className="chips">
              <button
                type="button"
                className={`chip${planBulkScale === 1 ? ' active' : ''}`}
                onClick={() => setPlanBulkScale(1)}
              >
                Recipe times
              </button>
              <button
                type="button"
                className={`chip${planBulkScale !== 1 ? ' active' : ''}`}
                onClick={() => setPlanBulkScale(bulk.hours / authoredBulk)}
              >
                Use {duration(bulk.hours * HOUR)}
              </button>
            </div>
            <p className="hint-line">
              The dough leads, the room pulls it — only the steps up to the fridge move; the retard and the bake keep
              their lengths.
            </p>
          </div>
        )}

        {planRecipe && (
          <div className="stack">
            <NumField
              label="Starter"
              value={planStarterPct}
              suffix="%"
              onChange={(value) => setPlanStarter(Math.max(1, value))}
              hint={`${grams((planFlour * starterNow) / 100)} of ${grams(planFlour)} flour. The water drops to match, so the dough keeps its hydration. More starter speeds the dough up and less slows it down, so every step before the fridge moves.`}
            />
            {planStarterChanged && (
              <button type="button" className="btn btn-ghost" onClick={savePlanStarter}>
                <Icon name="check" size={18} /> Keep {Math.round(starterNow)}% starter on {planRecipe.name}
              </button>
            )}
          </div>
        )}

        <div className="divider" />

        {plan ? (
          <div className="stack">
            <div className="summary-box">
              <div className="result-row is-strong">
                <span className="result-key">Out of the oven</span>
                <span className="result-val">
                  {dayLabel(new Date(plan.ovenOutAt).toISOString())} · {timeOfDay(new Date(plan.ovenOutAt))}
                </span>
              </div>
              <div className="result-row">
                <span className="result-key">Start (mix)</span>
                <span className="result-val">
                  {dayLabel(new Date(plan.startAt).toISOString())} · {timeOfDay(new Date(plan.startAt))}
                </span>
              </div>
              {plan.feedLeadHours > 0 && (
                <div className="result-row">
                  <span className="result-key">Feed the starter</span>
                  <span className="result-val">
                    {dayLabel(new Date(plan.feedAt).toISOString())} · {timeOfDay(new Date(plan.feedAt))}
                  </span>
                </div>
              )}
              {plan.pieces && plan.pieces.count > 0 && (
                <div className="result-row">
                  <span className="result-key">Pieces</span>
                  <span className="result-val">
                    {plan.pieces.count === 1
                      ? `${Math.round(plan.pieces.grams)} g`
                      : `${plan.pieces.count} × ${Math.round(plan.pieces.grams)} g · ${Math.round(plan.pieces.count * plan.pieces.grams)} g dough`}
                  </span>
                </div>
              )}
              <div className="result-row">
                <span className="result-key">Levain by mix</span>
                <span className="result-val">{grams(plan.levain.total)}</span>
              </div>
            </div>

            <div className="list card">
              {plan.rows.map((row) => {
                const detail =
                  row.kind === 'oven' && planOvenTempF > 0
                    ? `${row.detail} at ${formatTemp(planOvenTempF, unit)}`
                    : row.detail;
                return (
                <div className="row" key={row.id}>
                  <span className={`row-icon ${PLAN_ICON_TONE[row.kind]}`}>
                    <Icon name={PLAN_ICON[row.kind]} size={17} />
                  </span>
                  <div className="row-main">
                    <span className="row-title">{row.label}</span>
                    {detail && <span className="row-sub">{detail}</span>}
                  </div>
                  <div className="row-right">
                    <span className="row-time">{timeOfDay(new Date(row.at))}</span>
                    <span className="row-when">{dayLabel(new Date(row.at).toISOString())}</span>
                  </div>
                </div>
                );
              })}
            </div>

            {plan.startInPast && (
              <p className="error-line">
                That mix time was {duration(now - plan.startAt)} ago. Pick a later start to plan this bake.
              </p>
            )}
            {!plan.startInPast && plan.feedInPast && (
              <p className="hint-line">
                The feed time has already passed — move the start later, or feed now if your starter is already ripe.
              </p>
            )}

            <Toggle
              label="Remind me at each step"
              hint="The starter feed is scheduled as the first step of the bake."
              checked={planRemind}
              onChange={setPlanRemind}
            />
          </div>
        ) : (
          <p className="error-line">Pick a recipe and a start time to see the plan.</p>
        )}
      </Sheet>

      <Sheet
        open={bake !== null}
        onClose={() => setDetailId(null)}
        title={bake?.title ?? 'Bake'}
        subtitle={
          bake
            ? `${dayLabel(bake.startedAt)} · ${timeOfDay(new Date(bake.startedAt))} · ${bake.hydration}% hydration`
            : undefined
        }
        footer={
          bake && (
            <div className="sheet-actions">
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  onDelete(bake.id);
                  setDetailId(null);
                }}
              >
                <Icon name="trash" size={17} /> Delete
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setDetailId(null)}>
                Close
              </button>
            </div>
          )
        }
      >
        {bake && (
          <div className="stack">
            {bake.steps.length > 0 && (
              <div className={`now-card${nextAt !== null && nextAt < tick ? ' is-late' : ''}`}>
                <p className="now-eyebrow">{nextStep ? 'Next step' : 'Bake complete'}</p>
                {nextStep && nextAt !== null ? (
                  <>
                    <p className="now-label">{nextStep.label}</p>
                    <p className="now-count">{countdownLabel(nextAt, tick)}</p>
                    <p className="now-due">
                      Due at {timeOfDay(new Date(nextAt))}
                      {followingStep ? ` · then ${followingStep.label} at ${timeOfDay(new Date(followingStep.at))}` : ''}
                    </p>
                    <button type="button" className="btn btn-primary btn-block" onClick={() => toggleStep(bake, nextStep.id)}>
                      <Icon name="check" size={17} /> Done — tick it off
                    </button>
                  </>
                ) : (
                  <p className="now-due">Every step is ticked off. Rate the loaf below.</p>
                )}
              </div>
            )}

            {bake.recipeName && <p className="note">From {bake.recipeName}</p>}

            <div className="result-card">
              <h3>Rate this bake</h3>
              <Stars value={bake.rating} onChange={(rating) => onUpdate({ ...bake, rating })} />
            </div>

            <div className="result-card">
              <div className="row-between">
                <h3>Timeline</h3>
                <span className="note">{relative(bake.startedAt, now)}</span>
              </div>
              {bake.steps.length === 0 ? (
                <p className="note">No steps on this bake.</p>
              ) : (
                <div className="steps">
                  {bake.steps.map((step) => (
                    <button
                      type="button"
                      key={step.id}
                      className={`step${step.done ? ' done' : ''}`}
                      onClick={() => toggleStep(bake, step.id)}
                    >
                      <span className="step-check">
                        <Icon name="check" size={13} />
                      </span>
                      <span className="step-main">
                        <span className="step-label">{step.label}</span>
                        <span className="step-time">
                          {dayLabel(step.at)} · {timeOfDay(new Date(step.at))}
                        </span>
                        {step.note && <span className="step-note">{localizeTemps(step.note, unit)}</span>}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <Toggle
              label="Step reminders"
              checked={bake.remind}
              onChange={(remindNext) => onUpdate({ ...bake, remind: remindNext })}
            />

            <TextField
              label="Notes"
              value={bake.notes}
              onChange={(notes) => onUpdate({ ...bake, notes })}
              placeholder="Oven spring, crumb, what to change next time"
              multiline
              rows={3}
            />
          </div>
        )}
      </Sheet>
    </div>
  );
}
