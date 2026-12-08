import { useState } from 'react';
import type { AppData, TempUnit } from '../types';
import { NumField, Segmented } from '../components/ui';
import { formatTemp, formatTempRange, tempFromC, tempSuffix, tempToC } from '../lib/temp';
import {
  calcDough,
  calcFeed,
  fermentTiming,
  grams,
  hydrationOf,
  keepForTotal,
  levainBuild,
  round,
  waterForTarget,
  waterTempFor,
} from '../lib/calc';
import { duration } from '../lib/time';

type Mode = 'dough' | 'feed' | 'hydration' | 'timing';

const RATIOS: [number, number, number][] = [
  [1, 1, 1],
  [1, 2, 2],
  [1, 5, 5],
  [1, 10, 10],
];

export function Calculators({ data, onTempUnit }: { data: AppData; onTempUnit: (unit: TempUnit) => void }) {
  const [mode, setMode] = useState<Mode>('dough');
  const unit: TempUnit = data.tempUnit ?? 'c';

  return (
    <div className="screen">
      <Segmented
        value={mode}
        onChange={setMode}
        options={[
          { value: 'dough', label: 'Dough' },
          { value: 'feed', label: 'Feed' },
          { value: 'hydration', label: 'Hydration' },
          { value: 'timing', label: 'Timing' },
        ]}
      />

      <div hidden={mode !== 'dough'}>
        <DoughCalc unit={unit} />
      </div>
      <div hidden={mode !== 'feed'}>
        <FeedCalc currentWeight={data.starter.weight} />
      </div>
      <div hidden={mode !== 'hydration'}>
        <HydrationCalc />
      </div>
      <div hidden={mode !== 'timing'}>
        <TimingCalc unit={unit} onUnit={onTempUnit} />
      </div>
    </div>
  );
}

function DoughCalc({ unit }: { unit: TempUnit }) {
  const [target, setTarget] = useState(900);
  const [hydration, setHydration] = useState(75);
  const [starterPercent, setStarterPercent] = useState(20);
  const [saltPercent, setSaltPercent] = useState(2);
  const [levainHydration, setLevainHydration] = useState(100);

  const result = calcDough({ targetWeight: target, hydration, starterPercent, saltPercent, levainHydration });
  const build = levainBuild(result.starter, 1, 5, 5);

  return (
    <div className="stack">
      <div className="grid-2">
        <NumField label="Dough weight" value={target} suffix="g" onChange={setTarget} />
        <NumField label="Hydration" value={hydration} suffix="%" onChange={setHydration} />
        <NumField label="Starter" value={starterPercent} suffix="%" onChange={setStarterPercent} />
        <NumField label="Salt" value={saltPercent} suffix="%" step={0.1} onChange={setSaltPercent} />
        <NumField label="Levain hydration" value={levainHydration} suffix="%" onChange={setLevainHydration} />
      </div>

      <div className="result-card">
        <h3>Weigh out</h3>
        <div className="summary-box">
          <div className="result-row">
            <span className="result-key">Flour (outside the levain)</span>
            <span className="result-val">{grams(result.addedFlour)}</span>
          </div>
          <div className="result-row">
            <span className="result-key">Water (outside the levain)</span>
            <span className="result-val">{grams(result.addedWater)}</span>
          </div>
          <div className="result-row">
            <span className="result-key">Ripe levain</span>
            <span className="result-val">{grams(result.starter)}</span>
          </div>
          <div className="result-row">
            <span className="result-key">Salt</span>
            <span className="result-val">{grams(result.salt)}</span>
          </div>
        </div>
      </div>

      <div className="result-card">
        <h3>Totals</h3>
        <div className="summary-box">
          <div className="result-row">
            <span className="result-key">Flour</span>
            <span className="result-val">{grams(result.flour)}</span>
          </div>
          <div className="result-row">
            <span className="result-key">Water</span>
            <span className="result-val">{grams(result.water)}</span>
          </div>
          <div className="result-row">
            <span className="result-key">Starter ({starterPercent}%)</span>
            <span className="result-val">{grams(result.starter)}</span>
          </div>
          <div className="result-row">
            <span className="result-key">Salt ({saltPercent}%)</span>
            <span className="result-val">{grams(result.salt)}</span>
          </div>
          <div className="result-row is-strong">
            <span className="result-key">Dough</span>
            <span className="result-val">{grams(result.total)}</span>
          </div>
        </div>
      </div>

      <div className="result-card">
        <h3>Build the levain · 1 : 5 : 5</h3>
        <div className="summary-box">
          <div className="result-row">
            <span className="result-key">Starter</span>
            <span className="result-val">{grams(build.keep)}</span>
          </div>
          <div className="result-row">
            <span className="result-key">Flour</span>
            <span className="result-val">{grams(build.flour)}</span>
          </div>
          <div className="result-row">
            <span className="result-key">Water</span>
            <span className="result-val">{grams(build.water)}</span>
          </div>
          <div className="result-row is-strong">
            <span className="result-key">Levain</span>
            <span className="result-val">{grams(build.total)}</span>
          </div>
        </div>
        <p className="hint-line">
          Ripens in 4–6 h at {formatTempRange(24, 26, unit)}. Use it when domed and just past its peak.
        </p>
      </div>
    </div>
  );
}

