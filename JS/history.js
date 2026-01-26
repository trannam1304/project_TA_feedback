// FILE: JS/history.js
import { collection, getDocs, query, where, orderBy, doc, deleteDoc, getDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { db, auth } from "./common/firebase_config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

// INSERT: toast + confirm helpers (same as other files)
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

// DOM Elements
const selClass = document.getElementById('filterClass');
const selStudent = document.getElementById('filterStudent');
const inpSearch = document.getElementById('filterSearch');
const tableBody = document.getElementById('historyTableBody');
const noDataMsg = document.getElementById('noDataMessage');

let allHistoryData = []; // Biến chứa dữ liệu

// 1. Check Auth & Load Data
onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = "login.html";
        return;
    }

    try {
        const userDoc = await getDoc(doc(db, "users", user.uid));
        const role = userDoc.exists() ? (userDoc.data().role || "mentor") : "mentor";
        window.currentUserRole = role; // Lưu role để sử dụng sau

        // Nếu admin => truyền null để load tất cả, nếu không thì truyền user.uid
        const scopeUid = role === "admin" ? null : user.uid;

        loadClasses(scopeUid);
        loadHistoryData(scopeUid);
    } catch (err) {
        console.error("Auth role check error:", err);
        loadClasses(auth.currentUser ? auth.currentUser.uid : null);
        loadHistoryData(auth.currentUser ? auth.currentUser.uid : null);
    }
});

// 2. Load Classes
async function loadClasses(uid) {
    try {
        let snap;
        if (uid) {
            const q = query(collection(db, "classes"), where("uid", "==", uid));
            snap = await getDocs(q);
        } else {
            snap = await getDocs(collection(db, "classes"));
        }

        selClass.innerHTML = '<option value="">All Classes</option>';
        snap.forEach(d => {
            const opt = document.createElement('option');
            opt.value = d.id;
            opt.innerText = d.data().name;
            selClass.appendChild(opt);
        });
    } catch (e) { console.error("Load Classes Error:", e); }
}

// 3. Load Students
selClass.addEventListener('change', async () => {
    const classId = selClass.value;
    selStudent.innerHTML = '<option value="">All Students</option>';
    selStudent.disabled = !classId;

    if (classId) {
        const snap = await getDocs(collection(db, "classes", classId, "students"));
        snap.forEach(d => {
            const opt = document.createElement('option');
            opt.value = d.id;
            opt.innerText = d.data().name;
            selStudent.appendChild(opt);
        });
    }
    applyFilters();
});

// 4. Load History Data (MAIN)
async function loadHistoryData(uid) {
    tableBody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding: 20px;">Loading data...</td></tr>';

    try {
        let snap;
        if (uid) {
            const q = query(collection(db, "feedbacks"), where("uid", "==", uid), orderBy("createdAt", "desc"));
            snap = await getDocs(q);
        } else {
            const q = query(collection(db, "feedbacks"), orderBy("createdAt", "desc"));
            snap = await getDocs(q);
        }

        allHistoryData = [];
        snap.forEach(doc => {
            allHistoryData.push({ id: doc.id, ...doc.data() });
        });

        console.log(`Loaded ${allHistoryData.length} records.`);
        applyFilters();
    } catch (error) {
        console.error("Load History Error:", error);
        tableBody.innerHTML = `<tr><td colspan="5" style="color:red; text-align:center">Error: ${error.message}<br>Check Console/Network (AdBlock?)</td></tr>`;
    }
}

// 5. Apply Filters
function applyFilters() {
    const classIdFilter = selClass.value;
    const studentIdFilter = selStudent.value;
    const searchText = (inpSearch.value || "").toLowerCase().trim();

    const filtered = allHistoryData.filter(item => {
        if (classIdFilter && item.classId !== classIdFilter) return false;
        if (studentIdFilter && item.studentId !== studentIdFilter) return false;
        if (searchText) {
            const content = (item.content || "").toLowerCase();
            const sName = (item.studentName || "").toLowerCase();
            if (!content.includes(searchText) && !sName.includes(searchText)) return false;
        }
        return true;
    });

    renderTable(filtered);
}

selStudent.addEventListener('change', applyFilters);
inpSearch.addEventListener('input', applyFilters);

