import { useEffect, useState } from 'react';
import type { AppData, Recipe, RecipeStep, TempUnit } from '../types';
import { Empty, Icon, NumField, Sheet, TextField } from '../components/ui';
import { importRecipeFromUrl, recipeFromImported } from '../lib/recipeImport';
import { formatTemp, localizeTemps, tempFromF, tempSuffix, tempToF } from '../lib/temp';
import { waterForTarget } from '../lib/calc';
import { doughAtOne, recipePieces } from '../lib/batch';
import { uid } from '../lib/store';
import { nowIso } from '../lib/time';

function newStep(minutes = 0): RecipeStep {
  return { id: uid('step'), label: '', minutes, note: '' };
}

export function emptyRecipe(): Recipe {
  return {
    id: uid('recipe'),
    name: '',
    style: 'Sourdough',
    hydration: 75,
    starterPercent: 20,
    saltPercent: 2,
    flourTotal: 500,
    levainHydration: 100,
    flourBlend: [{ name: 'Bread flour', percent: 100 }],
    steps: [newStep(0)],
    notes: '',
    createdAt: nowIso(),
  };
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

function piecesLabel(recipe: Recipe): string {
  const pieces = recipePieces(recipe);
  if (pieces.count > 1) return `${pieces.count} × ${Math.round(pieces.grams)} g`;
  return `${Math.round(pieces.grams)} g dough`;
}

function offsetLabel(minutes: number): string {
  const total = Math.abs(minutes);
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  const span = hours === 0 ? `${rest} min` : rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
  // An imported step can sit before the mix, e.g. "12 hours before you mix".
  return minutes < 0 ? `${span} before` : `+${span}`;
}

export function Recipes({
  data,
  onSave,
  onDelete,
  onBake,
  onBatch,
}: {
  data: AppData;
  onSave: (recipe: Recipe) => void;
  onDelete: (id: string) => void;
  onBake: (recipe: Recipe) => void;
  onBatch: (id: string, piecesCount: number, pieceGrams: number) => void;
}) {
  const [detailId, setDetailId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<Recipe | null>(null);

  const recipe = data.recipes.find((entry) => entry.id === detailId) ?? null;
  const unit: TempUnit = data.tempUnit ?? 'f';
  // The batch is saved on the recipe, so the planner weighs out the same amounts.
  const pieces = recipe ? recipePieces(recipe) : null;
  const scale = recipe && pieces ? (pieces.count * pieces.grams) / doughAtOne(recipe) : 1;
  const scaled = (grams: number) => Math.round(grams * scale);
  // The levain is part water, so the water you weigh out is what is left of the
  // dough's hydration after the levain has given its share.
  const recipeWater = recipe
    ? waterForTarget(
        recipe.flourTotal,
        (recipe.flourTotal * recipe.starterPercent) / 100,
        recipe.levainHydration ?? 100,
        recipe.hydration,
      )
    : 0;

  const [importOpen, setImportOpen] = useState(false);
  const [importUrl, setImportUrl] = useState('');
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState('');

  // Text in the Pieces / Grams each boxes on this sheet. Empty or unfinished
  // text stays on screen; the saved recipe changes only for valid numbers.
  const recipePiecesKey = recipe ? recipe.id : '';
  const savedCount = pieces?.count ?? 1;
  const savedGrams = Math.round(pieces?.grams ?? (recipe ? doughAtOne(recipe) : 0));
  const [countText, setCountText] = useState(String(savedCount));
  const [gramsText, setGramsText] = useState(String(savedGrams));
  useEffect(() => {
    setCountText(String(savedCount));
    setGramsText(String(savedGrams));
    // Reset only when the recipe changes, not on every saved-value change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recipePiecesKey]);

  // A closed or switched sheet shows the saved numbers, not text left over
  // from a half-finished edit.
  useEffect(() => {
    if (!detailId) return;
    const opened = data.recipes.find((entry) => entry.id === detailId);
    if (!opened) return;
    const saved = recipePieces(opened);
    setCountText((previous) => (previous.trim() === '' || Number.parseFloat(previous) !== saved.count ? String(saved.count) : previous));
    setGramsText((previous) => (previous.trim() === '' || Number.parseFloat(previous) !== saved.grams ? String(Math.round(saved.grams)) : previous));
  }, [detailId]);

  const runImport = async () => {
    setImportBusy(true);
    setImportError('');
    try {
      const imported = await importRecipeFromUrl(importUrl);
      setEditing(recipeFromImported(imported));
      setImportOpen(false);
      setEditorOpen(true);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'Could not read that page.');
    } finally {
      setImportBusy(false);
    }
  };

  const openNew = () => {
    setEditing(emptyRecipe());
    setEditorOpen(true);
  };

  const openEdit = (target: Recipe) => {
    setEditing({ ...target, flourBlend: target.flourBlend.map((row) => ({ ...row })), steps: target.steps.map((row) => ({ ...row })) });
    setEditorOpen(true);
    setDetailId(null);
  };

  return (
    <div className="screen">
      <div className="btn-row">
        <button type="button" className="btn btn-primary" onClick={openNew}>
          <Icon name="plus" size={18} /> New recipe
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => setImportOpen(true)}>
          <Icon name="link" size={17} /> Import
        </button>
      </div>

      {data.recipes.length === 0 ? (
        <Empty icon="book" title="No recipes yet" text="Keep your formulas here — flour, hydration, salt and the schedule." />
      ) : (
        <div className="stack-tight">
          {data.recipes.map((entry) => (
            <button type="button" className="bake-card" key={entry.id} onClick={() => setDetailId(entry.id)}>
              <div className="bake-top">
                <span className="recipe-name">{entry.name}</span>
                <span className="recipe-style">{entry.style}</span>
              </div>
              <div className="recipe-chips">
                <span className="mini-tag">{entry.hydration}% hydration</span>
                <span className="mini-tag">{entry.starterPercent}% starter</span>
                <span className="mini-tag">{piecesLabel(entry)}</span>
              </div>
              <p className="note">
                {plural(entry.steps.length, 'step')} · {plural(entry.flourBlend.length, 'flour')}
              </p>
            </button>
          ))}
        </div>
      )}

      <Sheet
        open={recipe !== null}
        onClose={() => setDetailId(null)}
        title={recipe?.name ?? 'Recipe'}
        subtitle={recipe ? `${recipe.style} · ${recipe.hydration}% hydration` : undefined}
        footer={
          recipe && (
            <div className="sheet-actions">
              <button type="button" className="btn btn-ghost" onClick={() => openEdit(recipe)}>
                <Icon name="edit" size={16} /> Edit
              </button>
              <button type="button" className="btn btn-primary" onClick={() => onBake(recipe)}>
                <Icon name="bread" size={17} /> Bake this
              </button>
            </div>
          )
        }
      >
        {recipe && (
          <div className="stack">
            <div className="grid-2">
              <label className="field">
                <span className="field-label">Pieces</span>
                <span className="field-control">
                  <input
                    className="field-input"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    value={countText}
                    onChange={(event) => {
                      const raw = event.target.value;
                      setCountText(raw);
                      if (!raw.trim()) return;
                      const parsed = Number.parseFloat(raw);
                      if (!Number.isFinite(parsed)) return;
                      const count = Math.max(1, Math.round(parsed));
                      onBatch(recipe.id, count, pieces?.grams ?? Math.round(doughAtOne(recipe)));
                    }}
                  />
                </span>
              </label>
              <label className="field">
                <span className="field-label">Grams each</span>
                <span className="field-control">
                  <input
                    className="field-input"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    value={gramsText}
                    onChange={(event) => {
                      const raw = event.target.value;
                      setGramsText(raw);
                      if (!raw.trim()) return;
                      const parsed = Number.parseFloat(raw);
                      if (!Number.isFinite(parsed)) return;
                      onBatch(recipe.id, pieces?.count ?? 1, Math.max(0, parsed));
                    }}
                  />
                  <span className="input-suffix">g</span>
                </span>
              </label>
            </div>
            <p className="hint-line">
              {pieces && pieces.count === 1
                ? `One piece of ${Math.round(pieces.grams)} g. Set pieces and grams when the dough is made in pieces — four balls, three baguettes.`
                : `${pieces?.count} pieces at ${Math.round(pieces?.grams ?? 0)} g — ${Math.round((pieces?.count ?? 1) * (pieces?.grams ?? 0))} g of dough.`}
            </p>

            <div className="summary-box">
              <div className="result-row">
                <span className="result-key">Flour</span>
                <span className="result-val">{scaled(recipe.flourTotal)} g</span>
              </div>
              <div className="result-row">
                <span className="result-key">Water</span>
                <span className="result-val">{scaled(recipeWater)} g</span>
              </div>
              <div className="result-row">
                <span className="result-key">Starter</span>
                <span className="result-val">{scaled((recipe.flourTotal * recipe.starterPercent) / 100)} g</span>
              </div>
              <div className="result-row">
                <span className="result-key">Salt</span>
                <span className="result-val">{scaled((recipe.flourTotal * recipe.saltPercent) / 100)} g</span>
              </div>
              {(recipe.bakeMinutes || recipe.bakeTempF) && (
                <div className="result-row">
                  <span className="result-key">In the oven</span>
                  <span className="result-val">
                    {[recipe.bakeMinutes ? `${recipe.bakeMinutes} min` : null, formatTemp(recipe.bakeTempF, unit)]
                      .filter(Boolean)
                      .join(' at ')}
                  </span>
                </div>
              )}
              <div className="result-row is-strong">
                <span className="result-key">Dough</span>
                <span className="result-val">
                  {scaled(
                    recipe.flourTotal +
                      recipeWater +
                      (recipe.flourTotal * recipe.starterPercent) / 100 +
                      (recipe.flourTotal * recipe.saltPercent) / 100,
                  )}{' '}
                  g
                </span>
              </div>
            </div>
            <p className="hint-line">
              Water is what you add at the mix. The levain brings its own water, so the dough lands on{' '}
              {Math.round(recipe.hydration * 10) / 10}% hydration.
            </p>

            <div className="result-card">
              <h3>Flour blend</h3>
              <div className="blend">
                {recipe.flourBlend.map((row, index) => (
                  <div key={`${row.name}-${index}`}>
                    <div className="blend-row">
                      <span>{row.name || 'Flour'}</span>
                      <span className="result-val">
                        {scaled((recipe.flourTotal * row.percent) / 100)} g · {row.percent}%
                      </span>
                    </div>
                    <div className="blend-bar">
                      <div className="blend-fill" style={{ width: `${Math.min(100, row.percent)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="result-card">
              <h3>Schedule</h3>
              <div className="steps">
                {recipe.steps.map((step) => (
                  <div className="step static" key={step.id}>
                    <span className="step-index">{offsetLabel(step.minutes)}</span>
                    <span className="step-main">
                      <span className="step-label">{step.label || 'Untitled step'}</span>
                      {step.tempF ? <span className="step-temp">{formatTemp(step.tempF, unit)}</span> : null}
                      {step.note && <span className="step-note">{localizeTemps(step.note, unit)}</span>}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {recipe.notes && (
              <div className="result-card">
                <h3>Notes</h3>
                <p className="note">{localizeTemps(recipe.notes, unit)}</p>
              </div>
            )}

            <button
              type="button"
              className="link-btn delete-link"
              onClick={() => {
                onDelete(recipe.id);
                setDetailId(null);
              }}
            >
              <Icon name="trash" size={14} /> Delete recipe
            </button>
          </div>
        )}
      </Sheet>

      <Sheet
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import a recipe"
        subtitle="Paste a link — we read the recipe the page publishes"
        footer={
          <div className="sheet-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setImportOpen(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={importBusy || importUrl.trim().length < 4}
              onClick={() => void runImport()}
            >
              {importBusy ? (
                'Reading…'
              ) : (
                <>
                  <Icon name="link" size={16} /> Fetch
                </>
              )}
            </button>
          </div>
        }
      >
        <TextField label="Recipe link" value={importUrl} onChange={setImportUrl} placeholder="https://…" />
        <p className="hint-line">
          Most bakery and food blogs publish their recipe as structured data, which is what this reads. Flour, water,
          salt and starter amounts come from the ingredient list — cups and spoons are weighed out for you — and the
          schedule follows the rests and rises the text states. Check them before you bake.
        </p>
        {importError && <p className="error-line">{importError}</p>}
      </Sheet>

      {editing && (
        <RecipeEditor
          open={editorOpen}
          initial={editing}
          unit={unit}
          onClose={() => setEditorOpen(false)}
          onSave={(saved) => {
            onSave(saved);
            setEditorOpen(false);
            setDetailId(saved.id);
          }}
        />
      )}
    </div>
  );
}

function RecipeEditor({
  open,
  initial,
  onClose,
  onSave,
  unit,
}: {
  open: boolean;
  initial: Recipe;
  onClose: () => void;
  onSave: (recipe: Recipe) => void;
  unit: TempUnit;
}) {
  const [draft, setDraft] = useState<Recipe>(initial);

  useEffect(() => {
    if (open) setDraft(initial);
  }, [open, initial]);

  const patch = (change: Partial<Recipe>) => setDraft((current) => ({ ...current, ...change }));

  const canSave = draft.name.trim().length > 0;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={initial.name ? 'Edit recipe' : 'New recipe'}
      footer={
        <div className="sheet-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canSave}
            onClick={() =>
              onSave({
                ...draft,
                name: draft.name.trim(),
                bakeMinutes: draft.bakeMinutes && draft.bakeMinutes > 0 ? draft.bakeMinutes : undefined,
                bakeTempF: draft.bakeTempF && draft.bakeTempF > 0 ? Math.round(draft.bakeTempF) : undefined,
              })
            }
          >
            <Icon name="check" size={17} /> Save
          </button>
        </div>
      }
    >
      <TextField label="Name" value={draft.name} onChange={(name) => patch({ name })} placeholder="Sunday country loaf" />
      <TextField label="Style" value={draft.style} onChange={(style) => patch({ style })} placeholder="Sourdough" />

      <div className="grid-2">
        <NumField label="Flour" value={draft.flourTotal} suffix="g" onChange={(flourTotal) => patch({ flourTotal })} />
        <NumField label="Hydration" value={draft.hydration} suffix="%" onChange={(hydration) => patch({ hydration })} />
        <NumField
          label="Starter"
          value={draft.starterPercent}
          suffix="%"
          onChange={(starterPercent) => patch({ starterPercent })}
        />
        <NumField
          label="Salt"
          value={draft.saltPercent}
          suffix="%"
          step={0.1}
          onChange={(saltPercent) => patch({ saltPercent })}
        />
      </div>

      <div className="grid-2">
        <NumField
          label="Pieces"
          value={draft.piecesCount ?? 1}
          min={1}
          onChange={(value) => patch({ piecesCount: Math.max(1, Math.round(value)) })}
          hint="How many loaves, balls or pieces the dough makes."
        />
        <NumField
          label="Grams each"
          value={draft.pieceGrams ?? Math.round(doughAtOne(draft))}
          suffix="g"
          onChange={(value) => patch({ pieceGrams: Math.max(0, value) })}
          hint="Weight of one piece. A day's dough, four 220 g balls — that sort of thing."
        />
      </div>

      <div className="grid-2">
        <NumField
          label="In the oven"
          value={draft.bakeMinutes ?? 0}
          suffix="min"
          onChange={(value) => patch({ bakeMinutes: Math.max(0, value) })}
          hint="Used by the planner. Leave 0 to assume 45 min."
        />
        <NumField
          label="Oven temperature"
          value={draft.bakeTempF ? tempFromF(draft.bakeTempF, unit) : 0}
          suffix={tempSuffix(unit)}
          onChange={(value) => patch({ bakeTempF: tempToF(Math.max(0, value), unit) })}
          hint={`From the recipe; shown in ${tempSuffix(unit)}.`}
        />
      </div>

      <div className="field">
        <span className="field-label">Flour blend</span>
        {draft.flourBlend.map((row, index) => (
          <div className="editor-row" key={index}>
            <input
              className="field-input"
              value={row.name}
              placeholder="Flour"
              onChange={(event) => {
                const next = draft.flourBlend.slice();
                next[index] = { ...row, name: event.target.value };
                patch({ flourBlend: next });
              }}
            />
            <input
              className="field-input narrow"
              type="number"
              value={row.percent}
              onChange={(event) => {
                const next = draft.flourBlend.slice();
                next[index] = { ...row, percent: Number(event.target.value) || 0 };
                patch({ flourBlend: next });
              }}
            />
            <button
              type="button"
              className="icon-btn"
              aria-label="Remove flour"
              onClick={() => patch({ flourBlend: draft.flourBlend.filter((_, i) => i !== index) })}
            >
              <Icon name="close" size={14} />
            </button>
          </div>
        ))}
        <button
          type="button"
          className="link-btn"
          onClick={() => patch({ flourBlend: [...draft.flourBlend, { name: '', percent: 0 }] })}
        >
          <Icon name="plus" size={14} /> Add flour
        </button>
      </div>

      <div className="field">
        <span className="field-label">Steps (minutes from the start)</span>
        {draft.steps.map((step, index) => (
          <div className="editor-step" key={step.id}>
            <div className="editor-row">
              <input
                className="field-input"
                value={step.label}
                placeholder="Autolyse"
                onChange={(event) => {
                  const next = draft.steps.slice();
                  next[index] = { ...step, label: event.target.value };
                  patch({ steps: next });
                }}
              />
              <input
                className="field-input narrow"
                type="number"
                value={step.minutes}
                onChange={(event) => {
                  const next = draft.steps.slice();
                  next[index] = { ...step, minutes: Number(event.target.value) || 0 };
                  patch({ steps: next });
                }}
              />
              <button
                type="button"
                className="icon-btn"
                aria-label="Remove step"
                onClick={() => patch({ steps: draft.steps.filter((_, i) => i !== index) })}
              >
                <Icon name="close" size={14} />
              </button>
            </div>
            <input
              className="field-input"
              value={step.note}
              placeholder="Optional note"
              onChange={(event) => {
                const next = draft.steps.slice();
                next[index] = { ...step, note: event.target.value };
                patch({ steps: next });
              }}
            />
            <div className="editor-row">
              <label className="mini-field">
                <span>Temp {tempSuffix(unit)}</span>
                <input
                  className="field-input narrow"
                  type="number"
                  min={0}
                  value={step.tempF ? tempFromF(step.tempF, unit) : ''}
                  placeholder="—"
                  onChange={(event) => {
                    const value = Math.round(Number(event.target.value) || 0);
                    const next = draft.steps.slice();
                    next[index] = { ...step, tempF: value > 0 ? tempToF(value, unit) : undefined };
                    patch({ steps: next });
                  }}
                />
              </label>
              <label className="mini-field">
                <span>Repeat</span>
                <input
                  className="field-input narrow"
                  type="number"
                  min={1}
                  max={12}
                  value={step.repeat ?? 1}
                  onChange={(event) => {
                    const next = draft.steps.slice();
                    next[index] = { ...step, repeat: Math.max(1, Number(event.target.value) || 1) };
                    patch({ steps: next });
                  }}
                />
              </label>
              <label className="mini-field">
                <span>Every (min)</span>
                <input
                  className="field-input narrow"
                  type="number"
                  min={1}
                  value={step.everyMinutes ?? 30}
                  onChange={(event) => {
                    const next = draft.steps.slice();
                    next[index] = { ...step, everyMinutes: Math.max(1, Number(event.target.value) || 30) };
                    patch({ steps: next });
                  }}
                />
              </label>
            </div>
          </div>
        ))}
        <button type="button" className="link-btn" onClick={() => patch({ steps: [...draft.steps, newStep(0)] })}>
          <Icon name="plus" size={14} /> Add step
        </button>
      </div>

      <TextField
        label="Notes"
        value={draft.notes}
        onChange={(notes) => patch({ notes })}
        placeholder="What worked, what to change"
        multiline
        rows={3}
      />
    </Sheet>
  );
}
