// FILE: JS/classes.js (changed imports: add getDoc)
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
let branchsesData = []; // Lưu danh sách cơ sở
let currentUserRole = 'mentor';

// ===== AUTH CHECK ===== (now detects admin and loads all classes for admin)
onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = "login.html";
        return;
    }

    // Lấy role từ Firestore để biết có phải admin hay không
    try {
        const userDoc = await getDoc(doc(db, "users", user.uid));
        if (userDoc.exists()) {
            currentUserRole = userDoc.data().role || 'mentor';
        }
    } catch (err) {
        console.error("Error fetching user role:", err);
    }

    loadbranchses(user.uid);
    // Nếu là admin: truyền null để load tất cả lớp; nếu không, truyền user.uid để load riêng
    loadClasses(currentUserRole === 'admin' ? null : user.uid);
});

// ===== LOAD branchsES FROM FIREBASE =====
async function loadbranchses(userId) {
    try {
        // Admin có thể xem tất cả cơ sở, mentor chỉ xem của mình
        let q;
        if (currentUserRole === 'admin') {
            q = query(collection(db, "branchses"));
        } else {
            q = query(collection(db, "branchses"), where("uid", "==", userId));
        }
        
        const querySnapshot = await getDocs(q);

        branchsesData = [];
        classbranchsSelect.innerHTML = '<option value="">-- Chọn cơ sở --</option>';

        if (querySnapshot.empty) {
            // Hiển thị thông báo nếu chưa có cơ sở
            classbranchsSelect.innerHTML = '<option value="">⚠️ Chưa có cơ sở. Vui lòng thêm cơ sở trước!</option>';
            classbranchsSelect.disabled = true;
            
            // Hiển thị alert với link đến trang branchs
            const userConfirm = confirm(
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

            // Thêm option vào select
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
async function loadClasses(userId) {
    classList.innerHTML = '<p>Loading...</p>';
    try {
        // Nếu userId là null (admin), load tất cả classes
        let q;
        if (userId === null) {
            q = query(collection(db, "classes"));
        } else {
            q = query(collection(db, "classes"), where("uid", "==", userId));
        }
        
        const querySnapshot = await getDocs(q);

        classList.innerHTML = '';

        if (querySnapshot.empty) {
            classList.innerHTML = '<p>No classes found. Add one!</p>';
            return;
        }

        querySnapshot.forEach((docSnap) => {
            const data = docSnap.data();
            renderClassCard(docSnap.id, data);
        });

    } catch (error) {
        console.error("Error loading classes:", error);
        classList.innerHTML = '<p style="color:red">Failed to load data.</p>';
    }
}

// ===== RENDER CLASS CARD =====
function renderClassCard(id, data) {
    // Xác định màu badge dựa trên level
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
            ${currentUserRole === 'admin' ? `<div class="card-owner">👤 ${data.uid || 'Unknown'}</div>` : ''}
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
    const startDate = classStartDateInput.value;

    if (branchsCode && type && level && startDate) {
        const date = new Date(startDate);
        const day = String(date.getDate()).padStart(2, '0');
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const year = date.getFullYear();
        
        const typeName = CLASS_TYPE_NAMES[type];
        const levelShort = level.charAt(0);
        
        // Tìm tên cơ sở từ branchsesData
        const branchs = branchsesData.find(c => c.code === branchsCode);
        const branchsName = branchs ? branchs.name : `${branchsCode}`;
        
        // Full name: "Cơ sở A - Computer Sciences Intensive - 29/10/2026"
        const fullName = `${branchsName} - ${typeName} ${level} - ${day}/${month}/${year}`;
        

        const shortName = `${branchsCode}-${type}${levelShort}-${day}/${month}/${String(year).slice(2)}`;
        
        document.getElementById('previewFullName').textContent = fullName;
        document.getElementById('previewShortName').textContent = shortName;
    } else {
        document.getElementById('previewFullName').textContent = '--';
        document.getElementById('previewShortName').textContent = '--';
    }
}


openAddModalBtn.addEventListener('click', () => {

    if (branchsesData.length === 0) {
        const userConfirm = confirm(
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

// ===== MỞ MODAL SỬA ===== (admin có thể mở mọi lớp)
window.openEditModal = async (id) => {
    try {
        let classData = null;

        if (currentUserRole === 'admin') {
            // Admin: lấy trực tiếp document theo id
            const docSnap = await getDoc(doc(db, "classes", id));
            if (docSnap.exists()) classData = docSnap.data();
        } else {
            // Non-admin: chỉ tìm trong classes của user hiện tại
            const q = query(collection(db, "classes"), where("uid", "==", auth.currentUser.uid));
            const querySnapshot = await getDocs(q);
            querySnapshot.forEach((docSnap) => {
                if (docSnap.id === id) {
                    classData = docSnap.data();
                }
            });
        }

        if (!classData) {
            alert("Không tìm thấy lớp học!");
            return;
        }
        
        // Kiểm tra quyền chỉnh sửa: admin có thể sửa tất cả, mentor chỉ sửa lớp của mình
        if (currentUserRole !== 'admin' && classData.uid !== auth.currentUser.uid) {
            alert("Bạn không có quyền chỉnh sửa lớp học này!");
            return;
        }

        isEditing = true;
        document.getElementById('modalTitle').innerText = "Edit Class";
        document.getElementById('saveClassBtn').innerText = "Update";

        // Điền dữ liệu vào form
        document.getElementById('classId').value = id;
        classbranchsSelect.value = classData.branchs || classData.branchsCode || "";
        classTypeSelect.value = classData.type || "";
        
        // Cập nhật level options
        classTypeSelect.dispatchEvent(new Event('change'));
        
        // Đợi một chút để level options được render
        setTimeout(() => {
            classLevelSelect.value = classData.level || "";
            classStartDateInput.value = classData.startDate || "";
            classTimeInput.value = classData.time || "";
            updatePreview();
        }, 50);

        modal.classList.remove('hidden');
    } catch (error) {
        console.error("Error opening edit modal:", error);
        alert("Lỗi khi mở form sửa: " + error.message);
    }
};

// ===== LƯU CLASS (ADD HOẶC UPDATE) =====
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
        const startDate = classStartDateInput.value;
        const time = classTimeInput.value;
        
        if (!branchsCode) {
            alert("❌ Vui lòng chọn cơ sở!");
            btn.innerText = originalText;
            btn.disabled = false;
            return;
        }
        
        // Tạo tên lớp
        const date = new Date(startDate);
        const day = String(date.getDate()).padStart(2, '0');
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const year = date.getFullYear();
        
        const typeName = CLASS_TYPE_NAMES[type];
        const levelShort = level.charAt(0);
        
        // Tìm tên cơ sở
        const branchs = branchsesData.find(c => c.code === branchsCode);
        const branchsName = branchs ? branchs.name : `Cơ sở ${branchsCode}`;
        
        const fullName = `${branchsName} - ${typeName} ${level} - ${day}/${month}/${year}`;
        const shortName = `${branchsCode}-${type}${levelShort}-${day}/${month}/${String(year).slice(2)}`;
        const schedule = `${day}/${month}/${year} - ${time}`;

        const classData = {
            branchs: branchsCode,
            branchsName: branchsName,
            type,
            level,
            startDate,
            time,
            fullName,
            shortName,
            schedule,
            // Legacy fields để tương thích
            name: shortName,
            updatedAt: new Date()
        };

        // Chỉ thêm uid nếu không phải admin chỉnh sửa lớp của người khác
        if (isEditing) {
            const id = document.getElementById('classId').value;
            const classDoc = await getDoc(doc(db, "classes", id));
            if (classDoc.exists()) {
                const existingData = classDoc.data();
                // Giữ lại uid cũ khi admin chỉnh sửa lớp của người khác
                if (currentUserRole === 'admin' && existingData.uid && existingData.uid !== auth.currentUser.uid) {
                    classData.uid = existingData.uid;
                } else {
                    classData.uid = auth.currentUser.uid;
                }
            }
            
            await updateDoc(doc(db, "classes", id), classData);
            alert("✅ Updated successfully!");
        } else {
            classData.uid = auth.currentUser.uid;
            classData.createdAt = new Date();
            await addDoc(collection(db, "classes"), classData);
            alert("✅ Added successfully!");
        }

        modal.classList.add('hidden');
        // Reload classes với quyền của người dùng hiện tại
        loadClasses(currentUserRole === 'admin' ? null : auth.currentUser.uid);

    } catch (error) {
        console.error("Error saving:", error);
        alert("❌ Error: " + error.message);
    } finally {
        btn.innerText = originalText;
        btn.disabled = false;
    }
});

// ===== XÓA CLASS =====
window.deleteClass = async (id) => {
    if (!confirm("Are you sure you want to delete this class?")) {
        return;
    }

    try {
        // Kiểm tra quyền trước khi xóa
        const classDoc = await getDoc(doc(db, "classes", id));
        if (classDoc.exists()) {
            const classData = classDoc.data();
            if (currentUserRole !== 'admin' && classData.uid !== auth.currentUser.uid) {
                alert("Bạn không có quyền xóa lớp học này!");
                return;
            }
        }

        await deleteDoc(doc(db, "classes", id));
        alert("✅ Deleted successfully!");
        // Reload classes với quyền của người dùng hiện tại
        loadClasses(currentUserRole === 'admin' ? null : auth.currentUser.uid);
    } catch (error) {
        console.error("Error deleting:", error);
        alert("❌ Error deleting: " + error.message);
    }
};