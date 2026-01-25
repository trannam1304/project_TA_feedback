// JS/user-profile.js
// Module render profile trong sidebar và xử lý logout

import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { auth } from "./common/firebase_config.js";

async function initUserProfile() {
  const container = document.querySelector('.user-profile');
  if (!container) return;

  // Render UI
  function renderProfile(user) {
    const displayName = user?.displayName || user?.email?.split('@')[0] || 'User';
    const email = user?.email || '';
    const avatar = displayName.slice(0, 2).toUpperCase();

    container.innerHTML = `
      <div class="user-info">
        <div class="avatar">${avatar}</div>
        <div class="details">
          <strong class="user-name">${displayName}</strong>
          <span class="user-email">${email}</span>
        </div>
      </div>
      <button id="btnLogout" class="btn-logout">Logout</button>
    `;

    // Attach logout handler
    const btnLogout = document.getElementById('btnLogout');
    if (btnLogout) {
      btnLogout.addEventListener('click', handleLogout);
    }
  }

  // Logout handler
  async function handleLogout(e) {
    e.preventDefault();
    
    const confirmed = confirm('Are you sure you want to logout?');
    if (!confirmed) return;

    try {
      await signOut(auth);
      localStorage.removeItem('mx_user');
      window.location.href = "login.html";
    } catch (error) {
      console.error("Logout error:", error);
      // Fallback: force logout
      localStorage.removeItem('mx_user');
      window.location.href = "login.html";
    }
  }

  // Listen to auth state
  onAuthStateChanged(auth, (user) => {
    if (user) {
      renderProfile(user);
    } else {
      // Not logged in
      window.location.href = "login.html";
    }
  });
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initUserProfile);
} else {
  initUserProfile();
}