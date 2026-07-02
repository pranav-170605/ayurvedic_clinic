/**
 * AYURSMART DOCTOR DASHBOARD CONTROLLER
 * Manages clinical data, API integrations, patient history audits, and report compiling.
 */

var API_BASE = window.location.origin + '/api';
var headers = {
  'Content-Type': 'application/json',
  'Authorization': 'Bearer ' + localStorage.getItem('ayur_token')
};

// Global State
let selectedPatientId = null;
let selectedPatientName = "";
let selectedReportType = 'daily';
let medicinesCount = 0;

document.addEventListener('DOMContentLoaded', () => {
  // Check auth session
  if (!localStorage.getItem('ayur_token')) {
    window.location.href = 'login.html';
    return;
  }

  // 1. Initial Data Fetching
  fetchDashboardData();
  fetchTreatmentsCatalog();
  fetchNotifications();

  // Set default dates to Today
  const todayStr = new Date().toISOString().slice(0, 10);
  const visitDateInput = document.getElementById('presc-visit-date');
  if (visitDateInput) visitDateInput.value = todayStr;
  
  const scheduleDateInput = document.getElementById('schedule-start-date');
  if (scheduleDateInput) scheduleDateInput.value = todayStr;

  const followupDateInput = document.getElementById('followup-date');
  if (followupDateInput) followupDateInput.value = todayStr;

  const filterDateInput = document.getElementById('filter-date');
  if (filterDateInput) filterDateInput.value = todayStr;

  const filterStartDateInput = document.getElementById('filter-start-date');
  if (filterStartDateInput) filterStartDateInput.value = todayStr;

  const filterEndDateInput = document.getElementById('filter-end-date');
  if (filterEndDateInput) filterEndDateInput.value = todayStr;

  // Add initial medicine row in prescription builder
  addMedicineRow();

  // Register Form Submissions
  const newPatientForm = document.getElementById('new-patient-form');
  if (newPatientForm) {
    newPatientForm.addEventListener('submit', handlePatientRegistration);
  }

  const treatmentForm = document.getElementById('treatment-schedule-form');
  if (treatmentForm) {
    treatmentForm.addEventListener('submit', handleTreatmentScheduling);
  }

  const followupForm = document.getElementById('followup-schedule-form');
  if (followupForm) {
    followupForm.addEventListener('submit', handleFollowupScheduling);
  }

  // Poll for status updates every 20 seconds
  setInterval(() => {
    fetchDashboardData();
    fetchNotifications();
  }, 20000);
});

/**
 * Navigation: Switch Dashboard Sections
 */
function switchSection(sectionId) {
  console.log('switchSection called with:', sectionId);
  // Hide all sections
  document.querySelectorAll('.dashboard-section').forEach(sec => {
    sec.classList.add('d-none');
  });

  // Remove active from sidebar menus
  document.querySelectorAll('.sidebar-menu-item').forEach(menu => {
    menu.classList.remove('active');
  });

  // Show selected section
  const targetSection = document.getElementById(`sec-${sectionId}`);
  if (targetSection) targetSection.classList.remove('d-none');

  // Activate menu item
  const targetMenu = document.getElementById(`menu-${sectionId}`);
  if (targetMenu) targetMenu.classList.add('active');

  // Update Page Title Text
  const pageTitle = document.getElementById('page-title');
  const pageDesc = document.getElementById('page-desc');

  if (sectionId === 'overview') {
    pageTitle.innerText = "Clinic Overview";
    pageDesc.innerText = "Daily clinical operations summary";
    fetchDashboardData();
  } else if (sectionId === 'patients') {
    pageTitle.innerText = "Patient Directory";
    pageDesc.innerText = "Register new patients, view treatment history, and schedule consults";
    triggerPatientSearch(); // Auto-load recent patients on entering tab
  } else if (sectionId === 'prescriptions') {
    pageTitle.innerText = "Prescribe & Treat";
    pageDesc.innerText = "Compose Ayurvedic herbal formulas and schedule physical therapies";
  } else if (sectionId === 'reports') {
    pageTitle.innerText = "Reports & Logs";
    pageDesc.innerText = "Generate clinical, medicine cost, and monthly analytical audits";
  }
}

/**
 * Fetch and Populate Doctor Dashboard Widgets
 */
