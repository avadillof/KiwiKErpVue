/**
 * Informe del plan de un día para los responsables de taller. Funciones puras: reciben lo que devuelve el monitor y las incidencias
 * abiertas, y devuelven el informe y su HTML (el mismo para la vista previa y para imprimir / guardar como PDF).
 */

export interface ReportJob {
  pkid: number; code: string; orderCode: string; productCode: string; operation: string | null; resource: string | null;
  start: string | null; end: string | null; status: string; operators: string[]; lateDays: number | null; issue: string | null;
  /** Tramos exactos en que se trabaja (los calcula el plan); si faltan se usa el tramo único inicio–fin. */
  segments?: [string, string][];
}
export interface ReportMachine { id: number; label: string; operators: string[]; windows: [string, string][]; downtimes?: [string, string][]; jobs: ReportJob[] }
export interface ReportSource { now: string; machines: ReportMachine[]; unassigned: ReportJob[] }
export interface ReportIncident { kind: string; resource: string | null; from: string; to: string | null; reason: string }

export interface ReportRow { job: ReportJob; span: string; late: boolean }
export interface ReportMachineBlock { label: string; shifts: string; downtime: string | null; rows: ReportRow[] }
export interface ReportOperatorBlock { name: string; rows: (ReportRow & { machine: string })[] }
export interface DayReport {
  date: string; title: string; generatedAt: string;
  phases: number; machinesWithWork: number; machinesTotal: number; lateOrders: number; unassigned: number; incidents: ReportIncident[];
  machines: ReportMachineBlock[]; operators: ReportOperatorBlock[]; unassignedJobs: ReportJob[];
}

export const REPORT_STATUS: Record<string, string> = { IN_PROGRESS: "En curso", PAUSED: "Pausada", READY: "Lista", PENDING: "Espera a otras fases" };

const pad = (n: number) => String(n).padStart(2, "0");
const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const nextDay = (date: string) => { const d = new Date(`${date}T00:00:00`); d.setDate(d.getDate() + 1); return isoDate(d); };
const hhmm = (iso: string) => iso.substring(11, 16);
const dm = (iso: string) => `${iso.substring(8, 10)}/${iso.substring(5, 7)}`;

/** Una fase cuenta en el día si su tramo planificado se solapa con él. */
export const overlapsDay = (start: string | null, end: string | null, date: string) => !!start && !!end && start < `${nextDay(date)}T00:00` && end > `${date}T00:00`;

/** Tramos de trabajo de la fase que caen en el día, recortados a él; vacío si no trabaja ese día. */
export function daySpans(job: ReportJob, date: string): [string, string][] {
  const dayStart = `${date}T00:00`;
  const dayEnd = `${nextDay(date)}T00:00`;
  const raw: [string, string][] = job.segments?.length ? job.segments : job.start && job.end ? [[job.start, job.end]] : [];
  return raw
    .filter(([a, b]) => a < dayEnd && b > dayStart)
    .map(([a, b]) => [a < dayStart ? dayStart : a, b > dayEnd ? dayEnd : b] as [string, string]);
}

/** «08:00–10:30 · 11:00–15:00»: sólo los tramos en que se trabaja ese día (24:00 si sigue a medianoche). */
export function daySpanLabel(job: ReportJob, date: string): string {
  const dayEnd = `${nextDay(date)}T00:00`;
  return daySpans(job, date).map(([a, b]) => `${hhmm(a)}–${b === dayEnd ? "24:00" : hhmm(b)}`).join(" · ");
}

/** «08:00 – 10:30»; si empieza o acaba otro día, lo indica («ayer 22:00 – 06:00», «… – 11/12 02:00»). */
export function spanLabel(start: string, end: string, date: string): string {
  const s = start.substring(0, 10) < date ? `${dm(start)} ${hhmm(start)}` : hhmm(start);
  const e = end.substring(0, 10) > date ? `${dm(end)} ${hhmm(end)}` : hhmm(end);
  return `${s} – ${e}`;
}

/** Turnos de la máquina que caen en el día, ya unidos si se tocan («06:00–14:00 · 15:00–19:00»). */
function shiftsOf(windows: [string, string][], date: string): string {
  const day = `${date}T00:00`;
  const end = `${nextDay(date)}T00:00`;
  const parts = windows
    .filter(([a, b]) => a < end && b > day)
    .map(([a, b]) => `${a < day ? "00:00" : hhmm(a)}–${b > end ? "24:00" : hhmm(b)}`);
  return parts.length ? parts.join(" · ") : "Sin turno";
}

