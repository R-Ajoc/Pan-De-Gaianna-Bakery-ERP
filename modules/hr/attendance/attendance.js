const SHIFT_OPTIONS_KEY = "pdg_hr_shift_options_v1";
const DEFAULT_SHIFT_OPTIONS = [
  ["", "Unassigned"],
  ["Morning (4:00 AM - 12:00 PM)", "4 AM–12 PM"],
  ["Afternoon (12:00 PM - 8:00 PM)", "12 PM–8 PM"],
  ["4:00 AM - 8:00 AM", "4 AM-8 AM (4 hrs)"],
  ["8:00 AM - 12:00 PM", "8 AM-12 PM (4 hrs)"],
  ["12:00 PM - 4:00 PM", "12 PM-4 PM (4 hrs)"],
  ["4:00 PM - 8:00 PM", "4 PM-8 PM (4 hrs)"],
  ["Rest Day", "Rest Day"]
];
let SHIFT_OPTIONS = loadData(SHIFT_OPTIONS_KEY, DEFAULT_SHIFT_OPTIONS);

function shiftTimeDetails(value) {
  const match = value.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\s*(?:-|–|to)\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/i);
  if (!match) return null;
  const minutes = (hour, minute, meridiem) => ((Number(hour) % 12) + (/PM/i.test(meridiem) ? 12 : 0)) * 60 + Number(minute || 0);
  const start = minutes(match[1], match[2], match[3]);
  let end = minutes(match[4], match[5], match[6]);
  if (end <= start) end += 24 * 60;
  return { hours: (end - start) / 60, endMinutes: end };
}

function scheduleEmployeeName(employee) {
  if (employee.lastName && employee.firstName) {
    return `${employee.lastName}, ${employee.firstName}`;
  }

  const name = (employee.name || "").trim();
  if (name.includes(",")) return name;
  const parts = name.split(/\s+/);
  return parts.length > 1 ? `${parts.pop()}, ${parts.join(" ")}` : name;
}

function scheduleEmployeeRole(employee) {
  const role = (employee.role || "").trim();

  if (["Head Baker", "Assistant Baker", "Baker"].includes(role)) {
    return "Baker";
  }

  return role;
}

