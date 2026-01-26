// FILE: JS/classes.js (Updated: Auto-add creator as mentor, mentors-only visibility)
import {
    collection, addDoc, getDocs, doc, getDoc, deleteDoc, updateDoc, query, where
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { auth, db } from "./common/firebase_config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

// ===== CẤU HÌNH LEVELS THEO LOẠI LỚP =====
const LEVELS_BY_TYPE = {
    'ROB': ['PREB', 'PREA', 'PREI', 'ARMB', 'ARMA', 'ARMI'],
    'S': ['Beginner', 'Advanced', 'Intensive'],
    'G': ['Beginner', 'Advanced', 'Intensive'],
    'PT': ['Beginner', 'Advanced', 'Intensive'],
    'JS': ['Beginner', 'Advanced', 'Intensive'],
    'CS': ['Beginner', 'Advanced', 'Intensive']
};

const CLASS_TYPE_NAMES = {
    'ROB': 'Robotics',
    'S': 'Scratch',
    'G': 'GameMaker',
    'PT': 'App Producer',
    'JS': 'Web',
    'CS': 'Computer Sciences'
};

// ===== DOM ELEMENTS =====
const classList = document.getElementById('classList');
const modal = document.getElementById('classModal');
const classForm = document.getElementById('classForm');
const openAddModalBtn = document.getElementById('openAddModalBtn');
const closeModalBtn = document.getElementById('closeModalBtn');
const classTypeSelect = document.getElementById('classType');
const classLevelSelect = document.getElementById('classLevel');
const classbranchsSelect = document.getElementById('classbranchs');
const classStartDateInput = document.getElementById('classStartDate');
const classTimeInput = document.getElementById('classTime');

let isEditing = false;
let branchsesData = [];
let currentUserRole = 'mentor';
let userNamesCache = new Map();

// --- Helper: parse date value ---
function parseDateValue(val) {
    if (!val) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
        const d = new Date(val);
        return isNaN(d) ? null : d;
    }
    const m = val.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) {
        const day = parseInt(m[1], 10);
        const month = parseInt(m[2], 10) - 1;
        const year = parseInt(m[3], 10);
        const d = new Date(year, month, day);
        if (d && d.getFullYear() === year && d.getMonth() === month && d.getDate() === day) {
            return d;
        }
        return null;
    }
    const d = new Date(val);
    return isNaN(d) ? null : d;
}

