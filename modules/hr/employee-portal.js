(() => {
  const keys = { employees: "pdg_hr_employees_v1", attendance: "pdg_hr_attendance_v1", leaves: "pdg_hr_leaves_v1", payroll: "pdg_hr_payroll_v1", shifts: "pdg_hr_shift_schedule_v1" };
  const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
  const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  const $ = (id) => document.getElementById(id);
  let employee = null;
  const date = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const money = (cents) => new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format((cents || 0) / 100);
  function render() {
    $("employee-welcome").textContent = `Welcome, ${employee.name}`;
    const shift = read(keys.shifts, {})[JSON.stringify([employee.id, date()])] || "No shift assigned";
    $("employee-summary").textContent = `${employee.role} · ${employee.branch || "Unassigned branch"} · ${employee.employmentType || "Employment type not set"} · Today: ${shift}`;
    const records = read(keys.payroll, { records: [] }).records || [];
    const rows = $("my-payroll"); rows.replaceChildren();
    for (const record of records.filter((item) => item.employeeId === employee.id).slice().reverse()) {
      const row = rows.insertRow();
      row.insertCell().textContent = `${record.start} – ${record.end}`;
      row.insertCell().textContent = money(record.grossCents);
      row.insertCell().textContent = money(record.deductions?.total);
      row.insertCell().textContent = money(record.netCents);
    }
    const leaves = read(keys.leaves, []).filter((item) => item.employeeId === employee.id || item.employee === employee.name);
    const list = $("my-leaves"); list.replaceChildren();
    for (const leave of leaves) { const li = document.createElement("li"); li.textContent = `${leave.type}: ${leave.dateFrom} – ${leave.dateTo} · ${leave.status}`; list.append(li); }
    const attendance = read(keys.attendance, []);
    const todayEntry = attendance.find((item) => item.date === date() && (item.employeeId === employee.id || item.employee === employee.name));
    $("clock-in").disabled = Boolean(todayEntry?.timeIn);
    $("clock-out").disabled = !todayEntry?.timeIn || Boolean(todayEntry?.timeOut);
  }
  $("sign-in-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const id = $("portal-id").value.trim().toLowerCase(); const pin = $("portal-pin").value;
    employee = read(keys.employees, []).find((item) => item.id?.toLowerCase() === id && item.loginPin && item.loginPin === pin && item.status === "Active");
    if (!employee) { $("sign-in-error").textContent = "Employee ID or PIN is incorrect, or the account is inactive."; $("sign-in-error").hidden = false; return; }
    $("sign-in-error").hidden = true; $("sign-in-panel").hidden = true; $("employee-content").hidden = false; $("sign-out").hidden = false; render();
  });
  $("sign-out").addEventListener("click", () => { employee = null; $("sign-in-panel").hidden = false; $("employee-content").hidden = true; $("sign-out").hidden = true; $("portal-pin").value = ""; });
  function clock(field) {
    const records = read(keys.attendance, []); let entry = records.find((item) => item.date === date() && (item.employeeId === employee.id || item.employee === employee.name));
    if (!entry) { entry = { employeeId: employee.id, employee: employee.name, branch: employee.branch, date: date(), shift: read(keys.shifts, {})[JSON.stringify([employee.id, date()])] || "Unassigned", timeIn: "", timeOut: "", status: "On Duty" }; records.push(entry); }
    entry[field] = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit" }).format(new Date());
    entry.status = field === "timeOut" ? "Completed" : "On Duty";
    write(keys.attendance, records); $("clock-status").textContent = field === "timeIn" ? `Clocked in at ${entry.timeIn}.` : `Clocked out at ${entry.timeOut}.`; render();
  }
  $("clock-in").addEventListener("click", () => clock("timeIn")); $("clock-out").addEventListener("click", () => clock("timeOut"));
  $("leave-request-form").addEventListener("submit", (event) => {
    event.preventDefault(); const from = $("portal-leave-from").value; const to = $("portal-leave-to").value;
    if (to < from) { $("clock-status").textContent = "Leave end date must be on or after the start date."; return; }
    const leaves = read(keys.leaves, []); leaves.push({ id: `LV-${Date.now()}`, employeeId: employee.id, employee: employee.name, type: $("portal-leave-type").value, dateFrom: from, dateTo: to, dates: `${from} – ${to}`, requestedAt: date(), description: $("portal-leave-reason").value.trim(), status: "Pending" });
    write(keys.leaves, leaves); event.target.reset(); render(); $("clock-status").textContent = "Leave request sent to HR for review.";
  });
})();
