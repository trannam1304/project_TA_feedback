// FILE: JS/history.js
import { collection, getDocs, query, where, orderBy, doc, deleteDoc, getDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { db, auth } from "./common/firebase_config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

// DOM Elements
const selClass = document.getElementById('filterClass');
const selStudent = document.getElementById('filterStudent');
const inpSearch = document.getElementById('filterSearch');
const tableBody = document.getElementById('historyTableBody');
const noDataMsg = document.getElementById('noDataMessage');

let allHistoryData = []; // Biến chứa dữ liệu

// 1. Check Auth & Load Data
// Auth check + role-aware data loading (admin xem được tất cả lịch sử)
onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = "login.html";
        return;
    }

    try {
        const userDoc = await getDoc(doc(db, "users", user.uid));
        const role = userDoc.exists() ? (userDoc.data().role || "mentor") : "mentor";

        // Nếu admin => truyền null để load tất cả, nếu không thì truyền user.uid
        const scopeUid = role === "admin" ? null : user.uid;

        loadClasses(scopeUid);
        loadHistoryData(scopeUid);
    } catch (err) {
        console.error("Auth role check error:", err);
        // Fallback: load only current user's data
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
            // Admin: load tất cả classes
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
            // Admin: load tất cả feedbacks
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
        // Cắt ngắn nội dung cho đẹp
        let contentPreview = item.content || "";
        if (contentPreview.length > 50) contentPreview = contentPreview.substring(0, 50) + "...";

        // Thêm hiển thị uid nếu là admin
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

// --- 7. CÁC HÀM XỬ LÝ MODAL (GẮN VÀO WINDOW) ---

// Mở Modal
window.openModal = function (id) {
    console.log("Opening modal for ID:", id); // Log kiểm tra
    const item = allHistoryData.find(d => d.id === id);

    if (!item) {
        console.error("Not found item in local data!");
        return;
    }

    // Điền dữ liệu vào HTML
    setText('modalStudentName', `Feedback for ${item.studentName || 'Student'}`);

    const dateStr = item.createdAt ? new Date(item.createdAt.seconds * 1000).toLocaleDateString('vi-VN') : "N/A";
    setText('modalMetaInfo', `${item.className || 'Class'} • ${dateStr}`);

    setText('modalMainContent', item.content || "No content.");

    // Render Strengths
    const strList = document.getElementById('modalStrengths');
    if (strList) {
        strList.innerHTML = '';
        if (item.strengths) {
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
        if (item.improvements) {
            item.improvements.split(/[\n,]+/).filter(s => s.trim()).forEach(s => {
                impList.innerHTML += `<li>${s.trim()}</li>`;
            });
        } else {
            impList.innerHTML = '<li style="color:#999">No improvements recorded.</li>';
        }
    }

    // Hiện Modal (Xóa class hidden)
    const modal = document.getElementById('viewModal');
    if (modal) {
        modal.classList.remove('hidden');
        console.log("Modal displayed!");
    } else {
        console.error("Error: Không tìm thấy element id='viewModal' trong HTML!");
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

// Hàm Copy
window.copyToClipboard = function () {
    const text = document.getElementById('modalMainContent').innerText;
    navigator.clipboard.writeText(text).then(() => alert("Copied!"));
};

// Hàm Xóa
window.deleteItem = async function (id) {
    if (confirm("Delete this feedback?")) {
        try {
            await deleteDoc(doc(db, "feedbacks", id));
            allHistoryData = allHistoryData.filter(i => i.id !== id);
            applyFilters();
        } catch (e) { alert(e.message); }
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