// ---- Notification helpers ----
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
  try {
    const container = ensureToastContainer();
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    t.innerHTML = `<div class="msg">${message}</div><button class="btn-close" aria-label="Close">&times;</button>`;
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
    overlay.innerHTML = `
      <div class="confirm-box" role="dialog" aria-modal="true" aria-label="${title}">
        <p>${message.replace(/\n/g,'<br>')}</p>
        <div class="confirm-actions">
          <button class="btn btn-cancel" type="button">Hủy</button>
          <button class="btn btn-ok" type="button">Xác nhận</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    const remove = (val) => { overlay.remove(); resolve(val); };
    overlay.querySelector('.btn-cancel').addEventListener('click', () => remove(false));
    overlay.querySelector('.btn-ok').addEventListener('click', () => remove(true));
  });
}

// Hàm lấy tên người dùng từ UID
async function getUserName(uid) {
    if (userNamesCache.has(uid)) {
        return userNamesCache.get(uid);
    }
    
    try {
        const userDoc = await getDoc(doc(db, "users", uid));
        if (userDoc.exists()) {
            const userData = userDoc.data();
            const userName = userData.displayName || userData.name || userData.email || uid.substring(0, 8) + '...';
            userNamesCache.set(uid, userName);
            return userName;
        }
        return uid.substring(0, 8) + '...';
    } catch (error) {
        console.error("Error fetching user name:", error);
        return uid.substring(0, 8) + '...';
    }
}

// Hàm lấy danh sách tên mentor từ mảng mentors
async function getMentorNames(mentorUids = []) {
    if (!mentorUids || mentorUids.length === 0) {
        return [];
    }
    
    const mentorPromises = mentorUids.map(uid => getUserName(uid));
    const mentorNames = await Promise.all(mentorPromises);
    return mentorNames;
}

// ===== AUTH CHECK =====
onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = "login.html";
        return;
    }

    try {
        const userDoc = await getDoc(doc(db, "users", user.uid));
        if (userDoc.exists()) {
            currentUserRole = userDoc.data().role || 'mentor';
        }
    } catch (err) {
        console.error("Error fetching user role:", err);
    }

    loadbranchses(user.uid);
    loadClasses(currentUserRole === 'admin' ? null : user.uid, user.email);
});

// ===== LOAD BRANCHES FROM FIREBASE =====
async function loadbranchses(userId) {
    try {
        const q = query(collection(db, "branchses"));
        const querySnapshot = await getDocs(q);

        branchsesData = [];
        classbranchsSelect.innerHTML = '<option value="">-- Chọn cơ sở --</option>';

        if (querySnapshot.empty) {
            classbranchsSelect.innerHTML = '<option value="">⚠️ Chưa có cơ sở. Vui lòng thêm cơ sở trước!</option>';
            classbranchsSelect.disabled = true;
            
            const userConfirm = await showConfirm(
                "⚠️ Bạn chưa có cơ sở nào!\n\n" +
                "Vui lòng thêm cơ sở trước khi tạo lớp học.\n\n" +
                "Bạn có muốn chuyển đến trang quản lý cơ sở không?"
            );
            
            if (userConfirm) {
                window.location.href = "branchs.html";
            }
            return;
        }

        classbranchsSelect.disabled = false;

        querySnapshot.forEach((docSnap) => {
            const data = docSnap.data();
            branchsesData.push({
                id: docSnap.id,
                code: data.code,
                name: data.name,
                uid: data.uid
            });

            const option = document.createElement('option');
            option.value = data.code;
            option.textContent = `${data.name} (${data.code})`;
            classbranchsSelect.appendChild(option);
        });

    } catch (error) {
        console.error("Error loading branchses:", error);
        classbranchsSelect.innerHTML = '<option value="">❌ Lỗi tải cơ sở</option>';
    }
}

// ===== LOAD CLASSES FROM FIREBASE =====
// Updated: Only load classes where user is in mentors array (or all if admin)
async function loadClasses(userId, userEmail) {
    classList.innerHTML = '<p>Loading...</p>';
    try {
        const docsMap = new Map();

        if (userId === null) {
            // Admin: load all classes
            const qAll = query(collection(db, "classes"));
            const qs = await getDocs(qAll);
            qs.forEach(d => docsMap.set(d.id, d));
        } else {
            // Non-admin: ONLY load classes where user is in mentors array
            const qMentored = query(collection(db, "classes"), where("mentors", "array-contains", userId));
            const mentoredSnap = await getDocs(qMentored);
            mentoredSnap.forEach(d => docsMap.set(d.id, d));
        }

        classList.innerHTML = '';

        if (docsMap.size === 0) {
            classList.innerHTML = '<p>No classes found. Add one!</p>';
            return;
        }

        const classesWithMentors = [];
        
        for (const [id, docSnap] of docsMap) {
            const data = docSnap.data ? docSnap.data() : docSnap;
            classesWithMentors.push({
                id,
                data,
                mentorUids: data.mentors || []
            });
        }

        const allMentorUids = new Set();
        classesWithMentors.forEach(cls => {
            if (cls.mentorUids && cls.mentorUids.length > 0) {
                cls.mentorUids.forEach(uid => allMentorUids.add(uid));
            }
        });

        const mentorNamesMap = new Map();
        for (const uid of allMentorUids) {
            const name = await getUserName(uid);
            mentorNamesMap.set(uid, name);
        }

        classesWithMentors.forEach(cls => {
            renderClassCard(cls.id, cls.data, mentorNamesMap);
        });

    } catch (error) {
        console.error("Error loading classes:", error);
        classList.innerHTML = '<p style="color:red">Failed to load data.</p>';
    }
}

// ===== RENDER CLASS CARD =====
function renderClassCard(id, data, mentorNamesMap = new Map()) {
    let badgeColor = 'level-beginner';
    
    if (data.level) {
        if (data.level.includes('Advanced') || 
            data.level.includes('ARMA') || 
            data.level.includes('PREA')) {
            badgeColor = 'level-advanced';
        } else if (data.level.includes('Intensive') || 
                   data.level.includes('ARMI') || 
                   data.level.includes('PREI')) {
            badgeColor = 'level-intensive';
        }
    }

    const ownerName = data.uid ? (mentorNamesMap.get(data.uid) || data.uid.substring(0, 8) + '...') : 'Unknown';
    
    const mentorNames = [];
    if (data.mentors && data.mentors.length > 0) {
        data.mentors.forEach(uid => {
            const name = mentorNamesMap.get(uid);
            if (name) mentorNames.push(name);
        });
    }

    let mentorsHTML = '';
    if (mentorNames.length > 0) {
        const displayMentors = mentorNames.slice(0, 2);
        const extraCount = mentorNames.length - 2;
        
        mentorsHTML = `
            <div class="card-mentors">
                <div class="mentors-label">👥 Mentors:</div>
                <div class="mentors-list">
                    ${displayMentors.map(name => 
                        `<span class="mentor-tag">${name}</span>`
                    ).join('')}
                    ${extraCount > 0 ? `<span class="mentor-more">+${extraCount} more</span>` : ''}
                </div>
            </div>
        `;
    }

    const html = `
        <div class="class-card" onclick="window.location.href='class-details.html?id=${id}'" style="cursor: pointer;">
            <div class="card-actions">
                <button class="action-btn" onclick="event.stopPropagation(); openEditModal('${id}')">
                    ✏️
                </button>
                <button class="action-btn delete" onclick="event.stopPropagation(); deleteClass('${id}')">
                    🗑️
                </button>
            </div>
            
            <div class="card-icon">👥</div>
            <h3 class="card-title">${data.shortName || data.name || 'Unnamed'}</h3>
            <div class="card-subtitle">${data.fullName || ''}</div>
            <span class="level-badge ${badgeColor}">${data.level || ''}</span>
            <div class="card-schedule">
                📅 ${data.schedule || ''}
            </div>
            ${mentorsHTML}
            
        </div>
    `;

    classList.insertAdjacentHTML('beforeend', html);
}

// ===== UPDATE LEVEL OPTIONS KHI CHỌN LOẠI LỚP =====
classTypeSelect.addEventListener('change', () => {
    const type = classTypeSelect.value;
    classLevelSelect.innerHTML = '<option value="">-- Chọn level --</option>';
    
    if (type && LEVELS_BY_TYPE[type]) {
        LEVELS_BY_TYPE[type].forEach(level => {
            const option = document.createElement('option');
            option.value = level;
            option.textContent = level;
            classLevelSelect.appendChild(option);
        });
    }
    
    updatePreview();
});

// ===== UPDATE PREVIEW KHI THAY ĐỔI INPUT =====
[classbranchsSelect, classTypeSelect, classLevelSelect, classStartDateInput].forEach(el => {
    el.addEventListener('change', updatePreview);
});

function updatePreview() {
    const branchsCode = classbranchsSelect.value;
    const type = classTypeSelect.value;
    const level = classLevelSelect.value;
    const startDateRaw = classStartDateInput.value;

    if (branchsCode && type && level && startDateRaw) {
        const date = parseDateValue(startDateRaw);
        if (!date) {
            document.getElementById('previewFullName').textContent = '--';
            document.getElementById('previewShortName').textContent = '--';
            return;
        }

        const day = String(date.getDate()).padStart(2, '0');
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const year = date.getFullYear();

        const typeName = CLASS_TYPE_NAMES[type];
        const levelShort = level.charAt(0);

        const branchs = branchsesData.find(c => c.code === branchsCode);
        const branchsName = branchs ? branchs.name : `${branchsCode}`;

        const fullName = `${branchsName} - ${typeName} ${level} - ${day}/${month}/${year}`;
        const shortName = `${branchsCode}-${type}${levelShort}-${day}/${month}/${String(year).slice(2)}`;

        document.getElementById('previewFullName').textContent = fullName;
        document.getElementById('previewShortName').textContent = shortName;
    } else {
        document.getElementById('previewFullName').textContent = '--';
        document.getElementById('previewShortName').textContent = '--';
    }
}

openAddModalBtn.addEventListener('click', async () => {
    if (branchsesData.length === 0) {
        const userConfirm = await showConfirm(
            "⚠️ Bạn chưa có cơ sở nào!\n\n" +
            "Vui lòng thêm cơ sở trước khi tạo lớp học.\n\n" +
            "Bạn có muốn chuyển đến trang quản lý cơ sở không?"
        );
        
        if (userConfirm) {
            window.location.href = "branchs.html";
        }
        return;
    }

    isEditing = false;
    document.getElementById('modalTitle').innerText = "Add New Class";
    document.getElementById('saveClassBtn').innerText = "Add";
    classForm.reset();
    classLevelSelect.innerHTML = '<option value="">-- Chọn level --</option>';
    updatePreview();
    modal.classList.remove('hidden');
});

// ===== ĐÓNG MODAL =====
closeModalBtn.addEventListener('click', () => {
    modal.classList.add('hidden');
});

// ===== Mở MODAL SỬA =====
window.openEditModal = async (id) => {
    try {
        let classData = null;

        if (currentUserRole === 'admin') {
            const docSnap = await getDoc(doc(db, "classes", id));
            if (docSnap.exists()) classData = docSnap.data();
        } else {
            // Non-admin: check if user is in mentors array
            const docSnap = await getDoc(doc(db, "classes", id));
            if (docSnap.exists()) {
                const data = docSnap.data();
                if (data.mentors && data.mentors.includes(auth.currentUser.uid)) {
                    classData = data;
                }
            }
        }

        if (!classData) {
            showToast('error', 'Không tìm thấy lớp học hoặc bạn không có quyền!');
            return;
        }
        
        // Check edit permission: admin can edit all, mentors can only edit if they're in the mentors array
        if (currentUserRole !== 'admin' && (!classData.mentors || !classData.mentors.includes(auth.currentUser.uid))) {
            showToast('error', 'Bạn không có quyền chỉnh sửa lớp học này!');
            return;
        }

        isEditing = true;
        document.getElementById('modalTitle').innerText = "Edit Class";
        document.getElementById('saveClassBtn').innerText = "Update";

        document.getElementById('classId').value = id;
        classbranchsSelect.value = classData.branchs || classData.branchsCode || "";
        classTypeSelect.value = classData.type || "";
        
        classTypeSelect.dispatchEvent(new Event('change'));
        
        setTimeout(() => {
            classLevelSelect.value = classData.level || "";
            classStartDateInput.value = classData.startDate || "";
            classTimeInput.value = classData.time || "";
            updatePreview();
        }, 50);

        modal.classList.remove('hidden');
    } catch (error) {
        console.error("Error opening edit modal:", error);
        showToast('error', 'Lỗi khi mở form sửa: ' + error.message);
    }
};

// ===== LƯU CLASS (ADD HOẶC UPDATE) =====
// Updated: Automatically add creator to mentors array when creating new class
classForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const btn = document.getElementById('saveClassBtn');
    const originalText = btn.innerText;
    btn.innerText = "Saving...";
    btn.disabled = true;

    try {
        const branchsCode = classbranchsSelect.value;
        const type = classTypeSelect.value;
        const level = classLevelSelect.value;
        const startDateRaw = classStartDateInput.value;
        const time = classTimeInput.value;
        
        if (!branchsCode) {
            showToast('error', '❌ Vui lòng chọn cơ sở!');
            btn.innerText = originalText;
            btn.disabled = false;
            return;
        }
        
        const date = parseDateValue(startDateRaw);
        if (!date) {
            showToast('error', 'Ngày bắt đầu không hợp lệ. Vui lòng nhập theo định dạng dd/mm/yyyy hoặc chọn ngày hợp lệ.');
            btn.innerText = originalText;
            btn.disabled = false;
            return;
        }

        const day = String(date.getDate()).padStart(2, '0');
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const year = date.getFullYear();
        
        const typeName = CLASS_TYPE_NAMES[type];
        const levelShort = level.charAt(0);
        
        const branchs = branchsesData.find(c => c.code === branchsCode);
        const branchsName = branchs ? branchs.name : `Cơ sở ${branchsCode}`;
        
        const isoStartDate = date.toISOString().slice(0, 10);
        
        const fullName = `${branchsName} - ${typeName} ${level} - ${day}/${month}/${year}`;
        const shortName = `${branchsCode}-${type}${levelShort}-${day}/${month}/${String(year).slice(2)}`;
        const schedule = `${day}/${month}/${year} - ${time}`;

        const classData = {
            branchs: branchsCode,
            branchsName: branchsName,
            type,
            level,
            startDate: isoStartDate,
            time,
            fullName,
            shortName,
            schedule,
            name: shortName,
            updatedAt: new Date()
        };

        if (isEditing) {
            const id = document.getElementById('classId').value;
            const classDoc = await getDoc(doc(db, "classes", id));
            if (classDoc.exists()) {
                const existingData = classDoc.data();
                // Keep existing uid and mentors when updating
                if (existingData.uid) {
                    classData.uid = existingData.uid;
                }
                if (existingData.mentors) {
                    classData.mentors = existingData.mentors;
                }
            }
            
            await updateDoc(doc(db, "classes", id), classData);
            showToast('success', '✅ Cập nhật lớp thành công.');
        } else {
            // NEW CLASS: Add creator as both uid and in mentors array
            classData.uid = auth.currentUser.uid;
            classData.mentors = [auth.currentUser.uid]; // Creator becomes first mentor
            classData.createdAt = new Date();
            
            await addDoc(collection(db, "classes"), classData);
            showToast('success', '✅ Thêm lớp thành công. Bạn đã được thêm làm mentor.');
        }

        modal.classList.add('hidden');
        loadClasses(currentUserRole === 'admin' ? null : auth.currentUser.uid, auth.currentUser.email);

    } catch (error) {
        console.error("Error saving:", error);
        showToast('error', '❌ Lỗi khi lưu: ' + (error.message || String(error)));
    } finally {
        btn.innerText = originalText;
        btn.disabled = false;
    }
});

// ===== XÓA CLASS =====
window.deleteClass = async (id) => {
    if (!await showConfirm("Are you sure you want to delete this class?")) {
        return;
    }

    try {
        const classDoc = await getDoc(doc(db, "classes", id));
        if (classDoc.exists()) {
            const classData = classDoc.data();
            // Only admin or mentors of the class can delete
            if (currentUserRole !== 'admin' && (!classData.mentors || !classData.mentors.includes(auth.currentUser.uid))) {
                showToast('error', 'Bạn không có quyền xóa lớp học này!');
                return;
            }
        }

        await deleteDoc(doc(db, "classes", id));
        showToast('success', '✅ Xóa lớp thành công.');
        loadClasses(currentUserRole === 'admin' ? null : auth.currentUser.uid, auth.currentUser.email);
    } catch (error) {
        console.error("Error deleting:", error);
        showToast('error', '❌ Lỗi khi xóa: ' + (error.message || String(error)));
    }
};