async function fetchDashboardData() {
  try {
    const response = await fetch(`${API_BASE}/reminders/doctor-dashboard`, { headers });
    if (!response.ok) throw new Error('Failed to load dashboard data');
    const data = await response.json();

    // Populate widgets
    document.getElementById('widget-patients-count').innerText = data.stats.totalPatients;
    document.getElementById('widget-pending-meds').innerText = data.stats.pendingMedicines;
    document.getElementById('widget-active-treatments').innerText = data.stats.activeTreatments;
    document.getElementById('widget-today-visits').innerText = data.todayVisits.length;

    // Populate Today's Patient Visits Table
    const visitsTbody = document.getElementById('today-visits-table-body');
    if (data.todayVisits.length === 0) {
      visitsTbody.innerHTML = `<tr><td colspan="4" class="text-center text-secondary py-4">No visits logged for today yet. Use the Patient Directory to add a visit.</td></tr>`;
    } else {
      visitsTbody.innerHTML = data.todayVisits.map(visit => `
        <tr class="border-bottom border-secondary-adjust" style="border-color: var(--border-soft) !important;">
          <td class="fw-bold">${visit.patient_name} <span class="small text-secondary">(${visit.patient_age} yrs, ${visit.patient_gender})</span></td>
          <td>
            <div><strong style="color: var(--accent-gold);">${visit.diagnosis}</strong></div>
            <div class="small text-secondary">Mobile: ${visit.patient_mobile}</div>
          </td>
          <td class="text-truncate" style="max-width: 200px;" title="${visit.symptoms || 'N/A'}">${visit.symptoms || 'N/A'}</td>
          <td>
            <button class="btn-premium btn-sm" onclick="loadPatientIntoWorkspace(${visit.patient_id})">
              <i class="fa-solid fa-folder-open"></i> Open History
            </button>
          </td>
        </tr>
      `).join('');
    }

    // Populate Today's Treatments Table
    const treatmentsTbody = document.getElementById('today-treatments-table-body');
    if (data.todayTreatments.length === 0) {
      treatmentsTbody.innerHTML = `<tr><td colspan="5" class="text-center text-secondary py-4">No treatments active for today.</td></tr>`;
    } else {
      treatmentsTbody.innerHTML = data.todayTreatments.map(t => `
        <tr class="border-bottom border-secondary-adjust" style="border-color: var(--border-soft) !important;">
          <td class="fw-bold">${t.patient_name}</td>
          <td><strong style="color: var(--accent-gold);">${t.treatment_name}</strong></td>
          <td>${t.start_date.slice(0, 10)}</td>
          <td>${t.number_of_days} days (${t.schedule})</td>
          <td class="small text-secondary text-truncate" style="max-width: 250px;">${t.special_instructions || 'None'}</td>
        </tr>
      `).join('');
    }

    // Populate Today's Follow-ups List
    const followupsList = document.getElementById('today-followups-list');
    if (data.todayFollowUps.length === 0) {
      followupsList.innerHTML = `<li class="text-secondary small py-3 text-center">No follow-ups scheduled for today</li>`;
    } else {
      followupsList.innerHTML = data.todayFollowUps.map(f => `
        <li class="clinic-list-item">
          <div class="item-main">
            <span class="item-title">${f.patient_name}</span>
            <div class="item-meta">
              <span><i class="fa-solid fa-mobile-screen"></i> ${f.patient_mobile}</span>
            </div>
            <span class="small text-secondary mt-1">${f.reason || 'Routine Pulse Review'}</span>
          </div>
          <button class="btn-premium btn-sm" onclick="loadPatientIntoWorkspace(${f.patient_id})">Open</button>
        </li>
      `).join('');
    }

    // Populate Pending Medicines List
    const medsList = document.getElementById('dashboard-pending-meds-list');
    if (data.pendingMedicines.length === 0) {
      medsList.innerHTML = `<li class="text-secondary small py-3 text-center">No active pending prescriptions</li>`;
    } else {
      medsList.innerHTML = data.pendingMedicines.map(p => `
        <li class="clinic-list-item">
          <div class="item-main">
            <span class="item-title">${p.patient_name}</span>
            <span class="small text-secondary">${p.diagnosis}</span>
            <span class="small mt-1 text-warning"><i class="fa-solid fa-spinner fa-spin me-1"></i> Maker: ${p.maker_status}</span>
          </div>
        </li>
      `).join('');
    }

  } catch (error) {
    console.error('Error fetching dashboard data:', error);
  }
}

/**
 * Fetch Ayurvedic Treatments Catalog for Dropdowns
 */
async function fetchTreatmentsCatalog() {
  try {
    const response = await fetch(`${API_BASE}/treatments`, { headers });
    if (!response.ok) throw new Error('Failed to load treatments catalog');
    const catalog = await response.json();

    const select = document.getElementById('schedule-treatment-id');
    if (select) {
      select.innerHTML = '<option value="">Select Treatment...</option>' + 
        catalog.map(t => `<option value="${t.id}">${t.name} (${t.duration_mins} mins)</option>`).join('');
    }
  } catch (error) {
    console.error('Error loading treatments catalog:', error);
  }
}

/**
 * Handle Patient Registration (Doctor Role)
 */
