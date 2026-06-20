import { SERVICES } from '../config/services.js';
import { config } from '../config/index.js';
import { applyServices, buildPriceText, buildSummary, currentPrice } from '../services/business.js';
import { validateCarNumber, formatMoney, plainServiceName } from '../utils/format.js';
import {
  carsKeyboard,
  groupServicesKeyboard,
  mainKeyboard,
  priceModeKeyboard,
  goalsKeyboard,
  calendarKeyboard,
  serviceSearchResultsKeyboard,
  servicesKeyboard,
} from '../ui/keyboards.js';
import { buildGoalText, parseYearMonth, todayIso } from '../services/planning.js';

function textOf(ctx) {
  return ctx.message?.body?.text || '';
}

function chatIdOf(ctx) {
  return ctx.chatId || ctx.message?.recipient?.chat_id || ctx.message?.body?.mid;
}

async function ensure(ctx, repo, mx) {
  const sourceUser = ctx.user || ctx.message?.sender || ctx.callback?.user || {};
  const user = repo.ensureUser(sourceUser);
  if (repo.isBanned(user.max_user_id)) {
    await mx.send(chatIdOf(ctx), '⛔ Доступ заблокирован.');
    return null;
  }
  return user;
}

function isAdmin(user) {
  return config.adminIds.has(Number(user.max_user_id));
}

function parseCarId(payload) {
  const match = String(payload).match(/_car_(\d+)/);
  return match ? Number(match[1]) : 0;
}

function parsePage(payload) {
  const match = String(payload).match(/_p_(\d+)/);
  return match ? Number(match[1]) : 0;
}

function parseServiceId(payload) {
  const match = String(payload).match(/^svc_(\d+)/);
  return match ? Number(match[1]) : 0;
}

function menuKeyboard(repo, mx, user) {
  return mainKeyboard(mx, !!repo.activeShift(user.id), isAdmin(user));
}

async function sendMain(ctx, repo, mx, user, text = 'Главное меню:') {
  return mx.send(chatIdOf(ctx), text, { keyboard: menuKeyboard(repo, mx, user) });
}

async function sendCarsMenu(ctx, repo, mx, user) {
  const shift = repo.activeShift(user.id) || repo.startShift(user.id);
  const cars = repo.listCars(shift.id);
  return mx.send(chatIdOf(ctx), '🚘 Машины текущей смены\n\nВыберите машину или добавьте новую:', {
    keyboard: carsKeyboard(mx, cars),
  });
}

async function sendServicesPage(ctx, repo, mx, user, { page = 0, selectedCarId = 0 } = {}) {
  const settings = repo.settings(user.id);
  const car = selectedCarId ? repo.carById(selectedCarId) : null;
  const title = car
    ? `🧾 ${car.car_number}: выберите услугу`
    : '🧾 Полный список услуг. После выбора бот попросит номер машины.';
  return mx.send(chatIdOf(ctx), title, { keyboard: servicesKeyboard(mx, { page, selectedCarId, priceMode: settings.price_mode }) });
}


async function sendCalendar(ctx, repo, mx, user, yearMonth = todayIso().slice(0, 7)) {
  const { year, month } = parseYearMonth(`${yearMonth}-01`);
  const settings = repo.settings(user.id);
  const overrides = repo.calendarOverrides(user.id);
  return mx.send(chatIdOf(ctx), `🗓️ Календарь ${year}-${String(month).padStart(2, '0')}\n🔴 основная · 🟡 доп. · ⚪ выходной\nНажатие на день переключает: авто → основная → доп. → выходной → авто.`, {
    keyboard: calendarKeyboard(mx, { year, month, settings, overrides }),
  });
}

function nextDayOverride(current) {
  if (!current) return 'planned';
  if (current === 'planned') return 'extra';
  if (current === 'extra') return 'off';
  return 'auto';
}

