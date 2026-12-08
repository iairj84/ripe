import { useState } from 'react';
import type { AppData, Feeding, Tab } from '../types';
import { FeedSheet } from '../components/FeedSheet';
import { Empty, Icon, SectionHead } from '../components/ui';
import { activeIntervalHours, agenda, lastFedFlour, lastFedTime, nextFeedAt, ratioOf, bakeProgress } from '../lib/derive';
import { HOUR, duration, relative, timeOfDay } from '../lib/time';

const RADIUS = 78;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function Home({
  data,
  now,
  onNavigate,
  onLog,
}: {
  data: AppData;
  now: number;
  onNavigate: (tab: Tab) => void;
  onLog: (feeding: Omit<Feeding, 'id'>) => void;
}) {
  const [feedOpen, setFeedOpen] = useState(false);

  const feedings = [...data.feedings].sort((a, b) => b.at.localeCompare(a.at));
  const lastFeeding = feedings[0];
  const lastFed = lastFedTime(data);
  const due = nextFeedAt(data);
  const interval = activeIntervalHours(data.starter) * HOUR;

  const remaining = due === null ? 0 : due - now;
  const overdue = due !== null && remaining < 0;
  const elapsed = lastFed === null ? 0 : now - lastFed;
  const progress = due === null ? 0 : Math.min(1, Math.max(0, elapsed / interval));
  const dashOffset = CIRCUMFERENCE * (1 - progress);

  const fedWith = lastFedFlour(data);
  const upcoming = agenda(data, now, 3);
  const bakes = [...data.bakes].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 2);

  const gaugeLabel = due === null ? 'not fed yet' : overdue ? 'overdue' : 'until next feed';

  return (
    <div className="screen">
      <section className="card hero">
        <div className="hero-head">
          <div>
            <p className="eyebrow">
              Starter{data.starter.storage === 'fridge' ? ' · in the fridge' : ''}
              {fedWith ? ` · fed ${fedWith.toLowerCase()}` : ''}
            </p>
            <h2 className="hero-name">{data.starter.name}</h2>
          </div>
          <span className="tag tag-plain">{data.starter.hydration}% hydration</span>
        </div>

        <div className={`gauge${overdue ? ' is-overdue' : ''}`}>
          <svg className="gauge-svg" viewBox="0 0 200 200" role="img" aria-label={`${gaugeLabel}`}>
            <circle cx="100" cy="100" r={RADIUS} className="gauge-track" />
            <circle
              cx="100"
              cy="100"
              r={RADIUS}
              className="gauge-value"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 100 100)"
            />
          </svg>
          <div className="gauge-center">
            <strong className="gauge-time">{due === null ? '—' : duration(Math.abs(remaining))}</strong>
            <span className="gauge-label">{gaugeLabel}</span>
          </div>
        </div>

        <div className="hero-meta">
          <div className="meta-item">
            <span className="meta-value">{Math.round(data.starter.weight)} g</span>
            <span className="meta-label">on hand</span>
          </div>
          <div className="meta-item">
            <span className="meta-value">{lastFed === null ? 'never' : duration(now - lastFed)}</span>
            <span className="meta-label">last fed</span>
          </div>
          <div className="meta-item">
            <span className="meta-value">{ratioOf(lastFeeding)}</span>
            <span className="meta-label">last ratio</span>
          </div>
        </div>

        <div className="btn-row">
          <button type="button" className="btn btn-primary" onClick={() => setFeedOpen(true)}>
            <Icon name="jar" size={18} /> Feed now
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => onNavigate('bake')}>
            <Icon name="bread" size={18} /> Log a bake
          </button>
        </div>
      </section>

      <section className="section">
        <SectionHead title="Up next" />
        {upcoming.length === 0 ? (
          <Empty
            icon="clock"
            title="Nothing on the clock"
            text="Feed reminders follow your starter's rhythm. Log a bake to schedule its steps."
          />
        ) : (
          <div className="list card">
            {upcoming.map((item) => (
              <div className="row" key={item.id}>
                <span className={`row-icon ${item.kind === 'feed' ? 'is-crust' : 'is-sage'}`}>
                  <Icon name={item.kind === 'feed' ? 'jar' : 'bread'} size={17} />
                </span>
                <div className="row-main">
                  <span className="row-title">{item.label}</span>
                  <span className="row-sub">{item.detail}</span>
                </div>
                <div className="row-right">
                  <span className="row-time">{timeOfDay(new Date(item.at))}</span>
                  <span className="row-when">{relative(new Date(item.at).toISOString(), now)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="section">
        <SectionHead
          title="Recent feeds"
          action={
            <button type="button" className="link-btn" onClick={() => onNavigate('feed')}>
              See all
            </button>
          }
        />
        {feedings.length === 0 ? (
          <Empty icon="jar" title="No feeds logged" text="Log your first feed to start the timeline." />
        ) : (
          <div className="list card">
            {feedings.slice(0, 3).map((feeding) => (
              <div className="row" key={feeding.id}>
                <span className="row-icon is-wheat">
                  <Icon name="wheat" size={17} />
                </span>
                <div className="row-main">
                  <span className="row-title">{ratioOf(feeding)}</span>
                  <span className="row-sub">
                    {feeding.flourType ? `${feeding.flourType} · ` : ''}
                    {Math.round(feeding.keep)} g kept · +{Math.round(feeding.flour)} g flour
                  </span>
                </div>
                <div className="row-right">
                  <span className="row-time">{timeOfDay(new Date(feeding.at))}</span>
                  <span className="row-when">{relative(feeding.at, now)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {bakes.length > 0 && (
        <section className="section">
          <SectionHead
            title="Last bakes"
            action={
              <button type="button" className="link-btn" onClick={() => onNavigate('bake')}>
                See all
              </button>
            }
          />
          <div className="list card">
            {bakes.map((bake) => {
              const progressInfo = bakeProgress(bake.steps);
              return (
                <div className="row" key={bake.id}>
                  <span className="row-icon is-crust">
                    <Icon name="bread" size={17} />
                  </span>
                  <div className="row-main">
                    <span className="row-title">{bake.title}</span>
                    <span className="row-sub">
                      {bake.hydration}% hydration · {progressInfo.done}/{progressInfo.total} steps
                    </span>
                  </div>
                  <div className="row-right">
                    <span className="row-when">{relative(bake.startedAt, now)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <FeedSheet open={feedOpen} onClose={() => setFeedOpen(false)} data={data} onLog={onLog} />
    </div>
  );
}
