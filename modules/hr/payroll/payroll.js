const PAYROLL_KEY = "pdg_hr_payroll_v1";
const money = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });
const formatPay = (cents) => money.format(cents / 100);
const toCents = (amount) => Math.round(Number(amount || 0) * 100);

function employeeHireDate(employee) {
  const raw = employee.hireDate || employee.hire_date || employee.dateHired || employee.date_hired || "";
  if (typeof raw !== "string") return "";
  const iso = raw.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  const local = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!local) return "";
  return `${local[3]}-${local[1].padStart(2, "0")}-${local[2].padStart(2, "0")}`;
}

function isValidPayrollDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function monthBounds(monthStr) {
  if (!/^\d{4}-\d{2}$/.test(monthStr)) return null;
  const [y, m] = monthStr.split("-").map(Number);
  const start = `${y}-${String(m).padStart(2, "0")}-01`;
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const end = `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  return { start, end };
}

function defaultDeductionsForGross(grossCents) {
  if (grossCents <= 0) return { sss: 0, philHealth: 0, pagIbig: 0, total: 0 };
  const sss = Math.min(90000, Math.round(grossCents * 0.045));
  const philHealth = Math.min(250000, Math.round(grossCents * 0.025));
  const pagIbig = Math.min(20000, Math.round(grossCents * 0.02));
  return { sss, philHealth, pagIbig, total: sss + philHealth + pagIbig };
}

function computeAutomatedEmployeePay(employee, start, end, logs, assignments, requests, today) {
  const dailyRateCents = toCents(employee.dailyRate || DEFAULT_DAILY_RATE);
  const employmentStart = employee.hireDate > start ? employee.hireDate : start;
  let presentDays = 0;
  let paidLeaveDays = 0;

  for (let date = employmentStart; date <= end; date = shiftDate(date, 1)) {
    const shift = scheduledShift(employee, date, assignments, requests);
    if (shift === "Approved Leave") {
      paidLeaveDays += 1;
      continue;
    }
    const dayLogs = logs.filter((log) => log.date === date && employeeMatches(log, employee));
    const hasAbsent = dayLogs.some((log) => log.status === "Absent");
    const hasPresentLog = dayLogs.some((log) => !hasAbsent && (log.status === "Completed" || log.status === "On Duty" || /\d/.test(log.timeIn || "")));
    const scheduledWorkday = shift && shift !== "Rest Day" && date <= today && !hasAbsent && dayLogs.length === 0;
    if (hasPresentLog || scheduledWorkday) {
      presentDays += 1;
    }
  }

  const paidDays = presentDays + paidLeaveDays;
  const basePayCents = dailyRateCents * presentDays;
  const paidLeaveCents = dailyRateCents * paidLeaveDays;
  const grossCents = basePayCents + paidLeaveCents;
  const deductions = defaultDeductionsForGross(grossCents);
  const netCents = grossCents - deductions.total;

  return {
    id: JSON.stringify([employee.id, start, end]),
    employeeId: employee.id,
    employeeName: employee.name,
    hireDate: employee.hireDate,
    branch: employee.branch || "Pres. Magsaysay (Main Branch)",
    start,
    end,
    dailyRateCents,
    presentDays,
    paidLeaveDays,
    paidDays,
    basePayCents,
    paidLeaveCents,
    grossCents,
    deductions,
    netCents,
    status: "automated",
    updatedAt: new Date().toISOString()
  };
}

function initPayrollWorkspace() {
  const byId = (id) => document.getElementById(id);
  const monthInput = byId("payroll-month");
  const startInput = byId("payroll-start");
  const endInput = byId("payroll-end");
  const branchSelect = byId("payroll-branch");
  const periodForm = byId("payroll-period");
  const distributeBtn = byId("distribute-payroll-btn");
  const batchSection = byId("payroll-batch-section");
  const batchRows = byId("payroll-batch-rows");
  const historyRows = byId("payroll-history-rows");
  const slip = byId("payroll-slip");

  let currentBatch = [];

  for (const branch of [...new Set([...branchNames(), ...employees.map((e) => e.branch).filter(Boolean)])].sort()) {
    branchSelect.add(new Option(branch, branch));
  }

  const today = bakeryToday();
  const currentMonth = today.slice(0, 7);
  monthInput.value = currentMonth;
  const bounds = monthBounds(currentMonth);
  if (bounds) {
    startInput.value = bounds.start;
    endInput.value = bounds.end;
  }

  monthInput.addEventListener("change", () => {
    const m = monthBounds(monthInput.value);
    if (!m) return;
    startInput.value = m.start;
    endInput.value = m.end;
  });

  const readPayroll = () => loadData(PAYROLL_KEY, { records: [] });
  const periodText = (item) => `${formatLeaveDate(item.start)} – ${formatLeaveDate(item.end)}`;

  function notify(el, text, isError = false) {
    el.textContent = text;
    el.hidden = !text;
    el.classList.toggle("payroll-error", isError);
  }

  function showSlip(record) {
  byId("payroll-slip-title").textContent =
    record.status === "distributed"
      ? "Distributed Payslip"
      : "Payslip Preview";

  byId("payroll-slip-meta").textContent =
    `${record.employeeName} · ${record.employeeId} · ${record.branch} · ${periodText(record)}`;

  const lines = byId("payroll-slip-lines");
  lines.replaceChildren();

  const entries = [
    ["Hire Date", formatLeaveDate(record.hireDate)],
    ["Daily Rate", formatPay(record.dailyRateCents)],
    [`Present Days (${record.presentDays} days)`, formatPay(record.basePayCents)],
    [`Approved Paid Leave (${record.paidLeaveDays} days)`, formatPay(record.paidLeaveCents)],
    [`Gross Pay (${record.paidDays} paid days)`, formatPay(record.grossCents)],
    ["SSS", formatPay(record.deductions.sss)],
    ["PhilHealth", formatPay(record.deductions.philHealth)],
    ["Pag-IBIG", formatPay(record.deductions.pagIbig)],
    ["Total Deductions", formatPay(record.deductions.total)],
    ["Net Pay", formatPay(record.netCents)]
  ];

  for (const [label, amount] of entries) {
    const row = document.createElement("div");
    const dt = document.createElement("dt");
    const dd = document.createElement("dd");

    dt.textContent = label;
    dd.textContent = amount;

    row.append(dt, dd);
    lines.append(row);
  }

  if (!slip.open) {
    slip.showModal();
  }
}

  function renderHistory() {
    const records = readPayroll().records || [];
    byId("payroll-history-empty").hidden = records.length > 0;
    byId("payroll-history-table").hidden = records.length === 0;
    historyRows.replaceChildren();
    for (const record of [...records].reverse()) {
      const row = historyRows.insertRow();
      for (const text of [
        `${record.employeeName} · ${record.employeeId}`,
        periodText(record),
        record.status === "distributed" ? "Distributed" : "Automated",
        formatPay(record.netCents)
      ]) {
        row.insertCell().textContent = text;
      }
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "button button-small";
      btn.textContent = "View Payslip";
      btn.addEventListener("click", () => {
  showSlip(record);
});
      row.insertCell().append(btn);
    }
  }

  function runAutomatedPayroll() {
    const start = startInput.value;
    const end = endInput.value;
    const err = byId("payroll-period-error");
    if (!start || !end || start > end) {
      notify(err, "Please select a valid start and end date.", true);
      return;
    }
    notify(err, "");

    const logs = loadData(STORAGE_KEYS.attendance, attendance);
    const requests = loadLeaveRequests();
    const assignments = loadData(SHIFT_SCHEDULE_KEY, {});
    // Employee profiles may have been edited in another open tab. Refresh the
    // roster before validating hire dates and calculating the batch.
    const latestEmployees = loadData(STORAGE_KEYS.employees, employees);
    if (Array.isArray(latestEmployees)) {
      const normalizedEmployees = latestEmployees.map((employee) => ({
        ...employee,
        hireDate: employeeHireDate(employee)
      }));
      employees.splice(0, employees.length, ...normalizedEmployees);
      saveData(STORAGE_KEYS.employees, normalizedEmployees);
    }
    const eligibleEmployees = employees.filter((emp) =>
      emp.status === "Active" && (!branchSelect.value || emp.branch === branchSelect.value)
    );
    const missingHireDates = eligibleEmployees.filter((emp) => !isValidPayrollDate(emp.hireDate || ""));
    const belowMinimum = eligibleEmployees.filter((emp) => Number(emp.dailyRate || DEFAULT_DAILY_RATE) < CEBU_CLASS_A_MIN_DAILY_RATE);
    const excluded = new Set([...missingHireDates, ...belowMinimum]);
    const selectedMonth = monthInput.value || start.slice(0, 7);
    const targetEmployees = eligibleEmployees.filter((emp) =>
      !excluded.has(emp)
      && emp.hireDate <= end
      && emp.hireDate.slice(0, 7) === selectedMonth
    );
    if (!targetEmployees.length) {
      const reasons = [];
      if (missingHireDates.length) reasons.push(`set a valid hire date for ${missingHireDates.map((emp) => emp.name).join(", ")}`);
      if (belowMinimum.length) reasons.push(`update the daily rate for ${belowMinimum.map((emp) => emp.name).join(", ")}`);
      if (!reasons.length) reasons.push(`no active employee was hired in ${selectedMonth}`);
      batchSection.hidden = true;
      batchRows.replaceChildren();
      distributeBtn.disabled = true;
      notify(err, `No payroll rows generated. Please ${reasons.join("; then ")}.`, true);
      return;
    }

    currentBatch = targetEmployees.map((emp) =>
      computeAutomatedEmployeePay(emp, start, end, logs, assignments, requests, today)
    ).filter((item) => item.paidDays > 0);

    if (!currentBatch.length) {
      batchSection.hidden = false;
      batchRows.replaceChildren();
      distributeBtn.disabled = true;
      byId("payroll-batch-meta").textContent = "No employees had paid duty or leave days in this pay period.";
      notify(err, "No payroll rows generated. Check the selected dates and recorded attendance or assigned shifts.");
      return;
    }

    const existingRecords = readPayroll().records || [];
    const nextRecords = [...existingRecords];
    for (const item of currentBatch) {
      const index = nextRecords.findIndex((record) => record.id === item.id);
      if (index < 0) nextRecords.push(item);
      else if (nextRecords[index].status !== "distributed") nextRecords[index] = item;
    }
    if (!saveData(PAYROLL_KEY, { records: nextRecords })) {
      notify(err, "Payroll was calculated but could not be saved in browser storage.", true);
    }

    batchSection.hidden = false;
    distributeBtn.disabled = currentBatch.length === 0;
    byId("payroll-batch-meta").textContent = `${currentBatch.length} active employees · ${formatLeaveDate(start)} – ${formatLeaveDate(end)}`;

    batchRows.replaceChildren();
    for (const item of currentBatch) {
      const row = batchRows.insertRow();
      for (const val of [
        `${item.employeeName} (${item.employeeId})`,
        item.branch,
        formatPay(item.dailyRateCents),
        `${item.paidDays}d`,
        formatPay(item.basePayCents + item.paidLeaveCents),
        formatPay(item.grossCents),
        formatPay(item.deductions.total),
        formatPay(item.netCents),
        item.paidDays ? "Ready" : "No duty days"
      ]) {
        row.insertCell().textContent = val;
      }
      const slipBtn = document.createElement("button");
      slipBtn.type = "button";
      slipBtn.className = "button button-small";
      slipBtn.textContent = "Payslip";
      slipBtn.addEventListener("click", () => {
  showSlip(item);
});
      row.insertCell().append(slipBtn);
    }
    renderHistory();
    const warnings = [];
    if (missingHireDates.length) warnings.push(`Skipped employees missing a valid hire date: ${missingHireDates.map((emp) => emp.name).join(", ")}.`);
    if (belowMinimum.length) warnings.push(`Skipped employees with daily rates below ₱${CEBU_CLASS_A_MIN_DAILY_RATE}: ${belowMinimum.map((emp) => emp.name).join(", ")}.`);
    if (warnings.length) notify(err, warnings.join(" "), true);
  }

  periodForm.addEventListener("submit", (event) => {
    event.preventDefault();
    runAutomatedPayroll();
  });

  distributeBtn.addEventListener("click", () => {
    if (!currentBatch.length) return;
    const state = readPayroll();
    const existing = state.records || [];
    const distributedItems = currentBatch.map((item) => ({ ...item, status: "distributed", distributedAt: new Date().toISOString() }));
    const merged = [
      ...existing.filter((old) => !distributedItems.some((item) => item.id === old.id)),
      ...distributedItems
    ];
    if (!saveData(PAYROLL_KEY, { records: merged })) {
      notify(byId("payroll-period-error"), "Could not save distributed payroll in browser storage.", true);
      return;
    }
    for (const row of batchRows.rows) {
      row.cells[7].textContent = "Distributed";
    }
    renderHistory();
    showToast(`Distributed payroll for ${distributedItems.length} employees.`);
  });

  byId("load-payroll-samples").addEventListener("click", () => {
    const notice = byId("payroll-sample-status");
    const start = shiftDate(weekStart(today), -7);
    const end = shiftDate(start, 4);
    startInput.value = start;
    endInput.value = end;

    const logs = loadData(STORAGE_KEYS.attendance, attendance);
    const nextLogs = [...logs];
    for (const emp of employees) {
      for (let offset = 0; offset < 5; offset += 1) {
        const date = shiftDate(start, offset);
        const exists = nextLogs.some((l) => l.date === date && employeeMatches(l, emp));
        if (!exists) {
          nextLogs.push({
            employeeId: emp.id,
            employee: emp.name,
            date,
            shift: "Morning (4:00 AM - 12:00 PM)",
            status: "Completed",
            timeIn: "04:00",
            timeOut: "12:00"
          });
        }
      }
    }
    saveData(STORAGE_KEYS.attendance, nextLogs);
    runAutomatedPayroll();
    notify(notice, `Sample attendance loaded (${formatLeaveDate(start)} – ${formatLeaveDate(end)}) and payroll computed automatically.`);
  });

  byId("payroll-print").addEventListener("click", () => {
  window.print();
});

byId("payroll-slip-close").addEventListener("click", () => {
  slip.close();
});

byId("payroll-slip-cancel").addEventListener("click", () => {
  slip.close();
});

// Close when clicking the backdrop
slip.addEventListener("click", (event) => {
  if (event.target === slip) {
    slip.close();
  }
});

  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEYS.employees) return;
    const latestEmployees = loadData(STORAGE_KEYS.employees, employees);
    if (Array.isArray(latestEmployees)) employees.splice(0, employees.length, ...latestEmployees);
    for (const branch of [...new Set(employees.map((employee) => employee.branch).filter(Boolean))]) {
      if (![...branchSelect.options].some((option) => option.value === branch)) {
        branchSelect.add(new Option(branch, branch));
      }
    }
  });

  renderHistory();
}

initPayrollWorkspace();
