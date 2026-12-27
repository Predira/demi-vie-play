import { POWER, TIME } from '../data/balance.js';

// The horizon and solar generators use one clock, including after a reload.
export function solarPosition(tick) {
  const day = tick / TIME.TICKS_PER_DAY;
  const hour = (tick % TIME.TICKS_PER_DAY) / TIME.TICKS_PER_HOUR;
  const season = Math.sin((Math.floor(day) % TIME.DAYS_PER_YEAR) / TIME.DAYS_PER_YEAR * Math.PI * 2);
  const hours = POWER.SOLAR_DAYLIGHT_HOURS + POWER.SOLAR_DAYLIGHT_AMPLITUDE * season;
  const sunrise = POWER.SOLAR_NOON_HOUR - hours / 2;
  return { day, hour, season, sunrise, sunset: sunrise + hours, phase: (hour - sunrise) / hours };
}
