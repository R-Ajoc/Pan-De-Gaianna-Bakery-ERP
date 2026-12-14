// HR Staff and the Manager (System Admin can open everything). The Employee Portal stays open: staff
// without an ERP account sign in there with their employee ID and PIN.
if (!location.pathname.endsWith('/employee-portal.html')) {
  Promise.all([import('/core/auth/route-guard.js'), import('/core/auth/session.js'), import('/core/navigation/routes.js')])
    .then(([guard, session, routes]) => {
      if (!guard.requireRoleAccess(['ROL-03', 'ROL-02'])) return;
      const sidebar = document.querySelector('.hr-sidebar');
      if (!sidebar || sidebar.querySelector('.hr-logout')) return;
      const logout = document.createElement('button');
      logout.type = 'button'; logout.className = 'nav-link hr-logout'; logout.textContent = 'Logout';
      logout.style.cssText = 'margin-top:auto;border:0;background:none;text-align:left;cursor:pointer;font:inherit;color:inherit;width:100%';
      logout.addEventListener('click', () => { session.clearSession(); location.replace(routes.getLoginUrl('signed-out')); });
      sidebar.append(logout);
    }).catch(() => {});
}
const STORAGE_KEYS = {
  employees: "pdg_hr_employees_v1",
  attendance: "pdg_hr_attendance_v1",
  leaves: "pdg_hr_leaves_v1"
};

const PROFILE_FIELDS = ["emergencyName", "emergencyRelationship", "emergencyPhone", "pagIbig", "tin", "sss", "philHealth"];
const DEFAULT_BRANCHES = [
  "Pres. Magsaysay (Main Branch)",
  "Zapatera Branch",
  "Sto. Niño Branch"
];
const BRANCHES_KEY = "pdg_hr_branches_v1";
function branchNames() {
  const stored = loadData(BRANCHES_KEY, null);
  return [...new Set([...(Array.isArray(stored) ? stored : DEFAULT_BRANCHES), ...employees.map((employee) => employee.branch).filter(Boolean)])];
}

const DEFAULT_POSITIONS = [
  "System Admin",
  "Manager",
  "HR Staff",
  "Finance Staff",
  "Baker",
  "Cashier"
];

// HR is the employee register for the whole ERP. The first seven are the staff who have ERP
// sign-in accounts (Admin → User Accounts), under the same employee IDs. HR's sample staff use
// EMP-101 and up so no ID belongs to two people.
const DEFAULT_EMPLOYEES = [
  { id: "EMP-001", name: "Mia Santos", role: "Manager", branch: "Pres. Magsaysay (Main Branch)", status: "Active" },
  { id: "EMP-002", name: "Carlo Dizon", role: "System Admin", branch: "Pres. Magsaysay (Main Branch)", status: "Active" },
  { id: "EMP-009", name: "Joy Villanueva", role: "HR Staff", branch: "Pres. Magsaysay (Main Branch)", status: "Active" },
  { id: "EMP-011", name: "Ben Ramos", role: "Finance Staff", branch: "Pres. Magsaysay (Main Branch)", status: "Active" },
  { id: "EMP-014", name: "Paolo Reyes", role: "Cashier", branch: "Pres. Magsaysay (Main Branch)", status: "Active" },
  { id: "EMP-018", name: "Ana Mendoza", role: "Baker", branch: "Pres. Magsaysay (Main Branch)", status: "Active" },
  { id: "EMP-022", name: "Rico Bautista", role: "Cashier", branch: "Pres. Magsaysay (Main Branch)", status: "Active" },
  {
    id: "EMP-101",
    name: "Maria Santos",
    role: "Head Baker",
    branch: "Pres. Magsaysay (Main Branch)",
    status: "Active"
  },
  {
    id: "EMP-102",
    name: "Carlo Reyes",
    role: "Cashier",
    branch: "Zapatera Branch",
    status: "Active"
  },
  {
    id: "EMP-103",
    name: "Ana Lim",
    role: "Assistant Baker",
    branch: "Sto. Niño Branch",
    status: "On Leave"
  }
];

const DEFAULT_ATTENDANCE = [
  {
    employee: "Maria Santos",
    shift: "Morning",
    timeIn: "03:55 AM",
    timeOut: "12:05 PM",
    status: "Completed"
  },
  {
    employee: "Carlo Reyes",
    shift: "Afternoon",
    timeIn: "12:02 PM",
    timeOut: "--:--",
    status: "On Duty"
  }
];

