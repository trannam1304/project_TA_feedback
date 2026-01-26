// File: JS/login.js
import { signInWithEmailAndPassword } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { auth, db } from "./common/firebase_config.js";

console.log("File login.js đã được load!");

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
    
    // Styling
    let borderColor = '#3b82f6';
    if (type === 'success') borderColor = '#10b981';
    else if (type === 'error') borderColor = '#ef4444';
    else if (type === 'warn') borderColor = '#f59e0b';
    
    t.style.cssText = `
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

// Add CSS animation
const style = document.createElement('style');
style.textContent = `
  @keyframes slideIn {
    from { transform: translateX(100%); opacity: 0; }
    to { transform: translateX(0); opacity: 1; }
  }
`;
document.head.appendChild(style);

const loginForm = document.getElementById('loginForm');
const btnLogin = document.getElementById('btnLogin');

if (loginForm) {
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    console.log("Nút Login đã được bấm!");

    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;

    // Loading state
    const originalText = btnLogin.textContent;
    btnLogin.textContent = 'Logging in...';
    btnLogin.disabled = true;

    try {
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      console.log("Đăng nhập thành công:", userCredential.user);

      // Lấy thông tin role từ Firestore
      const userDoc = await getDoc(doc(db, "users", userCredential.user.uid));
      const userData = userDoc.exists() ? userDoc.data() : {};
      const role = userData.role || 'mentor';

      // Lưu user info + role vào localStorage
      const userInfo = {
        uid: userCredential.user.uid || null,
        displayName: userCredential.user.displayName || userData.displayName || email.split('@')[0],
        email: userCredential.user.email || email,
        role: role
      };
      localStorage.setItem('mx_user', JSON.stringify(userInfo));

      // Show welcome toast
      const roleIcon = role === 'admin' ? '🔑' : '👨‍🏫';
      const roleName = role === 'admin' ? 'Admin' : 'Mentor';
      showToast('success', `✅ Chào mừng ${userInfo.displayName}!<br><small style="color: #6b7280;">${roleIcon} Role: ${roleName}</small>`, 3000);

      // Redirect after delay
      setTimeout(() => {
        if (role === 'admin') {
          window.location.href = "admin-users.html";
        } else {
          window.location.href = "dashboards.html";
        }
      }, 1500);

    } catch (error) {
      console.error("Lỗi:", error.code, error.message);
      
      let errorMessage = "Login failed!";
      if (error.code === 'auth/invalid-credential') {
        errorMessage = "Invalid email or password!";
      } else if (error.code === 'auth/user-not-found') {
        errorMessage = "User not found!";
      } else if (error.code === 'auth/wrong-password') {
        errorMessage = "Wrong password!";
      } else if (error.code === 'auth/too-many-requests') {
        errorMessage = "Too many failed attempts. Please try again later.";
      } else if (error.code === 'auth/network-request-failed') {
        errorMessage = "Network error. Please check your connection.";
      }
      
      showToast('error', `❌ ${errorMessage}`);
      
      btnLogin.textContent = originalText;
      btnLogin.disabled = false;
    }
  });
} else {
  console.error("Lỗi: Không tìm thấy Form có id='loginForm' trong HTML");
}