function FeedCalc({ currentWeight }: { currentWeight: number }) {
  const [mode, setMode] = useState<'keep' | 'target'>('keep');
  const [current, setCurrent] = useState(Math.round(currentWeight) || 150);
  const [keep, setKeep] = useState(50);
  const [target, setTarget] = useState(150);
  const [parts, setParts] = useState<[number, number, number]>([1, 1, 1]);

  const effectiveKeep = mode === 'keep' ? keep : keepForTotal(target, parts[0], parts[1], parts[2]);
  const result = calcFeed({
    current,
    keep: effectiveKeep,
    starterParts: parts[0],
    flourParts: parts[1],
    waterParts: parts[2],
  });

  return (
    <div className="stack">
      <Segmented
        value={mode}
        onChange={setMode}
        options={[
          { value: 'keep', label: 'From kept starter' },
          { value: 'target', label: 'To a total weight' },
        ]}
      />

      <div className="grid-2">
        <NumField label="On hand" value={current} suffix="g" onChange={setCurrent} />
        {mode === 'keep' ? (
          <NumField label="Keep" value={keep} suffix="g" onChange={setKeep} />
        ) : (
          <NumField label="Target weight" value={target} suffix="g" onChange={setTarget} />
        )}
      </div>

      <div className="field">
        <span className="field-label">Ratio · starter : flour : water</span>
        <div className="chips">
          {RATIOS.map((ratio) => (
            <button
              key={ratio.join(':')}
              type="button"
              className={`chip${ratio[0] === parts[0] && ratio[1] === parts[1] && ratio[2] === parts[2] ? ' active' : ''}`}
              onClick={() => setParts(ratio)}
            >
              {ratio.join(' : ')}
            </button>
          ))}
        </div>
      </div>

      <div className="result-card">
        <h3>Feed</h3>
        <div className="summary-box">
          <div className="result-row">
            <span className="result-key">Starter kept</span>
            <span className="result-val">{grams(effectiveKeep)}</span>
          </div>
          <div className="result-row">
            <span className="result-key">Flour</span>
            <span className="result-val">{grams(result.flour)}</span>
          </div>
          <div className="result-row">
            <span className="result-key">Water</span>
            <span className="result-val">{grams(result.water)}</span>
          </div>
          <div className="result-row">
            <span className="result-key">Discard</span>
            <span className="result-val">{grams(result.discard)}</span>
          </div>
          <div className="result-row is-strong">
            <span className="result-key">New weight</span>
            <span className="result-val">{grams(result.newWeight)}</span>
          </div>
        </div>
        <p className="hint-line">
          {round(result.hydration, 0)}% hydration feed · {result.ratioLabel.replace(/ /g, ' ')}
        </p>
      </div>
    </div>
  );
}