const SAMPLE_LEAVE_DETAILS = {
  requestedAt: "2026-12-08",
  dateFrom: "2026-12-24",
  dateTo: "2026-12-26",
  description: "Family holiday.",
  openingBalanceDays: 10
};

const DEFAULT_LEAVES = [
  {
    ...SAMPLE_LEAVE_DETAILS,
    id: "LV-001",
    employee: "Carlo Reyes",
    type: "Vacation Leave",
    dates: "Dec 24 - Dec 26, 2026",
    status: "Pending"
  }
];

function loadData(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      localStorage.setItem(key, JSON.stringify(fallback));
      return structuredClone(fallback);
    }
    return JSON.parse(raw);
  } catch {
    return structuredClone(fallback);
  }
}

function saveData(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

const employees = loadData(STORAGE_KEYS.employees, DEFAULT_EMPLOYEES);
const attendance = loadData(STORAGE_KEYS.attendance, DEFAULT_ATTENDANCE);
function loadLeaveRequests() {
  return loadData(STORAGE_KEYS.leaves, DEFAULT_LEAVES).map((request) =>
    request.id === "LV-001" && request.employee === "Carlo Reyes" ? { ...SAMPLE_LEAVE_DETAILS, ...request } : request
  );
}

const leaves = loadLeaveRequests();

const toastEl = document.getElementById("toast");
let toastTimer = null;

function showToast(message) {
  if (!toastEl) return;
  toastEl.hidden = false;
  toastEl.textContent = message;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.hidden = true;
  }, 3500);
}

const SHIFT_SCHEDULE_KEY = "pdg_hr_shift_schedule_v1";