async function handlePatientRegistration(e) {
  e.preventDefault();
  
  const name = document.getElementById('reg-name').value;
  const mobile = document.getElementById('reg-mobile').value;
  const age = document.getElementById('reg-age').value;
  const gender = document.getElementById('reg-gender').value;
  const email = document.getElementById('reg-email').value;
  const address = document.getElementById('reg-address').value;

  try {
    const response = await fetch(`${API_BASE}/patients`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name, mobile, age, gender, email, address })
    });

    const data = await response.json();

    if (!response.ok) throw new Error(data.message || 'Failed to register patient');

    // Close Modal
    const modalEl = document.getElementById('newPatientModal');
    const modalInstance = bootstrap.Modal.getInstance(modalEl);
    modalInstance.hide();
    
    // Reset Form
    document.getElementById('new-patient-form').reset();
    
    // Auto-search and select the new patient
    document.getElementById('patient-search-input').value = mobile;
    triggerPatientSearch();

    alert('Patient registered successfully!');
    fetchDashboardData();

  } catch (error) {
    alert(error.message);
  }
}

/**
 * Trigger Instant Patient Search (Autocomplete-like list)
 */
async function triggerPatientSearch() {
  const query = document.getElementById('patient-search-input').value;
  const resultsContainer = document.getElementById('patient-results-list');

  try {
    const response = await fetch(`${API_BASE}/patients/search?q=${encodeURIComponent(query)}`, { headers });
    if (!response.ok) throw new Error('Search failed');
    const patients = await response.json();

    if (patients.length === 0) {
      resultsContainer.innerHTML = '<p class="text-secondary text-center py-4 mb-0">No matching patients found</p>';
      return;
    }

    resultsContainer.innerHTML = patients.map(p => `
      <button class="list-group-item list-group-item-action bg-transparent border-bottom text-white py-3 px-3" 
              onclick="loadPatientHistory(${p.id})">
        <div class="d-flex justify-content-between align-items-center">
          <strong>${p.name}</strong>
          <span class="badge bg-secondary small">${p.gender}, ${p.age} yrs</span>
        </div>
        <div class="small text-secondary mt-1">
          <i class="fa-solid fa-mobile-screen me-1"></i> ${p.mobile}
        </div>
      </button>
    `).join('');

  } catch (error) {
    console.error('Error searching patients:', error);
  }
}

/**
 * Select and load a patient history timeline
 */
