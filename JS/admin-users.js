// JS/admin-users.js
import {
  collection,
  getDocs,
  doc,
  updateDoc,
  deleteDoc,
  getDoc
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { auth, db } from "./common/firebase_config.js";

let allUsers = [];
let currentEditUserId = null;

// DOM Elements
const usersTableBody = document.getElementById('usersTableBody');
const totalUsersEl = document.getElementById('totalUsers');
const totalAdminsEl = document.getElementById('totalAdmins');
const totalMentorsEl = document.getElementById('totalMentors');
const searchInput = document.getElementById('searchInput');
const filterRole = document.getElementById('filterRole');
const editModal = document.getElementById('editModal');
const btnSaveRole = document.getElementById('btnSaveRole');

// === AUTH CHECK: ONLY ADMIN CAN ACCESS ===
onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "login.html";
    return;
  }

  // Check if user is admin
  const userDoc = await getDoc(doc(db, "users", user.uid));
  if (!userDoc.exists() || userDoc.data().role !== 'admin') {
    showToast('error', 'Chỉ admin mới được truy cập trang này');
setTimeout(() => {
  window.location.href = "dashboards.html";
}, 1500);
    window.location.href = "dashboards.html";
    return;
  }

  loadUsers();
});

// === LOAD ALL USERS ===
// ===== TOAST & CONFIRM (DÙNG CHUNG TOÀN HỆ THỐNG) =====
function ensureToastContainer() {
  let c = document.getElementById('toastContainer');
  if (!c) {
    c = document.createElement('div');
    c.id = 'toastContainer';
    c.className = 'toast-container';
    document.body.appendChild(c);
  }
  return c;
}

function showToast(type = 'info', message = '', duration = 4000) {
  const container = ensureToastContainer();
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.innerHTML = `
    <div class="msg">${message}</div>
    <button class="btn-close" aria-label="Close">&times;</button>
  `;
  container.appendChild(t);

  t.querySelector('.btn-close').onclick = () => t.remove();
  if (duration > 0) setTimeout(() => t.remove(), duration);
}