function bakeryToday() {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date());
  const { year, month, day } = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${year}-${month}-${day}`;
}

function shiftDate(date, offset = 0) {
  const day = new Date(date + "T00:00:00Z");
  day.setUTCDate(day.getUTCDate() + offset);
  return day.toISOString().slice(0, 10);
}

function weekStart(date) {
  const day = new Date(date + "T00:00:00Z").getUTCDay();
  return shiftDate(date, -((day + 6) % 7));
}

function employeeMatches(record, employee) {
  return record.employeeId ? record.employeeId === employee.id : record.employee === employee.name;
}

function approvedLeave(employee, date, requests) {
  return requests.some((record) => record.status === "Approved" && employeeMatches(record, employee)
    && record.dateFrom && record.dateTo && record.dateFrom <= date && date <= record.dateTo);
}

function assignmentKey(employee, date) {
  return JSON.stringify([employee.id, date]);
}

function scheduledShift(employee, date, assignments, requests) {
  if (approvedLeave(employee, date, requests)) return "Approved Leave";
  return assignments[assignmentKey(employee, date)] || "";
}

function employeeIdInUse(id, records, excludedIndex = -1) {
  const normalized = id.trim().toUpperCase();
  return records.some((record, index) => index !== excludedIndex && record.id?.trim().toUpperCase() === normalized);
}

function renderEmployees(profileInputs, openProfile) {
  const tbody = document.getElementById("employee-table-body");
  if (!tbody) return;

  tbody.replaceChildren();
  for (const emp of employees) {
    const rate = Number(emp.dailyRate) > 0 ? `₱${Number(emp.dailyRate).toFixed(2)}/day` : "Set daily rate";
    const row = tbody.insertRow();
    for (const value of [emp.id, emp.name, emp.role, emp.branch || "Pres. Magsaysay (Main Branch)", rate, emp.hireDate || "Set hire date", emp.employmentType || "Not set"]) {
      row.insertCell().textContent = value;
    }
    const badge = document.createElement("span");
    badge.classList.add("status-badge", emp.status === "Active" ? "status-active" : "status-leave");
    badge.textContent = emp.status;
    row.insertCell().append(badge);

    const profileCell = row.insertCell();
    profileCell.classList.add("employee-profile-cell");
    const profileButton = document.createElement("button");
    profileButton.type = "button";
    profileButton.classList.add("button");
    profileButton.textContent = "Open Profile";
    profileButton.setAttribute("aria-label", `Open profile for ${emp.name}`);
    profileButton.addEventListener("click", () => openProfile(emp));
    profileCell.append(profileButton);
    if (employeeIdInUse(emp.id, employees, employees.indexOf(emp))) {
      const duplicate = document.createElement("span");
      duplicate.classList.add("status-badge", "status-pending");
      duplicate.textContent = "Duplicate ID";
      profileCell.append(duplicate);
    }

    const missing = profileInputs.filter((input) => !emp[input.name]);
    if (missing.length) {
      const notice = document.createElement("span");
      notice.classList.add("status-badge", "status-pending");
      notice.textContent = `${missing.length} missing`;
      profileCell.append(notice);
    }
  }
}

function initBranchesPage() {
  const form = document.getElementById("branch-form");
  const list = document.getElementById("branch-list");
  if (!form || !list) return;
  function render() {
    list.replaceChildren();
    for (const name of branchNames()) {
      const item = document.createElement("li");
      const row = document.createElement("div"); row.className = "panel-body actions";
      const label = document.createElement("strong"); label.textContent = name;
      const rename = document.createElement("button"); rename.type = "button"; rename.className = "button button-small"; rename.textContent = "Rename";
      rename.addEventListener("click", () => {
        const nextName = window.prompt("Rename branch", name)?.trim();
        if (!nextName || nextName === name) return;
        if (branchNames().some((branchName) => branchName.toLowerCase() === nextName.toLowerCase())) { showToast("That branch name already exists."); return; }
        const records = loadData(STORAGE_KEYS.employees, employees).map((employee) => employee.branch === name ? { ...employee, branch: nextName } : employee);
        const names = branchNames().map((branchName) => branchName === name ? nextName : branchName);
        if (!saveData(STORAGE_KEYS.employees, records) || !saveData(BRANCHES_KEY, names)) { showToast("Could not save the branch change."); return; }
        employees.splice(0, employees.length, ...records); render(); showToast("Branch renamed.");
      });
      row.append(label, rename); item.append(row); list.append(item);
    }
  }
  form.addEventListener("submit", (event) => {
    event.preventDefault(); const input = document.getElementById("new-branch"); const name = input.value.trim();
    if (!name || branchNames().some((branchName) => branchName.toLowerCase() === name.toLowerCase())) { showToast("Enter a new branch name."); return; }
    if (!saveData(BRANCHES_KEY, [...branchNames(), name])) { showToast("Could not save the new branch."); return; }
    input.value = ""; render(); showToast("Branch added.");
  });
  render();
}

function initEmployeesPage() {
  const openModalBtn = document.getElementById("open-employee-modal-btn");
  const closeModalBtn = document.getElementById("close-employee-modal-btn");
  const cancelModalBtn = document.getElementById("cancel-employee-modal-btn");
  const modal = document.getElementById("employee-modal");
  const employeeForm = document.getElementById("employee-form");

  if (!openModalBtn || !modal || !employeeForm) return;

  const basics = document.getElementById("employee-basics");
  const title = document.getElementById("modal-title");
  const description = document.getElementById("employee-modal-description");
  const submitButton = document.getElementById("save-employee-btn");
  const profileNotice = document.getElementById("profile-notice");
  const saveError = document.getElementById("employee-save-error");
  const idCorrection = document.getElementById("employee-id-correction");
  const correctedId = document.getElementById("corrected-employee-id");
  const position = document.getElementById("role");
  const branch = document.getElementById("employee-branch");
  const dailyRateInput = document.getElementById("daily_rate");
  const hireDateInput = document.getElementById("hire_date");
  const employmentType = document.getElementById("employment_type");
  const jobDetails = () => ({
    role: position.value,
    branch: branch.value.trim(),
    dailyRate: Number(dailyRateInput.value),
    hireDate: hireDateInput.value,
    employmentType: employmentType.value,
    loginPin: document.getElementById("login_pin").value || selectedEmployee?.loginPin || ""
  });
  const profileInputs = PROFILE_FIELDS.map((field) => employeeForm.elements.namedItem(field));
  let selectedEmployee = null;

  // Default daily rates (System Admin → Daily Wage Rates): choosing a position fills Daily Rate.
  // Opening an employee never changes their saved rate.
  const rateMessage = document.getElementById("role-rate-message");
  let wageDefaults = null;
  import("/modules/hr/wage-defaults.js").then((module) => { wageDefaults = module; }).catch(() => {});
  const showRateMessage = (text, isError = false) => {
    if (!rateMessage) return;
    rateMessage.textContent = text;
    rateMessage.hidden = !text;
    rateMessage.classList.toggle("is-error", Boolean(text) && isError);
    position.setAttribute("aria-invalid", String(Boolean(text) && isError));
  };
  position.addEventListener("change", () => {
    if (!wageDefaults) return;
    const result = wageDefaults.rateForPosition(wageDefaults.readWageDefaults(), position.value);
    if (result.rate) dailyRateInput.value = result.rate;
    showRateMessage(result.rate ? result.message : result.error, Boolean(result.error));
  });

  const openProfile = (employee = null) => {
    selectedEmployee = employee;
    employeeForm.reset();
    const allBranches = [...new Set([...branchNames(), ...employees.map((record) => record.branch).filter(Boolean)])];
    branch.replaceChildren(new Option("Select branch", ""), ...allBranches.map((name) => new Option(name, name)));
    for (const [control, value] of [[position, employee?.role], [employmentType, employee?.employmentType]]) {
      if (value && ![...control.options].some((option) => option.value === value)) {
        control.add(new Option(value, value));
      }
      control.value = value || "";
    }
    // Positions the System Admin gave a default rate are selectable too.
    for (const rate of wageDefaults?.readWageDefaults().list || []) {
      if (![...position.options].some((option) => option.value.toLowerCase() === rate.position.toLowerCase())) position.add(new Option(rate.position, rate.position));
    }
    showRateMessage("");
    branch.value = employee?.branch || DEFAULT_BRANCHES[0];
    dailyRateInput.value = employee?.dailyRate ?? "";
    hireDateInput.value = employee?.hireDate ?? "";
    saveError.hidden = true;
    basics.hidden = basics.disabled = Boolean(employee);
    const hasDuplicate = employee && employeeIdInUse(employee.id, employees, employees.indexOf(employee));
    idCorrection.hidden = correctedId.disabled = !hasDuplicate;
    correctedId.required = Boolean(hasDuplicate);
    title.textContent = employee ? employee.name : "Add New Employee";
    description.textContent = employee ? `${employee.id} · ${employee.role}` : "Register a bakery staff member.";
    submitButton.textContent = employee ? "Save Profile" : "Save Employee";

    for (const input of profileInputs) {
      input.value = employee?.[input.name] ?? "";
    }
    const missing = profileInputs.filter((input) => !input.value);
    profileNotice.hidden = !employee || !missing.length;
    profileNotice.textContent = `${missing.length} optional details still missing. You can add them now or come back later.`;
    modal.showModal();
  };

  renderEmployees(profileInputs, openProfile);

  const closeModal = () => {
    modal.close();
    employeeForm.reset();
  };

  openModalBtn.addEventListener("click", () => openProfile());

  if (closeModalBtn) closeModalBtn.addEventListener("click", closeModal);
  if (cancelModalBtn) cancelModalBtn.addEventListener("click", closeModal);

  modal.addEventListener("click", (event) => {
    if (event.target === modal) {
      closeModal();
    }
  });

  employeeForm.addEventListener("submit", (event) => {
    event.preventDefault();

    const storedEmployees = loadData(STORAGE_KEYS.employees, employees);
    const profile = Object.fromEntries(profileInputs.map((input) => [input.name, input.value.trim()]));

    if (!hireDateInput.value || hireDateInput.value > bakeryToday()) {
      saveError.textContent = hireDateInput.value ? "Hire date cannot be in the future." : "Enter a hire date.";
      saveError.hidden = false;
      hireDateInput.focus();
      return;
    }
    const rateError = wageDefaults?.positionRateError(wageDefaults.readWageDefaults(), { position: position.value, previousPosition: selectedEmployee ? selectedEmployee.role ?? "" : null }) || "";
    if (rateError) {
      saveError.textContent = rateError;
      saveError.hidden = false;
      showRateMessage(rateError, true);
      position.focus();
      return;
    }
    if (!(Number(dailyRateInput.value) > 0)) {
      saveError.textContent = "Enter a daily rate greater than zero.";
      saveError.hidden = false;
      dailyRateInput.focus();
      return;
    }

    if (!branch.value.trim()) {
      saveError.textContent = "Please select a branch for this employee.";
      saveError.hidden = false;
      branch.focus();
      return;
    }

    if (selectedEmployee) {
      const index = employees.indexOf(selectedEmployee);
      const stored = storedEmployees[index];
      if (!stored || stored.id !== selectedEmployee.id || stored.name !== selectedEmployee.name) {
        saveError.textContent = "This employee record changed. Refresh the directory and try again.";
        saveError.hidden = false;
        return;
      }

      const id = correctedId.disabled ? stored.id : correctedId.value.trim();
      if (!id || employeeIdInUse(id, storedEmployees, index)) {
        saveError.textContent = "Enter a unique employee ID. This ID is blank or already in use.";
        saveError.hidden = false;
        if (!correctedId.disabled) correctedId.focus();
        return;
      }

      const updated = { ...stored, ...profile, ...jobDetails(), id };
      const nextEmployees = storedEmployees.map((employee, position) => position === index ? updated : employee);
      if (!saveData(STORAGE_KEYS.employees, nextEmployees)) {
        saveError.textContent = "The browser could not save this profile. Check your site storage settings and try again.";
        saveError.hidden = false;
        return;
      }
      employees.splice(0, employees.length, ...nextEmployees);
      closeModal();
      renderEmployees(profileInputs, openProfile);
      refreshHrNotifications();
      showToast(`Saved profile for ${updated.name}.`);
      return;
    }

    const empId = document.getElementById("emp_id").value.trim();
    const firstName = document.getElementById("first_name").value.trim();
    const middleName = document.getElementById("middle_name").value.trim();
    const lastName = document.getElementById("last_name").value.trim();
    const fullName = [firstName, middleName, lastName].filter(Boolean).join(" ");
    const status = document.getElementById("status").value;
    if (document.getElementById("login_pin").value.length < 4) {
      saveError.textContent = "Set an employee portal PIN with at least 4 characters.";
      saveError.hidden = false;
      document.getElementById("login_pin").focus();
      return;
    }

    if (!empId || !firstName || !lastName) {
      saveError.textContent = "Enter the employee ID, first name, and last name.";
      saveError.hidden = false;
      return;
    }

    if (employeeIdInUse(empId, storedEmployees)) {
      saveError.textContent = `Employee ID ${empId} is already in use. Enter a unique ID.`;
      saveError.hidden = false;
      document.getElementById("emp_id").focus();
      return;
    }

    const employee = {
      ...profile,
      id: empId,
      name: fullName,
      firstName,
      middleName,
      lastName,
      workEmail: document.getElementById("work_email").value.trim(),
      phone: document.getElementById("phone").value.trim(),
      ...jobDetails(),
      status
    };

    const nextEmployees = [...storedEmployees, employee];
    if (!saveData(STORAGE_KEYS.employees, nextEmployees)) {
      saveError.textContent = "The browser could not save this employee. Check your site storage settings and try again.";
      saveError.hidden = false;
      return;
    }
    employees.splice(0, employees.length, ...nextEmployees);
    closeModal();
    renderEmployees(profileInputs, openProfile);
    refreshHrNotifications();
    showToast(`Added ${fullName} (${empId}) to Employee Directory.`);
  });
}

const LEAVE_FILE_LIMIT = 2 * 1024 * 1024;
const LEAVE_FILE_DATA = /^data:(application\/pdf|image\/png|image\/jpeg);base64,[a-z0-9+/]+=*$/i;

function leaveCalendarDays(request) {
  if (!request.dateFrom || !request.dateTo) return null;
  const start = Date.parse(request.dateFrom + "T00:00:00Z");
  const end = Date.parse(request.dateTo + "T00:00:00Z");
  return Number.isFinite(end - start) && end >= start ? (end - start) / 86400000 + 1 : null;
}

function remainingLeaveDays(request, records) {
  if (!Number.isFinite(request.openingBalanceDays) || !request.dateFrom) return null;
  const year = request.dateFrom.slice(0, 4);
  const used = records.filter((item) => item !== request && item.status === "Approved"
    && item.employee === request.employee && item.type === request.type && item.dateFrom?.startsWith(year))
    .reduce((days, item) => days + (item.chargedDays ?? leaveCalendarDays(item) ?? 0), 0);
  return request.openingBalanceDays - used;
}

function formatLeaveDate(value) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  const options = { dateStyle: "medium" };
  if (value.length === 10) options.timeZone = "UTC";
  return new Intl.DateTimeFormat("en-PH", options).format(date);
}

function readLeaveFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("A file could not be read. Please try again."));
    reader.onload = () => {
      if (!LEAVE_FILE_DATA.test(reader.result)) {
        reject(new Error("Use PDF, PNG, or JPEG files."));
        return;
      }
      resolve({ name: file.name, size: file.size, data: reader.result });
    };
    reader.readAsDataURL(file);
  });
}

function renderLeaves() {
  const tbody = document.getElementById("leave-table-body");
  tbody.replaceChildren();
  for (const [index, item] of leaves.entries()) {
    const row = tbody.insertRow();
    const dates = item.dateFrom && item.dateTo
      ? `${formatLeaveDate(item.dateFrom)} – ${formatLeaveDate(item.dateTo)}`
      : item.dates || "Not recorded";
    for (const value of [item.employee, item.type, dates]) row.insertCell().textContent = value;

    const badge = document.createElement("span");
    const statusClass = { Approved: "status-active", Rejected: "status-rejected" }[item.status] || "status-pending";
    badge.classList.add("status-badge", statusClass);
    badge.textContent = item.status;
    row.insertCell().append(badge);

    const button = document.createElement("button");
    button.type = "button";
    button.className = "button button-small";
    button.dataset.index = index;
    button.textContent = "View Details";
    button.setAttribute("aria-label", `View leave details for ${item.employee}`);
    row.insertCell().append(button);
  }
}

function initLeavePage() {
  const tbody = document.getElementById("leave-table-body");
  const dialog = document.getElementById("leave-dialog");
  const form = document.getElementById("leave-review-form");
  const remarks = document.getElementById("leave-remarks");
  const fileInput = document.getElementById("leave-files");
  const fileList = document.getElementById("leave-file-list");
  const error = document.getElementById("leave-review-error");
  const approveButton = document.getElementById("approve-leave");
  const rejectButton = document.getElementById("reject-leave");
  const buttons = [...dialog.querySelectorAll("button")];
  let requestIndex = -1;
  let saving = false;

  function showDetails(request) {
    const duration = leaveCalendarDays(request);
    const balance = remainingLeaveDays(request, leaves);
    let balanceText = "Balance not configured";
    if (request.status === "Approved" && Number.isFinite(request.balanceAfterApproval)) {
      balanceText = `${request.balanceAfterApproval} days remaining at approval`;
    } else if (balance !== null && request.status !== "Approved") {
      balanceText = `${balance} days available`;
      if (duration !== null && request.status === "Pending") {
        balanceText += ` · ${balance - duration} days after approval`;
      }
    }
    const details = {
      employee: request.employee,
      requested: formatLeaveDate(request.requestedAt),
      type: request.type,
      balance: balanceText,
      from: formatLeaveDate(request.dateFrom),
      to: formatLeaveDate(request.dateTo),
      duration: duration === null ? "Not recorded" : `${duration} calendar ${duration === 1 ? "day" : "days"}`,
      approved: request.approvedAt ? formatLeaveDate(request.approvedAt) : request.status === "Approved" ? "Not recorded" : "Not approved",
      description: request.description || "No description provided."
    };
    for (const [key, value] of Object.entries(details)) {
      document.getElementById(`leave-detail-${key}`).textContent = value;
    }
    document.getElementById("leave-review-status").textContent = [request.id, request.status].filter(Boolean).join(" · ");
    remarks.value = request.remarks || "";
    fileInput.value = "";
    fileList.replaceChildren();
    const files = (request.attachments || []).filter((file) => LEAVE_FILE_DATA.test(file.data));
    for (const file of files) {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = file.data;
      link.download = file.name;
      link.textContent = file.name;
      item.append(link);
      fileList.append(item);
    }
    document.getElementById("leave-files-empty").hidden = files.length > 0;
    approveButton.hidden = rejectButton.hidden = request.status !== "Pending";
    error.hidden = true;
  }

  renderLeaves();
  tbody.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-index]");
    if (!button) return;
    requestIndex = Number(button.dataset.index);
    showDetails(leaves[requestIndex]);
    dialog.showModal();
  });
  document.getElementById("close-leave-dialog").addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", (event) => {
    if (saving) event.preventDefault();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (saving) return;
    const request = leaves[requestIndex];
    const action = event.submitter?.value || "save";
    const files = [...fileInput.files];
    const attachments = request.attachments || [];
    const totalSize = [...attachments, ...files].reduce((size, file) => size + file.size, 0);
    const next = { ...request, remarks: remarks.value.trim() };

    saving = true;
    error.hidden = true;
    for (const button of buttons) button.disabled = true;
    try {
      if (action !== "save" && request.status !== "Pending") throw new Error("This request has already been reviewed.");
      if (action === "Approved") {
        const duration = leaveCalendarDays(request);
        const balance = remainingLeaveDays(request, leaves);
        if (duration !== null && balance !== null && duration > balance) {
          throw new Error("This request exceeds the available leave balance.");
        }
        next.approvedAt = new Date().toISOString();
        next.chargedDays = duration;
        next.balanceAfterApproval = duration !== null && balance !== null ? balance - duration : null;
      }
      if (action !== "save") next.status = action;
      if (files.length && totalSize > LEAVE_FILE_LIMIT) throw new Error("Supporting files must total 2 MB or less.");
      next.attachments = [...attachments, ...await Promise.all(files.map(readLeaveFile))];

      const updated = leaves.map((item, index) => index === requestIndex ? next : item);
      if (!saveData(STORAGE_KEYS.leaves, updated)) throw new Error("The browser could not save the request. Check available site storage and try again.");
      leaves[requestIndex] = next;
      renderLeaves();
      refreshHrNotifications();
      showDetails(next);
      dialog.close();
      tbody.querySelector(`button[data-index="${requestIndex}"]`)?.focus();
      showToast(action === "save" ? "Leave details saved." : `Leave request ${action.toLowerCase()}.`);
    } catch (problem) {
      error.textContent = problem.message;
      error.hidden = false;
    } finally {
      saving = false;
      for (const button of buttons) button.disabled = false;
    }
  });
}

function initStaffListScrolling() {
  const viewport = document.getElementById("staff-list-scroll");
  if (!viewport) return;
  const up = document.getElementById("staff-list-up");
  const down = document.getElementById("staff-list-down");

  function syncButtons() {
    up.disabled = viewport.scrollTop <= 1;
    down.disabled = viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop <= 1;
  }

  up.addEventListener("click", () => viewport.scrollBy(0, -Math.round(viewport.clientHeight * 0.75)));
  down.addEventListener("click", () => viewport.scrollBy(0, Math.round(viewport.clientHeight * 0.75)));
  viewport.addEventListener("scroll", syncButtons, { passive: true });
  const observer = new ResizeObserver(syncButtons);
  observer.observe(viewport);
  observer.observe(viewport.querySelector("table"));
  syncButtons();
}

function initListControls(tableBody, searchHint) {
  const tableWrap = tableBody.closest(".table-wrap");
  const toolbar = document.createElement("div");
  toolbar.className = "list-toolbar";
  toolbar.innerHTML = `
    <label class="list-search">
      <span class="list-search-icon" aria-hidden="true"></span>
      <input type="search" aria-label="Search this list">
    </label>
    <label class="list-page-size">Show
      <select aria-label="Entries per page">
        <option>10</option>
        <option>25</option>
        <option>50</option>
      </select>
      entries
    </label>
  `;
  const footer = document.createElement("div");
  footer.className = "list-footer";
  footer.innerHTML = `
    <p role="status"></p>
    <nav class="list-pagination" aria-label="List pagination">
      <button type="button" class="button button-small">Previous</button>
      <span class="list-current-page" aria-current="page"></span>
      <button type="button" class="button button-small">Next</button>
    </nav>
  `;
  tableWrap.before(toolbar);
  tableWrap.after(footer);

  const search = toolbar.querySelector("input");
  const pageSize = toolbar.querySelector("select");
  const summary = footer.querySelector("[role=status]");
  const [previous, next] = footer.querySelectorAll("button");
  const current = footer.querySelector("[aria-current=page]");
  search.placeholder = searchHint;
  search.setAttribute("aria-label", searchHint);
  let page = 1;

  function refresh() {
    const terms = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const rows = [...tableBody.rows];
    const matches = rows.filter((row) => {
      const searchable = [...row.cells]
        .filter((cell) => !cell.querySelector("button"))
        .map((cell) => cell.textContent.toLowerCase())
        .join(" ");
      return terms.every((term) => searchable.includes(term));
    });
    const size = Number(pageSize.value);
    const pageCount = Math.max(1, Math.ceil(matches.length / size));
    page = Math.min(page, pageCount);

    const start = (page - 1) * size;
    const end = Math.min(start + size, matches.length);
    const visible = new Set(matches.slice(start, end));
    for (const row of rows) row.hidden = !visible.has(row);

    summary.textContent = matches.length
      ? `Showing ${start + 1} to ${end} of ${matches.length} ${matches.length === 1 ? "entry" : "entries"}`
      : rows.length ? "No entries match your search." : "No entries to show.";
    if (matches.length && matches.length !== rows.length) {
      summary.textContent += ` (filtered from ${rows.length} total)`;
    }
    current.textContent = String(page);
    current.setAttribute("aria-label", `Page ${page} of ${pageCount}`);
    previous.disabled = page === 1;
    next.disabled = page === pageCount;
  }

  function resetPage() {
    page = 1;
    tableWrap.scrollTo({ top: 0, behavior: "instant" });
    refresh();
  }

  search.addEventListener("input", resetPage);
  pageSize.addEventListener("change", resetPage);
  previous.addEventListener("click", () => {
    page -= 1;
    tableWrap.scrollTo({ top: 0, behavior: "instant" });
    refresh();
  });
  next.addEventListener("click", () => {
    page += 1;
    tableWrap.scrollTo({ top: 0, behavior: "instant" });
    refresh();
  });

  new MutationObserver(refresh).observe(tableBody, { childList: true });
  refresh();
}

function getHrAlerts(employeeRecords, leaveRecords, basePath) {
  const alerts = leaveRecords.filter((leave) => leave.status === "Pending").map((leave) => ({
    title: `${leave.employee} · ${leave.type}`,
    detail: `Awaiting leave approval · ${leave.dates}`,
    href: `${basePath}leave/leave.html#leave-table-body`
  }));

  for (const employee of employeeRecords) {
    const missing = PROFILE_FIELDS.filter((field) => !employee[field]).length;
    if (missing) {
      alerts.push({
        title: employee.name,
        detail: `${missing} missing profile ${missing === 1 ? "detail" : "details"}`,
        href: `${basePath}employees/employees.html#employee-table-body`
      });
    }
  }
  return alerts;
}

