import { Decoder, Stream } from '@garmin/fitsdk';
import JSZip from 'jszip';

export type ExportDatasetType = 'records' | 'laps' | 'sessions' | 'events';

export interface ConversionOptions {
  convertSemicirclesToDeg: boolean;
  includeDerivedUnits: boolean; // speed_kmh, distance_km
  includeAllRawFields: boolean;
  timestampFormat: 'iso' | 'local';
}

export const DEFAULT_CONVERSION_OPTIONS: ConversionOptions = {
  convertSemicirclesToDeg: true,
  includeDerivedUnits: true,
  includeAllRawFields: true,
  timestampFormat: 'iso',
};

export interface ConvertedFitFile {
  id: string;
  fileName: string;
  fileSizeBytes: number;
  status: 'ok' | 'error';
  errorMessage?: string;
  decodeWarnings: string[];
  recordCount: number;
  lapCount: number;
  sessionCount: number;
  eventCount: number;
  summary: {
    sport: string;
    startTime: string;
    distanceKm: number | null;
    timerSeconds: number | null;
    avgSpeedKmh: number | null;
    avgHeartRate: number | null;
    avgCadence: number | null;
    avgPower: number | null;
    totalAscentM: number | null;
  };
  records: Record<string, unknown>[];
  laps: Record<string, unknown>[];
  sessions: Record<string, unknown>[];
  events: Record<string, unknown>[];
}

const SEMICIRCLE_TO_DEG = 180 / 2147483648;

export function semicirclesToDegrees(val: unknown): number | null {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  if (Math.abs(val) >= 2147483647) return null;
  return Number((val * SEMICIRCLE_TO_DEG).toFixed(7));
}

function cleanNumber(val: unknown, decimals = 4): number | null {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  return Number(val.toFixed(decimals));
}

