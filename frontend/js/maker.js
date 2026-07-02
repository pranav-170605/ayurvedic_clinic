/**
 * AYURSMART MEDICINE MAKER DASHBOARD CONTROLLER
 * Handles pending orders boards, costing forms, status transitions and notifications
 */

var API_BASE = window.location.origin + '/api';
var headers = {
  'Content-Type': 'application/json',
  'Authorization': 'Bearer ' + localStorage.getItem('ayur_token')
};

// Global cache of currently fetched orders
let activeOrders = [];

document.addEventListener('DOMContentLoaded', () => {
  if (!localStorage.getItem('ayur_token')) {
    window.location.href = 'login.html';
    return;
  }

  // 1. Initial fetches
  fetchMakerStats();
  fetchPendingOrders();
  fetchNotifications();

  // 2. Bind form submissions
  const statusForm = document.getElementById('order-status-form');
  if (statusForm) {
    statusForm.addEventListener('submit', handleStatusSubmit);
  }

  // 3. Status select dropdown change auto-cost rules (optional UX helper)
  const statusSelect = document.getElementById('modal-status-select');
  const costInput = document.getElementById('modal-cost-input');
  statusSelect.addEventListener('change', () => {
    if (statusSelect.value === 'Ready' && parseFloat(costInput.value) === 0) {
      costInput.focus();
    }
  });

  // 4. Polling updates every 15 seconds to catch new prescriptions instantly
  setInterval(() => {
    fetchPendingOrders();
    fetchMakerStats();
    fetchNotifications();
  }, 15000);
});

/**
 * Fetch and Populate Dashboard statistics widgets
 */
async function fetchMakerStats() {
  try {
    const response = await fetch(`${API_BASE}/prescriptions/maker-stats`, { headers });
    if (!response.ok) throw new Error('Failed to fetch maker statistics');
    const stats = await response.json();

    document.getElementById('widget-pending-orders').innerText = stats.pendingOrders;
    document.getElementById('widget-completed-orders').innerText = stats.completedToday;
    document.getElementById('widget-today-revenue').innerText = 'Rs. ' + parseFloat(stats.revenueToday).toFixed(2);
  } catch (error) {
    console.error('Error fetching maker stats:', error);
  }
}

/**
 * Fetch Active Prescriptions and Render to Board Columns
 */
async function fetchPendingOrders() {
  try {
    const response = await fetch(`${API_BASE}/prescriptions/pending`, { headers });
    if (!response.ok) throw new Error('Failed to fetch pending prescriptions');
    activeOrders = await response.json();

    const columnPending = document.getElementById('column-pending');
    const columnPreparing = document.getElementById('column-preparing');

    // Split orders
    const pendingList = activeOrders.filter(o => o.maker_status === 'Pending' || o.maker_status === 'Accepted');
    const preparingList = activeOrders.filter(o => o.maker_status === 'Preparing');

    // Render Column 1 (Pending/Accepted)
    if (pendingList.length === 0) {
      columnPending.innerHTML = '<p class="text-secondary text-center py-5">No new requests</p>';
    } else {
      columnPending.innerHTML = pendingList.map(o => renderOrderCard(o)).join('');
    }

    // Render Column 2 (Preparing)
    if (preparingList.length === 0) {
      columnPreparing.innerHTML = '<p class="text-secondary text-center py-5">No active preparations in progress</p>';
    } else {
      columnPreparing.innerHTML = preparingList.map(o => renderOrderCard(o)).join('');
    }

  } catch (error) {
    console.error('Error fetching pending orders:', error);
  }
}

/**
 * Render individual Order HTML card
 */