async function loadPatientHistory(patientId) {
  const placeholder = document.getElementById('history-placeholder');
  const content = document.getElementById('history-content');

  try {
    const response = await fetch(`${API_BASE}/patients/${patientId}/history`, { headers });
    if (!response.ok) throw new Error('Failed to load patient history');
    const data = await response.json();

    // Set active state variables
    selectedPatientId = data.patient.id;
    selectedPatientName = data.patient.name;

    // Show Workspace elements
    placeholder.classList.add('d-none');
    content.classList.remove('d-none');

    // Populate Demographics
    document.getElementById('hist-patient-name').innerText = data.patient.name;
    document.getElementById('hist-patient-age').innerText = data.patient.age || 'N/A';
    document.getElementById('hist-patient-gender').innerText = data.patient.gender || 'N/A';
    document.getElementById('hist-patient-mobile').innerText = data.patient.mobile;
    document.getElementById('hist-patient-address').innerText = data.patient.address || 'No address logged';

    // Populate Visit Notes Timeline
    const timeline = document.getElementById('history-visits-timeline');
    if (data.visits.length === 0) {
      timeline.innerHTML = '<p class="text-secondary small py-2">No visits recorded</p>';
    } else {
      timeline.innerHTML = data.visits.map(v => `
        <div class="mb-4 position-relative">
          <div class="position-absolute" style="left: -22px; top: 5px; width: 10px; height: 10px; border-radius: 50%; background: var(--accent-gold);"></div>
          <div class="fw-bold text-warning">${v.visit_date.slice(0, 10)}</div>
          <div class="mt-1"><strong>Diagnosis:</strong> ${v.diagnosis}</div>
          <div class="small text-secondary mt-1"><strong>Symptoms:</strong> ${v.symptoms || 'None logged'}</div>
          <div class="small text-secondary"><strong>Doctor Notes:</strong> ${v.notes || 'None logged'}</div>
        </div>
      `).join('');
    }

    // Populate Prescriptions
    const prescContainer = document.getElementById('history-prescriptions-list');
    if (data.prescriptions.length === 0) {
      prescContainer.innerHTML = '<p class="text-secondary small py-2">No prescriptions issued</p>';
    } else {
      prescContainer.innerHTML = data.prescriptions.map(p => `
        <div class="glass-card p-3 mb-3 border-soft">
          <div class="d-flex justify-content-between align-items-center mb-2 border-bottom border-secondary-adjust pb-2" style="border-color: var(--border-soft) !important;">
            <div>
              <strong class="text-warning">${p.date.slice(0, 10)}</strong>
              <span class="small text-secondary ms-2">Dr. ${p.doctor_name || 'Praveen'}</span>
            </div>
            <span class="badge-custom badge-${p.status.toLowerCase()}">${p.status}</span>
          </div>
          <div class="small mb-2"><strong>Diagnosis:</strong> ${p.diagnosis}</div>
          <div class="order-meds-list p-2 rounded mb-2">
            ${p.medicines.map(med => `<div>- ${med.name} (${med.dosage} for ${med.duration}) x ${med.quantity} qty</div>`).join('')}
          </div>
          <div class="d-flex justify-content-between align-items-center text-secondary small">
            <span>Maker Cost: <strong>Rs. ${p.maker_cost ? parseFloat(p.maker_cost).toFixed(2) : '0.00'}</strong></span>
            <span>Notes: <em>${p.maker_notes || 'None'}</em></span>
          </div>
          ${p.status === 'Draft' ? `<button class="btn-premium btn-sm mt-3 w-100 justify-content-center" onclick="sendDraftPrescription(${p.id})">Send to Medicine Maker</button>` : ''}
        </div>
      `).join('');
    }

    // Populate Treatments
    const treatContainer = document.getElementById('history-treatments-list');
    if (data.treatments.length === 0) {
      treatContainer.innerHTML = '<p class="text-secondary small py-2">No treatments scheduled</p>';
    } else {
      treatContainer.innerHTML = data.treatments.map(t => `
        <div class="glass-card p-3 mb-3 border-soft">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <strong class="text-warning">${t.treatment_name}</strong>
            <span class="badge bg-secondary small">${t.status}</span>
          </div>
          <div class="small">Start Date: <strong>${t.start_date.slice(0, 10)}</strong></div>
          <div class="small">Duration: <strong>${t.number_of_days} days</strong> (${t.schedule})</div>
          <div class="small text-secondary mt-1">Instructions: ${t.special_instructions || 'None'}</div>
        </div>
      `).join('');
    }

    // Populate SMS Logs
    const smsContainer = document.getElementById('history-reminders-list');
    if (data.smsLogs.length === 0) {
      smsContainer.innerHTML = '<p class="text-secondary small py-2">No SMS notifications sent</p>';
    } else {
      smsContainer.innerHTML = data.smsLogs.map(s => `
        <div class="border-bottom border-secondary-adjust py-2" style="border-color: var(--border-soft) !important;">
          <div class="d-flex justify-content-between text-secondary small">
            <span>Type: <strong>${s.type}</strong></span>
            <span>Status: <strong class="text-success">${s.status}</strong></span>
          </div>
          <p class="mb-0 mt-1 small" style="color: var(--text-primary); font-style: italic;">"${s.message}"</p>
          <span class="text-secondary" style="font-size: 0.7rem;">Scheduled: ${s.scheduled_time ? s.scheduled_time.slice(0, 19).replace('T', ' ') : 'N/A'}</span>
        </div>
      `).join('');
    }

    // Bind Shortcut Buttons
    document.getElementById('btn-quick-diagnose').onclick = () => {
      loadPatientIntoPrescriptionWriter(data.patient.id, data.patient.name);
    };
    
    document.getElementById('btn-quick-treatment').onclick = () => {
      loadPatientIntoPrescriptionWriter(data.patient.id, data.patient.name);
      switchSection('prescriptions');
    };

  } catch (error) {
    alert(error.message);
  }
}

/**
 * Set active workspace patient in Prescribe Section
 */
function loadPatientIntoWorkspace(patientId) {
  loadPatientHistory(patientId);
  switchSection('patients');
}

function loadPatientIntoPrescriptionWriter(patientId, patientName) {
  document.getElementById('presc-patient-id').value = patientId;
  document.getElementById('presc-patient-display').value = patientName;
  
  // Set in-memory workspace state
  selectedPatientId = patientId;
  selectedPatientName = patientName;
  
  switchSection('prescriptions');
}

/**
 * Dynamic Form Medicine Rows
 */
function addMedicineRow() {
  const container = document.getElementById('medicines-container');
  const rowId = `med-row-${medicinesCount++}`;

  const row = document.createElement('div');
  row.className = 'row align-items-center mb-3 g-2';
  row.id = rowId;

  row.innerHTML = `
    <div class="col-md-4">
      <input type="text" class="form-control-custom med-name" placeholder="Medicine name (e.g. Ashwagandha Churna)" required>
    </div>
    <div class="col-md-2">
      <input type="text" class="form-control-custom med-dosage" placeholder="Dosage (e.g. 1-0-1)" required>
    </div>
    <div class="col-md-2">
      <input type="text" class="form-control-custom med-duration" placeholder="Duration (e.g. 15 days)" required>
    </div>
    <div class="col-md-1">
      <input type="number" class="form-control-custom med-quantity" placeholder="Qty" required min="1" value="1">
    </div>
    <div class="col-md-2">
      <input type="text" class="form-control-custom med-instructions" placeholder="Instructions (e.g. Warm Milk)">
    </div>
    <div class="col-md-1 text-center">
      <button type="button" class="btn btn-outline-danger btn-sm border-0" onclick="removeMedicineRow('${rowId}')">
        <i class="fa-solid fa-trash"></i>
      </button>
    </div>
  `;

  container.appendChild(row);
}

