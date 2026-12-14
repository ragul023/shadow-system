import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, CircleCheck, Flame, Flag, MapPin, Sword, Trophy } from 'lucide-react';
import { api } from '../../services/apiClient.js';
import { progressionIconFor } from '../../config/progressionRewards.js';
import { bossIconPath } from '../../config/bossIcons.js';
import { HoloPanel } from '../common/HoloPanel.jsx';

const TYPE_META = {
  quest: { label: 'Quest', Icon: CircleCheck, className: 'quest' },
  habit: { label: 'Habit', Icon: Flame, className: 'habit' },
  realm: { label: 'Realm cleared', Icon: MapPin, className: 'realm' },
  boss: { label: 'Boss defeated', Icon: Trophy, className: 'boss' },
  rank: { label: 'Rank reached', Icon: Sword, className: 'rank' },
  zanpakuto: { label: 'Zanpakuto acquired', Icon: Sword, className: 'zanpakuto' },
  milestone: { label: 'Milestone cleared', Icon: CircleCheck, className: 'quest' },
  campaign: { label: 'Campaign chapter', Icon: Flag, className: 'realm' },
  project: { label: 'Project completed', Icon: CircleCheck, className: 'realm' },
};

function istDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

function addDays(dateKey, amount) {
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function mondayOf(dateKey) {
  const date = new Date(`${dateKey}T00:00:00Z`);
  const day = (date.getUTCDay() + 6) % 7;
  return addDays(dateKey, -day);
}

function displayDate(dateKey, options) {
  return new Intl.DateTimeFormat('en', { timeZone: 'UTC', ...options }).format(new Date(`${dateKey}T00:00:00Z`));
}

function dayKeyForEvent(value) {
  return istDateKey(new Date(value));
}

function EventIcon({ event, size = 16 }) {
  if (event.event_type === 'rank') {
    return <img className="weekly-streak-event__image" src={progressionIconFor(event.reference_id)} alt="" />;
  }
  if (event.event_type === 'boss') {
    const image = bossIconPath(event.reference_id);
    if (image) return <img className="weekly-streak-event__image" src={image} alt="" />;
  }
  const Icon = TYPE_META[event.event_type]?.Icon || Sword;
  return <Icon size={size} aria-hidden="true" />;
}

export function WeeklyStreakCalendar({ currentStreak = 0 }) {
  const today = useMemo(() => istDateKey(), []);
  const [weekStart, setWeekStart] = useState(() => mondayOf(today));
  const [events, setEvents] = useState([]);
  const [selectedDay, setSelectedDay] = useState(today);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const days = useMemo(() => Array.from({ length: 7 }, (_, index) => addDays(weekStart, index)), [weekStart]);
  const weekEnd = addDays(weekStart, 7);

  const loadWeek = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.get(`/activity-calendar?from=${weekStart}&to=${weekEnd}`);
      setEvents(data?.events || []);
    } catch (err) {
      setError(err.message || 'Calendar activity could not load.');
      setEvents([]);
    } finally {
      setLoading(false);
    }
  }, [weekStart, weekEnd]);

  useEffect(() => { void loadWeek(); }, [loadWeek]);

  const eventsByDay = useMemo(() => {
    const grouped = new Map(days.map((day) => [day, []]));
    for (const event of events) {
      const key = dayKeyForEvent(event.happened_at);
      if (grouped.has(key)) grouped.get(key).push(event);
    }
    return grouped;
  }, [days, events]);

  const selectedEvents = eventsByDay.get(selectedDay) || [];
  const activeDays = [...eventsByDay.values()].filter((items) => items.length > 0).length;
  const isCurrentWeek = weekStart === mondayOf(today);

  return (
    <HoloPanel className="weekly-streak-calendar" aria-label="Weekly activity and streak calendar">
      <div className="weekly-streak-calendar__header">
        <div>
          <div className="system-eyebrow"><CalendarDays size={14} /> TRAINING LOG · IST</div>
          <h2 className="system-title">Weekly Streak Calendar</h2>
          <div className="weekly-streak-calendar__summary">
            <span><Flame size={14} /> {currentStreak}-day streak</span>
            <span>{activeDays} active {activeDays === 1 ? 'day' : 'days'} this week</span>
          </div>
        </div>
        <div className="weekly-streak-calendar__controls">
          <button type="button" aria-label="Previous week" onClick={() => { const next = addDays(weekStart, -7); setWeekStart(next); setSelectedDay(next); }}><ChevronLeft size={18} /></button>
          <strong>{displayDate(weekStart, { day: 'numeric', month: 'short' })} – {displayDate(addDays(weekStart, 6), { day: 'numeric', month: 'short', year: 'numeric' })}</strong>
          <button type="button" aria-label="Next week" disabled={weekStart >= mondayOf(today)} onClick={() => { const next = addDays(weekStart, 7); setWeekStart(next); setSelectedDay(next); }}><ChevronRight size={18} /></button>
        </div>
      </div>

      <div className="weekly-streak-calendar__days" role="group" aria-label="Days of the selected week">
        {days.map((day) => {
          const dayEvents = eventsByDay.get(day) || [];
          const isToday = day === today;
          return (
            <button
              type="button"
              key={day}
              className={`weekly-streak-day ${day === selectedDay ? 'is-selected' : ''} ${isToday ? 'is-today' : ''} ${dayEvents.length ? 'has-activity' : ''}`}
              onClick={() => setSelectedDay(day)}
              aria-pressed={day === selectedDay}
              aria-label={`${displayDate(day, { weekday: 'long', month: 'long', day: 'numeric' })}, ${dayEvents.length} activities${isToday ? ', today' : ''}`}
            >
              <span className="weekly-streak-day__name">{displayDate(day, { weekday: 'short' })}</span>
              <span className="weekly-streak-day__number">{displayDate(day, { day: 'numeric' })}</span>
              <span className="weekly-streak-day__markers" aria-hidden="true">
                {dayEvents.slice(0, 4).map((event) => (
                  <span key={`${event.event_type}-${event.reference_id}-${event.happened_at}`} className={`weekly-streak-marker weekly-streak-marker--${TYPE_META[event.event_type]?.className || 'quest'}`} />
                ))}
                {!dayEvents.length && <span className="weekly-streak-day__empty-dot" />}
              </span>
              {dayEvents.length > 4 && <span className="weekly-streak-day__extra">+{dayEvents.length - 4}</span>}
            </button>
          );
        })}
      </div>

      <div className="weekly-streak-calendar__legend" aria-label="Activity types">
        {Object.entries(TYPE_META).map(([key, meta]) => (
          <span key={key}><i className={`weekly-streak-marker weekly-streak-marker--${meta.className}`} />{meta.label}</span>
        ))}
      </div>

      <div className="weekly-streak-calendar__detail">
        <div className="weekly-streak-calendar__detail-title">
          <strong>{displayDate(selectedDay, { weekday: 'long', month: 'long', day: 'numeric' })}</strong>
          {selectedDay === today && <span>Today</span>}
        </div>
        {loading ? <div className="weekly-streak-calendar__empty">Syncing activity…</div> : error ? (
          <div className="weekly-streak-calendar__empty" role="status">{error} <button type="button" onClick={loadWeek}>Retry</button></div>
        ) : selectedEvents.length ? (
          <div className="weekly-streak-calendar__events">
            {selectedEvents.map((event, index) => (
              <div className={`weekly-streak-event weekly-streak-event--${TYPE_META[event.event_type]?.className || 'quest'}`} key={`${event.event_type}-${event.reference_id}-${event.happened_at}-${index}`}>
                <span className="weekly-streak-event__icon"><EventIcon event={event} /></span>
                <span className="weekly-streak-event__copy"><strong>{event.title}</strong><small>{TYPE_META[event.event_type]?.label} · {event.context}</small></span>
                <time>{new Intl.DateTimeFormat('en', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' }).format(new Date(event.happened_at))}</time>
              </div>
            ))}
          </div>
        ) : <div className="weekly-streak-calendar__empty">No completed activities recorded for this day.</div>}
      </div>
      {isCurrentWeek && <div className="weekly-streak-calendar__note">Activity markers come from recorded completions and claimed rewards.</div>}
    </HoloPanel>
  );
}
