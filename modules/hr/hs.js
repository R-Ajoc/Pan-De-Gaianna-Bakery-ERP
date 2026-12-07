const toggleFormBtn = document.getElementById("toggle-form-btn");
const employeeForm = document.getElementById("employee-form");
const employeeTableBody = document.getElementById("employee-table-body");
const totalEmployeesEl = document.getElementById("total-employees");

toggleFormBtn.addEventListener("click", function () {
  const isHidden = employeeForm.style.display === "none";
  employeeForm.style.display = isHidden ? "block" : "none";
  toggleFormBtn.textContent = isHidden ? "Close Form" : "+ New Employee";
});

employeeForm.addEventListener("submit", function (event) {
  event.preventDefault();

  const empId = document.getElementById("emp_id").value.trim();
  const fullName = document.getElementById("full_name").value.trim();
  const role = document.getElementById("role").value;
  const shift = document.getElementById("shift").value;
  const status = document.getElementById("status").value;

  if (!empId || !fullName) return;

  const badgeClass = status === "Active" ? "badge-active" : "badge-leave";

  const newRow = document.createElement("tr");
  newRow.innerHTML = `
    <td>${empId}</td>
    <td>${fullName}</td>
    <td>${role}</td>
    <td>${shift}</td>
    <td><span class="badge ${badgeClass}">${status}</span></td>
  `;

  employeeTableBody.appendChild(newRow);

  const currentTotal = parseInt(totalEmployeesEl.textContent, 10) || 0;
  totalEmployeesEl.textContent = currentTotal + 1;

  employeeForm.reset();
  employeeForm.style.display = "none";
  toggleFormBtn.textContent = "+ New Employee";
});

function updateLeaveStatus(buttonElement, newStatus) {
  const row = buttonElement.closest("tr");
  const statusCell = row.querySelector(".leave-status");
  statusCell.textContent = newStatus;
}

const payrollForm = document.getElementById("payroll-form");
const payrollResult = document.getElementById("payroll-result");

payrollForm.addEventListener("submit", function (event) {
  event.preventDefault();

  const daysWorked = parseFloat(document.getElementById("days_worked").value) || 0;
  const dailyRate = parseFloat(document.getElementById("daily_rate").value) || 0;
  const overtimePay = parseFloat(document.getElementById("overtime_pay").value) || 0;
  const deductions = parseFloat(document.getElementById("deductions").value) || 0;

  const grossPay = (daysWorked * dailyRate) + overtimePay;
  const netPay = grossPay - deductions;

  payrollResult.innerHTML = `<strong>Net Pay:</strong> ₱${netPay.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
});