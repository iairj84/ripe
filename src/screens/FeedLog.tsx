import { useState } from 'react';
import type { AppData, Feeding } from '../types';
import { FeedSheet } from '../components/FeedSheet';
import { Empty, Icon, Sheet } from '../components/ui';
import { feedStats, ratioOf } from '../lib/derive';
import { dayLabel, duration, timeOfDay } from '../lib/time';

const KIND_LABEL: Record<Feeding['kind'], string> = {
  regular: 'Regular',
  peak: 'At peak',
  refresh: 'Refresh',
};

export function FeedLog({
  data,
  now,
  onLog,
  onDelete,
}: {
  data: AppData;
  now: number;
  onLog: (feeding: Omit<Feeding, 'id'>) => void;
  onDelete: (id: string) => void;
}) {
  const [feedOpen, setFeedOpen] = useState(false);
  const [detail, setDetail] = useState<Feeding | null>(null);

  const feedings = [...data.feedings].sort((a, b) => b.at.localeCompare(a.at));
  const stats = feedStats(feedings, now);

  let lastDay = '';

  return (
    <div className="screen">
      <div className="stat-strip">
        <div className="stat">
          <span className="stat-value">{stats.count}</span>
          <span className="stat-label">feeds this week</span>
        </div>
        <div className="stat">
          <span className="stat-value">
            {stats.averageGapHours === null ? '—' : `${Math.round(stats.averageGapHours)} h`}
          </span>
          <span className="stat-label">average gap</span>
        </div>
        <div className="stat">
          <span className="stat-value">{Math.round(stats.flour)} g</span>
          <span className="stat-label">flour used</span>
        </div>
      </div>

      <div className="btn-row">
        <button type="button" className="btn btn-primary btn-block" onClick={() => setFeedOpen(true)}>
          <Icon name="plus" size={18} /> Log a feed
        </button>
      </div>

      {feedings.length === 0 ? (
        <Empty icon="jar" title="The jar is quiet" text="Your feeding history will live here, one row per feed." />
      ) : (
        <div className="timeline">
          {feedings.map((feeding) => {
            const label = dayLabel(feeding.at);
            const showLabel = label !== lastDay;
            lastDay = label;
            return (
              <div key={feeding.id}>
                {showLabel && <p className="day-label">{label}</p>}
                <button type="button" className="list card feed-row" onClick={() => setDetail(feeding)}>
                  <div className="feed-row-top">
                    <span className="feed-ratio">{ratioOf(feeding)}</span>
                    <span className="feed-time">{timeOfDay(new Date(feeding.at))}</span>
                  </div>
                  <div className="feed-row-meta">
                    <span>
                      {feeding.storage === 'fridge' ? 'Fridge · ' : ''}
                      {feeding.flourType ? `${feeding.flourType} · ` : ''}
                      {Math.round(feeding.keep)} g kept · {Math.round(feeding.flour)} g flour ·{' '}
                      {Math.round(feeding.water)} g water
                    </span>
                    <span className="feed-weight">→ {Math.round(feeding.newWeight)} g</span>
                  </div>
                  {feeding.notes && <p className="feed-note">{feeding.notes}</p>}
                  <span className={`tag ${feeding.kind === 'peak' ? 'tag-sage' : 'tag-plain'}`}>
                    {KIND_LABEL[feeding.kind]}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      <FeedSheet open={feedOpen} onClose={() => setFeedOpen(false)} data={data} onLog={onLog} />

      <Sheet
        open={detail !== null}
        onClose={() => setDetail(null)}
        title={detail ? `${ratioOf(detail)} feed` : 'Feed'}
        subtitle={detail ? `${dayLabel(detail.at)} · ${timeOfDay(new Date(detail.at))}` : undefined}
        footer={
          detail && (
            <div className="sheet-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setDetail(null)}>
                Close
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  onDelete(detail.id);
                  setDetail(null);
                }}
              >
                <Icon name="trash" size={17} /> Delete
              </button>
            </div>
          )
        }
      >
        {detail && (
          <div className="stack">
            <div className="summary-box">
              <div className="result-row">
                <span className="result-key">Starter kept</span>
                <span className="result-val">{Math.round(detail.keep)} g</span>
              </div>
              <div className="result-row">
                <span className="result-key">Flour</span>
                <span className="result-val">{Math.round(detail.flour)} g</span>
              </div>
              <div className="result-row">
                <span className="result-key">Water</span>
                <span className="result-val">{Math.round(detail.water)} g</span>
              </div>
              <div className="result-row">
                <span className="result-key">Discarded</span>
                <span className="result-val">{Math.round(detail.discard)} g</span>
              </div>
              <div className="result-row">
                <span className="result-key">Fed with</span>
                <span className="result-val">{detail.flourType || '—'}</span>
              </div>
              <div className="result-row">
                <span className="result-key">Stored</span>
                <span className="result-val">{detail.storage === 'fridge' ? 'Fridge' : 'Counter'}</span>
              </div>
              <div className="result-row is-strong">
                <span className="result-key">New weight</span>
                <span className="result-val">{Math.round(detail.newWeight)} g</span>
              </div>
            </div>
            <p className="note">{KIND_LABEL[detail.kind]}{detail.notes ? ` — ${detail.notes}` : ''}</p>
            <p className="note">
              Logged {duration(now - new Date(detail.at).getTime())} ago.
            </p>
          </div>
        )}
      </Sheet>
    </div>
  );
}
