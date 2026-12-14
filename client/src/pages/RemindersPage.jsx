import React, { useEffect, useState } from 'react';
import { AlarmClock, CalendarDays, Download, ExternalLink, Trash2 } from 'lucide-react';
import { HoloPanel } from '../components/common/HoloPanel.jsx';
import { buildReminderCalendarLinks, buildReminderIcs } from '../services/reminderExports.js';
import { api } from '../services/apiClient.js';
import { istDateTimeInputToIso, toIstDateTimeInput } from '../services/istDateTime.js';

export function RemindersPage() {
  const [form, setForm] = useState({ title: '', notes: '', dateTime: '', alertMinutes: '10' });
  const [reminders, setReminders] = useState([]);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const loadReminders = async () => {
    try { setReminders(await api.get('/notifications/scheduled')); } catch { /* offline */ }
  };
  useEffect(() => { void loadReminders(); }, []);

  const start = form.dateTime ? new Date(istDateTimeInputToIso(form.dateTime)) : null;
  const validStart = start && !Number.isNaN(start.getTime());
  const links = validStart
    ? buildReminderCalendarLinks({ title: form.title || 'Soul Society Reminder', notes: form.notes, start })
    : null;

  const saveReminder = async (event) => {
    event.preventDefault();
    setBusy(true); setStatus('');
    try {
      await api.post('/notifications/scheduled', {
        title: form.title.trim(), notes: form.notes,
        dueAt: istDateTimeInputToIso(form.dateTime), reminderMinutes: Number(form.alertMinutes),
      });
      setForm({ title: '', notes: '', dateTime: '', alertMinutes: '10' });
      await loadReminders();
      setStatus('Reminder saved. The app will send a browser push alert at the selected lead time.');
    } catch (error) { setStatus(error.message || 'Could not save reminder.'); }
    finally { setBusy(false); }
  };

  const dismissReminder = async (id) => {
    try {
      await api.post(`/notifications/scheduled/${id}/dismiss`, {});
      setReminders((current) => current.map((item) => item.id === id ? { ...item, dismissed_at: new Date().toISOString() } : item));
    } catch (error) { setStatus(error.message || 'Could not dismiss reminder.'); }
  };

  const downloadAlarm = () => {
    if (!validStart || !form.title.trim()) return;
    const file = new Blob([buildReminderIcs({ title: form.title.trim(), notes: form.notes, start, alertMinutes: form.alertMinutes })], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(file);
    const anchor = document.createElement('a'); anchor.href = url;
    anchor.download = `soul-society-reminder-${start.toISOString().slice(0, 10)}.ics`; anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus('Calendar alarm downloaded. Import it into your calendar app to use that app’s alerts too.');
  };

  const update = (key, value) => { setForm((current) => ({ ...current, [key]: value })); setStatus(''); };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <HoloPanel variant="glow">
        <div className="system-eyebrow">Push Schedule &amp; External Calendar</div>
        <h1 className="system-title" style={{ margin: '0 0 8px', fontSize: '1.45rem', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <AlarmClock size={22} color="var(--holo-blue)" /> Reminders &amp; Alarms
        </h1>
        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
          Save reminders for server-scheduled browser push, or export them to a calendar app. Date and time use IST.
        </p>
      </HoloPanel>

      <div className="grid-2">
        <HoloPanel>
          <h2 className="system-title" style={{ margin: '0 0 14px', fontSize: '1.08rem' }}>Schedule a reminder</h2>
          <form onSubmit={saveReminder} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <label style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Reminder title
              <input className="sys-input" required maxLength={120} value={form.title} onChange={(e) => update('title', e.target.value)} placeholder="e.g. Start today's quest" />
            </label>
            <label style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Date and time (IST)
              <input className="sys-input" type="datetime-local" required min={toIstDateTimeInput(new Date())} value={form.dateTime} onChange={(e) => update('dateTime', e.target.value)} />
            </label>
            <label style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Alert before
              <select className="sys-select" value={form.alertMinutes} onChange={(e) => update('alertMinutes', e.target.value)}>
                <option value="0">At the scheduled time</option><option value="5">5 minutes before</option><option value="10">10 minutes before</option><option value="15">15 minutes before</option><option value="30">30 minutes before</option><option value="60">1 hour before</option><option value="1440">1 day before</option>
              </select>
            </label>
            <label style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Notes (optional)
              <textarea className="sys-input" rows={3} maxLength={1000} value={form.notes} onChange={(e) => update('notes', e.target.value)} placeholder="What should you remember?" />
            </label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="submit" className="sys-btn sys-btn--primary" disabled={busy}><AlarmClock size={15} /> Save Push Reminder</button>
              <button type="button" className="sys-btn" disabled={!validStart || !form.title.trim()} onClick={downloadAlarm}><Download size={15} /> Export .ics</button>
            </div>
          </form>
          {status && <p role="status" style={{ margin: '12px 0 0', color: 'var(--holo-blue)', fontSize: '0.82rem' }}>{status}</p>}
        </HoloPanel>

        <HoloPanel>
          <h2 className="system-title" style={{ margin: '0 0 10px', fontSize: '1.08rem' }}>Calendar apps</h2>
          <p style={{ margin: '0 0 14px', color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
            Add the same event to Google Calendar or Outlook. These external alerts are a useful backup for browser push.
          </p>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <a className="sys-btn" href={links?.google || undefined} target="_blank" rel="noreferrer" aria-disabled={!links} onClick={(e) => !links && e.preventDefault()}><CalendarDays size={15} /> Google Calendar <ExternalLink size={13} /></a>
            <a className="sys-btn" href={links?.outlook || undefined} target="_blank" rel="noreferrer" aria-disabled={!links} onClick={(e) => !links && e.preventDefault()}><CalendarDays size={15} /> Outlook <ExternalLink size={13} /></a>
          </div>
          <p style={{ marginTop: 18, padding: 12, border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)', fontSize: '.8rem', lineHeight: 1.6 }}>
            Enable Browser Push in Settings and allow notifications on each device. The app checks schedules every 30 seconds; operating system battery restrictions can delay delivery.
          </p>
        </HoloPanel>
      </div>

      <HoloPanel>
        <h2 className="system-title" style={{ margin: '0 0 12px', fontSize: '1.08rem' }}>Your scheduled reminders</h2>
        <div style={{ display: 'grid', gap: 8 }}>
          {reminders.map((item) => (
            <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', padding: 12, border: '1px solid var(--border-subtle)', borderRadius: 8, opacity: item.dismissed_at ? .55 : 1 }}>
              <div><strong>{item.title}</strong><div style={{ color: 'var(--text-secondary)', fontSize: '.78rem', marginTop: 4 }}>{new Date(item.due_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST · {item.delivered_at ? 'Alert sent' : item.dismissed_at ? 'Dismissed' : `${item.reminder_minutes} min lead`}</div>{item.notes && <div style={{ color: 'var(--text-secondary)', fontSize: '.8rem', marginTop: 4 }}>{item.notes}</div>}</div>
              {!item.dismissed_at && !item.delivered_at && <button type="button" className="sys-btn" onClick={() => dismissReminder(item.id)} aria-label={`Dismiss ${item.title}`}><Trash2 size={15} /> Cancel</button>}
            </div>
          ))}
          {reminders.length === 0 && <p style={{ color: 'var(--text-secondary)', margin: 0 }}>No reminders scheduled yet.</p>}
        </div>
      </HoloPanel>
    </div>
  );
}
