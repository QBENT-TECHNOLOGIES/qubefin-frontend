import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { GeoPoint } from '../models/geo';
import { LiveGpsFix } from '../utils/live-message';
import { roadCheckWaypoints } from '../utils/road-check';
import { DistanceReportService } from './distance-report.service';
import { GpsHistoryService, gpsServiceError } from './gps-history.service';
import { RouteTravelMode, RoutingService } from './routing.service';

/** Points per Routes API request: origin + 10 intermediates + destination, the cheaper billing tier. */
const POINTS_PER_REQUEST = 12;

export interface RoadCheck {
  /** Shortest road distance through the waypoints, in order (a minimum for the day). */
  km: number;
  /** Google's road path, for the map. */
  path: GeoPoint[];
  waypoints: GeoPoint[];
  /** Routes API requests used. */
  requests: number;
  /** Two-wheeler, or driving where Google had no two-wheeler route for a part. */
  travelMode: RouteTravelMode | 'MIXED';
}

/** A road check on a screen, for one employee and day (`key` = `employeeId|date`). */
export type RoadCheckState =
  | { key: string; state: 'loading' }
  | { key: string; state: 'done'; check: RoadCheck | null; odometerKm: number | null }
  | { key: string; state: 'error'; message: string };

/** Road check of a day: see `utils/road-check.ts`. Routes are cached by `RoutingService`, so repeating a check is free. */
@Injectable({ providedIn: 'root' })
export class RoadCheckService {
  private readonly routing = inject(RoutingService);
  private readonly gps = inject(GpsHistoryService);
  private readonly reports = inject(DistanceReportService);
  private readonly byDay = new Map<string, Promise<RoadCheck | null>>();

  /** From fixes already loaded (e.g. today's trail). Null when there are not enough accurate fixes. */
  async check(fixes: readonly LiveGpsFix[]): Promise<RoadCheck | null> {
    const waypoints = roadCheckWaypoints(fixes);
    if (waypoints.length < 2) return null;
    let km = 0;
    const path: GeoPoint[] = [];
    const modes = new Set<RouteTravelMode>();
    let requests = 0;
    for (let start = 0; start < waypoints.length - 1; start += POINTS_PER_REQUEST - 1) {
      const chunk = waypoints.slice(start, start + POINTS_PER_REQUEST);
      const route = await this.routing.plan(chunk[0], chunk.slice(1, -1), { destination: chunk.at(-1), optimize: false, travelMode: 'TWO_WHEELER' });
      requests++;
      km += route.distanceMeters / 1000;
      path.push(...(path.length ? route.path.slice(1) : route.path));
      modes.add(route.travelMode);
    }
    return { km, path, waypoints, requests, travelMode: modes.size > 1 ? 'MIXED' : [...modes][0] };
  }

  /** A past (or today's) day of one employee: loads the fixes from the GPS service, then checks. Cached per day. */
  checkDay(employeeId: string, date: string): Promise<RoadCheck | null> {
    const key = `${employeeId}|${date}`;
    let hit = this.byDay.get(key);
    if (!hit) {
      hit = firstValueFrom(this.gps.fixesOn(employeeId, date)).then((fixes) => this.check(fixes));
      this.byDay.set(key, hit);
      hit.catch(() => this.byDay.delete(key));
    }
    return hit;
  }

  /**
   * The day's odometer distance (end − start reading) from the daily distance report, or null when a reading is missing.
   * Never fails: the road check is shown without it.
   */
  async odometerKm(employeeId: string, date: string): Promise<number | null> {
    try {
      const res = await firstValueFrom(this.reports.dailyDistanceByEmployees({ fromDate: date, toDate: date, employeeIds: [employeeId] }));
      const day = res.employees?.find((e) => e.employeeId === employeeId)?.days?.find((d) => d.date === date);
      return day?.startMileage != null && day.endMileage != null ? day.endMileage - day.startMileage : null;
    } catch {
      return null;
    }
  }

  /** Check + odometer as a screen state. `fixes` given = use them (today's trail); otherwise load the day. */
  async run(employeeId: string, date: string, fixes?: readonly LiveGpsFix[]): Promise<RoadCheckState> {
    const key = `${employeeId}|${date}`;
    try {
      const [check, odometerKm] = await Promise.all([fixes ? this.check(fixes) : this.checkDay(employeeId, date), this.odometerKm(employeeId, date)]);
      return { key, state: 'done', check, odometerKm };
    } catch (err) {
      return { key, state: 'error', message: err instanceof Error && !('status' in err) ? err.message : gpsServiceError(err) };
    }
  }

  /** Forget a cached day (e.g. today, which keeps growing). */
  forget(employeeId: string, date: string) {
    this.byDay.delete(`${employeeId}|${date}`);
  }
}