function renderOrderCard(order) {
  const statusBadge = order.maker_status === 'Accepted' ? '<span class="badge bg-primary">Accepted</span>' : 
                     (order.maker_status === 'Preparing' ? '<span class="badge bg-warning text-dark">Preparing</span>' : '<span class="badge bg-secondary">Pending</span>');

  return `
    <div class="glass-card maker-order-card p-3 mb-3 border-soft" style="cursor: pointer;" onclick="openOrderModal(${order.prescription_id})">
      <div class="d-flex justify-content-between align-items-center mb-2">
        <span class="small text-secondary"><i class="fa-solid fa-clock"></i> ${order.date.slice(0, 10)}</span>
        ${statusBadge}
      </div>
      <h5 class="serif-font mb-1 text-warning">${order.patient_name}</h5>
      <p class="small text-secondary mb-2">${order.age} yrs | ${order.gender} | ${order.patient_mobile}</p>
      
      <div class="order-meds-list p-2 rounded mb-2">
        ${order.medicines.map(m => `<div>• ${m.name} (${m.dosage} x ${m.quantity} qty)</div>`).join('')}
      </div>

      <div class="d-flex justify-content-between align-items-center mt-2 pt-2 border-top border-secondary-adjust" style="border-color: var(--border-soft) !important;">
        <span class="small text-secondary">Est. Cost: <strong>Rs. ${parseFloat(order.cost || 0).toFixed(2)}</strong></span>
        <button class="btn-premium btn-sm py-1 px-2" style="font-size: 0.75rem;">Manage</button>
      </div>
    </div>
  `;
}

/**
 * Open Status Editor Modal
 */
function openOrderModal(prescriptionId) {
  const order = activeOrders.find(o => o.prescription_id === prescriptionId);
  if (!order) return;

  // Set modal details
  document.getElementById('modal-prescription-id').value = order.prescription_id;
  document.getElementById('modal-patient-name').innerText = order.patient_name;
  document.getElementById('modal-patient-details').innerText = `${order.age} Yrs | ${order.gender} | Mobile: ${order.patient_mobile}`;
  document.getElementById('modal-diagnosis').innerText = order.diagnosis;
  
  // Format medicine list
  const medsContainer = document.getElementById('modal-medicines-list');
  medsContainer.innerHTML = order.medicines.map(m => `
    <div class="border-bottom border-secondary-adjust py-2" style="border-color: var(--border-soft) !important;">
      <strong style="color: var(--accent-gold);">${m.name}</strong><br>
      <span class="small text-secondary">Dosage: <strong>${m.dosage}</strong> | Duration: <strong>${m.duration}</strong> | Qty: <strong>${m.quantity}</strong></span>
      ${m.instructions ? `<br><span class="small text-secondary">Instructions: <em>${m.instructions}</em></span>` : ''}
    </div>
  `).join('');

  // Set select options
  const statusSelect = document.getElementById('modal-status-select');
  statusSelect.value = order.maker_status === 'Pending' ? 'Accepted' : order.maker_status;
  
  document.getElementById('modal-cost-input').value = parseFloat(order.cost).toFixed(2);
  document.getElementById('modal-notes-input').value = order.maker_notes || '';

  // Show Modal
  const modalEl = document.getElementById('orderActionModal');
  const modalInstance = new bootstrap.Modal(modalEl);
  modalInstance.show();
}

/**
 * Submit Status and Cost update to Server
 */
async function handleStatusSubmit(e) {
  e.preventDefault();

  const id = document.getElementById('modal-prescription-id').value;
  const status = document.getElementById('modal-status-select').value;
  const cost = document.getElementById('modal-cost-input').value;
  const maker_notes = document.getElementById('modal-notes-input').value;

  try {
    const response = await fetch(`${API_BASE}/prescriptions/${id}/status`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ status, cost, maker_notes })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Failed to update order status');

    // Close modal
    const modalEl = document.getElementById('orderActionModal');
    const modalInstance = bootstrap.Modal.getInstance(modalEl);
    modalInstance.hide();

    alert(`Order updated to '${status}' successfully!`);
    
    // Refresh board & widgets
    fetchPendingOrders();
    fetchMakerStats();
    fetchNotifications();

  } catch (error) {
    alert(error.message);
  }
}

/**
 * Fetch and Render In-app Notifications for Maker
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

// Expose functions globally to window for HTML inline onclick handlers
window.handleLogout = handleLogout;
window.openOrderModal = openOrderModal;
window.markAsRead = markAsRead;