function showConfirm(message = '') {
  return new Promise(resolve => {
    const overlay = document.createElement('div');
    overlay.className = 'confirm-overlay';
    overlay.innerHTML = `
      <div class="confirm-box">
        <p>${message.replace(/\n/g, '<br>')}</p>
        <div class="confirm-actions">
          <button class="btn btn-cancel">Hủy</button>
          <button class="btn btn-ok">Xác nhận</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    overlay.querySelector('.btn-cancel').onclick = () => {
      overlay.remove(); resolve(false);
    };
    overlay.querySelector('.btn-ok').onclick = () => {
      overlay.remove(); resolve(true);
    };
  });
}

async function loadUsers() {
  try {
    const querySnapshot = await getDocs(collection(db, "users"));
    allUsers = [];

    querySnapshot.forEach((doc) => {
      allUsers.push({
        id: doc.id,
        ...doc.data()
      });
    });

    // Sort by createdAt descending
    allUsers.sort((a, b) => {
      const dateA = a.createdAt?.toDate() || new Date(0);
      const dateB = b.createdAt?.toDate() || new Date(0);
      return dateB - dateA;
    });

    updateStats();
    renderUsers(allUsers);

  } catch (error) {
    console.error("Error loading users:", error);
    usersTableBody.innerHTML = `
      <tr>
        <td colspan="6" class="loading-cell">Error loading users: ${error.message}</td>
      </tr>
    `;
  }
}

// === UPDATE STATISTICS ===
function updateStats() {
  const totalUsers = allUsers.length;
  const totalAdmins = allUsers.filter(u => u.role === 'admin').length;
  const totalMentors = allUsers.filter(u => u.role === 'mentor').length;

  if (totalUsersEl) totalUsersEl.textContent = totalUsers;
  if (totalAdminsEl) totalAdminsEl.textContent = totalAdmins;
  if (totalMentorsEl) totalMentorsEl.textContent = totalMentors;
}

// === RENDER USERS TABLE ===
function renderUsers(users) {
  if (users.length === 0) {
    usersTableBody.innerHTML = `
      <tr>
        <td colspan="6" class="loading-cell">No users found</td>
      </tr>
    `;
    return;
  }

  usersTableBody.innerHTML = users.map(user => {
    const createdAt = user.createdAt?.toDate() 
      ? user.createdAt.toDate().toLocaleDateString('vi-VN')
      : 'N/A';
    
    const isActive = user.isActive !== false;

    return `
      <tr>
        <td>
          <div class="user-name">${user.displayName || 'No Name'}</div>
        </td>
        <td>
          <div class="user-email">${user.email || 'N/A'}</div>
        </td>
        <td>
          <span class="role-badge ${user.role}">${user.role || 'mentor'}</span>
        </td>
        <td>${createdAt}</td>
        <td>
          <span class="status-badge ${isActive ? 'active' : 'inactive'}">
            ${isActive ? 'Active' : 'Inactive'}
          </span>
        </td>
        <td>
          <div class="action-buttons">
            <button class="btn-action btn-edit" onclick="openEditModal('${user.id}')">
              Edit Role
            </button>
            <button class="btn-action btn-delete" onclick="confirmDeleteUser('${user.id}', '${user.displayName}')">
              Delete
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

// === SEARCH & FILTER ===
searchInput?.addEventListener('input', filterUsers);
filterRole?.addEventListener('change', filterUsers);

function filterUsers() {
  const searchTerm = searchInput.value.toLowerCase();
  const roleFilter = filterRole.value;

  let filtered = allUsers;

  // Filter by search term
  if (searchTerm) {
    filtered = filtered.filter(user => 
      (user.displayName?.toLowerCase().includes(searchTerm)) ||
      (user.email?.toLowerCase().includes(searchTerm))
    );
  }

  // Filter by role
  if (roleFilter !== 'all') {
    filtered = filtered.filter(user => user.role === roleFilter);
  }

  renderUsers(filtered);
}

// === EDIT MODAL ===
window.openEditModal = function(userId) {
  const user = allUsers.find(u => u.id === userId);
  if (!user) return;

  currentEditUserId = userId;

  document.getElementById('modalUserName').textContent = user.displayName || 'No Name';
  document.getElementById('modalUserEmail').textContent = user.email || 'N/A';
  document.getElementById('modalRole').value = user.role || 'mentor';
  document.getElementById('modalIsActive').checked = user.isActive !== false;

  editModal.classList.add('show');
};

window.closeEditModal = function() {
  editModal.classList.remove('show');
  currentEditUserId = null;
};

// Close modal on outside click
editModal?.addEventListener('click', (e) => {
  if (e.target === editModal) {
    window.closeEditModal();
  }
});

// === SAVE ROLE CHANGES ===
btnSaveRole?.addEventListener('click', async () => {
  if (!currentEditUserId) return;

  const newRole = document.getElementById('modalRole').value;
  const isActive = document.getElementById('modalIsActive').checked;

  btnSaveRole.textContent = 'Saving...';
  btnSaveRole.disabled = true;

  try {
    await updateDoc(doc(db, "users", currentEditUserId), {
      role: newRole,
      isActive: isActive,
      updatedAt: new Date()
    });

    showToast('success', 'Cập nhật quyền người dùng thành công!');
    window.closeEditModal();
    loadUsers();

  } catch (error) {
    console.error("Error updating user:", error);
    showToast('error', 'Lỗi cập nhật người dùng: ' + error.message);
  } finally {
    btnSaveRole.textContent = 'Save Changes';
    btnSaveRole.disabled = false;
  }
});

// === DELETE USER ===
window.confirmDeleteUser = async function(userId, userName) {
  const ok = await showConfirm(
    `Bạn có chắc chắn muốn xóa user "${userName}"?\n\n` +
    `Hành động này không thể hoàn tác.`
  );

  if (!ok) return;

  try {
    await deleteDoc(doc(db, "users", userId));
    showToast('success', 'Đã xóa người dùng');
    loadUsers();
  } catch (error) {
    console.error("Error deleting user:", error);
    showToast('error', 'Lỗi khi xóa người dùng: ' + error.message);
  }
};