function removeMedicineRow(rowId) {
  const row = document.getElementById(rowId);
  if (row) row.remove();
}

/**
 * Doctor submits Prescription (either Draft or Sent)
 */
async function submitPrescription(status) {
  const patientId = document.getElementById('presc-patient-id').value;
  const visitDate = document.getElementById('presc-visit-date').value;
  const diagnosis = document.getElementById('presc-diagnosis').value;
  const symptoms = document.getElementById('presc-symptoms').value;
  const notes = document.getElementById('presc-notes').value;

  if (!patientId) {
    alert('Please select a patient from the Patient Directory first.');
    return;
  }
  if (!diagnosis) {
    alert('Please enter a clinical diagnosis.');
    return;
  }

  // Compile medicines
  const medicines = [];
  document.querySelectorAll('#medicines-container .row').forEach(row => {
    const name = row.querySelector('.med-name').value;
    const dosage = row.querySelector('.med-dosage').value;
    const duration = row.querySelector('.med-duration').value;
    const quantity = row.querySelector('.med-quantity').value;
    const instructions = row.querySelector('.med-instructions').value;

    if (name) {
      medicines.push({ name, dosage, duration, quantity, instructions });
    }
  });

  // Medicines are optional for consultation/follow-up visits

  try {
    const response = await fetch(`${API_BASE}/prescriptions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        patient_id: patientId,
        visit_date: visitDate,
        symptoms,
        diagnosis,
        notes,
        status,
        medicines
      })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Failed to submit prescription');

    alert(status === 'Sent' ? 'Prescription transmitted to Medicine Maker dashboard!' : 'Prescription saved as Draft.');
    
    // Clear Form
    document.getElementById('presc-diagnosis').value = '';
    document.getElementById('presc-symptoms').value = '';
    document.getElementById('presc-notes').value = '';
    document.getElementById('medicines-container').innerHTML = '';
    medicinesCount = 0;
    addMedicineRow();

    // Reload overview & dashboard
    fetchDashboardData();
    // Load patient history to verify
    loadPatientHistory(patientId);
    // Switch to overview section so they see the visit logged in the Today's Patients visits list
    switchSection('overview');

  } catch (error) {
    alert(error.message);
  }
}

/**
 * Send an existing Draft prescription
 */
async function sendDraftPrescription(prescId) {
  try {
    const response = await fetch(`${API_BASE}/prescriptions/${prescId}/send`, {
      method: 'PUT',
      headers
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Failed to send prescription');
    
    alert('Draft prescription sent successfully!');
    if (selectedPatientId) loadPatientHistory(selectedPatientId);
    fetchDashboardData();
  } catch (error) {
    alert(error.message);
  }
}

/**
 * Handle Treatment Scheduling Form
 */
async function handleTreatmentScheduling(e) {
  e.preventDefault();
  
  const patientId = selectedPatientId;
  const treatmentId = document.getElementById('schedule-treatment-id').value;
  const startDate = document.getElementById('schedule-start-date').value;
  const days = document.getElementById('schedule-days').value;
  const schedule = document.getElementById('schedule-rhythm').value;
  const instructions = document.getElementById('schedule-instructions').value;

  if (!patientId) {
    alert('Please select a patient from Directory.');
    return;
  }

  try {
    const response = await fetch(`${API_BASE}/treatments/schedule`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        patient_id: patientId,
        treatment_id: treatmentId,
        start_date: startDate,
        number_of_days: days,
        schedule,
        special_instructions: instructions
      })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Failed to schedule treatment');

    alert('Treatment scheduled! SMS reminder queued for patient.');
    document.getElementById('treatment-schedule-form').reset();
    fetchDashboardData();
    loadPatientHistory(patientId);
    switchSection('patients');

  } catch (error) {
    alert(error.message);
  }
}

/**
 * Handle Follow-up scheduling
 */
async function handleFollowupScheduling(e) {
  e.preventDefault();

  const patientId = selectedPatientId;
  const followUpDate = document.getElementById('followup-date').value;
  const reason = document.getElementById('followup-reason').value;

  if (!patientId) {
    alert('Please select a patient from Directory.');
    return;
  }

  try {
    const response = await fetch(`${API_BASE}/treatments/follow-up`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        patient_id: patientId,
        follow_up_date: followUpDate,
        reason
      })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Failed to schedule follow-up');

    alert('Follow-up scheduled! SMS reminder queued for patient.');
    document.getElementById('followup-schedule-form').reset();
    fetchDashboardData();
    loadPatientHistory(patientId);
    switchSection('patients');

  } catch (error) {
    alert(error.message);
  }
}

/**
 * Fetch and Render In-app Notifications for Doctor
 */
async function fetchNotifications() {
  try {
    const response = await fetch(`${API_BASE}/reminders/in-app`, { headers });
    if (!response.ok) throw new Error('Failed to load notifications');
    const notis = await response.json();

    const badge = document.getElementById('noti-badge');
    const dropdown = document.getElementById('noti-dropdown');

    const unreadCount = notis.filter(n => !n.is_read).length;
    if (unreadCount > 0) {
      badge.innerText = unreadCount;
      badge.classList.remove('d-none');
    } else {
      badge.classList.add('d-none');
    }

    if (notis.length === 0) {
      dropdown.innerHTML = '<li class="text-center py-2 text-secondary small">No notifications</li>';
      return;
    }

    dropdown.innerHTML = notis.map(n => `
      <li class="noti-item ${n.is_read ? '' : 'unread'}" onclick="markAsRead(${n.id})">
        <div class="noti-icon"><i class="fa-solid fa-info-circle"></i></div>
        <div class="noti-body">
          <div class="noti-text text-white small">${n.message}</div>
          <div class="noti-time">${n.created_at.slice(0, 19).replace('T', ' ')}</div>
        </div>
      </li>
    `).join('');

  } catch (error) {
    console.error('Error fetching notifications:', error);
  }
}

async function markAsRead(id) {
  try {
    await fetch(`${API_BASE}/reminders/in-app/${id}/read`, { method: 'PUT', headers });
    fetchNotifications();
  } catch (e) {
    console.error(e);
  }
}

/**
 * Report Type parameters switching
 */
function selectReportType(type) {
  selectedReportType = type;
  
  // Update active style
  document.querySelectorAll('#report-type-selector button').forEach(btn => {
    btn.classList.remove('active');
  });
  event.currentTarget.classList.add('active');

  // Hide all parameter groups
  document.getElementById('filter-date-group').classList.add('d-none');
  document.getElementById('filter-month-group').classList.add('d-none');
  document.getElementById('filter-range-group').classList.add('d-none');

  if (type === 'daily') {
    document.getElementById('filter-date-group').classList.remove('d-none');
  } else if (type === 'monthly') {
    document.getElementById('filter-month-group').classList.remove('d-none');
  } else if (['medicine', 'treatment', 'followup'].includes(type)) {
    document.getElementById('filter-range-group').classList.remove('d-none');
  }
}

/**
 * Generate Report Dynamic compiler
 */
async function generateReport() {
  const placeholder = document.getElementById('report-output-placeholder');
  const content = document.getElementById('report-view-content');
  const aggregatesContainer = document.getElementById('report-aggregates-container');
  const tablesContainer = document.getElementById('report-tables-container');

  // Get filter inputs
  const targetDate = document.getElementById('filter-date').value;
  const year = document.getElementById('filter-year').value;
  const month = document.getElementById('filter-month').value;
  const startDate = document.getElementById('filter-start-date').value;
  const endDate = document.getElementById('filter-end-date').value;

  let url = `${API_BASE}/reports`;
  let params = '';

  if (selectedReportType === 'daily') {
    url += `/daily`;
    params = `?date=${targetDate}`;
  } else if (selectedReportType === 'monthly') {
    url += `/monthly`;
    params = `?year=${year}&month=${month}`;
  } else if (selectedReportType === 'medicine') {
    url += `/medicines`;
    params = `?startDate=${startDate}&endDate=${endDate}`;
  } else if (selectedReportType === 'treatment') {
    url += `/treatments`;
    params = `?startDate=${startDate}&endDate=${endDate}`;
  } else if (selectedReportType === 'followup') {
    url += `/follow-ups`;
    params = `?startDate=${startDate}&endDate=${endDate}`;
  }

  try {
    const response = await fetch(url + params, { headers });
    if (!response.ok) throw new Error('Report generation failed');
    const data = await response.json();

    // Show report content frame
    placeholder.classList.add('d-none');
    content.classList.remove('d-none');

    // Title and subheadings
    const titleEl = document.getElementById('rep-title');
    const paramEl = document.getElementById('rep-parameters');

    if (selectedReportType === 'daily') {
      titleEl.innerText = "DAILY CLINICAL OPERATIONS SUMMARY";
      paramEl.innerText = `Target Date: ${data.date}`;

      // Aggregates
      aggregatesContainer.innerHTML = `
        <div class="col-4"><div class="glass-card p-3 text-center"><div class="small text-secondary">PATIENT VISITS</div><div class="h3 mb-0 text-warning">${data.visits.length}</div></div></div>
        <div class="col-4"><div class="glass-card p-3 text-center"><div class="small text-secondary">ACTIVE TREATMENTS</div><div class="h3 mb-0 text-warning">${data.treatmentsCount}</div></div></div>
        <div class="col-4"><div class="glass-card p-3 text-center"><div class="small text-secondary">REVENUE DISPENSED</div><div class="h3 mb-0 text-success">Rs. ${parseFloat(data.revenue).toFixed(2)}</div></div></div>
      `;

      // Detail Tables
      let visitsHtml = `
        <h5 class="serif-font mt-4 text-warning">Visits Log</h5>
        <table class="report-table">
          <thead><tr><th>Patient</th><th>Diagnosis</th><th>Symptoms</th></tr></thead>
          <tbody>
            ${data.visits.length === 0 ? '<tr><td colspan="3" class="text-center text-secondary">No visits today</td></tr>' : 
              data.visits.map(v => `<tr><td>${v.patient_name}</td><td>${v.diagnosis}</td><td>${v.symptoms || 'N/A'}</td></tr>`).join('')}
          </tbody>
        </table>
      `;

      let medsHtml = `
        <h5 class="serif-font mt-4 text-warning">Medicines Prepared Today</h5>
        <table class="report-table">
          <thead><tr><th>Patient</th><th>Prescription Diagnosis</th><th>Total Cost</th><th>Notes</th></tr></thead>
          <tbody>
            ${data.medicinesReadied.length === 0 ? '<tr><td colspan="4" class="text-center text-secondary">No medicines prepared today</td></tr>' : 
              data.medicinesReadied.map(m => `<tr><td>${m.patient_name}</td><td>${m.diagnosis}</td><td>Rs. ${parseFloat(m.cost).toFixed(2)}</td><td>${m.maker_notes || 'N/A'}</td></tr>`).join('')}
          </tbody>
        </table>
      `;

      tablesContainer.innerHTML = visitsHtml + medsHtml;

    } else if (selectedReportType === 'monthly') {
      titleEl.innerText = "MONTHLY PERFORMANCE & REVENUE AUDIT";
      paramEl.innerText = `Calendar Period: ${data.year} - ${data.month}`;

      const agg = data.aggregates;
      aggregatesContainer.innerHTML = `
        <div class="col-3"><div class="glass-card p-3 text-center"><div class="small text-secondary">VISITS</div><div class="h3 mb-0 text-warning">${agg.totalVisits}</div></div></div>
        <div class="col-3"><div class="glass-card p-3 text-center"><div class="small text-secondary">TREATMENTS</div><div class="h3 mb-0 text-warning">${agg.totalTreatmentsScheduled}</div></div></div>
        <div class="col-3"><div class="glass-card p-3 text-center"><div class="small text-secondary">MEDICINES MADE</div><div class="h3 mb-0 text-warning">${agg.totalMedicinesPrepared}</div></div></div>
        <div class="col-3"><div class="glass-card p-3 text-center"><div class="small text-secondary">REVENUE</div><div class="h3 mb-0 text-success">Rs. ${agg.medicineRevenue.toFixed(2)}</div></div></div>
      `;

      tablesContainer.innerHTML = `
        <h5 class="serif-font mt-4 text-warning">Consultations & Followups Analysis</h5>
        <table class="report-table">
          <thead><tr><th>Metric</th><th>Count</th></tr></thead>
          <tbody>
            <tr><td>Total Follow-Ups Scheduled</td><td>${agg.totalFollowUps}</td></tr>
            <tr><td>Follow-Ups Completed</td><td class="text-success">${agg.completedFollowUps}</td></tr>
            <tr><td>Follow-Ups Missed</td><td class="text-danger">${agg.missedFollowUps}</td></tr>
          </tbody>
        </table>
      `;

    } else if (selectedReportType === 'medicine') {
      titleEl.innerText = "DISPENSED MEDICINES COST AUDIT";
      paramEl.innerText = `Period: ${startDate} to ${endDate}`;

      aggregatesContainer.innerHTML = `
        <div class="col-6"><div class="glass-card p-3 text-center"><div class="small text-secondary">READY DISPENSES</div><div class="h3 mb-0 text-warning">${data.totals.total_ready_orders}</div></div></div>
        <div class="col-6"><div class="glass-card p-3 text-center"><div class="small text-secondary">TOTAL REVENUE COLLECTED</div><div class="h3 mb-0 text-success">Rs. ${parseFloat(data.totals.total_cost_collected).toFixed(2)}</div></div></div>
      `;

      tablesContainer.innerHTML = `
        <h5 class="serif-font mt-4 text-warning">Prescription Orders Prepared</h5>
        <table class="report-table">
          <thead><tr><th>Date</th><th>Patient Name</th><th>Cost</th><th>Maker Notes</th></tr></thead>
          <tbody>
            ${data.details.length === 0 ? '<tr><td colspan="4" class="text-center text-secondary">No records found</td></tr>' : 
              data.details.map(d => `<tr><td>${d.date.slice(0, 10)}</td><td>${d.patient_name}</td><td>Rs. ${parseFloat(d.cost).toFixed(2)}</td><td>${d.maker_notes || 'N/A'}</td></tr>`).join('')}
          </tbody>
        </table>

        <h5 class="serif-font mt-4 text-warning">Most Prescribed Herbs & Formulations</h5>
        <table class="report-table">
          <thead><tr><th>Medicine Name</th><th>Times Prescribed</th><th>Total Quantity Dispensed</th></tr></thead>
          <tbody>
            ${data.popularMedicines.length === 0 ? '<tr><td colspan="3" class="text-center text-secondary">No medicines logged</td></tr>' : 
              data.popularMedicines.map(m => `<tr><td><strong>${m.name}</strong></td><td>${m.times_prescribed}</td><td>${m.total_qty} units</td></tr>`).join('')}
          </tbody>
        </table>
      `;

    } else if (selectedReportType === 'treatment') {
      titleEl.innerText = "THERAPEUTIC TREATMENT SCHEDULE LOGS";
      paramEl.innerText = `Period: ${startDate} to ${endDate}`;

      aggregatesContainer.innerHTML = `
        <div class="col-12"><div class="glass-card p-3 text-center"><div class="small text-secondary">TOTAL SESSIONS LOGGED</div><div class="h3 mb-0 text-warning">${data.details.length}</div></div></div>
      `;

      tablesContainer.innerHTML = `
        <h5 class="serif-font mt-4 text-warning">Detailed Schedules</h5>
        <table class="report-table">
          <thead><tr><th>Start Date</th><th>Patient</th><th>Treatment Type</th><th>Duration</th><th>Status</th></tr></thead>
          <tbody>
            ${data.details.length === 0 ? '<tr><td colspan="5" class="text-center text-secondary">No treatments scheduled</td></tr>' : 
              data.details.map(d => `<tr><td>${d.start_date.slice(0, 10)}</td><td>${d.patient_name}</td><td><strong>${d.treatment_name}</strong></td><td>${d.number_of_days} days (${d.schedule})</td><td>${d.status}</td></tr>`).join('')}
          </tbody>
        </table>
      `;

    } else if (selectedReportType === 'followup') {
      titleEl.innerText = "SCHEDULED PATIENTS FOLLOW-UPS LIST";
      paramEl.innerText = `Period: ${startDate} to ${endDate}`;

      const s = data.summary;
      aggregatesContainer.innerHTML = `
        <div class="col-4"><div class="glass-card p-3 text-center"><div class="small text-secondary">SCHEDULED</div><div class="h3 mb-0 text-warning">${s.scheduled || 0}</div></div></div>
        <div class="col-4"><div class="glass-card p-3 text-center"><div class="small text-secondary">COMPLETED</div><div class="h3 mb-0 text-success">${s.completed || 0}</div></div></div>
        <div class="col-4"><div class="glass-card p-3 text-center"><div class="small text-secondary">MISSED</div><div class="h3 mb-0 text-danger">${s.missed || 0}</div></div></div>
      `;

      tablesContainer.innerHTML = `
        <h5 class="serif-font mt-4 text-warning">Patient List</h5>
        <table class="report-table">
          <thead><tr><th>Date</th><th>Patient Name</th><th>Mobile</th><th>Reason</th><th>Status</th></tr></thead>
          <tbody>
            ${data.details.length === 0 ? '<tr><td colspan="5" class="text-center text-secondary">No follow-ups recorded</td></tr>' : 
              data.details.map(d => `<tr><td>${d.follow_up_date.slice(0, 10)}</td><td>${d.patient_name}</td><td>${d.patient_mobile}</td><td>${d.reason || 'Pulse Check'}</td><td>${d.status}</td></tr>`).join('')}
          </tbody>
        </table>
      `;
    }

  } catch (error) {
    alert(error.message);
  }
}

// Expose functions to global window object for HTML inline onclick handlers
window.switchSection = switchSection;
window.sendDraftPrescription = sendDraftPrescription;
window.selectReportType = selectReportType;
window.generateReport = generateReport;
window.handleLogout = handleLogout;
window.addMedicineRow = addMedicineRow;
window.removeMedicineRow = removeMedicineRow;
window.loadPatientHistory = loadPatientHistory;
window.loadPatientIntoWorkspace = loadPatientIntoWorkspace;
window.loadPatientIntoPrescriptionWriter = loadPatientIntoPrescriptionWriter;
window.triggerPatientSearch = triggerPatientSearch;
window.submitPrescription = submitPrescription;
window.markAsRead = markAsRead;
