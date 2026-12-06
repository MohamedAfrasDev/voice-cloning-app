export interface AuditCsvRow {
  createdAt: Date;
  actorName: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  metadata: unknown;
  ip: string | null;
}

// A cell that starts with one of these can run as a formula in a spreadsheet.
const FORMULA_START = /^[=+\-@\t\r]/;

function cell(value: string | null | undefined) {
  let text = value ?? "";
  if (FORMULA_START.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** The log as CSV, safe to open in a spreadsheet. */
export function auditToCsv(rows: AuditCsvRow[]) {
  const header = [
    "Time",
    "Who",
    "Action",
    "Target type",
    "Target",
    "Details",
    "Address",
  ];
  const lines = rows.map((row) =>
    [
      row.createdAt.toISOString(),
      row.actorName,
      row.action,
      row.targetType,
      row.targetId,
      row.metadata ? JSON.stringify(row.metadata) : "",
      row.ip,
    ]
      .map(cell)
      .join(","),
  );
  return [header.join(","), ...lines].join("\r\n") + "\r\n";
}
