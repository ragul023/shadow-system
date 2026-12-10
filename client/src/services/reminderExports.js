function formatUtcDate(date) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function escapeCalendarText(value) {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function buildReminderCalendarLinks({ title, notes, start }) {
  const end = new Date(start.getTime() + 15 * 60 * 1000);
  const details = notes ? `${notes}\n\nCreated with Shadow System.` : 'Created with Shadow System.';
  const dates = `${formatUtcDate(start)}/${formatUtcDate(end)}`;

  return {
    google: `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${dates}&details=${encodeURIComponent(details)}`,
    outlook: `https://outlook.live.com/calendar/0/deeplink/compose?subject=${encodeURIComponent(title)}&startdt=${encodeURIComponent(start.toISOString())}&enddt=${encodeURIComponent(end.toISOString())}&body=${encodeURIComponent(details)}`,
  };
}

export function buildReminderIcs({ title, notes, start, alertMinutes }) {
  const end = new Date(start.getTime() + 15 * 60 * 1000);
  const minutes = Math.max(0, Math.trunc(Number(alertMinutes) || 0));
  const description = escapeCalendarText(notes || title);
  const uid = `${Date.now()}-${Math.random().toString(36).slice(2)}@shadow-system`;

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Shadow System//Reminders//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${formatUtcDate(new Date())}`,
    `DTSTART:${formatUtcDate(start)}`,
    `DTEND:${formatUtcDate(end)}`,
    `SUMMARY:${escapeCalendarText(title)}`,
    `DESCRIPTION:${description}`,
    'BEGIN:VALARM',
    `TRIGGER:${minutes ? `-PT${minutes}M` : 'PT0S'}`,
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeCalendarText(title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}