function HydrationCalc() {
  const [flour, setFlour] = useState(500);
  const [water, setWater] = useState(375);
  const [starter, setStarter] = useState(100);
  const [starterHydration, setStarterHydration] = useState(100);
  const [salt, setSalt] = useState(10);
  const [targetHydration, setTargetHydration] = useState(78);

  const result = hydrationOf({ flour, starter, starterHydration, water, salt });
  const needed = waterForTarget(flour, starter, starterHydration, targetHydration);
  const difference = needed - water;

  return (
    <div className="stack">
      <div className="grid-2">
        <NumField label="Flour" value={flour} suffix="g" onChange={setFlour} />
        <NumField label="Water" value={water} suffix="g" onChange={setWater} />
        <NumField label="Starter" value={starter} suffix="g" onChange={setStarter} />
        <NumField label="Starter hydration" value={starterHydration} suffix="%" onChange={setStarterHydration} />
        <NumField label="Salt" value={salt} suffix="g" step={0.5} onChange={setSalt} />
      </div>

      <div className="result-card">
        <h3>This dough</h3>
        <p className="big-result">{round(result.hydration, 1)}%</p>
        <div className="summary-box">
          <div className="result-row">
            <span className="result-key">Total flour</span>
            <span className="result-val">{grams(result.totalFlour)}</span>
          </div>
          <div className="result-row">
            <span className="result-key">Total water</span>
            <span className="result-val">{grams(result.totalWater)}</span>
          </div>
          <div className="result-row">
            <span className="result-key">Starter</span>
            <span className="result-val">{round(result.starterPercent, 1)}%</span>
          </div>
          <div className="result-row">
            <span className="result-key">Salt</span>
            <span className="result-val">{round(result.saltPercent, 1)}%</span>
          </div>
        </div>
      </div>

      <div className="result-card">
        <h3>Adjust to a target</h3>
        <NumField label="Target hydration" value={targetHydration} suffix="%" onChange={setTargetHydration} />
        <div className="summary-box">
          <div className="result-row">
            <span className="result-key">Water needed</span>
            <span className="result-val">{grams(needed)}</span>
          </div>
          <div className="result-row">
            <span className="result-key">{difference >= 0 ? 'Add' : 'Hold back'}</span>
            <span className="result-val">{grams(Math.abs(difference))}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

const TEMP_ROWS = [4, 18, 21, 24, 27, 30];

function TimingCalc({ unit, onUnit }: { unit: TempUnit; onUnit: (unit: TempUnit) => void }) {
  // The value is kept in Celsius, so flipping the unit converts the reading instead of relabelling it.
  const [tempC, setTempC] = useState(24);

  const bulk = fermentTiming({ tempC, referenceHours: 4.5 });
  const levain = fermentTiming({ tempC, referenceHours: 5 });

  // Mixing four things at four temperatures: the water takes the balance.
  const [targetC, setTargetC] = useState(24);
  const [flourC, setFlourC] = useState(21);
  const [roomC, setRoomC] = useState(22);
  const [levainC, setLevainC] = useState(24);
  const waterC = waterTempFor({ targetC, flourC, roomC, starterC: levainC });

  return (
    <div className="stack">
      <Segmented
        value={unit}
        onChange={onUnit}
        options={[
          { value: 'c', label: 'Celsius' },
          { value: 'f', label: 'Fahrenheit' },
        ]}
      />

      <NumField
        label="Dough temperature"
        value={tempFromC(tempC, unit)}
        suffix={tempSuffix(unit)}
        onChange={(value) => setTempC(tempToC(value, unit))}
        hint="The unit is remembered across the app."
      />

      <div className="result-card">
        <h3>{formatTemp(tempC, unit)}</h3>
        <p className="big-result">{duration(bulk.hours * 3_600_000)}</p>
        <p className="note">Bulk ferment, from mixing to shaping, at this dough temperature.</p>
        <div className="summary-box">
          <div className="result-row">
            <span className="result-key">Levain ripe in</span>
            <span className="result-val">{duration(levain.hours * 3_600_000)}</span>
          </div>
          <div className="result-row">
            <span className="result-key">Speed vs {formatTemp(24, unit)}</span>
            <span className="result-val">{round(bulk.factor, 2)}×</span>
          </div>
        </div>
      </div>

      <div className="result-card">
        <h3>How the clock moves</h3>
        <div className="summary-box">
          {TEMP_ROWS.map((row) => (
            <div className="result-row" key={row}>
              <span className="result-key">{formatTemp(row, unit)}</span>
              <span className="result-val">{duration(fermentTiming({ tempC: row }).hours * 3_600_000)}</span>
            </div>
          ))}
        </div>
        <p className="hint-line">
          Rule of thumb: fermentation roughly doubles in speed for each {unit === 'f' ? '18 °F' : '10 °C'}, so the same
          dough is about twice as fast at {formatTemp(28, unit)} as at {formatTemp(18, unit)}. Your starter, flour and
          shaping set the real clock.
        </p>
      </div>

      <div className="result-card">
        <h3>Water temperature</h3>
        <div className="grid-2">
          <NumField
            label="Dough target"
            value={Math.round(tempFromC(targetC, unit))}
            suffix={tempSuffix(unit)}
            onChange={(value) => setTargetC(tempToC(Math.max(0, value), unit))}
          />
          <NumField
            label="Flour"
            value={Math.round(tempFromC(flourC, unit))}
            suffix={tempSuffix(unit)}
            onChange={(value) => setFlourC(tempToC(Math.max(0, value), unit))}
          />
          <NumField
            label="Kitchen"
            value={Math.round(tempFromC(roomC, unit))}
            suffix={tempSuffix(unit)}
            onChange={(value) => setRoomC(tempToC(Math.max(0, value), unit))}
          />
          <NumField
            label="Levain"
            value={Math.round(tempFromC(levainC, unit))}
            suffix={tempSuffix(unit)}
            onChange={(value) => setLevainC(tempToC(Math.max(0, value), unit))}
          />
        </div>
        <p className="big-result">{formatTemp(waterC, unit)}</p>
        <p className="note">Weigh the water at this temperature and the mixed dough lands at {formatTemp(targetC, unit)}.</p>
        <p className="hint-line">
          Four-part rule of thumb: water = 4 × dough − (flour + kitchen + levain). It ignores mixer friction, so check the
          dough once and adjust next time.
        </p>
      </div>
    </div>
  );
}
