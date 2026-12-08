import { useEffect, useState } from 'react';
import type { AppData, Feeding, FeedingKind, StarterStorage } from '../types';
import { calcFeed } from '../lib/calc';
import { lastFedFlour } from '../lib/derive';
import { fromLocalInput, nowIso, toLocalInput } from '../lib/time';
import { Icon, NumField, Segmented, Sheet, TextField } from './ui';

const PRESETS: [number, number, number][] = [
  [1, 1, 1],
  [1, 2, 2],
  [1, 5, 5],
  [1, 10, 10],
];

const FLOURS = ['Bread flour', 'Whole wheat', 'Rye', 'Mixed'];

const KINDS: { value: FeedingKind; label: string }[] = [
  { value: 'regular', label: 'Regular' },
  { value: 'peak', label: 'At peak' },
  { value: 'refresh', label: 'Refresh' },
];

export function FeedSheet({
  open,
  onClose,
  data,
  onLog,
}: {
  open: boolean;
  onClose: () => void;
  data: AppData;
  onLog: (feeding: Omit<Feeding, 'id'>) => void;
}) {
  const storedOnHand = data.starter.weight;
  const previousFlour = lastFedFlour(data);
  const jar = data.jars.find((entry) => entry.id === data.starter.jarId) ?? null;

  const [keep, setKeep] = useState(50);
  const [parts, setParts] = useState<[number, number, number]>([1, 1, 1]);
  const [custom, setCustom] = useState(false);
  const [flour, setFlour] = useState(50);
  const [water, setWater] = useState(50);
  const [kind, setKind] = useState<FeedingKind>('regular');
  const [at, setAt] = useState(toLocalInput(new Date()));
  const [notes, setNotes] = useState('');
  const [flourType, setFlourType] = useState('Bread flour');
  const [storage, setStorage] = useState<StarterStorage>(data.starter.storage ?? 'counter');
  /** What the scale says with the jar on it — the jar's own weight comes off it. */
  const [reading, setReading] = useState(0);

  useEffect(() => {
    if (!open) return;
    const startingKeep = Math.max(10, Math.min(storedOnHand || 100, 50));
    setKeep(startingKeep);
    setParts([1, 1, 1]);
    setCustom(false);
    setFlour(startingKeep);
    setWater(startingKeep);
    setKind('regular');
    setFlourType(previousFlour ?? 'Bread flour');
    setStorage(data.starter.storage ?? 'counter');
    setAt(toLocalInput(new Date()));
    setNotes('');
    setReading(0);
  }, [open, storedOnHand, previousFlour]);

  // Weighing the full jar is more reliable than guessing; fall back to the stored weight.
  const onHand = jar && reading > 0 ? Math.max(0, Math.round(reading - jar.grams)) : storedOnHand;

  // Flour and water follow the ratio and the amount kept, until they are edited by hand.
  const applyRatio = (nextParts: [number, number, number], nextKeep: number) => {
    setParts(nextParts);
    const base = Math.max(1, nextParts[0]);
    setFlour(Math.round((nextKeep * nextParts[1]) / base));
    setWater(Math.round((nextKeep * nextParts[2]) / base));
  };

  const feed = calcFeed({
    current: onHand,
    keep,
    starterParts: parts[0],
    flourParts: parts[1],
    waterParts: parts[2],
  });

  const newWeight = Math.round(keep + flour + water);
  const discard = Math.max(0, Math.round(onHand - keep));

  const submit = () => {
    onLog({
      at: fromLocalInput(at) || nowIso(),
      keep,
      flour,
      water,
      discard,
      newWeight,
      kind,
      storage,
      flourType,
      notes: notes.trim(),
    });
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Feed the starter"
      subtitle={`${Math.round(onHand)} g on hand · ${data.starter.name}`}
      footer={
        <div className="sheet-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={submit}>
            <Icon name="jar" size={18} /> Log feed
          </button>
        </div>
      }
    >
      {jar && (
        <NumField
          label={`${jar.name} on the scale`}
          value={reading}
          suffix="g"
          onChange={(value) => setReading(Math.max(0, value))}
          hint={
            reading > 0
              ? `${Math.round(reading)} g − ${Math.round(jar.grams)} g jar = ${Math.round(onHand)} g starter`
              : `Empty ${jar.name.toLowerCase()} weighs ${Math.round(jar.grams)} g — weigh it full to skip the guesswork.`
          }
        />
      )}

      <div className="field">
        <span className="field-label">Ratio</span>
        <div className="chips">
          {PRESETS.map((preset) => {
            const active = !custom && preset[0] === parts[0] && preset[1] === parts[1] && preset[2] === parts[2];
            return (
              <button
                key={preset.join(':')}
                type="button"
                className={`chip${active ? ' active' : ''}`}
                onClick={() => {
                  setCustom(false);
                  applyRatio(preset, keep);
                }}
              >
                {preset.join(' : ')}
              </button>
            );
          })}
          <button type="button" className={`chip${custom ? ' active' : ''}`} onClick={() => setCustom(true)}>
            Custom
          </button>
        </div>
      </div>

      {custom && (
        <div className="grid-3">
          <NumField
            label="Starter"
            value={parts[0]}
            min={1}
            onChange={(value) => applyRatio([Math.max(1, value), parts[1], parts[2]], keep)}
          />
          <NumField label="Flour" value={parts[1]} onChange={(value) => applyRatio([parts[0], value, parts[2]], keep)} />
          <NumField label="Water" value={parts[2]} onChange={(value) => applyRatio([parts[0], parts[1], value], keep)} />
        </div>
      )}

      <div className="grid-2">
        <NumField
          label="Keep"
          value={keep}
          suffix="g"
          onChange={(value) => {
            setKeep(value);
            const base = Math.max(1, parts[0]);
            setFlour(Math.round((value * parts[1]) / base));
            setWater(Math.round((value * parts[2]) / base));
          }}
        />
        <NumField label="Flour" value={flour} suffix="g" onChange={setFlour} />
        <NumField label="Water" value={water} suffix="g" onChange={setWater} />
        <label className="field">
          <span className="field-label">Discard</span>
          <span className="field-control">
            <input className="field-input" type="text" value={`${discard} g`} readOnly />
          </span>
          <span className="field-hint">{jar ? 'The rest of the jar' : 'The rest of the jar'}</span>
        </label>
      </div>

      <div className="summary-box">
        <div className="result-row">
          <span className="result-key">New weight</span>
          <span className="result-val">{Math.round(keep + flour + water)} g</span>
        </div>
        <div className="result-row">
          <span className="result-key">Hydration</span>
          <span className="result-val">{feed.hydration.toFixed(0)}%</span>
        </div>
        <div className="result-row">
          <span className="result-key">Ratio</span>
          <span className="result-val">
            {Math.max(1, parts[0])} : {parts[1]} : {parts[2]}
          </span>
        </div>
        <div className="result-row">
          <span className="result-key">Fed with</span>
          <span className="result-val">{flourType}</span>
        </div>
      </div>

      <div className="field">
        <span className="field-label">Flour</span>
        <div className="chips">
          {FLOURS.map((flour) => (
            <button
              key={flour}
              type="button"
              className={`chip${flourType === flour ? ' active' : ''}`}
              onClick={() => setFlourType(flour)}
            >
              {flour}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <span className="field-label">Storage after this feed</span>
        <Segmented
          value={storage}
          onChange={setStorage}
          options={[
            { value: 'counter', label: 'Counter' },
            { value: 'fridge', label: 'Fridge' },
          ]}
        />
        <span className="field-hint">
          {storage !== (data.starter.storage ?? 'counter')
            ? storage === 'fridge'
              ? 'Into the fridge after this feed — reminders switch to the fridge rhythm.'
              : 'Back on the counter after this feed — reminders switch to the counter rhythm.'
            : storage === 'fridge'
              ? 'Currently in the fridge.'
              : 'Currently on the counter.'}
        </span>
      </div>

      <div className="field">
        <span className="field-label">Kind</span>
        <div className="chips">
          {KINDS.map((entry) => (
            <button
              key={entry.value}
              type="button"
              className={`chip${kind === entry.value ? ' active' : ''}`}
              onClick={() => setKind(entry.value)}
            >
              {entry.label}
            </button>
          ))}
        </div>
      </div>

      <label className="field">
        <span className="field-label">When</span>
        <input className="field-input" type="datetime-local" value={at} onChange={(event) => setAt(event.target.value)} />
      </label>

      <TextField
        label="Notes"
        value={notes}
        onChange={setNotes}
        placeholder="Smell, rise, room temperature…"
        multiline
        rows={2}
      />
    </Sheet>
  );
}