function formatTimestamp(val: unknown, mode: 'iso' | 'local'): string {
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    if (mode === 'iso') return val.toISOString();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${val.getFullYear()}-${pad(val.getMonth() + 1)}-${pad(val.getDate())} ${pad(val.getHours())}:${pad(val.getMinutes())}:${pad(val.getSeconds())}`;
  }
  if (typeof val === 'string' || typeof val === 'number') return String(val);
  return '';
}

function normalizeCellValue(val: unknown, tsMode: 'iso' | 'local'): string | number | boolean {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) return formatTimestamp(val, tsMode);
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return '';
    return Number.isInteger(val) ? val : Number(val.toFixed(6));
  }
  if (typeof val === 'boolean') return val;
  if (Array.isArray(val)) return val.map((v) => normalizeCellValue(v, tsMode)).join('|');
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}

function findLapNumberForTimestamp(ts: unknown, laps: Record<string, unknown>[]): number | '' {
  if (!(ts instanceof Date) || laps.length === 0) return '';
  const t = ts.getTime();
  for (let i = 0; i < laps.length; i++) {
    const start = laps[i].startTime instanceof Date ? (laps[i].startTime as Date).getTime() : null;
    const end = laps[i].timestamp instanceof Date ? (laps[i].timestamp as Date).getTime() : null;
    if (start !== null && end !== null && t >= start && t <= end) return i + 1;
  }
  for (let i = 0; i < laps.length; i++) {
    const end = laps[i].timestamp instanceof Date ? (laps[i].timestamp as Date).getTime() : null;
    if (end !== null && t <= end) return i + 1;
  }
  return laps.length;
}

function transformRecordRow(
  raw: Record<string, unknown>,
  lapNumber: number | '',
  fileName: string,
  options: ConversionOptions,
): Record<string, unknown> {
  const row: Record<string, unknown> = {
    source_file: fileName,
    timestamp: formatTimestamp(raw.timestamp, options.timestampFormat),
    lap_number: lapNumber,
  };

  if (options.convertSemicirclesToDeg) {
    const lat = semicirclesToDegrees(raw.positionLat);
    const lon = semicirclesToDegrees(raw.positionLong);
    if (lat !== null) row.latitude_deg = lat;
    if (lon !== null) row.longitude_deg = lon;
  }

  const distM = cleanNumber(raw.distance, 2);
  if (distM !== null) {
    row.distance_m = distM;
    if (options.includeDerivedUnits) row.distance_km = cleanNumber(distM / 1000, 4);
  }

  const speedMs = cleanNumber(raw.enhancedSpeed ?? raw.speed, 3);
  if (speedMs !== null) {
    row.speed_ms = speedMs;
    if (options.includeDerivedUnits) row.speed_kmh = cleanNumber(speedMs * 3.6, 2);
  }

  const altM = cleanNumber(raw.enhancedAltitude ?? raw.altitude, 2);
  if (altM !== null) row.altitude_m = altM;

  if (raw.heartRate !== undefined) row.heart_rate_bpm = cleanNumber(raw.heartRate, 0);
  if (raw.cadence !== undefined) row.cadence_rpm = cleanNumber(raw.cadence, 0);
  if (raw.power !== undefined) row.power_w = cleanNumber(raw.power, 0);
  if (raw.temperature !== undefined) row.temperature_c = cleanNumber(raw.temperature, 1);
  if (raw.grade !== undefined) row.grade_pct = cleanNumber(raw.grade, 2);

  if (options.includeAllRawFields) {
    const handled = new Set([
      'timestamp', 'positionLat', 'positionLong', 'distance',
      'speed', 'enhancedSpeed', 'altitude', 'enhancedAltitude',
      'heartRate', 'cadence', 'power', 'temperature', 'grade',
    ]);
    for (const [k, v] of Object.entries(raw)) {
      if (handled.has(k) || k === 'developerFields') continue;
      row[k] = normalizeCellValue(v, options.timestampFormat);
    }
    if (raw.developerFields && typeof raw.developerFields === 'object') {
      for (const [dk, dv] of Object.entries(raw.developerFields as Record<string, unknown>)) {
        row[`dev_${dk}`] = normalizeCellValue(dv, options.timestampFormat);
      }
    }
  }

  return row;
}

function transformSummaryRow(
  raw: Record<string, unknown>,
  index: number,
  kind: 'lap' | 'session' | 'event',
  fileName: string,
  options: ConversionOptions,
): Record<string, unknown> {
  const row: Record<string, unknown> = { source_file: fileName };
  if (kind === 'lap') row.lap_number = index + 1;
  if (kind === 'session') row.session_number = index + 1;

  if (raw.startTime !== undefined) row.start_time = formatTimestamp(raw.startTime, options.timestampFormat);
  if (raw.timestamp !== undefined) row.timestamp = formatTimestamp(raw.timestamp, options.timestampFormat);

  if (options.convertSemicirclesToDeg) {
    if (raw.startPositionLat !== undefined) {
      row.start_lat_deg = semicirclesToDegrees(raw.startPositionLat);
      row.start_lon_deg = semicirclesToDegrees(raw.startPositionLong);
    }
    if (raw.endPositionLat !== undefined) {
      row.end_lat_deg = semicirclesToDegrees(raw.endPositionLat);
      row.end_lon_deg = semicirclesToDegrees(raw.endPositionLong);
    }
  }

  if (options.includeDerivedUnits) {
    const totalDist = cleanNumber(raw.totalDistance, 2);
    if (totalDist !== null) row.total_distance_km = cleanNumber(totalDist / 1000, 3);
    const avgSpd = cleanNumber(raw.enhancedAvgSpeed ?? raw.avgSpeed, 3);
    if (avgSpd !== null) row.avg_speed_kmh = cleanNumber(avgSpd * 3.6, 2);
    const maxSpd = cleanNumber(raw.enhancedMaxSpeed ?? raw.maxSpeed, 3);
    if (maxSpd !== null) row.max_speed_kmh = cleanNumber(maxSpd * 3.6, 2);
  }

  for (const [k, v] of Object.entries(raw)) {
    if (k === 'startTime' || k === 'timestamp' || k === 'developerFields') continue;
    if (
      options.convertSemicirclesToDeg &&
      (k === 'startPositionLat' || k === 'startPositionLong' || k === 'endPositionLat' || k === 'endPositionLong')
    ) {
      continue;
    }
    row[k] = normalizeCellValue(v, options.timestampFormat);
  }

  if (options.includeAllRawFields && raw.developerFields && typeof raw.developerFields === 'object') {
    for (const [dk, dv] of Object.entries(raw.developerFields as Record<string, unknown>)) {
      row[`dev_${dk}`] = normalizeCellValue(dv, options.timestampFormat);
    }
  }

  return row;
}

function emptySummary() {
  return {
    sport: '-',
    startTime: '-',
    distanceKm: null,
    timerSeconds: null,
    avgSpeedKmh: null,
    avgHeartRate: null,
    avgCadence: null,
    avgPower: null,
    totalAscentM: null,
  };
}

export function decodeFitBuffer(
  buffer: ArrayBuffer | Uint8Array,
  fileName: string,
  options: ConversionOptions = DEFAULT_CONVERSION_OPTIONS,
): ConvertedFitFile {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const id = `${fileName}-${bytes.byteLength}-${Math.random().toString(36).slice(2, 8)}`;

  try {
    const stream = Stream.fromByteArray(bytes);
    if (!Decoder.isFIT(stream)) {
      return {
        id,
        fileName,
        fileSizeBytes: bytes.byteLength,
        status: 'error',
        errorMessage: 'Not a valid FIT binary file (missing .FIT header signature).',
        decodeWarnings: [],
        recordCount: 0,
        lapCount: 0,
        sessionCount: 0,
        eventCount: 0,
        summary: emptySummary(),
        records: [],
        laps: [],
        sessions: [],
        events: [],
      };
    }

    const decoder = new Decoder(stream);
    const { messages, errors } = decoder.read({
      convertDateTimesToDates: true,
      convertTypesToStrings: true,
      applyScaleAndOffset: true,
      expandSubFields: true,
      expandComponents: true,
      mergeHeartRates: true,
    });

    const rawRecords = (messages.recordMesgs ?? []) as Record<string, unknown>[];
    const rawLaps = (messages.lapMesgs ?? []) as Record<string, unknown>[];
    const rawSessions = (messages.sessionMesgs ?? []) as Record<string, unknown>[];
    const rawEvents = (messages.eventMesgs ?? []) as Record<string, unknown>[];

    const records = rawRecords.map((r) =>
      transformRecordRow(r, findLapNumberForTimestamp(r.timestamp, rawLaps), fileName, options),
    );
    const laps = rawLaps.map((l, idx) => transformSummaryRow(l, idx, 'lap', fileName, options));
    const sessions = rawSessions.map((s, idx) => transformSummaryRow(s, idx, 'session', fileName, options));
    const events = rawEvents.map((ev, idx) => transformSummaryRow(ev, idx, 'event', fileName, options));

    const firstSession = rawSessions[0];
    const sport = (firstSession?.sport as string) ?? (rawLaps[0]?.sport as string) ?? 'unknown';
    const startTime = firstSession?.startTime
      ? formatTimestamp(firstSession.startTime, options.timestampFormat)
      : rawRecords[0]?.timestamp
        ? formatTimestamp(rawRecords[0].timestamp, options.timestampFormat)
        : '-';
    const distM =
      typeof firstSession?.totalDistance === 'number'
        ? firstSession.totalDistance
        : typeof rawRecords[rawRecords.length - 1]?.distance === 'number'
          ? (rawRecords[rawRecords.length - 1].distance as number)
          : null;
    const timerSeconds =
      typeof firstSession?.totalTimerTime === 'number' ? cleanNumber(firstSession.totalTimerTime, 1) : null;
    const avgSpeedMs =
      typeof (firstSession?.enhancedAvgSpeed ?? firstSession?.avgSpeed) === 'number'
        ? ((firstSession?.enhancedAvgSpeed ?? firstSession?.avgSpeed) as number)
        : null;

    return {
      id,
      fileName,
      fileSizeBytes: bytes.byteLength,
      status: 'ok',
      decodeWarnings: errors.map((e) => e.message),
      recordCount: records.length,
      lapCount: laps.length,
      sessionCount: sessions.length,
      eventCount: events.length,
      summary: {
        sport,
        startTime,
        distanceKm: distM !== null ? cleanNumber(distM / 1000, 2) : null,
        timerSeconds,
        avgSpeedKmh: avgSpeedMs !== null ? cleanNumber(avgSpeedMs * 3.6, 1) : null,
        avgHeartRate: cleanNumber(firstSession?.avgHeartRate, 0),
        avgCadence: cleanNumber(firstSession?.avgCadence, 0),
        avgPower: cleanNumber(firstSession?.avgPower, 0),
        totalAscentM: cleanNumber(firstSession?.totalAscent, 0),
      },
      records,
      laps,
      sessions,
      events,
    };
  } catch (err) {
    return {
      id,
      fileName,
      fileSizeBytes: bytes.byteLength,
      status: 'error',
      errorMessage: err instanceof Error ? err.message : 'Failed to decode FIT file.',
      decodeWarnings: [],
      recordCount: 0,
      lapCount: 0,
      sessionCount: 0,
      eventCount: 0,
      summary: emptySummary(),
      records: [],
      laps: [],
      sessions: [],
      events: [],
    };
  }
}

/**
 * Extracts and decodes individual .fit files OR .zip archives containing .fit files
 * completely client-side.
 */
export async function parseFitFilesAndZips(
  files: File[],
  options: ConversionOptions = DEFAULT_CONVERSION_OPTIONS,
): Promise<ConvertedFitFile[]> {
  const results: ConvertedFitFile[] = [];

  for (const file of files) {
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.zip')) {
      const zip = await JSZip.loadAsync(await file.arrayBuffer());
      const entries = Object.values(zip.files).filter(
        (entry) => !entry.dir && entry.name.toLowerCase().endsWith('.fit') && !entry.name.startsWith('__MACOSX/'),
      );
      for (const entry of entries) {
        const buf = await entry.async('uint8array');
        const baseName = entry.name.split('/').pop() ?? entry.name;
        results.push(decodeFitBuffer(buf, baseName, options));
      }
    } else if (lower.endsWith('.fit')) {
      const buf = await file.arrayBuffer();
      results.push(decodeFitBuffer(buf, file.name, options));
    }
  }

  return results.sort((a, b) => b.summary.startTime.localeCompare(a.summary.startTime));
}

function escapeCsvCell(val: unknown): string {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function rowsToCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return '';
  const columns: string[] = [];
  const colSet = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!colSet.has(key)) {
        colSet.add(key);
        columns.push(key);
      }
    }
  }
  const lines: string[] = [columns.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(columns.map((col) => escapeCsvCell(row[col])).join(','));
  }
  return lines.join('\r\n');
}

export function getDatasetRows(file: ConvertedFitFile, dataset: ExportDatasetType): Record<string, unknown>[] {
  switch (dataset) {
    case 'records':
      return file.records;
    case 'laps':
      return file.laps;
    case 'sessions':
      return file.sessions;
    case 'events':
      return file.events;
  }
}
