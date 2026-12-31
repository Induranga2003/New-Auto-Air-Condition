/**
 * Shared Sri Lanka (Asia/Colombo) business hours & live status helpers
 * used by both the public website and the Admin Dashboard.
 */

export function getColomboNow() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const dateStr = `${map.year}-${map.month}-${map.day}`;
  const hour = parseInt(map.hour, 10) % 24;
  const minute = parseInt(map.minute, 10);
  const weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const dayOfWeek = weekdayMap[map.weekday] ?? new Date(`${dateStr}T00:00:00`).getDay();
  return {
    dateStr,
    dayOfWeek,
    hour,
    minute,
    totalMinutes: hour * 60 + minute,
  };
}

export function timeToMinutes(timeStr) {
  if (!timeStr) return 0;
  const [h = '0', m = '0'] = String(timeStr).split(':');
  return parseInt(h, 10) * 60 + parseInt(m, 10);
}

export function formatTime12h(timeStr) {
  if (!timeStr) return '';
  const [hRaw = '0', mRaw = '00'] = String(timeStr).split(':');
  let h = parseInt(hRaw, 10);
  const m = mRaw.padStart(2, '0').slice(0, 2);
  const suffix = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${suffix}`;
}

export function formatDateReadable(isoDate) {
  if (!isoDate) return '';
  try {
    return new Intl.DateTimeFormat('en-LK', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(`${isoDate}T00:00:00`));
  } catch {
    return isoDate;
  }
}

/**
 * Summarizes weekly hours into a compact string like:
 * "Mon–Sat: 8:30 AM – 5:00 PM · Closed Sun & Poya Days"
 */
export function buildHoursSummary(hoursRows = [], settings = {}) {
  if (settings?.hours_summary_override && settings.hours_summary_override.trim()) {
    return settings.hours_summary_override.trim();
  }

  const ordered = [...hoursRows].sort((a, b) => (a.sort_order ?? a.day_of_week) - (b.sort_order ?? b.day_of_week));
  const openDays = ordered.filter((d) => d.is_open && !(settings?.closed_on_sundays && d.day_of_week === 0));
  const closedDays = ordered.filter((d) => !d.is_open || (settings?.closed_on_sundays && d.day_of_week === 0));

  if (!openDays.length) {
    return 'Workshop temporarily closed';
  }

  // Group contiguous open days sharing the same open/close times
  const groups = [];
  for (const day of openDays) {
    const sig = `${day.open_time}-${day.close_time}`;
    const last = groups[groups.length - 1];
    if (last && last.sig === sig) {
      last.days.push(day);
    } else {
      groups.push({ sig, open: day.open_time, close: day.close_time, days: [day] });
    }
  }

  const scheduleParts = groups.map((g) => {
    const label =
      g.days.length > 2
        ? `${g.days[0].short_name}–${g.days[g.days.length - 1].short_name}`
        : g.days.map((d) => d.short_name).join(', ');
    return `${label}: ${formatTime12h(g.open)} – ${formatTime12h(g.close)}`;
  });

  const closedParts = [];
  if (settings?.closed_on_sundays || closedDays.some((d) => d.day_of_week === 0)) {
    closedParts.push('Sun');
  }
  const otherClosed = closedDays.filter((d) => d.day_of_week !== 0).map((d) => d.short_name);
  closedParts.push(...otherClosed);
  if (settings?.closed_on_poya_days !== false) {
    closedParts.push('Poya Days');
  }

  const closedText = closedParts.length ? ` · Closed ${closedParts.join(' & ')}` : '';
  return `${scheduleParts.join(' · ')}${closedText}`;
}

/**
 * Evaluates current workshop status right now in Asia/Colombo time.
 */
export function evaluateCurrentStatus(hoursRows = [], settings = {}) {
  const now = getColomboNow();

  if (settings?.temp_closed) {
    const until = settings.temp_closure_until ? ` until ${formatDateReadable(settings.temp_closure_until)}` : '';
    return {
      isOpen: false,
      code: 'temp_closed',
      label: 'Temporarily Closed',
      detail: settings.temp_closure_title || `Closed${until}`,
    };
  }

  if (settings?.closed_on_poya_days && settings?.next_poya_date && settings.next_poya_date === now.dateStr) {
    return {
      isOpen: false,
      code: 'poya_closed',
      label: 'Closed Today (Poya Day)',
      detail: settings.poya_notice || 'Closed on Poya Days',
    };
  }

  if (settings?.closed_on_sundays && now.dayOfWeek === 0) {
    return {
      isOpen: false,
      code: 'sunday_closed',
      label: 'Closed Today (Sunday)',
      detail: 'Reopens Monday at 8:30 AM',
    };
  }

  const todayRow = hoursRows.find((d) => Number(d.day_of_week) === now.dayOfWeek);
  if (!todayRow || !todayRow.is_open) {
    return {
      isOpen: false,
      code: 'day_closed',
      label: `Closed (${todayRow?.day_name || 'Today'})`,
      detail: todayRow?.note || 'Closed today',
    };
  }

  const openMin = timeToMinutes(todayRow.open_time);
  const closeMin = timeToMinutes(todayRow.close_time);

  if (now.totalMinutes >= openMin && now.totalMinutes < closeMin) {
    return {
      isOpen: true,
      code: 'open',
      label: 'Open Now',
      detail: `Open until ${formatTime12h(todayRow.close_time)}`,
    };
  }

  if (now.totalMinutes < openMin) {
    return {
      isOpen: false,
      code: 'before_hours',
      label: 'Closed Now',
      detail: `Opens today at ${formatTime12h(todayRow.open_time)}`,
    };
  }

  return {
    isOpen: false,
    code: 'after_hours',
    label: 'Closed for Today',
    detail: `Closed at ${formatTime12h(todayRow.close_time)}`,
  };
}
