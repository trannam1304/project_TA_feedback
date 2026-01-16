// JS/user-profile.js
// Một module chung để render profile trong sidebar và xử lý logout.
// Hành vi:
// - Thử dùng Firebase onAuthStateChanged (nếu available).
// - Nếu không, fallback sang localStorage 'mx_user'.
// - Chèn markup vào .user-profile nếu chưa có nội dung hiển thị user.

async function initUserProfile() {
  // Helper: lấy user từ localStorage
  function getLocalUser() {
    try {
      const raw = localStorage.getItem('mx_user');
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  // Helper: render DOM (inject) bên trong .user-profile
  function injectProfileMarkup(user) {
    const container = document.querySelector('.user-profile');
    if (!container) return;

    // Nếu đã có phần .user-info thì chỉ cập nhật text
    let userInfo = container.querySelector('.user-info');
    if (!userInfo) {
      // Tạo markup chuẩn (avatar, tên, email, logout button)
      userInfo = document.createElement('div');
      userInfo.className = 'user-info';
      userInfo.innerHTML = `
        <div class="avatar">--</div>
        <div class="details">
          <strong class="user-name">User</strong>
          <span class="user-email"></span>
        </div>
      `;

      // Nếu trang không có nút logout (hầu hết có), tạo 1 nút gọn
      let btn = container.querySelector('#btnLogout');
      if (!btn) {
        btn = document.createElement('button');
        btn.id = 'btnLogout';
        btn.className = 'btn-logout';
        btn.innerText = 'Logout';
        container.appendChild(btn);
      }

      // Chèn userInfo lên trên nút logout (giữ logout dưới)
      container.insertBefore(userInfo, container.firstChild);
    }

    // Điền dữ liệu
    const avatar = container.querySelector('.avatar');
    const nameEl = container.querySelector('.user-name');
    const emailEl = container.querySelector('.user-email');

    const displayName = user && (user.displayName || user.name || user.email && user.email.split('@')[0]) || 'User';
    const email = user && (user.email || user.mail) || '';

    if (avatar) avatar.textContent = (displayName ? displayName.slice(0,2).toUpperCase() : 'U');
    if (nameEl) nameEl.textContent = displayName;
    if (emailEl) emailEl.textContent = email;
  }

  // Xử lý logout: nếu firebase available thì signOut, nếu không chỉ clear localStorage
  async function attachLogoutHandler() {
    const btn = document.getElementById('btnLogout');
    if (!btn) return;

    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      try {
        // Thử import firebase signOut nếu có
        const { signOut } = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js").catch(()=>({}));
        const fb = await import("./common/firebase_config.js").catch(()=>({}));
        if (signOut && fb && fb.auth) {
          await signOut(fb.auth);
        }
      } catch (err) {
        console.warn("Logout via Firebase failed or Firebase not present.", err);
      } finally {
        localStorage.removeItem('mx_user');
        window.location.href = "login.html";
      }
    });
  }

  // 1) Try Firebase onAuthStateChanged
  try {
    const { onAuthStateChanged } = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js");
    const fb = await import("./common/firebase_config.js");
    if (onAuthStateChanged && fb && fb.auth) {
      onAuthStateChanged(fb.auth, (user) => {
        if (user) {
          injectProfileMarkup({ displayName: user.displayName, email: user.email });
        } else {
          // Nếu không có user, xóa local và redirect (giữ nguyên nếu local user tồn tại)
          const local = getLocalUser();
          if (local) injectProfileMarkup(local);
          else {
            // không redirect ở init: một số trang muốn tự redirect qua logic riêng
            // nhưng thông dụng là redirect
            window.location.href = "login.html";
          }
        }
      });
      // gắn logout listener
      await attachLogoutHandler();
      return;
    }
  } catch (e) {
    // silent fallback to localStorage
    console.warn("Firebase auth not available, fallback to localStorage.", e);
  }

  // 2) Fallback: localStorage
  const local = getLocalUser();
  if (local) {
    injectProfileMarkup(local);
  } else {
    // Không tìm user local: tạo UI tối thiểu (vẫn tạo logout button)
    injectProfileMarkup({ displayName: 'Guest', email: '' });
  }
  await attachLogoutHandler();
}

// Start khi DOM ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initUserProfile);
} else {
  initUserProfile();
}
