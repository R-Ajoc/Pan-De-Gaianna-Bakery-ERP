const PAYROLL_KEY = "pdg_hr_payroll_v1";
const PAYROLL_EARNINGS = {"paidLeave":"Paid leave","overtime":"Approved overtime pay","holiday":"Holiday pay","restDay":"Rest-day premium","night":"Night-shift differential","otherEarnings":"Other earnings"};
const PAYROLL_DEDUCTIONS = {"sss":"SSS","philHealth":"PhilHealth","pagIbig":"Pag-IBIG","tax":"Withholding tax","otherDeductions":"Other deductions"};
const money = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });
const formatPay = (cents) => money.format(cents / 100);
const toCents = (amount) => Math.round(Number(amount || 0) * 100);

function clockMinutes(value) {
  const match = /^(\d{1,2}):([0-5]\d)\s*(AM|PM)?$/i.exec(String(value || "").trim());
  if (!match) return null;
  const hour = Number(match[1]);
  if (match[3] && hour >= 1 && hour <= 12) {
    return (hour % 12) * 60 + Number(match[2]) + (match[3].toUpperCase() === "PM" ? 720 : 0);
  }
  return !match[3] && hour < 24 ? hour * 60 + Number(match[2]) : null;
}

function verifiedMinutes(log) {
  const start = clockMinutes(log.timeIn);
  const end = clockMinutes(log.timeOut);
  const unpaid = Number(log.breakMinutes ?? 0);
  if (start === null || end === null || !Number.isInteger(unpaid) || unpaid < 0) return null;
  const duration = end - start + (log.overnight ? 1440 : 0);
  return duration > unpaid && duration <= 1440 ? duration - unpaid : null;
}

function payrollAttendance(employee, start, end, logs, assignments, requests, today) {
  const rows = [];
  for (let date = start; date <= end; date = shiftDate(date, 1)) {
    const planned = scheduledShift(employee, date, assignments, requests);
    const matches = logs.filter((log) => log.date === date && employeeMatches(log, employee));
    const log = matches[0];
    const shift = planned || log?.shift;
    const absent = matches.length === 1 && log.status === "Absent";
    const minutes = matches.length === 1 && !absent ? verifiedMinutes(log) : null;
    const exception = matches.length > 1 ? "Multiple logs"
      : absent ? "Absent"
      : log && minutes === null ? "Incomplete or invalid log"
      : !log && shift && shift !== "Approved Leave" && shift !== "Rest Day" && date <= today ? "Missing clock log"
      : log && ["Rest Day", "Approved Leave", ""].includes(shift) ? "Worked outside scheduled shift"
      : "";
    rows.push({ date, shift, timeIn: log?.timeIn, timeOut: log?.timeOut, minutes, exception });
  }
  return rows;
}

function payrollTotals(values, rows) {
  const verified = rows.filter((row) => row.minutes !== null);
  const workedMinutes = verified.reduce((sum, row) => sum + row.minutes, 0);
  const rate = toCents(values.rate);
  const units = values.basis === "hourly" ? Number(values.regularHours) : verified.length;
  const regular = Math.round(rate * units);
  const earnings = Object.fromEntries(Object.keys(PAYROLL_EARNINGS).map((key) => [key, toCents(values[key])]));
  const deductions = Object.fromEntries(Object.keys(PAYROLL_DEDUCTIONS).map((key) => [key, toCents(values[key])]));
  const gross = regular + Object.values(earnings).reduce((sum, value) => sum + value, 0);
  const totalDeductions = Object.values(deductions).reduce((sum, value) => sum + value, 0);
  return { regular, earnings, deductions, gross, totalDeductions, net: gross - totalDeductions, units, workedMinutes };
}