async function addServiceToCar(ctx, repo, mx, user, carId, serviceId) {
  const service = SERVICES[serviceId];
  const car = repo.carById(carId);
  if (!service || !car) {
    return mx.send(chatIdOf(ctx), '⚠️ Не нашёл машину или услугу. Откройте меню машин ещё раз.', {
      keyboard: carsKeyboard(mx, []),
    });
  }

  if (service.kind === 'distance') {
    repo.setState(user.max_user_id, 'await_distance_km', { serviceId, carId });
    return mx.send(chatIdOf(ctx), `Введите километраж для услуги: ${service.name}`);
  }

  const price = currentPrice(serviceId, repo.settings(user.id).price_mode);
  repo.addService(car.id, { id: serviceId, name: plainServiceName(service.name) }, price, 1);
  return mx.send(chatIdOf(ctx), `✅ ${car.car_number}: ${service.name} — ${formatMoney(price)}`, {
    keyboard: servicesKeyboard(mx, { selectedCarId: car.id, priceMode: repo.settings(user.id).price_mode }),
  });
}

function findServices(query) {
  const needle = String(query || '').trim().toLowerCase();
  if (!needle) return [];
  return Object.entries(SERVICES)
    .map(([id, service]) => ({ id: Number(id), ...service }))
    .filter((service) => !service.hidden && service.kind !== 'group')
    .filter((service) => plainServiceName(service.name).toLowerCase().includes(needle))
    .slice(0, 12);
}

async function handleStatefulText(ctx, repo, mx, user, text, state) {
  if (state.state === 'await_car_only') {
    const [ok, carNumber, error] = validateCarNumber(text);
    if (!ok) return mx.send(chatIdOf(ctx), error);
    const shift = repo.activeShift(user.id) || repo.startShift(user.id);
    const car = repo.addCar(shift.id, carNumber);
    repo.clearState(user.max_user_id);
    return mx.send(chatIdOf(ctx), `✅ Машина ${car.car_number} добавлена. Теперь выберите услугу:`, {
      keyboard: servicesKeyboard(mx, { selectedCarId: car.id, priceMode: repo.settings(user.id).price_mode }),
    });
  }

  if (state.state === 'await_car_for_service') {
    const [ok, carNumber, error] = validateCarNumber(text);
    if (!ok) return mx.send(chatIdOf(ctx), error);
    const shift = repo.activeShift(user.id) || repo.startShift(user.id);
    const car = repo.addCar(shift.id, carNumber);
    repo.clearState(user.max_user_id);
    return addServiceToCar(ctx, repo, mx, user, car.id, state.data.serviceId);
  }

  if (state.state === 'await_service_search') {
    const selectedCarId = Number(state.data.selectedCarId || 0);
    const matches = findServices(text);
    repo.clearState(user.max_user_id);
    if (!matches.length) {
      return mx.send(chatIdOf(ctx), 'Ничего не нашёл. Попробуйте другое слово.', {
        keyboard: servicesKeyboard(mx, { selectedCarId, priceMode: repo.settings(user.id).price_mode }),
      });
    }
    return mx.send(chatIdOf(ctx), `🔎 Найдено услуг: ${matches.length}`, {
      keyboard: serviceSearchResultsKeyboard(mx, matches, {
        selectedCarId,
        priceMode: repo.settings(user.id).price_mode,
      }),
    });
  }

  if (state.state === 'await_distance_km') {
    const km = Number(String(text).replace(',', '.'));
    if (!Number.isFinite(km) || km <= 0) return mx.send(chatIdOf(ctx), 'Введите километраж числом, например: 12');
    const service = SERVICES[state.data.serviceId];
    const car = repo.carById(state.data.carId);
    const price = Math.round(km * Number(service.rate_per_km || 0));
    repo.addService(car.id, { id: state.data.serviceId, name: `${plainServiceName(service.name)} — ${km} км` }, price, 1);
    repo.clearState(user.max_user_id);
    return mx.send(chatIdOf(ctx), `✅ ${car.car_number}: ${service.name}, ${km} км — ${formatMoney(price)}`, {
      keyboard: servicesKeyboard(mx, { selectedCarId: car.id, priceMode: repo.settings(user.id).price_mode }),
    });
  }


  if (state.state === 'await_decade_goal') {
    const goal = Number(String(text).replace(/\s+/g, ''));
    if (!Number.isFinite(goal) || goal < 0) return mx.send(chatIdOf(ctx), 'Введите сумму числом, например: 50000');
    repo.setDecadeGoal(user.id, goal);
    repo.clearState(user.max_user_id);
    return mx.send(chatIdOf(ctx), buildGoalText(repo, user), { keyboard: goalsKeyboard(mx) });
  }

  if (state.state === 'await_daily_goal') {
    const goal = Number(String(text).replace(/\s+/g, ''));
    if (!Number.isFinite(goal) || goal < 0) return mx.send(chatIdOf(ctx), 'Введите сумму числом, например: 8000');
    repo.setDailyGoal(user.id, goal);
    const activeShift = repo.activeShift(user.id);
    if (activeShift) repo.setShiftTarget(activeShift.id, goal);
    repo.clearState(user.max_user_id);
    return mx.send(chatIdOf(ctx), buildGoalText(repo, user), { keyboard: goalsKeyboard(mx) });
  }

  return null;
}

