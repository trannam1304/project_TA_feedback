// FILE: JS/branchs.js
// Quản lý các cơ sở MindX

import {
    collection, addDoc, getDocs, doc, deleteDoc, updateDoc, query, where, getDoc
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { auth, db } from "./common/firebase_config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

// ===== DOM ELEMENTS =====
const branchsList = document.getElementById('branchsList');
const modal = document.getElementById('branchsModal');
const branchsForm = document.getElementById('branchsForm');
const openAddModalBtn = document.getElementById('openAddModalBtn');
const closeModalBtn = document.getElementById('closeModalBtn');
// ===== TOAST & CONFIRM HELPERS (GIỐNG classes / class-details) =====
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

let isEditing = false;

// ===== AUTH CHECK =====
// Chỉ admin được truy cập trang branchs — nếu không phải admin sẽ redirect
onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = "login.html";
        return;
    }

    try {
        const userDoc = await getDoc(doc(db, "users", user.uid));
        const role = userDoc.exists() ? (userDoc.data().role || "mentor") : "mentor";

        if (role !== "admin") {
            // Không cho non-admin truy cập trang này

            showToast('error',"⚠️ Chỉ admin mới được truy cập trang quản lý cơ sở (Branchs).");
            window.location.href = "dashboards.html";
            return;
        }


        loadbranchses(null);
    } catch (err) {
        console.error("Auth check error:", err);
        window.location.href = "login.html";
    }
});

// ===== LOAD branchsES FROM FIREBASE =====
async function loadbranchses(userId) {
    branchsList.innerHTML = '<p>Loading...</p>';
    try {
        let querySnapshot;
        if (userId) {
            // Non-admin (not used on this page, but kept for API consistency)
            const q = query(collection(db, "branchses"), where("uid", "==", userId));
            querySnapshot = await getDocs(q);
        } else {
            // Admin: lấy tất cả branchs
            querySnapshot = await getDocs(collection(db, "branchses"));
        }

        branchsList.innerHTML = '';

        if (querySnapshot.empty) {
            branchsList.innerHTML = `
                <div style="grid-column: 1/-1; text-align: center; padding: 40px;">
                    <p style="color: #6b7280; margin-bottom: 16px;">Chưa có cơ sở nào. Hãy thêm cơ sở đầu tiên!</p>
                    <button onclick="document.getElementById('openAddModalBtn').click()" class="btn-primary">
                        + Add branchs
                    </button>
                </div>
            `;
            return;
        }

        querySnapshot.forEach((docSnap) => {
            const data = docSnap.data();
            renderbranchsCard(docSnap.id, data);
        });

    } catch (error) {
        console.error("Error loading branchses:", error);
        branchsList.innerHTML = '<p style="color:red">Failed to load data.</p>';
    }
}

// ===== RENDER branchs CARD =====
function renderbranchsCard(id, data) {
    const div = document.createElement('div');
    div.className = 'branchs-card';
    
    div.innerHTML = `
        <div class="card-actions">
            <button class="action-btn edit-btn">✏️</button>
            <button class="action-btn delete delete-btn">🗑️</button>
        </div>
        
        <div class="branchs-code">${data.code || 'N/A'}</div>
        <h3 class="card-title">${data.name || 'Unnamed branchs'}</h3>
        
        <div class="branchs-info">
            ${data.address ? `
                <div class="branchs-info-item">
                    <span>📍</span>
                    <span>${data.address}</span>
                </div>
            ` : ''}
            ${data.phone ? `
                <div class="branchs-info-item">
                    <span>📞</span>
                    <span>${data.phone}</span>
                </div>
            ` : ''}
        </div>
        ${data.uid ? `<div class="card-owner">👤 ${data.uid}</div>` : ''}
    `;

    // Event listeners
    const editBtn = div.querySelector('.edit-btn');
    const deleteBtn = div.querySelector('.delete-btn');

    editBtn.addEventListener('click', () => openEditModal(id, data));
    deleteBtn.addEventListener('click', () => deletebranchs(id));

    branchsList.appendChild(div);
}

// ===== MỞ MODAL THÊM MỚI =====
openAddModalBtn.addEventListener('click', () => {
    isEditing = false;
    document.getElementById('modalTitle').innerText = "Add New branchs";
    document.getElementById('savebranchsBtn').innerText = "Add";
    branchsForm.reset();
    modal.classList.remove('hidden');
});

