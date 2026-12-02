/**
 * All calculations in integer minutes.
 * Strings always "HH:MM" or empty.
 */
export function parseHHMM(value) {
    if (!value)
        return 0;
    const s = String(value).trim();
    // formats: "08:30", "8:30", "08:30:00", "830"
    const colonMatch = s.match(/^(\d{1,2}):(\d{2})/);
    if (colonMatch) {
        return parseInt(colonMatch[1], 10) * 60 + parseInt(colonMatch[2], 10);
    }
    // no colon — treat as pure minutes if ≤ 1440, or HHMM if 4 digits
    const clean = s.replace(/[^\d]/g, '');
    if (clean.length === 3 || clean.length === 4) {
        const h = parseInt(clean.slice(0, clean.length - 2), 10);
        const m = parseInt(clean.slice(-2), 10);
        return h * 60 + m;
    }
    const n = parseInt(clean, 10);
    return isNaN(n) ? 0 : n;
}
export function minutesToHHMM(totalMinutes) {
    if (totalMinutes <= 0)
        return '00:00';
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
export function minutesToSignedHHMM(totalMinutes) {
    const sign = totalMinutes < 0 ? '-' : '';
    const abs = Math.abs(totalMinutes);
    return `${sign}${minutesToHHMM(abs)}`;
}
/** "08:30" on today's date → total minutes since midnight */
export function timeStringToMinutes(hhmm) {
    return parseHHMM(hhmm);
}
/** Difference between two HH:MM strings (end - start). May be negative. */
export function diffMinutes(start, end) {
    if (!start || !end)
        return 0;
    return timeStringToMinutes(end) - timeStringToMinutes(start);
}
/** Parse a duration value from import: may be "01:30", "1.5", "90", etc. */
export function parseDurationToMinutes(value) {
    if (value === null || value === undefined || value === '')
        return 0;
    if (typeof value === 'number') {
        // Excel fractional day: 0.0625 = 1h30m
        if (value > 0 && value < 1) {
            return Math.round(value * 24 * 60);
        }
        // Pure minutes
        if (value > 1 && value <= 1440)
            return Math.round(value);
        return 0;
    }
    return parseHHMM(String(value));
}
/** Format date string to DD/MM/YYYY */
export function formatDatePT(dateStr) {
    if (!dateStr)
        return '';
    const d = new Date(dateStr + 'T00:00:00');
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}
/** Normalise an Excel serial date or string date to ISO "YYYY-MM-DD" */
export function normalizeDate(value) {
    if (!value)
        return '';
    if (value instanceof Date) {
        return value.toISOString().split('T')[0];
    }
    if (typeof value === 'number') {
        // Excel serial date
        const date = new Date(Math.round((value - 25569) * 86400 * 1000));
        return date.toISOString().split('T')[0];
    }
    const s = String(value).trim();
    // Already ISO
    if (/^\d{4}-\d{2}-\d{2}/.test(s))
        return s.slice(0, 10);
    // DD/MM/YYYY or DD-MM-YYYY
    const dmy = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})$/);
    if (dmy) {
        const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
        return `${year}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    }
    // Try native parse
    const d = new Date(s);
    if (!isNaN(d.getTime()))
        return d.toISOString().split('T')[0];
    return '';
}
const DIAS_SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export function diaSemanaFromDate(dateStr) {
    if (!dateStr)
        return '';
    const d = new Date(dateStr + 'T00:00:00');
    return DIAS_SEMANA[d.getDay()] ?? '';
}
export function isWeekend(dateStr) {
    const d = new Date(dateStr + 'T00:00:00');
    const day = d.getDay();
    return day === 0 || day === 6;
}