// 6. Render Table
function renderTable(data) {
    tableBody.innerHTML = '';
    if (!data || data.length === 0) {
        if (noDataMsg) noDataMsg.classList.remove('hidden');
        return;
    }
    if (noDataMsg) noDataMsg.classList.add('hidden');

    data.forEach(item => {
        const dateStr = item.createdAt ? new Date(item.createdAt.seconds * 1000).toLocaleDateString('vi-VN') : "N/A";
        let contentPreview = item.content || "";
        if (contentPreview.length > 50) contentPreview = contentPreview.substring(0, 50) + "...";

        const uidDisplay = window.currentUserRole === 'admin' && item.uid ? 
            `<div class="uid-tag">👤 ${item.uid.substring(0, 8)}...</div>` : '';

        const html = `
            <tr>
                <td>
                    <div class="student-cell">
                        <div class="avatar-sm">${(item.studentName || "?").charAt(0).toUpperCase()}</div>
                        <span>${item.studentName || "Unknown"}</span>
                        ${uidDisplay}
                    </div>
                </td>
                <td><span class="class-badge">${item.className || "Class"}</span></td>
                <td><div class="preview-text">${contentPreview}</div></td>
                <td>${dateStr}</td>
                <td class="action-cell" style="text-align: right;">
                    <button onclick="window.openModal('${item.id}')" title="View Details">👁️</button>
                    <button onclick="window.deleteItem('${item.id}')" title="Delete" style="color:#EF4444">🗑️</button>
                </td>
            </tr>
        `;
        tableBody.insertAdjacentHTML('beforeend', html);
    });
}