function initHrNotifications() {
  const profile = document.querySelector(".hr-header .profile");
  const header = profile.closest(".hr-header");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "button hr-notification-button";
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", "hr-notification-panel");
  button.innerHTML = '<span aria-hidden="true">&#128276;&#65038;</span><span class="hr-notification-count" aria-hidden="true"></span>';

  const panel = document.createElement("section");
  panel.id = "hr-notification-panel";
  panel.className = "hr-notification-panel";
  panel.hidden = true;
  panel.setAttribute("aria-labelledby", "hr-notification-title");
  panel.innerHTML = '<h2 id="hr-notification-title">Notifications</h2><p>No items need your attention.</p><ul></ul>';
  profile.prepend(button);
  header.append(panel);

  const count = button.querySelector(".hr-notification-count");
  const list = panel.querySelector("ul");
  const empty = panel.querySelector("p");
  const basePath = ["overview", "branches", "employee-portal"].includes(document.body.dataset.page) ? "" : "../";

  function refresh() {
    const alerts = getHrAlerts(
      loadData(STORAGE_KEYS.employees, employees),
      loadData(STORAGE_KEYS.leaves, leaves),
      basePath
    );

    count.textContent = alerts.length > 99 ? "99+" : String(alerts.length);
    count.hidden = alerts.length === 0;
    button.setAttribute("aria-label", `Notifications, ${alerts.length} ${alerts.length === 1 ? "item needs" : "items need"} attention`);
    empty.hidden = alerts.length > 0;
    list.replaceChildren();
    for (const alert of alerts) {
      const item = document.createElement("li");
      const link = document.createElement("a");
      const title = document.createElement("strong");
      const detail = document.createElement("span");
      link.href = alert.href;
      title.textContent = alert.title;
      detail.textContent = alert.detail;
      link.append(title, detail);
      item.append(link);
      list.append(item);
    }
  }

  function setOpen(open) {
    panel.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  }

  button.addEventListener("click", () => {
    if (panel.hidden) refresh();
    setOpen(panel.hidden);
  });
  document.addEventListener("click", (event) => {
    if (button.contains(event.target) || panel.contains(event.target)) return;
    setOpen(false);
  });
  list.addEventListener("click", (event) => {
    if (event.target.closest("a")) setOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || panel.hidden) return;
    setOpen(false);
    button.focus();
  });
  window.addEventListener("storage", (event) => {
    if (!event.key || event.key === STORAGE_KEYS.employees || event.key === STORAGE_KEYS.leaves) refresh();
  });

  refresh();
  return refresh;
}

const refreshHrNotifications = initHrNotifications();
const page = document.body.dataset.page;
if (page === "branches") initBranchesPage();
if (page === "employees") initEmployeesPage();
if (page === "leave") initLeavePage();

const listSearchHints = {
  "employee-table-body": "Search employee ID, name, branch, or position",
  "attendance-table-body": "Search employee, branch, shift, or attendance status",
  "leave-table-body": "Search employee, leave type, or status"
};

for (const [id, hint] of Object.entries(listSearchHints)) {
  const tableBody = document.getElementById(id);
  if (tableBody) initListControls(tableBody, hint);
}

initStaffListScrolling();