function initPayrollWorkspace() {
  const byId = (id) => document.getElementById(id);
  const employeeSelect = byId("payroll-employee");
  const employeeSearch = byId("payroll-employee-search");
  const searchStatus = byId("payroll-search-status");
  const periodForm = byId("payroll-period");
  const computation = byId("payroll-computation");
  const fields = computation.elements;
  const logForm = byId("payroll-log-form");
  const logDate = byId("payroll-log-date");
  const logError = byId("payroll-log-error");
  const message = byId("payroll-save-message");
  const slip = byId("payroll-slip");
  const history = byId("payroll-history-rows");
  let active;
  let rows = [];
  let finalized = false;

  function filterEmployees() {
    const previous = employeeSelect.value;
    const query = employeeSearch.value.trim().toLowerCase();
    const terms = query.split(/\s+/);
    const matches = employees.filter(({ name, id }) =>
      terms.every((term) => `${name} ${id}`.toLowerCase().includes(term)));
    employeeSelect.replaceChildren(new Option(matches.length ? "Select employee" : "No matching employees", ""));
    for (const employee of matches) {
      employeeSelect.add(new Option(`${employee.name} · ${employee.id}`, employee.id));
    }
    employeeSelect.value = matches.some(({ id }) => id === previous) ? previous : "";
    searchStatus.textContent = query
      ? (matches.length ? `${matches.length} matching ${matches.length === 1 ? "employee" : "employees"}` : "No matching employees.")
      : "";
  }

  employeeSearch.addEventListener("input", filterEmployees);
  filterEmployees();

  const readPayroll = () => loadData(PAYROLL_KEY, { rates: {}, records: [] });
  const idFor = ({ employee, start, end }) => JSON.stringify([employee.id, start, end]);
  const periodText = ({ start, end }) => `${formatLeaveDate(start)} – ${formatLeaveDate(end)}`;
  const valuesFromForm = () => ({
    ...Object.fromEntries(new FormData(computation)),
    reviewed: fields.namedItem("reviewed").checked
  });

  function notify(element, text, isError = false) {
    element.textContent = text;
    element.hidden = !text;
    element.classList.toggle("payroll-error", isError);
  }

  function renderAttendance() {
    const table = byId("payroll-attendance-rows");
    table.replaceChildren();
    const worked = rows.filter((row) => row.minutes !== null);
    const hours = worked.reduce((minutes, row) => minutes + row.minutes, 0) / 60;
    const count = rows.filter((row) => row.exception).length;
    const hasLogs = rows.some((row) => row.timeIn || row.timeOut || ["Multiple logs", "Incomplete or invalid log", "Absent"].includes(row.exception));
    byId("payroll-attendance-summary").textContent = `${worked.length} verified work ${worked.length === 1 ? "day" : "days"} · ${hours.toFixed(2)} paid hours · ${count} to review`;
    byId("payroll-attendance-note").textContent = hasLogs
      ? "Verify exceptions before finalizing. Enter overtime and other adjustments separately."
      : "No dated attendance records to calculate regular pay from.";
    byId("payroll-review-label").hidden = count === 0;
    for (const item of rows) {
      const row = table.insertRow();
      for (const text of [formatLeaveDate(item.date), item.shift || "Unassigned", item.timeIn || "—",
        item.timeOut || "—", item.minutes === null ? "—" : (item.minutes / 60).toFixed(2), item.exception || (item.minutes === null ? "—" : "Verified")]) {
        row.insertCell().textContent = text;
      }
    }
  }

  function collectAttendance() {
    return payrollAttendance(active.employee, active.start, active.end,
      loadData(STORAGE_KEYS.attendance, attendance), loadData(SHIFT_SCHEDULE_KEY, {}), loadLeaveRequests(), bakeryToday());
  }

  function updateBasis() {
    const hourly = fields.namedItem("basis").value === "hourly";
    const hours = fields.namedItem("regularHours");
    if (hourly && !hours.value) {
      hours.value = (rows.reduce((sum, row) => sum + (row.minutes || 0), 0) / 60).toFixed(2);
    }
    hours.disabled = !hourly;
    hours.required = hourly;
    byId("payroll-regular-hours").hidden = !hourly;
  }

  function showSlip(record) {
    slip.hidden = false;
    byId("payroll-slip-title").textContent = record.status === "finalized" ? "Payslip" : "Draft Payslip";
    byId("payroll-slip-meta").textContent = `${record.employeeName} · ${record.employeeId} · ${periodText(record)}`;
    byId("payroll-print").hidden = record.status !== "finalized";
    const lines = byId("payroll-slip-lines");
    lines.replaceChildren();
    const { totals } = record;
    const unit = record.values.basis === "hourly" ? "hours" : "days";
    const entries = [
      [`Regular pay · ${totals.units} ${unit} × ${formatPay(toCents(record.values.rate))}`, totals.regular],
      ...Object.entries(PAYROLL_EARNINGS).map(([key, label]) => [label, totals.earnings[key]]),
      ["Gross pay", totals.gross],
      ...Object.entries(PAYROLL_DEDUCTIONS).map(([key, label]) => [label, totals.deductions[key]]),
      ["Total deductions", totals.totalDeductions],
      ["Net pay", totals.net]
    ];
    for (const [label, cents] of entries) {
      const row = document.createElement("div");
      const name = document.createElement("dt");
      const value = document.createElement("dd");
      name.textContent = label;
      value.textContent = formatPay(cents);
      row.append(name, value);
      lines.append(row);
    }
  }

  function renderHistory() {
    const records = readPayroll().records;
    byId("payroll-history-empty").hidden = records.length > 0;
    byId("payroll-history-table").hidden = records.length === 0;
    history.replaceChildren();
    for (const record of [...records].reverse()) {
      const row = history.insertRow();
      for (const text of [`${record.employeeName} · ${record.employeeId}`, periodText(record), record.status === "finalized" ? "Finalized" : "Draft", formatPay(record.totals.net)]) {
        row.insertCell().textContent = text;
      }
      const button = document.createElement("button");
      button.type = "button";
      button.className = "button button-small";
      button.textContent = record.status === "finalized" ? "View Payslip" : "Open Draft";
      button.addEventListener("click", () => {
        if (record.status === "finalized") {
          showSlip(record);
          byId("payroll-slip-title").focus({ preventScroll: true });
          slip.scrollIntoView({ block: "start" });
          return;
        }
        openPeriod(record.employeeId, record.start, record.end);
        byId("payroll-workspace").scrollIntoView({ block: "start" });
      });
      row.insertCell().append(button);
    }
  }

  function openPeriod(employeeId, start, end) {
    const matching = employees.filter((employee) => employee.id === employeeId);
    const error = byId("payroll-period-error");
    const today = bakeryToday();
    if (matching.length !== 1 || !start || !end || start > end || end > today || end > shiftDate(start, 30)) {
      notify(error, matching.length !== 1
        ? "Select an employee with a unique ID."
        : "Choose a pay period of up to 31 days ending today or earlier.", true);
      return;
    }
    notify(error, "");
    active = { employee: matching[0], start, end };
    const state = readPayroll();
    const record = state.records.find((item) => item.id === idFor(active));
    finalized = record?.status === "finalized";
    employeeSearch.value = "";
    filterEmployees();
    employeeSelect.value = employeeId;
    byId("payroll-start").value = start;
    byId("payroll-end").value = end;
    byId("payroll-workspace").hidden = false;
    byId("payroll-inputs").disabled = finalized;
    byId("payroll-actions").hidden = finalized;
    byId("payroll-log-editor").hidden = finalized;
    slip.hidden = true;
    notify(message, finalized ? "This payroll has been finalized." : "");
    notify(logError, "");
    logForm.reset();
    logDate.min = start;
    logDate.max = end;
    logDate.value = end;
    computation.reset();
    const preset = record?.values || state.rates[JSON.stringify(employeeId)] || {};
    for (const [key, value] of Object.entries(preset)) {
      const field = fields.namedItem(key);
      if (field && key !== "reviewed") field.value = value;
    }
    rows = finalized ? record.attendance : collectAttendance();
    updateBasis();
    renderAttendance();
    if (record) showSlip(record);
  }

  byId("load-payroll-samples").addEventListener("click", () => {
    const notice = byId("payroll-sample-status");
    const start = shiftDate(weekStart(bakeryToday()), -7);
    const end = shiftDate(start, 4);
    const demos = [
      ["EMP-001", "Maria Santos", 2, -1],
      ["EMP-002", "Carlo Reyes", -1, 2],
      ["EMP-003", "Ana Lim", 1, 3]
    ];
    const roster = demos.flatMap(([id, name, absence, leave]) => {
      const matches = employees.filter((employee) => employee.id === id);
      return matches.length === 1 && matches[0].name === name ? [{ employee: matches[0], absence, leave }] : [];
    });
    if (!roster.length) {
      notify(notice, "The sample employees are unavailable.", true);
      return;
    }

    const logs = loadData(STORAGE_KEYS.attendance, attendance);
    const requests = loadLeaveRequests();
    const shifts = loadData(SHIFT_SCHEDULE_KEY, {});
    const finalizedPeriods = readPayroll().records.filter((record) => record.status === "finalized");
    const nextLogs = [...logs];
    const nextRequests = [...requests];
    for (const { employee, absence, leave } of roster) {
      for (let offset = 0; offset < 5; offset += 1) {
        const date = shiftDate(start, offset);
        const hasLog = logs.some((log) => log.date === date && employeeMatches(log, employee));
        const hasLeave = requests.some((request) => employeeMatches(request, employee)
          && request.status !== "Rejected" && request.dateFrom <= date && date <= request.dateTo);
        const locked = finalizedPeriods.some((record) => record.employeeId === employee.id && record.start <= date && date <= record.end);
        if (hasLog || hasLeave || locked || shifts[assignmentKey(employee, date)]) continue;

        if (offset === leave) {
          nextRequests.push({
            id: `DEMO-${employee.id}-${date}`, employeeId: employee.id, employee: employee.name,
            type: "Vacation Leave", dateFrom: date, dateTo: date, dates: formatLeaveDate(date),
            requestedAt: shiftDate(date, -2), approvedAt: shiftDate(date, -1),
            description: "Sample approved leave for payroll practice.", status: "Approved"
          });
        } else {
          const absent = offset === absence;
          nextLogs.push({
            employeeId: employee.id, employee: employee.name, date,
            shift: "Morning (4:00 AM - 12:00 PM)", status: absent ? "Absent" : "Completed",
            timeIn: absent ? "" : "04:00", timeOut: absent ? "" : "12:00", breakMinutes: absent ? 0 : 30
          });
        }
      }
    }

    if ((nextLogs.length !== logs.length && !saveData(STORAGE_KEYS.attendance, nextLogs))
      || (nextRequests.length !== requests.length && !saveData(STORAGE_KEYS.leaves, nextRequests))) {
      notify(notice, "The browser could not save all sample records. Check available site storage and try again.", true);
      return;
    }
    openPeriod(roster[0].employee.id, start, end);
    if (!finalized && !fields.namedItem("rate").value) fields.namedItem("rate").value = "550";
    notify(notice, `Sample pay period loaded: ${periodText({ start, end })}. Switch employees to compare attendance.`);
  });


  periodForm.addEventListener("submit", (event) => {
    event.preventDefault();
    openPeriod(employeeSelect.value, byId("payroll-start").value, byId("payroll-end").value);
  });
  fields.namedItem("basis").addEventListener("change", updateBasis);
  computation.addEventListener("input", () => {
    if (!finalized) slip.hidden = true;
  });

  logForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!active || finalized) return;
    const date = logDate.value;
    const log = {
      employeeId: active.employee.id,
      employee: active.employee.name,
      date,
      shift: "—",
      timeIn: byId("payroll-log-in").value,
      timeOut: byId("payroll-log-out").value,
      breakMinutes: Number(byId("payroll-log-break").value),
      overnight: byId("payroll-log-overnight").checked,
      status: "Completed"
    };
    if (date < active.start || date > active.end || verifiedMinutes(log) === null) {
      notify(logError, "Check the date, clock times, and unpaid break.", true);
      return;
    }
    const logs = loadData(STORAGE_KEYS.attendance, attendance);
    const matches = logs.filter((item) => item.date === date && employeeMatches(item, active.employee));
    if (matches.length > 1) {
      notify(logError, "More than one log exists for this date. Resolve the duplicate logs before replacing them.", true);
      return;
    }
    const next = [...logs.filter((item) => item !== matches[0]), log];
    if (!saveData(STORAGE_KEYS.attendance, next)) {
      notify(logError, "The browser could not save the time log.", true);
      return;
    }
    rows = collectAttendance();
    fields.namedItem("reviewed").checked = false;
    slip.hidden = true;
    renderAttendance();
    notify(logError, "Verified time log saved.");
  });

  computation.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!active || finalized) return;
    const action = event.submitter?.value || "preview";
    const state = readPayroll();
    const id = idFor(active);
    if (state.records.some((item) => item.id === id && item.status === "finalized")) {
      openPeriod(active.employee.id, active.start, active.end);
      return;
    }
    const freshRows = collectAttendance();
    if (JSON.stringify(rows) !== JSON.stringify(freshRows)) {
      rows = freshRows;
      fields.namedItem("reviewed").checked = false;
      slip.hidden = true;
      renderAttendance();
      notify(message, "Attendance changed. Review the updated records and try again.", true);
      return;
    }
    const values = valuesFromForm();
    const totals = payrollTotals(values, rows);
    const exceptions = rows.some((row) => row.exception);
    if (totals.workedMinutes === 0 && !Object.values(totals.earnings).some((amount) => amount > 0)) {
      notify(message, "Add a verified time log or a confirmed earning before calculating pay.", true);
      return;
    }
    if (values.basis === "hourly" && totals.units > Math.round(totals.workedMinutes / 0.6) / 100) {
      notify(message, "Regular paid hours cannot exceed verified hours. Enter approved overtime pay separately.", true);
      return;
    }
    if (action === "finalized" && (totals.net < 0 || (exceptions && !values.reviewed))) {
      notify(message, totals.net < 0 ? "Review deductions before finalizing negative net pay." : "Review and acknowledge attendance exceptions before finalizing.", true);
      return;
    }
    if (action === "finalized" && state.records.some((item) => item.status === "finalized"
      && item.employeeId === active.employee.id && item.start <= active.end && item.end >= active.start)) {
      notify(message, "This period overlaps an existing finalized payroll record.", true);
      return;
    }

    const record = {
      id, employeeId: active.employee.id, employeeName: active.employee.name,
      start: active.start, end: active.end, values, totals, attendance: rows,
      status: action === "finalized" ? "finalized" : "draft", savedAt: new Date().toISOString()
    };
    if (action !== "preview") {
      const next = {
        rates: { ...state.rates, [JSON.stringify(active.employee.id)]: { basis: values.basis, rate: values.rate } },
        records: [...state.records.filter((item) => item.id !== id), record]
      };
      if (!saveData(PAYROLL_KEY, next)) {
        notify(message, "The browser could not save payroll.", true);
        return;
      }
      renderHistory();
    }
    if (action === "finalized") openPeriod(active.employee.id, active.start, active.end);
    else {
      notify(message, action === "draft" ? "Payroll draft saved." : "Payroll preview calculated.");
      showSlip(record);
    }
    slip.scrollIntoView({ block: "nearest" });
  });

  byId("payroll-print").addEventListener("click", () => window.print());
  renderHistory();
}

initPayrollWorkspace();
