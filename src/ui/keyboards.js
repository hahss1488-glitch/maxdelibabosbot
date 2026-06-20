import { SERVICES } from '../config/services.js';
import { formatMoney, plainServiceName } from '../utils/format.js';
import { currentPrice } from '../services/business.js';
import { daysInMonth, monthTitle, nextMonth, previousMonth, workDayType } from '../services/planning.js';

export function mainKeyboard(mx, hasShift = false) {
  return mx.keyboard([
    [mx.button(hasShift ? '📊 Сводка' : '▶️ Начать смену', hasShift ? 'shift_summary' : 'shift_start'), mx.button(hasShift ? '⏹ Закрыть' : '🎯 Цели', hasShift ? 'shift_close' : 'goals')],
    [mx.button('🚘 Машины и услуги', 'cars_menu'), mx.button('🧾 Все услуги', 'services')],
    [mx.button('💰 Прайс', 'price'), mx.button('🗓️ Календарь', 'calendar')],
    [mx.button('👤 Профиль', 'profile'), mx.button('❓ FAQ', 'faq')],
  ]);
}

export function carsKeyboard(mx, cars = []) {
  const rows = cars.map((car) => [mx.button(`🚘 ${car.car_number} · ${formatMoney(car.total_amount)}`, `car_${car.id}`)]);
  rows.push([mx.button('➕ Добавить машину', 'car_add')]);
  rows.push([mx.button('🔙 В меню', 'back')]);
  return mx.keyboard(rows);
}

function visibleServices() {
  return Object.entries(SERVICES)
    .map(([id, service]) => ({ id: Number(id), ...service }))
    .filter((service) => !service.hidden)
    .sort((a, b) => Number(a.priority || 999) - Number(b.priority || 999) || Number(a.order || 999) - Number(b.order || 999));
}

export function servicesKeyboard(mx, { page = 0, selectedCarId = 0, priceMode = 'day' } = {}) {
  const services = visibleServices();
  const perPage = 10;
  const maxPage = Math.max(Math.ceil(services.length / perPage) - 1, 0);
  const safePage = Math.min(Math.max(Number(page) || 0, 0), maxPage);
  const suffix = selectedCarId ? `_car_${selectedCarId}` : '';
  const rows = [];

  for (const service of services.slice(safePage * perPage, safePage * perPage + perPage)) {
    const label = service.kind === 'group'
      ? plainServiceName(service.name)
      : service.kind === 'distance'
        ? `${plainServiceName(service.name)} · ${service.rate_per_km || 0}₽/км`
        : `${plainServiceName(service.name)} · ${formatMoney(currentPrice(service.id, priceMode))}`;
    rows.push([mx.button(label, `svc_${service.id}_p_${safePage}${suffix}`)]);
  }

  const nav = [];
  if (safePage > 0) nav.push(mx.button('⬅️ Назад', `services_p_${safePage - 1}${suffix}`));
  if (safePage < maxPage) nav.push(mx.button('Вперёд ➡️', `services_p_${safePage + 1}${suffix}`));
  if (nav.length) rows.push(nav);

  rows.push([mx.button('🔎 Поиск услуги', `svc_search${suffix}`), mx.button('🚘 Машины', 'cars_menu')]);
  rows.push([mx.button('🏠 В меню', 'back')]);
  return mx.keyboard(rows);
}

export function groupServicesKeyboard(mx, groupService, { selectedCarId = 0, priceMode = 'day' } = {}) {
  const suffix = selectedCarId ? `_car_${selectedCarId}` : '';
  const rows = [];
  for (const childId of groupService.children || []) {
    const child = SERVICES[childId];
    if (!child) continue;
    rows.push([mx.button(`${plainServiceName(child.name)} · ${formatMoney(currentPrice(childId, priceMode))}`, `svc_${childId}${suffix}`)]);
  }
  rows.push([mx.button('⬅️ Назад к услугам', `services${suffix}`)]);
  return mx.keyboard(rows);
}

export function serviceSearchResultsKeyboard(mx, matches, { selectedCarId = 0, priceMode = 'day' } = {}) {
  const suffix = selectedCarId ? `_car_${selectedCarId}` : '';
  const rows = matches.slice(0, 12).map((service) => [
    mx.button(`${plainServiceName(service.name)} · ${formatMoney(currentPrice(service.id, priceMode))}`, `svc_${service.id}${suffix}`),
  ]);
  rows.push([mx.button('🔎 Новый поиск', `svc_search${suffix}`), mx.button('🧾 Все услуги', `services${suffix}`)]);
  return mx.keyboard(rows);
}

export function priceModeKeyboard(mx, currentMode) {
  return mx.keyboard([
    [mx.button(`${currentMode === 'day' ? '✅ ' : ''}Дневной прайс`, 'price_mode_day')],
    [mx.button(`${currentMode === 'night' ? '✅ ' : ''}Ночной прайс`, 'price_mode_night')],
    [mx.button('🔙 В меню', 'back')],
  ]);
}

export function goalsKeyboard(mx) {
  return mx.keyboard([
    [mx.button('🎯 Задать цель декады', 'goal_set_decade')],
    [mx.button('📍 Задать цель смены', 'goal_set_daily')],
    [mx.button('🔄 Пересчитать цель смены', 'goal_refresh_shift')],
    [mx.button('🔙 В меню', 'back')],
  ]);
}

export function calendarKeyboard(mx, { year, month, settings, overrides }) {
  const prev = previousMonth(year, month);
  const next = nextMonth(year, month);
  const rows = [
    [mx.button('◀️', `calendar_${prev.year}_${prev.month}`), mx.button(monthTitle(year, month), 'noop'), mx.button('▶️', `calendar_${next.year}_${next.month}`)],
    ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((day) => mx.button(day, 'noop')),
  ];
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay() || 7;
  let day = 1;
  const total = daysInMonth(year, month);
  for (let week = 0; week < 6 && day <= total; week += 1) {
    const row = [];
    for (let dow = 1; dow <= 7; dow += 1) {
      if ((week === 0 && dow < first) || day > total) row.push(mx.button(' ', 'noop'));
      else {
        const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const type = workDayType(settings, overrides, iso);
        const icon = type === 'planned' ? '🔴' : type === 'extra' ? '🟡' : '⚪';
        row.push(mx.button(`${icon}${String(day).padStart(2, '0')}`, `calendar_day_${iso}`));
        day += 1;
      }
    }
    rows.push(row);
  }
  rows.push([mx.button('📌 Сегодня = базовый день 2/2', 'calendar_anchor_today')]);
  rows.push([mx.button('🔙 В меню', 'back')]);
  return mx.keyboard(rows);
}
