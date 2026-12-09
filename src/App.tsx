import { useEffect, useMemo, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import type { AppData, Bake, Feeding, Jar, Recipe, Starter, Tab } from './types';
import { Home } from './screens/Home';
import { FeedLog } from './screens/FeedLog';
import { Bakes } from './screens/Bakes';
import { Recipes } from './screens/Recipes';
import { Calculators } from './screens/Calculators';
import { Icon, NumField, Segmented, Sheet, TextField, Toggle, type IconName } from './components/ui';
import { loadData, makeBake, saveData, uid } from './lib/store';
import { PACK_ID_PREFIX, packIdForName } from './data/recipes';
import { activeIntervalHours, feedReminderBody, intervalLabel, ratioOf } from './lib/derive';
import { readBackup, saveBackup, type BackupPayload } from './lib/backup';
import { checkForUpdate, installUpdate, type ReleaseInfo } from './lib/update';
import { closeTopSheet } from './lib/backstack';
import { HOUR, nowIso, shortDate, timeOfDay } from './lib/time';
import {
  bakeStepItemId,
  isNative,
  notifyStatus,
  onReminderAction,
  parseBakeStepItemId,
  requestNotifyPermission,
  snoozeReminder,
  syncReminders,
  type NotifyItem,
  type NotifyStatus,
} from './lib/notify';

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'home', label: 'Starter', icon: 'home' },
  { id: 'feed', label: 'Feeds', icon: 'jar' },
  { id: 'bake', label: 'Bakes', icon: 'bread' },
  { id: 'recipes', label: 'Recipes', icon: 'book' },
  { id: 'calc', label: 'Calc', icon: 'calc' },
];

const TITLES: Record<Tab, string> = {
  home: 'The kitchen',
  feed: 'Feedings',
  bake: 'Bake log',
  recipes: 'Recipes',
  calc: 'Calculators',
};