export function registerHandlers(bot, repo, mx, logger) {
  bot.command(['start', 'menu'], async (ctx) => {
    const user = await ensure(ctx, repo, mx);
    if (!user) return;
    await mx.send(
      chatIdOf(ctx),
      '🚗 Бот учёта услуг MAX\n\nМожно работать через кнопки: добавить машину → выбрать услугу из полного списка. Быстрый ввод тоже сохранён: B964AH797 пров запр2.',
      { keyboard: menuKeyboard(repo, mx, user) },
    );
  });

  bot.on('message_created', async (ctx, next) => {
    const text = textOf(ctx);
    if (!text || text.startsWith('/')) return next();
    const user = await ensure(ctx, repo, mx);
    if (!user) return;

    const state = repo.getState(user.max_user_id);
    const stateResult = await handleStatefulText(ctx, repo, mx, user, text, state);
    if (stateResult) return;

    const result = applyServices(repo, user, text);
    await mx.send(chatIdOf(ctx), result.text, { keyboard: menuKeyboard(repo, mx, user) });
  });

  bot.action(/.*/, async (ctx) => {
    const payload = ctx.callback?.payload || '';
    const user = await ensure(ctx, repo, mx);
    if (!user) return;
    await mx.answer(ctx.callback.callback_id, { text: 'Принято' }).catch(() => {});

    if (payload === 'back') return sendMain(ctx, repo, mx, user);
    if (payload === 'shift_start') {
      const shift = repo.startShift(user.id);
      const settings = repo.settings(user.id);
      if (Number(settings.daily_goal || 0) > 0) repo.setShiftTarget(shift.id, Number(settings.daily_goal));
      return sendMain(ctx, repo, mx, user, '✅ Смена начата.');
    }
    if (payload === 'shift_summary') {
      return mx.send(chatIdOf(ctx), buildSummary(repo, user), { keyboard: menuKeyboard(repo, mx, user) });
    }
    if (payload === 'shift_close') {
      const summary = buildSummary(repo, user);
      repo.closeShift(user.id);
      return mx.send(chatIdOf(ctx), `${summary}\n\n⏹ Смена закрыта.`, { keyboard: menuKeyboard(repo, mx, user) });
    }
    if (payload === 'cars_menu') return sendCarsMenu(ctx, repo, mx, user);
    if (payload === 'car_add') {
      repo.setState(user.max_user_id, 'await_car_only', {});
      return mx.send(chatIdOf(ctx), 'Введите номер машины, например: А123ВС797');
    }
    if (payload.startsWith('car_')) {
      const carId = Number(payload.replace('car_', ''));
      return sendServicesPage(ctx, repo, mx, user, { selectedCarId: carId });
    }
    if (payload === 'services' || payload.startsWith('services_car_') || payload.startsWith('services_p_')) {
      return sendServicesPage(ctx, repo, mx, user, { page: parsePage(payload), selectedCarId: parseCarId(payload) });
    }
    if (payload.startsWith('svc_search')) {
      const selectedCarId = parseCarId(payload);
      repo.setState(user.max_user_id, 'await_service_search', { selectedCarId });
      return mx.send(chatIdOf(ctx), 'Введите часть названия услуги для поиска:');
    }
    if (payload.startsWith('svc_')) {
      const serviceId = parseServiceId(payload);
      const service = SERVICES[serviceId];
      const selectedCarId = parseCarId(payload);
      if (!service) return mx.send(chatIdOf(ctx), '⚠️ Услуга не найдена.');
      if (service.kind === 'group') {
        return mx.send(chatIdOf(ctx), `Выберите подуслугу: ${service.name}`, {
          keyboard: groupServicesKeyboard(mx, service, { selectedCarId, priceMode: repo.settings(user.id).price_mode }),
        });
      }
      if (selectedCarId) return addServiceToCar(ctx, repo, mx, user, selectedCarId, serviceId);
      repo.setState(user.max_user_id, 'await_car_for_service', { serviceId });
      return mx.send(chatIdOf(ctx), `Введите номер авто для услуги: ${service.name}`);
    }
    if (payload === 'price') {
      return mx.send(chatIdOf(ctx), buildPriceText(), { keyboard: priceModeKeyboard(mx, repo.settings(user.id).price_mode) });
    }
    if (payload === 'price_mode_day' || payload === 'price_mode_night') {
      repo.setPriceMode(user.id, payload.endsWith('night') ? 'night' : 'day');
      return mx.send(chatIdOf(ctx), `✅ Прайс переключён: ${payload.endsWith('night') ? 'ночной' : 'дневной'}`, { keyboard: priceModeKeyboard(mx, repo.settings(user.id).price_mode) });
    }
    if (payload === 'goals') {
      return mx.send(chatIdOf(ctx), buildGoalText(repo, user), { keyboard: goalsKeyboard(mx) });
    }
    if (payload === 'goal_set_decade') {
      repo.setState(user.max_user_id, 'await_decade_goal', {});
      return mx.send(chatIdOf(ctx), 'Введите цель декады суммой в рублях, например: 50000');
    }
    if (payload === 'goal_set_daily') {
      repo.setState(user.max_user_id, 'await_daily_goal', {});
      return mx.send(chatIdOf(ctx), 'Введите цель смены суммой в рублях, например: 8000');
    }
    if (payload === 'goal_refresh_shift') {
      const activeShift = repo.activeShift(user.id);
      if (activeShift) {
        const settings = repo.settings(user.id);
        const target = Number(settings.daily_goal || 0) || 0;
        repo.setShiftTarget(activeShift.id, target);
      }
      return mx.send(chatIdOf(ctx), buildGoalText(repo, user), { keyboard: goalsKeyboard(mx) });
    }
    if (payload === 'calendar') return sendCalendar(ctx, repo, mx, user);
    if (payload === 'calendar_anchor_today') {
      repo.setWorkAnchorDate(user.id, todayIso());
      return sendCalendar(ctx, repo, mx, user);
    }
    if (payload.startsWith('calendar_') && /^calendar_\d{4}_\d{1,2}$/.test(payload)) {
      const [, year, month] = payload.split('_');
      return sendCalendar(ctx, repo, mx, user, `${year}-${String(month).padStart(2, '0')}`);
    }
    if (payload.startsWith('calendar_day_')) {
      const day = payload.replace('calendar_day_', '');
      const current = repo.calendarOverrides(user.id)[day];
      repo.setCalendarOverride(user.id, day, nextDayOverride(current));
      return sendCalendar(ctx, repo, mx, user, day.slice(0, 7));
    }
    if (payload === 'profile') {
      return mx.send(chatIdOf(ctx), `👤 Профиль\nID MAX: ${user.max_user_id}\nИмя: ${user.name}`, {
        keyboard: menuKeyboard(repo, mx, user),
      });
    }
    if (payload === 'faq') {
      return mx.send(chatIdOf(ctx), '❓ Работа через кнопки: Машины и услуги → Добавить машину → выбрать услугу. Быстрый ввод: B964AH797 пров запр2 запр?', {
        keyboard: menuKeyboard(repo, mx, user),
      });
    }
    if (payload === 'admin_panel') {
      return isAdmin(user)
        ? mx.send(chatIdOf(ctx), '🛡️ Админ-панель не переносится в этот этап. Сейчас перенесены услуги, прайс, календарь и цели.', { keyboard: menuKeyboard(repo, mx, user) })
        : mx.send(chatIdOf(ctx), 'Нет доступа.', { keyboard: menuKeyboard(repo, mx, user) });
    }
    if (payload === 'subscription') {
      return mx.send(chatIdOf(ctx), '💳 Подписки не переносятся в этот этап.', { keyboard: menuKeyboard(repo, mx, user) });
    }
  });

  bot.catch(async (error, ctx) => {
    logger.error({ error, update: ctx.update }, 'handler error');
    if (chatIdOf(ctx)) await mx.send(chatIdOf(ctx), '⚠️ Ошибка обработки. Попробуйте ещё раз.').catch(() => {});
  });
}