// 7. Mở Modal với hiển thị ratings
window.openModal = function (id) {
    const item = allHistoryData.find(d => d.id === id);

    if (!item) {
        console.error("Not found item in local data!");
        return;
    }

    // Điền dữ liệu cơ bản
    setText('modalStudentName', `Feedback for ${item.studentName || 'Student'}`);

    const dateStr = item.createdAt ? new Date(item.createdAt.seconds * 1000).toLocaleDateString('vi-VN') : "N/A";
    setText('modalMetaInfo', `${item.className || 'Class'} • Buổi ${item.sessionNumber || 'N/A'} • ${dateStr}`);

    setText('modalMainContent', item.content || "No content.");

    // Render Strengths
    const strList = document.getElementById('modalStrengths');
    if (strList) {
        strList.innerHTML = '';
        if (item.strengths && item.strengths.trim()) {
            item.strengths.split(/[\n,]+/).filter(s => s.trim()).forEach(s => {
                strList.innerHTML += `<li>${s.trim()}</li>`;
            });
        } else {
            strList.innerHTML = '<li style="color:#999">No strengths recorded.</li>';
        }
    }

    // Render Improvements
    const impList = document.getElementById('modalImprovements');
    if (impList) {
        impList.innerHTML = '';
        if (item.improvements && item.improvements.trim()) {
            item.improvements.split(/[\n,]+/).filter(s => s.trim()).forEach(s => {
                impList.innerHTML += `<li>${s.trim()}</li>`;
            });
        } else {
            impList.innerHTML = '<li style="color:#999">No improvements recorded.</li>';
        }
    }

    // RENDER RATINGS - HIỂN THỊ MỨC ĐỘ CÁC TIÊU CHÍ
    const ratingsContainer = document.getElementById('modalRatings');
    if (ratingsContainer) {
        ratingsContainer.innerHTML = '';
        
        // Nếu có ratings (tiêu chí chung)
        if (item.ratings && Object.keys(item.ratings).length > 0) {
            const ratingsDiv = document.createElement('div');
            ratingsDiv.className = 'ratings-section';
            ratingsDiv.innerHTML = '<h4>📊 Đánh giá tiêu chí chung</h4>';
            
            // Danh sách tiêu chí (có thể import từ create-feedback.js hoặc định nghĩa lại)
            const CRITERIA_NAMES = {
                'communication': 'Kỹ năng giao tiếp, hợp tác',
                'problem_solving': 'Kỹ năng giải quyết vấn đề',
                'computer_skills': 'Kỹ năng sử dụng máy tính',
                'attitude': 'Thái độ học tập trên lớp',
                'computational_thinking': 'Tư duy máy tính, tư duy thuật toán',
                'knowledge': 'Kiến thức đã được học',
                'creativity': 'Tư duy sáng tạo'
            };
            
            for (const [key, rating] of Object.entries(item.ratings)) {
                const criterionName = CRITERIA_NAMES[key] || key;
                const ratingDiv = document.createElement('div');
                ratingDiv.className = 'rating-item';
                ratingDiv.innerHTML = `
                    <div class="rating-label">${criterionName}</div>
                    <div class="rating-stars">
                        ${Array.from({length: 5}, (_, i) => 
                            `<span class="star ${i < rating ? 'active' : ''}">★</span>`
                        ).join('')}
                        <span class="rating-value">${rating}/5</span>
                    </div>
                `;
                ratingsDiv.appendChild(ratingDiv);
            }
            
            ratingsContainer.appendChild(ratingsDiv);
        }
        
        // Nếu có session requirements ratings
        if (item.sessionRequirementsRatings && Object.keys(item.sessionRequirementsRatings).length > 0) {
            const reqDiv = document.createElement('div');
            reqDiv.className = 'ratings-section';
            reqDiv.innerHTML = '<h4>📋 Đánh giá yêu cầu buổi học</h4>';
            
            const requirements = item.sessionRequirements || [];
            for (const [index, rating] of Object.entries(item.sessionRequirementsRatings)) {
                const reqText = requirements[index] || `Yêu cầu ${parseInt(index) + 1}`;
                const reqRatingDiv = document.createElement('div');
                reqRatingDiv.className = 'rating-item';
                reqRatingDiv.innerHTML = `
                    <div class="rating-label">${reqText}</div>
                    <div class="rating-stars">
                        ${Array.from({length: 5}, (_, i) => 
                            `<span class="star ${i < rating ? 'active' : ''}" style="color:#F59E0B;">★</span>`
                        ).join('')}
                        <span class="rating-value">${rating}/5</span>
                    </div>
                `;
                reqDiv.appendChild(reqRatingDiv);
            }
            
            ratingsContainer.appendChild(reqDiv);
        }
        
        // Nếu không có ratings
        if (!item.ratings && !item.sessionRequirementsRatings) {
            ratingsContainer.innerHTML = '<p style="color:#999; text-align:center;">Không có đánh giá chi tiết</p>';
        }
    }

    // Hiện Modal
    const modal = document.getElementById('viewModal');
    if (modal) {
        modal.classList.remove('hidden');
    }
};

// Helper gán text an toàn
function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.innerText = text;
}

// Đóng Modal
const btnClose = document.getElementById('btnCloseView');
if (btnClose) {
    btnClose.onclick = () => {
        document.getElementById('viewModal').classList.add('hidden');
    };
}

// Đóng khi click ra ngoài
const modalOverlay = document.getElementById('viewModal');
if (modalOverlay) {
    modalOverlay.onclick = (e) => {
        if (e.target === modalOverlay) modalOverlay.classList.add('hidden');
    }
}

// Hàm Copy với toast
window.copyToClipboard = function () {
    const text = document.getElementById('modalMainContent').innerText;
    navigator.clipboard.writeText(text).then(() => {
        showToast('success', 'Copied to clipboard!');
    });
};

// Hàm Xóa với confirm và toast
window.deleteItem = async function (id) {
    if (await showConfirm("Bạn có chắc muốn xóa feedback này?")) {
        try {
            await deleteDoc(doc(db, "feedbacks", id));
            allHistoryData = allHistoryData.filter(i => i.id !== id);
            applyFilters();
            showToast('success', '✅ Đã xóa feedback thành công.');
        } catch (e) {
            showToast('error', `❌ Lỗi khi xóa: ${e.message || 'Vui lòng thử lại.'}`);
        }
    }
};

// Clear Filters
const btnClear = document.getElementById('btnClearFilter');
if (btnClear) btnClear.onclick = () => {
    selClass.value = "";
    selStudent.innerHTML = '<option value="">All Students</option>';
    selStudent.disabled = true;
    inpSearch.value = "";
    applyFilters();
};