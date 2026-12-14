// Turns a grouped roster view (from groupRoster) into plain rows of text and numbers.
// The CSV, XLSX and PDF writers only draw these rows, so no export sorts or counts on its own
// and every file shows the same groups, in the same order, as the screen.
import type { StaffRef } from '../../allocation/roster-views';
import type { RosterView, RosterViewBy, SessionGroup, StandbySlot } from '../roster-view';
import { formatDate, formatTimeRange, roundHours } from './format';

export type Cell = string | number;

/** One group (a person, a date or a room): a heading, its key cells for flat files, and its rows. */
export type ExportGroup = { heading: string; key: Cell[]; rows: Cell[][] };

/**
 * A roster ready to draw. `groupColumns` name the key cells that flat files (CSV, XLSX) repeat on
 * every row; `columns` name the cells of each row.
 */
export type ExportTable = {
  by: RosterViewBy;
  groupColumns: string[];
  columns: string[];
  groups: ExportGroup[];
};

/** Title lines shown above the table in the XLSX and PDF files. */
export type ExportHeading = { title: string; subtitle: string };

/** Builds the rows of one view. */
export function toTable(view: RosterView): ExportTable {
  if (view.by === 'staff') return staffTable(view.groups);
  if (view.by === 'date') return dateTable(view.groups);
  return roomTable(view.groups, view.standby);
}

/** Header plus one row per line, each row starting with its group's key cells (for CSV and XLSX). */
export function flatRows(table: ExportTable): Cell[][] {
  const header = [...table.groupColumns, ...table.columns];
  const body = table.groups.flatMap((g) => g.rows.map((row) => [...g.key, ...row]));
  return [header, ...body];
}

function staffTable(groups: Extract<RosterView, { by: 'staff' }>['groups']): ExportTable {
  return {
    by: 'staff',
    groupColumns: ['Staff code', 'Staff name', 'Duties', 'Hours', 'Standby'],
    columns: ['Date', 'Time', 'Duty', 'Room', 'Course'],
    groups: groups.map((g) => {
      const hours = roundHours(g.hours);
      return {
        heading:
          `${staffLabel(g.staff)} — ${plural(g.dutyCount, 'duty', 'duties')}, ${hours} h` +
          (g.standbyCount > 0 ? `, ${g.standbyCount} standby` : ''),
        key: [g.staff.code, g.staff.name, g.dutyCount, hours, g.standbyCount],
        rows: g.duties.map((d) => [
          formatDate(d.session.date),
          formatTimeRange(d.session.startMin, d.session.endMin),
          d.room ? 'Room seat' : 'Standby',
          d.room?.name ?? '',
          d.courseCode ? `${d.courseCode} ${d.courseTitle}` : '',
        ]),
      };
    }),
  };
}

function dateTable(groups: Extract<RosterView, { by: 'date' }>['groups']): ExportTable {
  return {
    by: 'date',
    groupColumns: ['Date'],
    columns: ['Time', 'Room', 'Course', 'Invigilators'],
    groups: groups.map((day) => ({
      heading: formatDate(day.date),
      key: [formatDate(day.date)],
      rows: day.sessions.flatMap(sessionRows),
    })),
  };
}

/** A session's rooms by name, then one "Standby" row, as on the date screen. */
function sessionRows({ session, rooms, standby }: SessionGroup): Cell[][] {
  const time = formatTimeRange(session.startMin, session.endMin);
  const rows: Cell[][] = rooms.map((r) => [
    time,
    r.room.name,
    `${r.courseCode} ${r.courseTitle}`,
    staffList(r.staff),
  ]);
  if (standby.length > 0) rows.push([time, 'Standby', '', staffList(standby)]);
  return rows;
}

function roomTable(
  groups: Extract<RosterView, { by: 'room' }>['groups'],
  standby: StandbySlot[],
): ExportTable {
  const rooms: ExportGroup[] = groups.map((g) => ({
    heading: g.room.name,
    key: [g.room.name],
    rows: g.slots.map((slot) => [
      formatDate(slot.session.date),
      formatTimeRange(slot.session.startMin, slot.session.endMin),
      `${slot.courseCode} ${slot.courseTitle}`,
      staffList(slot.staff),
    ]),
  }));
  // Standby has no room, so it closes the file as its own group, like the last card on screen.
  const standbyGroup: ExportGroup = {
    heading: 'Standby (no room)',
    key: ['Standby'],
    rows: standby.map((slot) => [
      formatDate(slot.session.date),
      formatTimeRange(slot.session.startMin, slot.session.endMin),
      '',
      staffList(slot.staff),
    ]),
  };
  return {
    by: 'room',
    groupColumns: ['Room'],
    columns: ['Date', 'Time', 'Course', 'Invigilators'],
    groups: standby.length > 0 ? [...rooms, standbyGroup] : rooms,
  };
}

function staffLabel(s: StaffRef): string {
  return `${s.code} ${s.name}`;
}

/** People as "T-001 Dr. Ayesha Siddiqui; T-002 Mr. ..." in one cell. */
function staffList(staff: StaffRef[]): string {
  return staff.map(staffLabel).join('; ');
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}
