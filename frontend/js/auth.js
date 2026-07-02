/**
 * AYURSMART AUTHENTICATION & SESSION MANAGEMENT
 * Handles login submission, JWT storage, route verification, and logout
 */

var API_BASE = window.location.origin + '/api';

document.addEventListener('DOMContentLoaded', () => {
  const loginForm = document.getElementById('login-form');
  const errorAlert = document.getElementById('login-error-alert');

  // 1. LOGIN FORM HANDLER
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      
      const username = document.getElementById('login-username').value;
      const password = document.getElementById('login-password').value;
      
      errorAlert.classList.add('d-none');

      try {
        const response = await fetch(`${API_BASE}/auth/login`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ username, password })
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || 'Login failed');
        }

        // Store JWT and user details
        localStorage.setItem('ayur_token', data.token);
        localStorage.setItem('ayur_user', JSON.stringify(data.user));

        // Redirect based on role
        if (data.user.role === 'Doctor') {
          window.location.href = 'doctor.html';
        } else if (data.user.role === 'MedicineMaker') {
          window.location.href = 'maker.html';
        } else {
          throw new Error('Unauthorized role');
        }

      } catch (err) {
        console.error('Login request failed:', err);
        errorAlert.innerText = err.message;
        errorAlert.classList.remove('d-none');
      }
    });
  }
});

/**
 * Route protection helper: redirects to login if unauthenticated or wrong role
 * @param {string} requiredRole - 'Doctor' or 'MedicineMaker'
 */
function protectRoute(requiredRole) {
  const token = localStorage.getItem('ayur_token');
  const userJson = localStorage.getItem('ayur_user');

  if (!token || !userJson) {
    localStorage.clear();
    window.location.href = 'login.html';
    return null;
  }

  try {
    const user = JSON.parse(userJson);
    if (user.role !== requiredRole) {
      alert(`Access denied. This portal is restricted to ${requiredRole} accounts.`);
      // Redirect to correct dashboard or login
      if (user.role === 'Doctor') {
        window.location.href = 'doctor.html';
      } else if (user.role === 'MedicineMaker') {
        window.location.href = 'maker.html';
      } else {
        window.location.href = 'login.html';
      }
      return null;
    }
    
    // Inject username/role info in header if elements exist
    document.addEventListener('DOMContentLoaded', () => {
      const userNameEl = document.getElementById('user-profile-name');
      const userRoleEl = document.getElementById('user-profile-role');
      if (userNameEl) userNameEl.innerText = user.name;
      if (userRoleEl) userRoleEl.innerText = user.role;
    });

    return { token, user };
  } catch (e) {
    localStorage.clear();
    window.location.href = 'login.html';
    return null;
  }
}

/**
 * Handle staff logouts
 */
function handleLogout() {
  localStorage.clear();
  window.location.href = 'login.html';
}