function initAttendanceWorkspace() {
  const byId = (id) => document.getElementById(id);
  const head = byId("schedule-head");
  const body = byId("schedule-body");
  const dailyBody = byId("attendance-table-body");
  const position = byId("schedule-position");
  const branchFilter = byId("schedule-branch");
  const dailyBranchFilter = byId("attendance-branch");
  const search = byId("schedule-search");
  const employmentFilter = byId("schedule-employment-type");
  const dateInput = byId("attendance-date");
  const undated = byId("attendance-undated");
  const dialog = byId("shift-dialog");
  const selection = byId("shift-assignment");
  const suggestions = byId("shift-options");
  const shiftOptionForm = byId("shift-option-form");
  const shiftOptionList = byId("shift-option-list");
  const dayChoices = byId("shift-days");
  const wholeWeek = byId("select-shift-week");
  const unassignedDays = byId("select-unassigned-days");
  const saveError = byId("shift-save-error");
  const saveStatus = byId("shift-save-status");
  const today = bakeryToday();
  const dayLabel = new Intl.DateTimeFormat("en-PH", {
    timeZone: "UTC", weekday: "short", month: "short", day: "numeric"
  });
  const dayText = (date) => dayLabel.format(new Date(date + "T00:00:00Z"));
  let monday = weekStart(today);
  let selected;
  let assignments = loadData(SHIFT_SCHEDULE_KEY, {});
  let requests = leaves;
  let attendanceRecords = attendance;

  function refreshEmployeeFilters() {
    const selectedPosition = position.value;
    const positions = [...new Set([
      ...DEFAULT_POSITIONS,
      ...employees.map(scheduleEmployeeRole).filter(Boolean)
    ])].sort();
    position.replaceChildren(new Option("All Positions", ""), ...positions.map((role) => new Option(role, role)));
    position.value = positions.includes(selectedPosition) ? selectedPosition : "";

    const branches = [...new Set([
      ...branchNames(),
      ...employees.map((employee) => employee.branch).filter(Boolean)
    ])].sort();
    for (const [select, label] of [[branchFilter, "All Branches"], [dailyBranchFilter, "All Branches"]]) {
      const selectedBranch = select.value;
      select.replaceChildren(new Option(label, ""), new Option("Unassigned", "unassigned"),
        ...branches.map((branch) => new Option(branch, "branch:" + branch)));
      select.value = [...select.options].some((option) => option.value === selectedBranch) ? selectedBranch : "";
    }
  }

  refreshEmployeeFilters();
  dateInput.value = today;

  function timeLabel(value) {
    const [hourText, minute] = value.split(":");
    const hour = Number(hourText);
    return `${hour % 12 || 12}:${minute} ${hour >= 12 ? "PM" : "AM"}`;
  }
  function renderShiftOptions() {
    shiftOptionList.replaceChildren();
    for (const [value, label, type] of SHIFT_OPTIONS) {
      if (!value || value === "Rest Day") continue;
      const item = document.createElement("li");
      item.textContent = `${label}${type ? ` · ${type}` : ""}`;
      shiftOptionList.append(item);
    }
  }
  shiftOptionForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = byId("shift-option-name").value.trim();
    const type = byId("shift-option-type").value;
    const start = byId("shift-option-start").value;
    const end = byId("shift-option-end").value;
    const message = byId("shift-option-message");
    const startMinute = Number(start.slice(0, 2)) * 60 + Number(start.slice(3, 5));
    let endMinute = Number(end.slice(0, 2)) * 60 + Number(end.slice(3, 5));
    if (endMinute <= startMinute) endMinute += 24 * 60;
    const hours = (endMinute - startMinute) / 60;
    const expected = type === "Full-time" ? 8 : type === "Part-time" ? 4 : null;
    if (expected && hours !== expected) {
      message.textContent = `${type} shifts must be ${expected} hours.`;
      message.hidden = false;
      return;
    }
    if (endMinute > 20 * 60) {
      message.textContent = "Shift end time must be by 8:00 PM.";
      message.hidden = false;
      return;
    }
    const startText = timeLabel(start);
    const endText = timeLabel(end);
    const value = `${name} (${startText} - ${endText})`;
    if (SHIFT_OPTIONS.some(([existing]) => existing.toLowerCase() === value.toLowerCase())) {
      message.textContent = "That shift option already exists.";
      message.hidden = false;
      return;
    }
    const next = [...SHIFT_OPTIONS, [value, `${name} (${startText}-${endText})`, type]];
    if (!saveData(SHIFT_OPTIONS_KEY, next)) {
      message.textContent = "Could not save shift options in browser storage.";
      message.hidden = false;
      return;
    }
    SHIFT_OPTIONS = next;
    shiftOptionForm.reset();
    message.textContent = "Shift option added.";
    message.hidden = false;
    renderShiftOptions();
  });
  renderShiftOptions();

  function openShift(employee, date, current = "") {
    selected = { employee, date };
    byId("shift-dialog-context").textContent = `${employee.name} · ${byId("schedule-week").textContent}`;
    const requiredHours = employee.employmentType === "Full-time" ? 8 : employee.employmentType === "Part-time" ? 4 : null;
    const options = new Map(SHIFT_OPTIONS.filter(([value]) => {
      if (!value || value === "Rest Day") return true;
      const optionType = SHIFT_OPTIONS.find(([candidate]) => candidate === value)?.[2];
      if (optionType && optionType !== "All Types" && optionType !== employee.employmentType) return false;
      const details = shiftTimeDetails(value);
      return !requiredHours || details?.hours === requiredHours;
    }));
    if (current && !options.has(current)) options.set(current, current);
    suggestions.replaceChildren();
    for (const label of options.values()) {
      const option = document.createElement("option");
      option.value = label;
      suggestions.append(option);
    }
    selection.value = date ? options.get(current) : "";
    renderShiftDays(employee, date);
    saveError.hidden = true;
    saveStatus.hidden = true;
    dialog.showModal();
  }

  function renderShiftDays(employee, selectedDate) {
    dayChoices.replaceChildren();
    for (let offset = 0; offset < 7; offset += 1) {
      const day = shiftDate(monday, offset);
      const label = document.createElement("label");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = day;
      checkbox.disabled = approvedLeave(employee, day, requests);
      checkbox.checked = day === selectedDate && !checkbox.disabled;
      const shift = scheduledShift(employee, day, assignments, requests);
      const shiftLabel = SHIFT_OPTIONS.find(([value]) => value === shift)?.[1] || shift;
      const detail = document.createElement("span");
      const currentShift = document.createElement("small");
      currentShift.textContent = shiftLabel;
      detail.append(dayText(day), currentShift);
      label.append(checkbox, detail);
      dayChoices.append(label);
    }
    wholeWeek.disabled = !dayChoices.querySelector("input:not(:disabled)");
    unassignedDays.disabled = ![...dayChoices.querySelectorAll("input:not(:disabled)")]
      .some((checkbox) => !assignments[assignmentKey(employee, checkbox.value)]);
  }

  function renderWeek() {
    const days = Array.from({ length: 7 }, (_, index) => shiftDate(monday, index));
    byId("schedule-week").textContent = `${formatLeaveDate(days[0])} – ${formatLeaveDate(days[6])}`;
    head.replaceChildren();
    body.replaceChildren();
    const heading = head.insertRow();
    for (const label of ["Employee Name", "Employee ID", "Position", ...days.map(dayText)]) {
      const cell = document.createElement("th");
      cell.scope = "col";
      cell.textContent = label;
      heading.append(cell);
    }

    const terms = search.value.trim().toLowerCase().replaceAll(",", " ").split(/\s+/);
    const roster = employees.filter((employee) => {
      const identity = `${employee.name} ${scheduleEmployeeName(employee)} ${employee.id}`.toLowerCase().replaceAll(",", "");
      const branch = employee.branch ? "branch:" + employee.branch : "unassigned";
      return (!position.value || scheduleEmployeeRole(employee) === position.value)
        && (!employmentFilter.value || employee.employmentType === employmentFilter.value)
        && (!branchFilter.value || branch === branchFilter.value)
        && terms.every((term) => identity.includes(term));
    });
    byId("schedule-empty").hidden = roster.length > 0;

    for (const employee of roster) {
      const row = body.insertRow();
      const name = document.createElement("th");
      name.scope = "row";
     const assignButton = document.createElement("button");
      assignButton.type = "button";
      assignButton.className = "shift-bulk-button";
      assignButton.textContent = "Assign shifts";
      assignButton.dataset.employee = employee.id;
      assignButton.setAttribute("aria-label", `Assign shifts for ${employee.name}`);
      assignButton.addEventListener("click", () => openShift(employee));
      name.append(scheduleEmployeeName(employee), assignButton);
      row.append(name);
      row.insertCell().textContent = employee.id || "—";
      row.insertCell().textContent = scheduleEmployeeRole(employee) || "-";

      for (const date of days) {
        const shift = scheduledShift(employee, date, assignments, requests);
        const cell = row.insertCell();
        if (shift === "Approved Leave") {
          cell.textContent = shift;
          cell.classList.add("schedule-leave");
          continue;
        }
        const label = SHIFT_OPTIONS.find(([value]) => value === shift)?.[1] || shift;
        const button = document.createElement("button");
        button.type = "button";
        button.className = "button button-small";
        if (!shift) button.classList.add("shift-unassigned");
        button.textContent = label;
        button.dataset.assignment = assignmentKey(employee, date);
        button.setAttribute("aria-label", `${employee.name}, ${dayText(date)}: ${label}. Edit shift`);
        button.addEventListener("click", () => openShift(employee, date, shift));
        cell.append(button);
      }
    }
  }