// ===== ĐÓNG MODAL =====
closeModalBtn.addEventListener('click', () => {
    modal.classList.add('hidden');
});

// ===== MỞ MODAL SỬA =====
function openEditModal(id, data) {
    // Admin có thể sửa tất cả branchs
    isEditing = true;
    document.getElementById('modalTitle').innerText = "Edit branchs";
    document.getElementById('savebranchsBtn').innerText = "Update";

    // Điền dữ liệu vào form
    document.getElementById('branchsId').value = id;
    document.getElementById('branchsCode').value = data.code || "";
    document.getElementById('branchsName').value = data.name || "";
    document.getElementById('branchsAddress').value = data.address || "";
    document.getElementById('branchsPhone').value = data.phone || "";

    modal.classList.remove('hidden');
}

// ===== LƯU branchs (ADD HOẶC UPDATE) =====
branchsForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const btn = document.getElementById('savebranchsBtn');
    const originalText = btn.innerText;
    btn.innerText = "Saving...";
    btn.disabled = true;

    try {
        const code = document.getElementById('branchsCode').value.trim().toUpperCase();
        const name = document.getElementById('branchsName').value.trim();
        const address = document.getElementById('branchsAddress').value.trim();
        const phone = document.getElementById('branchsPhone').value.trim();

        // Validate mã cơ sở
        if (!code || code.length === 0) {
            showToast('error', 'Vui lòng nhập mã cơ sở!');
            btn.innerText = originalText;
            btn.disabled = false;
            return;
        }

        // Kiểm tra trùng mã cơ sở (chỉ khi thêm mới hoặc thay đổi mã)
        if (!isEditing || document.getElementById('branchsId').value === '') {
            // Admin kiểm tra tất cả branchs
            const q = query(collection(db, "branchses"), where("code", "==", code));
            const existingDocs = await getDocs(q);
            
            if (!existingDocs.empty) {
                // Nếu đang edit, kiểm tra xem có phải cùng document không
                const currentId = document.getElementById('branchsId').value;
                const isDuplicate = existingDocs.docs.some(doc => doc.id !== currentId);
                
                if (isDuplicate || !isEditing) {
                    showToast('error', `Mã cơ sở "${code}" đã tồn tại!`);
                    btn.innerText = originalText;
                    btn.disabled = false;
                    return;
                }
            }
        }

        const branchsData = {
            code,
            name,
            address: address || "",
            phone: phone || "",
            updatedAt: new Date()
        };

        if (isEditing) {
            const id = document.getElementById('branchsId').value;
            // Giữ lại uid cũ khi admin chỉnh sửa
            const branchsDoc = await getDoc(doc(db, "branchses", id));
            if (branchsDoc.exists()) {
                const existingData = branchsDoc.data();
                if (existingData.uid) {
                    branchsData.uid = existingData.uid;
                }
            }
            
            await updateDoc(doc(db, "branchses", id), branchsData);
            showToast('success', 'Thêm cơ sở thành công!');
        } else {
            // Thêm mới: gán uid của admin hiện tại
            branchsData.uid = auth.currentUser.uid;
            branchsData.createdAt = new Date();
            await addDoc(collection(db, "branchses"), branchsData);
            showToast('success', 'Thêm cơ sở thành công!');
        }

        modal.classList.add('hidden');
        loadbranchses(null); // Admin load tất cả

    } catch (error) {
        console.error("Error saving:", error);
        showToast('error', 'Lỗi: ' + error.message);

    } finally {
        btn.innerText = originalText;
        btn.disabled = false;
    }
});

// ===== XÓA branchs =====
async function deletebranchs(id) {
  const ok = await showConfirm(
    "⚠️ Bạn có chắc chắn muốn xóa cơ sở này?\n\n" +
    "Lưu ý: Các lớp học đã tạo với cơ sở này sẽ không bị ảnh hưởng."
  );

  if (!ok) return;

  try {
    await deleteDoc(doc(db, "branchses", id));
    showToast('success', 'Đã xóa cơ sở');
    loadbranchses(null);
  } catch (err) {
    console.error(err);
    showToast('error', 'Lỗi khi xóa cơ sở');
  }
}


// Auto uppercase mã cơ sở khi gõ
document.getElementById('branchsCode').addEventListener('input', (e) => {
    e.target.value = e.target.value.toUpperCase();
});