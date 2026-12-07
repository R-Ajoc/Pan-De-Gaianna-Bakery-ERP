const STORAGE_KEYS = {
  employees: "pdg_hr_employees_v1",
  attendance: "pdg_hr_attendance_v1",
  leaves: "pdg_hr_leaves_v1"
};

const DEFAULT_EMPLOYEES = [
  {
    id: "EMP-001",
    name: "Maria Santos",
    role: "Head Baker",
    shift: "Morning (4:00 AM - 12:00 PM)",
    status: "Active"
  },
  {
    id: "EMP-002",
    name: "Carlo Reyes",
    role: "Cashier",
    shift: "Afternoon (12:00 PM - 8:00 PM)",
    status: "Active"
  },
  {
    id: "EMP-003",
    name: "Ana Lim",
    role: "Assistant Baker",
    shift: "Morning (4:00 AM - 12:00 PM)",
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

const DEFAULT_LEAVES = [
  {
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
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

const employees = loadData(STORAGE_KEYS.employees, DEFAULT_EMPLOYEES);
const attendance = loadData(STORAGE_KEYS.attendance, DEFAULT_ATTENDANCE);
const leaves = loadData(STORAGE_KEYS.leaves, DEFAULT_LEAVES);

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

function renderOverviewStats() {
  const totalEl = document.getElementById("total-employees");
  const onDutyEl = document.getElementById("on-duty-count");
  const onLeaveEl = document.getElementById("on-leave-count");
  const pendingLeaveEl = document.getElementById("pending-leave-count");

  if (!totalEl) return;

  const onDutyCount = attendance.filter((item) => item.status === "On Duty").length;
  const onLeaveCount = employees.filter((emp) => emp.status === "On Leave").length;
  const pendingLeaveCount = leaves.filter((item) => item.status === "Pending").length;

  totalEl.textContent = String(employees.length);
  if (onDutyEl) onDutyEl.textContent = String(onDutyCount);
  if (onLeaveEl) onLeaveEl.textContent = String(onLeaveCount);
  if (pendingLeaveEl) pendingLeaveEl.textContent = String(pendingLeaveCount);
}

function renderEmployees() {
  const tbody = document.getElementById("employee-table-body");
  if (!tbody) return;

  tbody.innerHTML = employees
    .map((emp) => {
      const badgeClass = emp.status === "Active" ? "status-active" : "status-leave";
      return `
        <tr>
          <td>${emp.id}</td>
          <td>${emp.name}</td>
          <td>${emp.role}</td>
          <td>${emp.shift}</td>
          <td><span class="status-badge ${badgeClass}">${emp.status}</span></td>
        </tr>
      `;
    })
    .join("");
}

function initEmployeesPage() {
  const openModalBtn = document.getElementById("open-employee-modal-btn");
  const closeModalBtn = document.getElementById("close-employee-modal-btn");
  const cancelModalBtn = document.getElementById("cancel-employee-modal-btn");
  const modal = document.getElementById("employee-modal");
  const employeeForm = document.getElementById("employee-form");

  if (!openModalBtn || !modal || !employeeForm) return;

  renderEmployees();

  const closeModal = () => {
    modal.close();
    employeeForm.reset();
  };

  openModalBtn.addEventListener("click", () => {
    modal.showModal();
  });

  if (closeModalBtn) closeModalBtn.addEventListener("click", closeModal);
  if (cancelModalBtn) cancelModalBtn.addEventListener("click", closeModal);

  // Close when clicking the dark backdrop outside the card
  modal.addEventListener("click", (event) => {
    if (event.target === modal) {
      closeModal();
    }
  });

  employeeForm.addEventListener("submit", (event) => {
    event.preventDefault();

    const empId = document.getElementById("emp_id").value.trim();
    const fullName = document.getElementById("full_name").value.trim();
    const role = document.getElementById("role").value;
    const shift = document.getElementById("shift").value;
    const status = document.getElementById("status").value;

    if (!empId || !fullName) return;

    employees.push({
      id: empId,
      name: fullName,
      role,
      shift,
      status
    });

    saveData(STORAGE_KEYS.employees, employees);
    renderEmployees();
    closeModal();
    showToast(`Added ${fullName} (${empId}) to Employee Directory.`);
  });
}

function initAttendancePage() {
  const tbody = document.getElementById("attendance-table-body");
  if (!tbody) return;

  tbody.innerHTML = attendance
    .map((row) => `
      <tr>
        <td>${row.employee}</td>
        <td>${row.shift}</td>
        <td>${row.timeIn}</td>
        <td>${row.timeOut}</td>
        <td><span class="status-badge status-active">${row.status}</span></td>
      </tr>
    `)
    .join("");
}

function renderLeaves() {
  const tbody = document.getElementById("leave-table-body");
  if (!tbody) return;

  tbody.innerHTML = leaves
    .map((item, index) => {
      let badgeClass = "status-pending";
      if (item.status === "Approved") badgeClass = "status-active";
      if (item.status === "Rejected") badgeClass = "status-rejected";

      return `
        <tr>
          <td>${item.employee}</td>
          <td>${item.type}</td>
          <td>${item.dates}</td>
          <td><span class="status-badge ${badgeClass}">${item.status}</span></td>
          <td>
            <div class="actions">
              <button type="button" class="button button-primary button-small" data-action="approve" data-index="${index}">Approve</button>
              <button type="button" class="button button-small" data-action="reject" data-index="${index}">Reject</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
}

function initLeavePage() {
  const tbody = document.getElementById("leave-table-body");
  if (!tbody) return;

  renderLeaves();

  tbody.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-action]");
    if (!btn) return;

    const index = Number(btn.dataset.index);
    const action = btn.dataset.action;
    if (!leaves[index]) return;

    const nextStatus = action === "approve" ? "Approved" : "Rejected";
    leaves[index].status = nextStatus;
    saveData(STORAGE_KEYS.leaves, leaves);
    renderLeaves();
    showToast(`Leave request for ${leaves[index].employee} marked as ${nextStatus}.`);
  });
}

function initPayrollPage() {
  const payrollForm = document.getElementById("payroll-form");
  const payrollResult = document.getElementById("payroll-result");
  if (!payrollForm || !payrollResult) return;

  payrollForm.addEventListener("submit", (event) => {
    event.preventDefault();

    const daysWorked = parseFloat(document.getElementById("days_worked").value) || 0;
    const dailyRate = parseFloat(document.getElementById("daily_rate").value) || 0;
    const overtimePay = parseFloat(document.getElementById("overtime_pay").value) || 0;
    const deductions = parseFloat(document.getElementById("deductions").value) || 0;

    const netPay = (daysWorked * dailyRate) + overtimePay - deductions;

    payrollResult.innerHTML = `<strong>Net Pay:</strong> ₱${netPay.toLocaleString("en-PH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`;

    showToast("Payroll net pay computed.");
  });
}

const page = document.body.dataset.page;
if (page === "overview") renderOverviewStats();
if (page === "employees") initEmployeesPage();
if (page === "attendance") initAttendancePage();
if (page === "leave") initLeavePage();
if (page === "payroll") initPayrollPage();S