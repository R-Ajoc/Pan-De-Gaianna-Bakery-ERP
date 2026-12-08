function bakeryMinuteOfDay() {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Manila", hour: "numeric", minute: "numeric", hourCycle: "h23"
  }).formatToParts(new Date());
  const { hour, minute } = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return Number(hour) * 60 + Number(minute);
}

function shiftStartMinute(shift) {
  const match = shift.match(/\b(\d{1,2})(?::([0-5]\d))?\s*(AM|PM)\b/i);
  if (!match || Number(match[1]) < 1 || Number(match[1]) > 12) return null;
  return (Number(match[1]) % 12) * 60 + Number(match[2] || 0) + (match[3].toUpperCase() === "PM" ? 720 : 0);
}

function buildOverview(today, now, records, logs, requests, assignments) {
  const tomorrow = shiftDate(today, 1);
  const nextWeek = shiftDate(today, 7);
  const approved = requests.filter((request) => request.status === "Approved" && request.dateFrom && request.dateTo);
  const datedLogs = logs.filter((log) => log.date === today);
  const roster = records.map((employee) => {
    const shift = scheduledShift(employee, today, assignments, approved);
    const checkedIn = datedLogs.some((log) => employeeMatches(log, employee) && /\d/.test(log.timeIn || ""));
    return { employee, shift, checkedIn };
  });
  const scheduled = roster.filter(({ shift }) => shift && shift !== "Rest Day" && shift !== "Approved Leave");
  const missedClockIns = scheduled.filter(({ shift, checkedIn }) => {
    const start = shiftStartMinute(shift);
    return !checkedIn && start !== null && start <= now;
  });
  const upcoming = approved
    .filter((request) => request.dateFrom <= nextWeek && request.dateTo >= tomorrow)
    .sort((first, second) => first.dateFrom.localeCompare(second.dateFrom));
  return {
    scheduled,
    missedClockIns,
    onLeave: roster.filter(({ shift }) => shift === "Approved Leave").length,
    unassigned: roster.filter(({ shift }) => !shift).length,
    restDays: roster.filter(({ shift }) => shift === "Rest Day").length,
    upcoming,
    tomorrow,
    nextWeek
  };
}

function renderOverviewList(list, empty, entries) {
  list.replaceChildren();
  list.hidden = entries.length === 0;
  empty.hidden = entries.length > 0;
  for (const entry of entries) {
    const item = document.createElement("li");
    const link = document.createElement("a");
    const title = document.createElement("strong");
    const details = document.createElement("span");
    link.href = entry.href;
    title.textContent = entry.title;
    details.textContent = entry.detail;
    link.append(title, details);
    item.append(link);
    list.append(item);
  }
}

function renderHrOverview() {
  const byId = (id) => document.getElementById(id);
  const today = bakeryToday();
  const records = loadData(STORAGE_KEYS.employees, employees);
  const logs = loadData(STORAGE_KEYS.attendance, attendance);
  const requests = loadLeaveRequests();
  const assignments = loadData(SHIFT_SCHEDULE_KEY, {});
  const overview = buildOverview(today, bakeryMinuteOfDay(), records, logs, requests, assignments);

  byId("total-employees").textContent = records.length;
  byId("scheduled-today-count").textContent = overview.scheduled.length;
  byId("on-leave-count").textContent = overview.onLeave;
  byId("pending-leave-count").textContent = requests.filter((request) => request.status === "Pending").length;
  byId("staffing-date").textContent = formatLeaveDate(today);

  const rows = byId("staffing-rows");
  const group = Map.groupBy(overview.scheduled, ({ shift }) => shift);
  rows.replaceChildren();
  for (const [shift, staff] of [...group].sort(([first], [second]) =>
    (shiftStartMinute(first) ?? Infinity) - (shiftStartMinute(second) ?? Infinity))) {
    const row = rows.insertRow();
    const checkedIn = staff.filter((item) => item.checkedIn).map(({ employee }) => employee.name);
    for (const text of [shift, staff.map(({ employee }) => employee.name).join(", "), checkedIn.join(", ") || "No clock-ins"]) {
      row.insertCell().textContent = text;
    }
  }
  rows.closest(".table-wrap").hidden = overview.scheduled.length === 0;
  const breakdown = `${overview.unassigned} unassigned · ${overview.restDays} on rest day · ${overview.onLeave} on approved leave`;
  byId("staffing-note").textContent = overview.scheduled.length ? breakdown : `No shifts scheduled today. ${breakdown}`;

  const attention = getHrAlerts(records, requests, "");
  const firstProfile = requests.filter((request) => request.status === "Pending").length;
  const clockAlerts = overview.missedClockIns.map(({ employee, shift }) => ({
    title: employee.name,
    detail: `Missing clock-in · ${shift}`,
    href: "attendance/attendance.html?view=daily"
  }));
  attention.splice(firstProfile, 0, ...clockAlerts);
  renderOverviewList(byId("overview-attention"), byId("overview-attention-empty"), attention);

  byId("overview-leave-period").textContent = `${formatLeaveDate(overview.tomorrow)} – ${formatLeaveDate(overview.nextWeek)}`;
  const upcoming = overview.upcoming.map((request) => {
    const employee = records.find((record) => employeeMatches(request, record));
    return {
      title: [request.employee || employee?.name, employee?.role].filter(Boolean).join(" · "),
      detail: `${request.type} · ${formatLeaveDate(request.dateFrom)} – ${formatLeaveDate(request.dateTo)}`,
      href: "leave/leave.html#leave-table-body"
    };
  });
  renderOverviewList(byId("overview-leave"), byId("overview-leave-empty"), upcoming);
}

renderHrOverview();
window.addEventListener("storage", (event) => {
  if (!event.key || event.key === SHIFT_SCHEDULE_KEY || Object.values(STORAGE_KEYS).includes(event.key)) {
    renderHrOverview();
  }
});
window.setInterval(renderHrOverview, 60000);
