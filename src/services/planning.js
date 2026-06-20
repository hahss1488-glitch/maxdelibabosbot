import { formatMoney } from '../utils/format.js';

const MONTHS = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];

export function todayIso() { return new Date().toISOString().slice(0, 10); }
export function addDays(date, days) { const d = new Date(`${date}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); }
export function monthTitle(year, month) { return `${MONTHS[month - 1]} ${year}`; }
export function daysInMonth(year, month) { return new Date(Date.UTC(year, month, 0)).getUTCDate(); }
export function parseYearMonth(value = todayIso()) { const [year, month] = String(value).split('-').map(Number); return { year, month }; }
export function previousMonth(year, month) { return month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 }; }
export function nextMonth(year, month) { return month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 }; }
export function decadeRange(dateIso = todayIso()) { const [year, month, day] = dateIso.split('-').map(Number); if (day <= 10) return { index: 1, start: `${year}-${String(month).padStart(2,'0')}-01`, end: `${year}-${String(month).padStart(2,'0')}-10` }; if (day <= 20) return { index: 2, start: `${year}-${String(month).padStart(2,'0')}-11`, end: `${year}-${String(month).padStart(2,'0')}-20` }; return { index: 3, start: `${year}-${String(month).padStart(2,'0')}-21`, end: `${year}-${String(month).padStart(2,'0')}-${String(daysInMonth(year, month)).padStart(2,'0')}` }; }

export function workDayType(settings, overrides, dateIso) {
  const forced = overrides[dateIso];
  if (['planned', 'extra', 'off'].includes(forced)) return forced;
  if (!settings.work_anchor_date) return 'off';
  const delta = Math.floor((new Date(`${dateIso}T00:00:00Z`) - new Date(`${settings.work_anchor_date}T00:00:00Z`)) / 86400000);
  const mod = ((delta % 4) + 4) % 4;
  return mod === 0 || mod === 1 ? 'planned' : 'off';
}

export function calculateDecadePlan(repo, user) {
  const settings = repo.settings(user.id);
  const overrides = repo.calendarOverrides(user.id);
  const range = decadeRange(todayIso());
  const earned = repo.totalBetweenDates(user.id, range.start, range.end);
  const decadeGoal = Number(settings.decade_goal || 0);
  const actualDays = new Set(repo.daysWithShifts(user.id, range.start.slice(0, 7)).map((row) => row.day));
  let cursor = range.start;
  let total = 0;
  let left = 0;
  while (cursor <= range.end) {
    const type = workDayType(settings, overrides, cursor);
    const isWork = type === 'planned' || type === 'extra' || actualDays.has(cursor);
    if (isWork) {
      total += 1;
      if (cursor >= todayIso()) left += 1;
    }
    cursor = addDays(cursor, 1);
  }
  const remaining = Math.max(0, decadeGoal - earned);
  const avgPerShift = decadeGoal > 0 ? Math.ceil(decadeGoal / Math.max(1, total)) : 0;
  const neededPerShift = remaining > 0 ? Math.ceil(remaining / Math.max(1, left)) : 0;
  return { ...range, decadeGoal, earned, remaining, totalShifts: total, shiftsLeft: left, avgPerShift, neededPerShift };
}

export function buildGoalText(repo, user) {
  const plan = calculateDecadePlan(repo, user);
  const settings = repo.settings(user.id);
  const dailyGoal = Number(settings.daily_goal || 0);
  const activeShift = repo.activeShift(user.id);
  const shiftTotal = activeShift ? repo.shiftSummary(activeShift.id).total : 0;
  const shiftGoal = Number(activeShift?.shift_target || dailyGoal || plan.neededPerShift || 0);
  const percent = plan.decadeGoal > 0 ? Math.min(200, Math.round((plan.earned * 100) / plan.decadeGoal)) : 0;
  return [
    `🎯 Цели`,
    `Декада ${plan.index}: ${plan.start} — ${plan.end}`,
    `Декадная цель: ${plan.decadeGoal ? formatMoney(plan.decadeGoal) : 'не задана'}`,
    `Сделано: ${formatMoney(plan.earned)} (${percent}%)`,
    `Осталось: ${formatMoney(plan.remaining)}`,
    `Рабочих смен: всего ${plan.totalShifts}, осталось ${plan.shiftsLeft}`,
    `Нужно на смену: ${formatMoney(plan.neededPerShift)}`,
    `Ежедневная цель: ${dailyGoal ? formatMoney(dailyGoal) : 'не задана'}`,
    `Текущая смена: ${formatMoney(shiftTotal)} / ${shiftGoal ? formatMoney(shiftGoal) : '—'}`,
  ].join('\n');
}