function downtimeOf(machine: ReportMachine, date: string): string | null {
  const hit = (machine.downtimes ?? []).filter(([a, b]) => overlapsDay(a, b, date));
  return hit.length ? hit.map(([a, b]) => spanLabel(a, b, date)).join(" · ") : null;
}

const byStart = (a: { job: ReportJob; span: string }, b: { job: ReportJob; span: string }) => a.span.localeCompare(b.span) || a.job.code.localeCompare(b.job.code);

export function buildDayReport(source: ReportSource, incidents: ReportIncident[], date: string, longDate: string): DayReport {
  const machines: ReportMachineBlock[] = [];
  const byOperator = new Map<string, (ReportRow & { machine: string })[]>();
  const lateOrders = new Set<string>();
  let phases = 0;
  let withWork = 0;
  for (const m of source.machines) {
    const rows: ReportRow[] = m.jobs
      .filter((j) => daySpans(j, date).length > 0)
      .map((job) => ({ job, span: daySpanLabel(job, date), late: (job.lateDays ?? 0) > 0 }))
      .sort(byStart);
    phases += rows.length;
    if (rows.length) withWork++;
    for (const r of rows) {
      if (r.late) lateOrders.add(r.job.orderCode);
      for (const name of r.job.operators ?? []) {
        if (!byOperator.has(name)) byOperator.set(name, []);
        byOperator.get(name)!.push({ ...r, machine: m.label });
      }
    }
    machines.push({ label: m.label, shifts: shiftsOf(m.windows, date), downtime: downtimeOf(m, date), rows });
  }
  const operators = [...byOperator.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], "es"))
    .map(([name, rows]) => ({ name, rows: rows.sort(byStart) }));
  return {
    date, title: longDate, generatedAt: `${dm(source.now)}/${source.now.substring(0, 4)} ${hhmm(source.now)}`,
    phases, machinesWithWork: withWork, machinesTotal: source.machines.length, lateOrders: lateOrders.size, unassigned: source.unassigned.length,
    incidents, machines, operators, unassignedJobs: source.unassigned,
  };
}

// ---------------------------------------------------------------------------------------------- HTML

export const esc = (value: unknown) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const REPORT_CSS = `
.rep{font-family:Arial,Helvetica,sans-serif;color:#1f2937;font-size:12px;line-height:1.35}
.rep h1{font-size:20px;margin:0 0 2px;color:#16846e}.rep .sub{color:#6b7280;margin:0 0 12px}
.rep h2{font-size:14px;margin:18px 0 6px;padding-bottom:3px;border-bottom:2px solid #16846e;color:#16846e}
.rep .pills{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 6px}
.rep .pill{border:1px solid #d6e3d0;border-radius:8px;padding:6px 10px;background:#f6faf2}.rep .pill b{display:block;font-size:16px}
.rep .pill.bad{background:#fdecec;border-color:#f3b4b4}.rep .pill.bad b{color:#b42318}
.rep .alert{border:1px solid #f3b4b4;background:#fff6f6;border-radius:8px;padding:8px 10px;margin:8px 0}.rep .alert li{margin:2px 0}
.rep .block{break-inside:avoid;margin:0 0 12px}
.rep .head{display:flex;justify-content:space-between;gap:10px;background:#eef5ea;border:1px solid #d6e3d0;border-radius:6px 6px 0 0;padding:5px 8px}
.rep .head small{color:#6b7280}.rep .head .down{color:#b42318;font-weight:700}
.rep table{width:100%;border-collapse:collapse;table-layout:fixed}.rep th:nth-child(1){width:105px}.rep th:nth-child(2){width:115px}.rep td{word-wrap:break-word}.rep th{text-align:left;background:#f9fafb;color:#6b7280;font-size:10px;text-transform:uppercase;padding:4px 6px;border:1px solid #e5e7eb}
.rep td{padding:4px 6px;border:1px solid #e5e7eb;vertical-align:top}.rep td.time{font-weight:700}
.rep .empty{padding:6px 8px;border:1px solid #e5e7eb;border-top:0;color:#6b7280}
.rep .st{display:inline-block;padding:1px 6px;border-radius:9px;font-size:10px;font-weight:700;background:#e5e7eb}
.rep .st.IN_PROGRESS{background:#d8f1e3;color:#166a45}.rep .st.PAUSED{background:#fde9c8;color:#92580d}.rep .st.READY{background:#dbe8fb;color:#1d4f9f}
.rep .late{color:#b42318;font-weight:700}.rep .foot{margin-top:14px;color:#6b7280;font-size:10px}
`;