function renderDaily() {
    dailyBody.replaceChildren();
    const date = dateInput.value;
    const records = attendanceRecords.filter((record) => undated.checked ? !record.date : record.date === date);
    const rows = [];

    for (const record of records) {
      const employee = employees.find((person) => employeeMatches(record, person));
      const branchVal = employee?.branch ? "branch:" + employee.branch : "unassigned";
      if (dailyBranchFilter.value && branchVal !== dailyBranchFilter.value) continue;
      const planned = date && !undated.checked && employee ? scheduledShift(employee, date, assignments, requests) : "";
      rows.push([
        record.employee || employee?.name,
        employee?.branch || "Unassigned",
        planned || record.shift,
        record.timeIn,
        record.timeOut,
        record.status
      ]);
    }

    if (!undated.checked && date) {
      for (const employee of employees) {
        const branchVal = employee.branch ? "branch:" + employee.branch : "unassigned";
        if (dailyBranchFilter.value && branchVal !== dailyBranchFilter.value) continue;
        const shift = scheduledShift(employee, date, assignments, requests);
        if (!shift || records.some((record) => employeeMatches(record, employee))) continue;
        const status = shift === "Rest Day" || shift === "Approved Leave" ? shift : "No Clock Log";
        rows.push([employee.name, employee.branch || "Unassigned", shift, "", "", status]);
      }
    }

    for (const values of rows) {
      const row = dailyBody.insertRow();
      for (const value of values) row.insertCell().textContent = value || "—";
    }
  }

  function showView(isSchedule) {
    byId("schedule-panel").hidden = !isSchedule;
    byId("daily-panel").hidden = isSchedule;
    for (const [id, active] of [["show-schedule", isSchedule], ["show-attendance", !isSchedule]]) {
      const button = byId(id);
      button.setAttribute("aria-pressed", String(active));
      button.classList.toggle("button-primary", active);
    }
  }

  byId("show-schedule").addEventListener("click", () => showView(true));
  byId("show-attendance").addEventListener("click", () => showView(false));
  byId("previous-week").addEventListener("click", () => { monday = shiftDate(monday, -7); renderWeek(); });
  byId("next-week").addEventListener("click", () => { monday = shiftDate(monday, 7); renderWeek(); });
  byId("current-week").addEventListener("click", () => { monday = weekStart(bakeryToday()); renderWeek(); });
  search.addEventListener("input", renderWeek);
  position.addEventListener("change", renderWeek);
  branchFilter.addEventListener("change", renderWeek);
  employmentFilter.addEventListener("change", renderWeek);
  dailyBranchFilter.addEventListener("change", renderDaily);
  dateInput.addEventListener("change", () => { undated.checked = false; renderDaily(); });
  undated.addEventListener("change", renderDaily);
  byId("close-shift-dialog").addEventListener("click", () => dialog.close());
  byId("finish-shifts").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    const { employee, date } = selected;
    const cell = date && [...body.querySelectorAll("[data-assignment]")]
      .find((button) => button.dataset.assignment === assignmentKey(employee, date));
    const rowButton = [...body.querySelectorAll("[data-employee]")].find((button) => button.dataset.employee === employee.id);
    (cell || rowButton)?.focus();
  });
  wholeWeek.addEventListener("click", () => {
    for (const checkbox of dayChoices.querySelectorAll("input:not(:disabled)")) checkbox.checked = true;
  });

  unassignedDays.addEventListener("click", () => {
    for (const checkbox of dayChoices.querySelectorAll("input")) {
      checkbox.checked = !checkbox.disabled && !scheduledShift(selected.employee, checkbox.value, assignments, requests);
    }
  });

  byId("shift-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const { employee } = selected;
    saveStatus.hidden = true;
    const chosen = [...dayChoices.querySelectorAll("input:checked")];
    const latestRequests = loadData(STORAGE_KEYS.leaves, requests);
    const days = chosen.map((checkbox) => checkbox.value).filter((day) => !approvedLeave(employee, day, latestRequests));
    const typed = selection.value.trim();
    if (!days.length || !typed || typed.toLowerCase() === "approved leave") {
      saveError.textContent = !days.length ? "Select at least one available day." : "Enter a shift, Rest Day, or Unassigned.";
      saveError.hidden = false;
      return;
    }

    const typedKey = typed.toLowerCase();
    const standard = SHIFT_OPTIONS.find(([value, label]) => [value, label].some((text) => text.toLowerCase() === typedKey));
    const shift = standard ? standard[0] : typed;
    if (shift && shift !== "Rest Day") {
      const timing = shiftTimeDetails(shift);
      const hours = timing?.hours;
      const expected = employee.employmentType === "Full-time" ? 8 : employee.employmentType === "Part-time" ? 4 : null;
      if (expected && hours !== expected) {
        saveError.textContent = `${employee.employmentType} employees need a ${expected}-hour shift. Include start and end times, such as 4 AM–${expected === 8 ? "12 PM" : "8 AM"}.`;
        saveError.hidden = false;
        return;
      }
      if (employee.employmentType && !hours) {
        saveError.textContent = "Enter the shift start and end times so the hours can be checked (for example, 4 AM–12 PM).";
        saveError.hidden = false;
        return;
      }
      if (!timing) {
        saveError.textContent = "Enter shift start and end times to validate the schedule.";
        saveError.hidden = false;
        return;
      }
      if (timing.endMinutes > 20 * 60) {
        saveError.textContent = "Shifts must end by 8:00 PM, the bakery closing time.";
        saveError.hidden = false;
        return;
      }
    }
    const next = loadData(SHIFT_SCHEDULE_KEY, assignments);
    for (const day of days) {
      const key = assignmentKey(employee, day);
      if (shift) next[key] = shift;
      else delete next[key];
    }

    if (!saveData(SHIFT_SCHEDULE_KEY, next)) {
      saveError.textContent = "The browser could not save the assignment. Try again.";
      saveError.hidden = false;
      return;
    }
    assignments = next;
    requests = latestRequests;
    renderWeek();
    renderDaily();
    renderShiftDays(employee);
    selection.value = "";
    saveError.hidden = true;
    const skipped = chosen.length - days.length;
    saveStatus.textContent = `Saved shifts for ${days.length} ${days.length === 1 ? "day" : "days"}.${skipped ? " Newly approved leave was skipped." : ""}`;
    saveStatus.hidden = false;
  });

  window.addEventListener("storage", (event) => {
    if (event.key === SHIFT_SCHEDULE_KEY) assignments = loadData(SHIFT_SCHEDULE_KEY, {});
    else if (event.key === STORAGE_KEYS.leaves) requests = loadLeaveRequests();
    else if (event.key === STORAGE_KEYS.attendance) attendanceRecords = loadData(STORAGE_KEYS.attendance, DEFAULT_ATTENDANCE);
    else if (event.key === STORAGE_KEYS.employees) {
      const updatedEmployees = loadData(STORAGE_KEYS.employees, DEFAULT_EMPLOYEES);
      employees.splice(0, employees.length, ...updatedEmployees);
      refreshEmployeeFilters();
    }
    else return;
    renderWeek();
    renderDaily();
  });

  renderWeek();
  renderDaily();
  if (new URLSearchParams(location.search).get("view") === "daily") showView(false);
}

initAttendanceWorkspace();
