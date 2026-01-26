// JS/user-profile.js
// Module render profile trong sidebar và xử lý logout

import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { auth } from "./common/firebase_config.js";

// Toast helper functions
function ensureToastContainer() {
  let c = document.getElementById('toastContainer');
  if (!c) {
    c = document.createElement('div');
    c.id = 'toastContainer';
    c.className = 'toast-container';
    c.style.cssText = 'position: fixed; top: 20px; right: 20px; z-index: 9999; display: flex; flex-direction: column; gap: 10px;';
    document.body.appendChild(c);
  }
  return c;
}

function showToast(type = 'info', message = '', duration = 4000) {
  try {
    const container = ensureToastContainer();
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    
    let borderColor = '#3b82f6';
    if (type === 'success') borderColor = '#10b981';
    else if (type === 'error') borderColor = '#ef4444';
    else if (type === 'warn') borderColor = '#f59e0b';
    
    t.style.cssText = `
      color: rgba(0,0,0,0.15)
      background: white;
      border-radius: 8px;
      padding: 12px 16px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.15);
      border-left: 4px solid ${borderColor};
      display: flex;
      justify-content: space-between;
      align-items: center;
      min-width: 300px;
      animation: slideIn 0.3s ease;
    `;
    
    t.innerHTML = `<div class="msg">${message}</div><button class="btn-close" aria-label="Close" style="background: none; border: none; font-size: 20px; cursor: pointer; color: #9ca3af; padding: 0 0 0 10px;">&times;</button>`;
    container.appendChild(t);
    t.querySelector('.btn-close').addEventListener('click', () => t.remove());
    if (duration > 0) setTimeout(() => t.remove(), duration);
    
    return t;
  } catch (err) {
    console.error('showToast error', err);
    return null;
  }
}

function showConfirm(message = '', title = 'Xác nhận') {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'confirm-overlay';
    overlay.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0,0,0,0.5);
      display: flex;
      justify-content: center;
      align-items: center;
      z-index: 10000;
    `;
    
    overlay.innerHTML = `
      <div class="confirm-box" role="dialog" aria-modal="true" aria-label="${title}" style="background: white; padding: 24px; border-radius: 12px; max-width: 400px; width: 90%; box-shadow: 0 20px 40px rgba(0,0,0,0.2);">
        <h3 style="margin: 0 0 12px 0; font-size: 18px; font-weight: 600; color: #1f2937;">${title}</h3>
        <p style="margin: 0 0 20px 0; color: #4b5563; line-height: 1.5;">${message.replace(/\n/g,'<br>')}</p>
        <div class="confirm-actions" style="display: flex; justify-content: flex-end; gap: 12px;">
          <button class="btn btn-cancel" type="button" style="padding: 8px 16px; border-radius: 6px; border: none; cursor: pointer; font-weight: 500; background: #f3f4f6; color: #4b5563;">Hủy</button>
          <button class="btn btn-ok" type="button" style="padding: 8px 16px; border-radius: 6px; border: none; cursor: pointer; font-weight: 500; background: #ef4444; color: white;">Xác nhận</button>
        </div>
      </div>
    `;
    
    document.body.appendChild(overlay);
    const remove = (val) => { overlay.remove(); resolve(val); };
    overlay.querySelector('.btn-cancel').addEventListener('click', () => remove(false));
    overlay.querySelector('.btn-ok').addEventListener('click', () => remove(true));
  });
}


const style = document.createElement('style');
style.textContent = `
  @keyframes slideIn {
    from { transform: translateX(100%); opacity: 0; }
    to { transform: translateX(0); opacity: 1; }
  }
`;
if (!document.head.querySelector('style[data-toast-animation]')) {
  style.setAttribute('data-toast-animation', 'true');
  document.head.appendChild(style);
}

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
    
    const confirmed = await showConfirm(
      'Bạn có chắc chắn muốn đăng xuất?',
      'Xác nhận đăng xuất'
    );
    
    if (!confirmed) return;

    try {
      showToast('info', 'Đang đăng xuất...', 2000);
      
      await signOut(auth);
      localStorage.removeItem('mx_user');
      
      // Short delay before redirect
      setTimeout(() => {
        window.location.href = "login.html";
      }, 500);
      
    } catch (error) {
      console.error("Logout error:", error);
      showToast('error', 'Lỗi khi đăng xuất. Đang thử lại...');
      
      // Fallback: force logout
      setTimeout(() => {
        localStorage.removeItem('mx_user');
        window.location.href = "login.html";
      }, 1000);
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