const rowHtml = (r: ReportRow, extra = "") =>
  `<tr><td class="time">${esc(r.span)}</td><td><b>${esc(r.job.code)}</b></td><td>${esc(r.job.orderCode)}<br>${esc(r.job.productCode)}</td><td>${esc(r.job.operation ?? "—")}</td>${extra}` +
  `<td>${esc((r.job.operators ?? []).join(", ") || "Sin operario")}</td><td><span class="st ${esc(r.job.status)}">${esc(REPORT_STATUS[r.job.status] ?? r.job.status)}</span>` +
  `${r.late ? `<br><span class="late">OF con ${esc(r.job.lateDays)} d de retraso</span>` : ""}${r.job.issue ? `<br>${esc(r.job.issue)}` : ""}</td></tr>`;

export function reportHtml(r: DayReport): string {
  const pill = (n: number | string, label: string, bad = false) => `<div class="pill${bad ? " bad" : ""}"><b>${esc(n)}</b>${esc(label)}</div>`;
  const parts: string[] = [];
  parts.push(`<div class="rep"><h1>Plan de taller · ${esc(r.title)}</h1><p class="sub">Generado el ${esc(r.generatedAt)}. Propuesta calculada por el plan: puede cambiar si cambian recursos, prioridades o incidencias.</p>`);
  parts.push(`<div class="pills">${pill(r.phases, "fases planificadas")}${pill(`${r.machinesWithWork}/${r.machinesTotal}`, "máquinas con trabajo")}${pill(r.lateOrders, "OFs que llegan tarde", r.lateOrders > 0)}${pill(r.unassigned, "sin máquina asignada", r.unassigned > 0)}${pill(r.incidents.length, "incidencias abiertas", r.incidents.length > 0)}</div>`);
  if (r.incidents.length) {
    parts.push(`<div class="alert"><b>Incidencias abiertas</b><ul>${r.incidents.map((i) => `<li><b>${esc(i.resource ?? (i.kind === "MACHINE" ? "Máquina" : "Operario"))}</b> ${i.kind === "MACHINE" ? "parada" : "ausente"} desde ${esc(dm(i.from))} ${esc(hhmm(i.from))}${i.to ? ` hasta ${esc(dm(i.to))} ${esc(hhmm(i.to))}` : " (sin fecha de fin conocida)"} · ${esc(i.reason)}</li>`).join("")}</ul></div>`);
  }
  parts.push(`<h2>Por máquina</h2>`);
  for (const m of r.machines) {
    parts.push(`<div class="block"><div class="head"><b>${esc(m.label)}</b><small>Turno: ${esc(m.shifts)}${m.downtime ? ` · <span class="down">Parada: ${esc(m.downtime)}</span>` : ""}</small></div>`);
    parts.push(m.rows.length
      ? `<table><thead><tr><th>Horario</th><th>OT</th><th>OF · Producto</th><th>Operación</th><th>Operarios</th><th>Estado</th></tr></thead><tbody>${m.rows.map((x) => rowHtml(x)).join("")}</tbody></table>`
      : `<div class="empty">Sin trabajo planificado este día.</div>`);
    parts.push(`</div>`);
  }
  if (r.operators.length) {
    parts.push(`<h2>Por operario</h2>`);
    for (const o of r.operators) {
      parts.push(`<div class="block"><div class="head"><b>${esc(o.name)}</b><small>${o.rows.length} fase${o.rows.length === 1 ? "" : "s"}</small></div><table><thead><tr><th>Horario</th><th>OT</th><th>OF · Producto</th><th>Operación</th><th>Máquina</th><th>Operarios</th><th>Estado</th></tr></thead><tbody>${o.rows.map((x) => rowHtml(x, `<td>${esc(x.machine)}</td>`)).join("")}</tbody></table></div>`);
    }
  }
  if (r.unassignedJobs.length) {
    parts.push(`<h2>No se pueden planificar</h2><table><thead><tr><th>OT</th><th>OF · Producto</th><th>Operación</th><th>Motivo</th></tr></thead><tbody>${r.unassignedJobs.map((j) => `<tr><td><b>${esc(j.code)}</b></td><td>${esc(j.orderCode)}<br>${esc(j.productCode)}</td><td>${esc(j.operation ?? "—")}</td><td>${esc(j.issue ?? "Sin máquina calculada por el plan")}</td></tr>`).join("")}</tbody></table>`);
  }
  parts.push(`<p class="foot">KiwiKERP · Fabricación · Plan del día ${esc(r.date)}</p></div>`);
  return parts.join("");
}

/** Documento completo para imprimir o guardar como PDF desde el navegador. */
export const reportDocument = (r: DayReport) =>
  `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Plan de taller ${esc(r.date)}</title><style>@page{size:A4 landscape;margin:12mm}body{margin:0}${REPORT_CSS}</style></head><body>${reportHtml(r)}</body></html>`;