export default function App() {
  const [data, setData] = useState<AppData>(() => loadData());
  const [tab, setTab] = useState<Tab>('home');
  const [now, setNow] = useState(() => Date.now());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [permission, setPermission] = useState<NotifyStatus>('default');
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupError, setBackupError] = useState('');
  const [pendingBackup, setPendingBackup] = useState<BackupPayload | null>(null);
  const [updateRelease, setUpdateRelease] = useState<ReleaseInfo | null>(null);
  const [updateSheet, setUpdateSheet] = useState(false);
  const [updateBusy, setUpdateBusy] = useState(false);
  const [updateError, setUpdateError] = useState('');
  const [updateStatus, setUpdateStatus] = useState<'idle' | 'checking' | 'latest' | 'failed'>('idle');
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const [appVersion, setAppVersion] = useState('');
  const backupFileRef = useRef<HTMLInputElement>(null);

  const tabRef = useRef(tab);
  // Bumped when a reminder is snoozed, so the pending set is rebuilt right away.
  const [reminderStamp, setReminderStamp] = useState(0);

  useEffect(() => saveData(data), [data]);

  useEffect(() => {
    tabRef.current = tab;
  }, [tab]);

  // Android back: close an open sheet, then return to the starter, and only then exit.
  useEffect(() => {
    if (!isNative()) return;
    let handle: { remove: () => Promise<void> } | null = null;
    let cancelled = false;
    void CapacitorApp.addListener('backButton', () => {
      if (closeTopSheet()) return;
      if (tabRef.current !== 'home') {
        setTab('home');
        return;
      }
      void CapacitorApp.exitApp();
    }).then((listener) => {
      if (cancelled) void listener.remove();
      else handle = listener;
    });
    return () => {
      cancelled = true;
      void handle?.remove();
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 20_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (settingsOpen) void notifyStatus().then(setPermission);
  }, [settingsOpen]);

  // Ask GitHub once per launch. A failure is silent: the app works offline.
  useEffect(() => {
    if (!isNative()) return;
    void refreshUpdate(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reminderItems = useMemo<NotifyItem[]>(() => {
    const items: NotifyItem[] = [];
    if (data.starter.lastFedAt) {
      items.push({
        id: 'next-feed',
        title: `Feed ${data.starter.name}`,
        body: feedReminderBody(data),
        at: new Date(data.starter.lastFedAt).getTime() + activeIntervalHours(data.starter) * HOUR,
        kind: 'feed',
      });
    }
    for (const bake of data.bakes) {
      if (!bake.remind) continue;
      for (const step of bake.steps) {
        if (step.done) continue;
        items.push({
          id: bakeStepItemId(bake.id, step.id),
          title: step.label,
          body: bake.title,
          at: new Date(step.at).getTime(),
          kind: 'bake',
        });
      }
    }
    return items.filter((item) => item.at > Date.now() - 2 * HOUR);
  }, [
    data.starter.lastFedAt,
    data.starter.intervalHours,
    data.starter.fridgeIntervalHours,
    data.starter.storage,
    data.starter.name,
    data.bakes,
    data.feedings,
  ]);

  useEffect(() => {
    void syncReminders(reminderItems, data.notifications);
  }, [reminderItems, data.notifications, reminderStamp]);

  // Done and Snooze from a bake reminder hand the app back to us, so the step is
  // ticked off (or pushed back ten minutes) without opening the bake by hand.
  useEffect(() => {
    if (!isNative()) return;
    let off: (() => void) | null = null;
    let cancelled = false;
    void onReminderAction((action) => {
      const step = parseBakeStepItemId(action.itemId);
      if (!step) return;
      if (action.actionId === 'done') {
        setData((current) => ({
          ...current,
          bakes: current.bakes.map((entry) =>
            entry.id === step.bakeId
              ? {
                  ...entry,
                  steps: entry.steps.map((row) => (row.id === step.stepId ? { ...row, done: true } : row)),
                }
              : entry,
          ),
        }));
        setToast('Step done');
        return;
      }
      if (action.actionId === 'snooze') {
        snoozeReminder({ id: action.itemId, title: action.title, body: action.body });
        setReminderStamp((stamp) => stamp + 1);
        setToast('Snoozed for 10 minutes');
      }
    }).then((cleanup) => {
      if (cancelled) cleanup();
      else off = cleanup;
    });
    return () => {
      cancelled = true;
      off?.();
    };
  }, []);

  const logFeed = (input: Omit<Feeding, 'id'>) => {
    const feeding: Feeding = { ...input, id: uid('feed') };
    setData((current) => {
      const previousLast = current.starter.lastFedAt ? new Date(current.starter.lastFedAt).getTime() : 0;
      const fedAt = new Date(feeding.at).getTime();
      return {
        ...current,
        feedings: [feeding, ...current.feedings],
        starter: {
          ...current.starter,
          weight: feeding.newWeight,
          lastFedAt: fedAt >= previousLast ? feeding.at : current.starter.lastFedAt,
          // Logging a feed is also how the jar changes address.
          storage: feeding.storage ?? current.starter.storage,
          storageSince:
            feeding.storage && feeding.storage !== current.starter.storage
              ? feeding.at
              : current.starter.storageSince,
        },
      };
    });
    setToast(`Fed — ${Math.round(feeding.newWeight)} g at ${ratioOf(feeding)}`);
  };

  const removeFeeding = (id: string) => {
    setData((current) => ({ ...current, feedings: current.feedings.filter((feeding) => feeding.id !== id) }));
    setToast('Feed deleted');
  };

  const saveRecipe = (recipe: Recipe) => {
    setData((current) => {
      const exists = current.recipes.some((entry) => entry.id === recipe.id);
      return {
        ...current,
        recipes: exists
          ? current.recipes.map((entry) => (entry.id === recipe.id ? recipe : entry))
          : [recipe, ...current.recipes],
      };
    });
    setToast('Recipe saved');
  };

  // Picking pieces on a recipe is silent: it is a note to yourself about how much
  // you are making, not an edit worth a toast, and the planner reads it back.
  const updateRecipePieces = (id: string, piecesCount: number, pieceGrams: number) => {
    setData((current) => ({
      ...current,
      recipes: current.recipes.map((entry) =>
        entry.id === id ? { ...entry, piecesCount, pieceGrams, batch: undefined } : entry,
      ),
    }));
  };

  const removeRecipe = (id: string) => {
    setData((current) => {
      const target = current.recipes.find((recipe) => recipe.id === id);
      // Remember built-in recipes that were deleted, so a pack upgrade leaves them out.
      const packId = id.startsWith(PACK_ID_PREFIX) ? id : packIdForName(target?.name ?? '');
      return {
        ...current,
        recipes: current.recipes.filter((recipe) => recipe.id !== id),
        removedPackRecipes: packId
          ? [...new Set([...(current.removedPackRecipes ?? []), packId])]
          : current.removedPackRecipes,
      };
    });
    setToast('Recipe deleted');
  };

  const addBake = (bake: Bake) => {
    setData((current) => ({ ...current, bakes: [bake, ...current.bakes] }));
    setToast('Bake started');
  };

  const updateBake = (bake: Bake) => {
    setData((current) => ({
      ...current,
      bakes: current.bakes.map((entry) => (entry.id === bake.id ? bake : entry)),
    }));
  };

  const removeBake = (id: string) => {
    setData((current) => ({ ...current, bakes: current.bakes.filter((bake) => bake.id !== id) }));
    setToast('Bake deleted');
  };

  const updateStarter = (change: Partial<Starter>) => {
    setData((current) => ({ ...current, starter: { ...current.starter, ...change } }));
  };

  const updateJar = (id: string, change: Partial<Jar>) => {
    setData((current) => ({
      ...current,
      jars: current.jars.map((jar) => (jar.id === id ? { ...jar, ...change } : jar)),
    }));
  };

  const addJar = () => {
    const jar: Jar = { id: uid('jar'), name: `Jar ${data.jars.length + 1}`, grams: 0 };
    setData((current) => ({
      ...current,
      jars: [...current.jars, jar],
      starter: { ...current.starter, jarId: current.starter.jarId ?? jar.id },
    }));
  };

  const removeJar = (id: string) => {
    setData((current) => {
      const jars = current.jars.filter((jar) => jar.id !== id);
      return {
        ...current,
        jars,
        starter:
          current.starter.jarId === id
            ? { ...current.starter, jarId: jars[0]?.id ?? null }
            : current.starter,
      };
    });
    setToast('Jar removed');
  };

  const exportBackup = async () => {
    setBackupBusy(true);
    setBackupError('');
    try {
      const where = await saveBackup(data);
      setToast(
        where === 'download'
          ? 'Backup downloaded'
          : where === 'share'
            ? 'Backup written — pick where to keep it'
            : 'Backup cancelled — nothing was saved',
      );
    } catch (error) {
      setBackupError(error instanceof Error ? error.message : 'Could not write the backup.');
    } finally {
      setBackupBusy(false);
    }
  };

  const pickBackupFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Clear it, so choosing the same file again still counts as a change.
    event.target.value = '';
    if (!file) return;
    setBackupError('');
    try {
      setSettingsOpen(false);
      setPendingBackup(readBackup(await file.text()));
    } catch (error) {
      setBackupError(error instanceof Error ? error.message : 'That file could not be read.');
    }
  };

  // A restore replaces the whole store, so the confirmation says what is in the file.
  const restoreBackup = () => {
    if (!pendingBackup) return;
    setData(pendingBackup.data);
    setPendingBackup(null);
    setBackupError('');
    setToast('Backup restored');
  };

  const bakeRecipe = (recipe: Recipe) => {
    const bake = makeBake({
      title: recipe.name,
      startedAt: nowIso(),
      recipe,
      hydration: recipe.hydration,
      notes: '',
      remind: data.notifications,
    });
    addBake(bake);
    setTab('bake');
  };

  const toggleNotifications = async (enabled: boolean) => {
    if (!enabled) {
      setData((current) => ({ ...current, notifications: false }));
      return;
    }
    const status = await requestNotifyPermission();
    setPermission(status);
    if (status === 'granted' || status === 'native') {
      setData((current) => ({ ...current, notifications: true }));
      setToast('Reminders on');
    } else if (status === 'unsupported') {
      setToast('This device does not support notifications');
    } else {
      setToast('Notifications are blocked in your browser or system settings');
    }
  };

  const storage = data.starter.storage ?? 'counter';
  const counterHours = data.starter.intervalHours;
  const fridgeHours = data.starter.fridgeIntervalHours ?? 168;
  const rhythmHours = storage === 'fridge' ? fridgeHours : counterHours;
  const rhythmUnit = rhythmHours >= 48 ? 'days' : 'hours';
  const rhythmValue = Math.max(1, Math.round(rhythmHours / (rhythmUnit === 'days' ? 24 : 1)));
  const setRhythm = (hours: number) =>
    updateStarter(storage === 'fridge' ? { fridgeIntervalHours: hours } : { intervalHours: hours });
  const rhythmPresets =
    storage === 'fridge'
      ? [
          { label: '3 d', hours: 72 },
          { label: '5 d', hours: 120 },
          { label: '7 d', hours: 168 },
          { label: '14 d', hours: 336 },
        ]
      : [
          { label: '8 h', hours: 8 },
          { label: '12 h', hours: 12 },
          { label: '24 h', hours: 24 },
        ];

  async function refreshUpdate(announce: boolean) {
    setUpdateStatus('checking');
    const result = await checkForUpdate();
    setAppVersion(result.current);
    if (result.error) {
      setUpdateStatus('failed');
      if (announce) setToast('Could not reach GitHub — try again later');
      return;
    }
    if (result.release) {
      setUpdateRelease(result.release);
      setUpdateDismissed(false);
      setUpdateStatus('idle');
      if (announce) setUpdateSheet(true);
      return;
    }
    setUpdateRelease(null);
    setUpdateStatus('latest');
    if (announce) setToast(`Ripe ${result.current || 'is'} up to date`);
  }

  async function runUpdate() {
    if (!updateRelease) return;
    setUpdateBusy(true);
    setUpdateError('');
    try {
      const outcome = await installUpdate(updateRelease);
      setUpdateSheet(false);
      setToast(
        outcome === 'needsPermission'
          ? 'Allow installs from Ripe, then tap Update again'
          : 'Downloaded — confirm the install',
      );
    } catch (error) {
      setUpdateError(error instanceof Error ? error.message : 'The update did not download.');
    } finally {
      setUpdateBusy(false);
    }
  }

  const permissionHint =
    permission === 'native'
      ? 'Scheduled on your phone — they arrive even when the app is closed.'
      : permission === 'granted'
        ? 'This browser shows reminders while the page is open.'
        : permission === 'denied'
          ? 'Blocked. Allow notifications in your browser or system settings.'
          : permission === 'unsupported'
            ? 'Notifications are not available here.'
            : 'Turn on to get a nudge when the next feed is due.';

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <p className="brand">Ripe</p>
          <h1 className="screen-title">{TITLES[tab]}</h1>
        </div>
        <button
          type="button"
          className="icon-btn"
          aria-label="Starter settings"
          onClick={() => setSettingsOpen(true)}
        >
          <Icon name="sliders" size={18} />
        </button>
      </header>

      {updateRelease && !updateDismissed && (
        <div className="update-banner" role="status">
          <div>
            <p className="update-title">Ripe {updateRelease.version} is ready</p>
            <p className="update-note">
              On {appVersion || 'this version'} · from the latest GitHub release
            </p>
          </div>
          <div className="update-actions">
            <button type="button" className="btn btn-primary" onClick={() => setUpdateSheet(true)}>
              Update
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="Hide the update prompt"
              onClick={() => setUpdateDismissed(true)}
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        </div>
      )}

      <main>
        {tab === 'home' && <Home data={data} now={now} onNavigate={setTab} onLog={logFeed} />}
        {tab === 'feed' && <FeedLog data={data} now={now} onLog={logFeed} onDelete={removeFeeding} />}
        {tab === 'bake' && (
          <Bakes
            data={data}
            now={now}
            notificationsOn={data.notifications}
            onAdd={addBake}
            onUpdate={updateBake}
            onDelete={removeBake}
            onSaveRecipe={saveRecipe}
          />
        )}
        {tab === 'recipes' && (
          <Recipes
            data={data}
            onSave={saveRecipe}
            onDelete={removeRecipe}
            onBake={bakeRecipe}
            onBatch={updateRecipePieces}
          />
        )}
        {tab === 'calc' && (
          <Calculators
            data={data}
            onTempUnit={(next) => setData((current) => ({ ...current, tempUnit: next }))}
          />
        )}
      </main>

      <nav className="tabbar" aria-label="Sections">
        <div className="tabbar-inner">
          {TABS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className={tab === entry.id ? 'active' : ''}
              aria-current={tab === entry.id ? 'page' : undefined}
              onClick={() => setTab(entry.id)}
            >
              <span className="tab-icon">
                <Icon name={entry.icon} size={21} />
              </span>
              <span className="tab-label">{entry.label}</span>
            </button>
          ))}
        </div>
      </nav>

      <Sheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Starter settings"
        subtitle="How often it wants feeding"
        footer={
          <div className="sheet-actions">
            <button type="button" className="btn btn-primary btn-block" onClick={() => setSettingsOpen(false)}>
              Done
            </button>
          </div>
        }
      >
        <TextField
          label="Name"
          value={data.starter.name}
          onChange={(name) => updateStarter({ name })}
          placeholder="Doughvid"
        />
        <div className="grid-2">
          <NumField
            label="Weight on hand"
            value={data.starter.weight}
            suffix="g"
            onChange={(weight) => updateStarter({ weight })}
          />
          <NumField
            label="Hydration"
            value={data.starter.hydration}
            suffix="%"
            onChange={(hydration) => updateStarter({ hydration })}
          />
        </div>

        <div className="field">
          <span className="field-label">Jars</span>
          {data.jars.length === 0 ? (
            <span className="field-hint">
              Add a jar with its empty weight once. Then the scale does the maths: weigh the full jar in the feed sheet and
              the tare comes off automatically.
            </span>
          ) : (
            <div className="jar-list">
              {data.jars.map((jar) => (
                <div className={`jar-row${data.starter.jarId === jar.id ? ' is-active' : ''}`} key={jar.id}>
                  <button
                    type="button"
                    className="jar-pick"
                    aria-pressed={data.starter.jarId === jar.id}
                    aria-label={`Use ${jar.name || 'this jar'}`}
                    onClick={() => updateStarter({ jarId: jar.id })}
                  >
                    <Icon name={data.starter.jarId === jar.id ? 'check' : 'jar'} size={15} />
                  </button>
                  <input
                    className="field-input jar-name"
                    value={jar.name}
                    aria-label="Jar name"
                    placeholder="Pint jar"
                    onChange={(event) => updateJar(jar.id, { name: event.target.value })}
                  />
                  <span className="field-control jar-grams">
                    <input
                      className="field-input"
                      type="number"
                      inputMode="decimal"
                      min={0}
                      value={jar.grams === 0 ? '' : jar.grams}
                      aria-label={`${jar.name || 'Jar'} empty weight`}
                      placeholder="0"
                      onChange={(event) => {
                        const parsed = Number.parseFloat(event.target.value);
                        updateJar(jar.id, { grams: Number.isFinite(parsed) ? Math.max(0, parsed) : 0 });
                      }}
                    />
                    <span className="input-suffix">g</span>
                  </span>
                  <button
                    type="button"
                    className="icon-btn jar-delete"
                    aria-label={`Delete ${jar.name || 'jar'}`}
                    onClick={() => removeJar(jar.id)}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}
          <button type="button" className="link-btn jar-add" onClick={addJar}>
            <Icon name="plus" size={14} /> Add a jar
          </button>
        </div>

        <div className="field">
          <span className="field-label">Storage</span>
          <Segmented
            value={storage}
            onChange={(next) =>
              updateStarter({ storage: next, storageSince: next === storage ? data.starter.storageSince : nowIso() })
            }
            options={[
              { value: 'counter', label: 'Counter' },
              { value: 'fridge', label: 'Fridge' },
            ]}
          />
          <span className="field-hint">
            {storage === 'fridge'
              ? `In the cold it slows right down — reminders follow the fridge rhythm (${intervalLabel(fridgeHours)}).`
              : `At room temperature — reminders follow the counter rhythm (${intervalLabel(counterHours)}).`}
          </span>
        </div>
        <NumField
          label="Feed every"
          value={rhythmValue}
          min={1}
          suffix={rhythmUnit === 'days' ? 'd' : 'h'}
          onChange={(value) => setRhythm(Math.max(1, Math.round(value)) * (rhythmUnit === 'days' ? 24 : 1))}
          hint={`Counter ${intervalLabel(counterHours)} · fridge ${intervalLabel(fridgeHours)}`}
        />
        <div className="field">
          <span className="field-label">Rhythm</span>
          <div className="chips">
            {rhythmPresets.map((preset) => (
              <button
                key={preset.label}
                type="button"
                className={`chip${Math.round(rhythmHours) === preset.hours ? ' active' : ''}`}
                onClick={() => setRhythm(preset.hours)}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <span className="field-hint">
            {intervalLabel(rhythmHours)} between feeds {storage === 'fridge' ? 'in the fridge' : 'on the counter'} —
            switching storage switches which rhythm the reminders use.
          </span>
        </div>
        <TextField
          label="Notes"
          value={data.starter.notes}
          onChange={(notes) => updateStarter({ notes })}
          placeholder="Flour, temperature, quirks"
          multiline
          rows={2}
        />
        <div className="divider" />
        <div className="field">
          <span className="field-label">Temperature</span>
          <Segmented
            value={data.tempUnit ?? 'f'}
            onChange={(next) => setData((current) => ({ ...current, tempUnit: next }))}
            options={[
              { value: 'f', label: 'Fahrenheit' },
              { value: 'c', label: 'Celsius' },
            ]}
          />
          <span className="field-hint">
            Fahrenheit unless you pick Celsius. Recipes are written in °F and converted for display — remembered, so you
            set it once.
          </span>
        </div>
        <div className="divider" />
        <Toggle
          label="Reminders"
          hint={permissionHint}
          checked={data.notifications}
          onChange={toggleNotifications}
        />

        <div className="divider" />
        <div className="field">
          <span className="field-label">Backup</span>
          <div className="btn-row">
            <button type="button" className="btn btn-ghost" disabled={backupBusy} onClick={() => void exportBackup()}>
              <Icon name="download" size={17} /> {backupBusy ? 'Preparing…' : 'Export backup'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => backupFileRef.current?.click()}>
              <Icon name="upload" size={17} /> Import backup
            </button>
          </div>
          <input
            ref={backupFileRef}
            type="file"
            accept="application/json,.json"
            aria-label="Choose a Ripe backup file"
            style={{ display: 'none' }}
            onChange={(event) => void pickBackupFile(event)}
          />
          <span className="field-hint">
            One JSON file with your starter, feeds, recipes and bakes. Export writes it to a place you choose; importing
            replaces what is on this phone.
          </span>
          {backupError && <p className="error-line">{backupError}</p>}
          <p className="hint-line">
            Your starter, feeds, bakes and recipes are stored on this device only — the backup is the copy that survives
            losing it.
          </p>
        </div>

        <div className="divider" />
        <div className="field">
          <span className="field-label">App</span>
          <p className="hint-line">
            Ripe {appVersion || '—'} · updates come from the latest release on GitHub.
          </p>
          <div className="btn-row">
            <button
              type="button"
              className="btn btn-ghost"
              disabled={updateStatus === 'checking'}
              onClick={() => void refreshUpdate(true)}
            >
              <Icon name="download" size={17} /> {updateStatus === 'checking' ? 'Checking…' : 'Check for updates'}
            </button>
          </div>
          {updateRelease ? (
            <p className="field-hint">
              Ripe {updateRelease.version} is available.{' '}
              <button type="button" className="link-btn" onClick={() => setUpdateSheet(true)}>
                Update now
              </button>
            </p>
          ) : updateStatus === 'latest' ? (
            <p className="field-hint">You are on the latest release.</p>
          ) : updateStatus === 'failed' ? (
            <p className="field-hint">Could not reach GitHub — try again later.</p>
          ) : null}
        </div>
      </Sheet>

      <Sheet
        open={pendingBackup !== null}
        onClose={() => setPendingBackup(null)}
        title="Restore this backup?"
        subtitle="It replaces everything on this phone"
        footer={
          <div className="sheet-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setPendingBackup(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={restoreBackup}>
              <Icon name="upload" size={17} /> Replace everything
            </button>
          </div>
        }
      >
        {pendingBackup && (
          <div className="stack">
            <div className="result-card">
              <h3>In the file</h3>
              <div className="summary-box">
                <div className="result-row">
                  <span className="result-key">Recipes</span>
                  <span className="result-val">{pendingBackup.summary.recipes}</span>
                </div>
                <div className="result-row">
                  <span className="result-key">Feedings</span>
                  <span className="result-val">{pendingBackup.summary.feedings}</span>
                </div>
                <div className="result-row">
                  <span className="result-key">Bakes</span>
                  <span className="result-val">{pendingBackup.summary.bakes}</span>
                </div>
                <div className="result-row">
                  <span className="result-key">Jars</span>
                  <span className="result-val">{pendingBackup.summary.jars}</span>
                </div>
                <div className="result-row">
                  <span className="result-key">Exported</span>
                  <span className="result-val">
                    {pendingBackup.summary.exportedAt
                      ? `${shortDate(new Date(pendingBackup.summary.exportedAt))} · ${timeOfDay(
                          new Date(pendingBackup.summary.exportedAt),
                        )}`
                      : 'no date in the file'}
                  </span>
                </div>
              </div>
            </div>
            <p className="hint-line">
              Importing runs the same cleanup as an app upgrade, so a file from an older version still opens and picks up
              the current recipes and temperatures.
            </p>
          </div>
        )}
      </Sheet>

      <Sheet
        open={updateSheet && updateRelease !== null}
        onClose={() => setUpdateSheet(false)}
        title={updateRelease ? `Ripe ${updateRelease.version} is ready` : 'Update'}
        subtitle="Downloaded from the latest GitHub release"
        footer={
          <div className="sheet-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setUpdateSheet(false)}>
              Later
            </button>
            <button type="button" className="btn btn-primary" disabled={updateBusy} onClick={() => void runUpdate()}>
              <Icon name="download" size={17} /> {updateBusy ? 'Downloading…' : 'Update now'}
            </button>
          </div>
        }
      >
        <div className="stack">
          {updateRelease?.notes ? (
            <pre className="update-notes">{updateRelease.notes}</pre>
          ) : (
            <p className="hint-line">A newer build of Ripe is published on GitHub.</p>
          )}
          <p className="hint-line">
            The APK downloads here and Android asks you to confirm the install. Your starter, feeds, bakes and recipes stay
            where they are.
          </p>
          {updateError && <p className="error-line">{updateError}</p>}
        </div>
      </Sheet>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
