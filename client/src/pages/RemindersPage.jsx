import React, { useState } from 'react';
import { AlarmClock, CalendarDays, Download, ExternalLink } from 'lucide-react';
import { HoloPanel } from '../components/common/HoloPanel.jsx';
import { buildReminderCalendarLinks, buildReminderIcs } from '../services/reminderExports.js';

function getLocalDateTime() {
  return new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

export function RemindersPage() {
  const [form, setForm] = useState({
    title: '',
    notes: '',
    dateTime: '',
    alertMinutes: '10',
  });
  const [status, setStatus] = useState('');
  const start = form.dateTime ? new Date(form.dateTime) : null;
  const validStart = start && !Number.isNaN(start.getTime());
  const links = validStart
    ? buildReminderCalendarLinks({ title: form.title || 'Shadow System Reminder', notes: form.notes, start })
    : null;

  const downloadAlarm = () => {
    if (!validStart || !form.title.trim()) return;
    const file = new Blob(
      [
        buildReminderIcs({
          title: form.title.trim(),
          notes: form.notes,
          start,
          alertMinutes: form.alertMinutes,
        }),
      ],
      { type: 'text/calendar;charset=utf-8' }
    );
    const url = URL.createObjectURL(file);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `shadow-reminder-${start.toISOString().slice(0, 10)}.ics`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus('Calendar alarm downloaded. Open the file in a calendar app and allow its notifications.');
  };

  const update = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setStatus('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <HoloPanel variant="glow">
        <div className="system-eyebrow">External Schedule Link</div>
        <h1 className="system-title" style={{ margin: '0 0 8px', fontSize: '1.45rem', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <AlarmClock size={22} color="var(--holo-blue)" /> Reminders &amp; Alarms
        </h1>
        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
          Create a calendar reminder and let your external calendar app deliver the alert.
        </p>
      </HoloPanel>

      <div className="grid-2">
        <HoloPanel>
          <h2 className="system-title" style={{ margin: '0 0 14px', fontSize: '1.08rem' }}>
            Schedule a reminder
          </h2>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              downloadAlarm();
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
          >
            <label style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Reminder title
              <input
                className="sys-input"
                required
                maxLength={120}
                value={form.title}
                onChange={(event) => update('title', event.target.value)}
                placeholder="e.g. Start today's quest"
              />
            </label>
            <label style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Date and time
              <input
                className="sys-input"
                type="datetime-local"
                required
                min={getLocalDateTime()}
                value={form.dateTime}
                onChange={(event) => update('dateTime', event.target.value)}
              />
            </label>
            <label style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Alert before
              <select
                className="sys-select"
                value={form.alertMinutes}
                onChange={(event) => update('alertMinutes', event.target.value)}
              >
                <option value="0">At the scheduled time</option>
                <option value="5">5 minutes before</option>
                <option value="10">10 minutes before</option>
                <option value="15">15 minutes before</option>
                <option value="30">30 minutes before</option>
                <option value="60">1 hour before</option>
              </select>
            </label>
            <label style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Notes (optional)
              <textarea
                className="sys-input"
                rows={3}
                maxLength={1000}
                value={form.notes}
                onChange={(event) => update('notes', event.target.value)}
                placeholder="What should you remember?"
              />
            </label>
            <button type="submit" className="sys-btn sys-btn--primary">
              <Download size={15} /> Download Calendar Alarm
            </button>
          </form>
        </HoloPanel>

        <HoloPanel>
          <h2 className="system-title" style={{ margin: '0 0 10px', fontSize: '1.08rem' }}>
            Open in an external app
          </h2>
          <p style={{ margin: '0 0 14px', color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
            Choose a provider to create the event. The downloaded .ics file includes an alarm at your selected lead time and can be imported into compatible calendar apps.
          </p>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <a
              className="sys-btn"
              href={links?.google || undefined}
              target="_blank"
              rel="noreferrer"
              aria-disabled={!links}
              onClick={(event) => !links && event.preventDefault()}
            >
              <CalendarDays size={15} /> Google Calendar <ExternalLink size={13} />
            </a>
            <a
              className="sys-btn"
              href={links?.outlook || undefined}
              target="_blank"
              rel="noreferrer"
              aria-disabled={!links}
              onClick={(event) => !links && event.preventDefault()}
            >
              <CalendarDays size={15} /> Outlook <ExternalLink size={13} />
            </a>
          </div>
          <div
            style={{
              marginTop: '18px',
              padding: '12px',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-secondary)',
              fontSize: '0.8rem',
              lineHeight: 1.6,
            }}
          >
            A browser cannot create a native phone alarm or notify you after it is closed. Import the alarm file into a calendar app that supports alerts, then allow that app to send notifications.
          </div>
          {status && <p role="status" style={{ margin: '12px 0 0', color: 'var(--holo-blue)', fontSize: '0.82rem' }}>{status}</p>}
        </HoloPanel>
      </div>
    </div>
  );
}
