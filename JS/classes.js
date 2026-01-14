import {
    getFirestore, collection, addDoc, getDocs, doc, deleteDoc, updateDoc, query, where
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { auth, db } from "./common/firebase_config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

// DOM Elements
const classList = document.getElementById('classList');
const modal = document.getElementById('classModal');
const classForm = document.getElementById('classForm');
const openAddModalBtn = document.getElementById('openAddModalBtn');
const closeModalBtn = document.getElementById('closeModalBtn');

// Kiểm tra đăng nhập
onAuthStateChanged(auth, (user) => {
    if (user) {
        loadClasses(user.uid); // Chỉ tải lớp học của user này
    } else {
        window.location.href = "login.html";
    }
});

// --- 1. CHỨC NĂNG LOAD DỮ LIỆU ---
async function loadClasses(userId) {
    classList.innerHTML = '<p>Loading...</p>';
    try {
        // Query: Chỉ lấy classes có uid trùng với user đang đăng nhập
        const q = query(collection(db, "classes"), where("uid", "==", userId));
        const querySnapshot = await getDocs(q);

        classList.innerHTML = ''; // Xóa chữ loading

        if (querySnapshot.empty) {
            classList.innerHTML = '<p>No classes found. Add one!</p>';
            return;
        }

        querySnapshot.forEach((doc) => {
            const data = doc.data();
            renderClassCard(doc.id, data);
        });

    } catch (error) {
        console.error("Error loading classes:", error);
        classList.innerHTML = '<p style="color:red">Failed to load data.</p>';
    }
}

// Hàm vẽ HTML cho từng thẻ Class
function renderClassCard(id, data) {
    // Xác định màu badge
    let badgeColor = 'level-beginner';
    if (data.level === 'Intermediate') badgeColor = 'level-intermediate';
    if (data.level === 'Advanced') badgeColor = 'level-advanced';

    // 1. Thêm onclick vào thẻ div bao ngoài (class-card)
    // 2. Thêm event.stopPropagation() vào các nút Edit/Delete để tránh bị click nhầm
    const html = `
        <div class="class-card" onclick="window.location.href='class-details.html?id=${id}'" style="cursor: pointer;">
            <div class="card-actions">
                <button class="action-btn" onclick="event.stopPropagation(); openEditModal('${id}', '${data.name}', '${data.level}', '${data.schedule}')">
                    ✏️
                </button>
                <button class="action-btn delete" onclick="event.stopPropagation(); deleteClass('${id}')">
                    🗑️
                </button>
            </div>
            
            <div class="card-icon">👥</div>
            <h3 class="card-title">${data.name}</h3>
            <span class="level-badge ${badgeColor}">${data.level}</span>
            <div class="card-schedule">
                📅 ${data.schedule}
            </div>
        </div>
    `;

    // Chèn vào HTML
    document.getElementById('classList').insertAdjacentHTML('beforeend', html);
}

// --- 2. XỬ LÝ MODAL (MỞ/ĐÓNG) ---
// Biến toàn cục để biết đang Add hay Edit
let isEditing = false;

// Mở Modal để THÊM mới
openAddModalBtn.addEventListener('click', () => {
    isEditing = false;
    document.getElementById('modalTitle').innerText = "Add New Class";
    document.getElementById('saveClassBtn').innerText = "Add";
    classForm.reset(); // Xóa trắng form
    modal.classList.remove('hidden');
});

// Đóng Modal
closeModalBtn.addEventListener('click', () => {
    modal.classList.add('hidden');
});

// Mở Modal để SỬA (Hàm này được gọi từ onclick trong HTML)
window.openEditModal = (id, name, level, schedule) => {
    isEditing = true;
    document.getElementById('modalTitle').innerText = "Edit Class";
    document.getElementById('saveClassBtn').innerText = "Update";

    // Điền dữ liệu cũ vào form
    document.getElementById('classId').value = id;
    document.getElementById('className').value = name;
    document.getElementById('classLevel').value = level;
    document.getElementById('classSchedule').value = schedule;

    modal.classList.remove('hidden');
};

// --- 3. XỬ LÝ SAVE (ADD HOẶC UPDATE) ---
classForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('saveClassBtn');
    const originalText = btn.innerText;
    btn.innerText = "Saving...";
    btn.disabled = true;

    const name = document.getElementById('className').value;
    const level = document.getElementById('classLevel').value;
    const schedule = document.getElementById('classSchedule').value;
    const id = document.getElementById('classId').value;
    const user = auth.currentUser;

    try {
        if (isEditing) {
            // Logic UPDATE
            const docRef = doc(db, "classes", id);
            await updateDoc(docRef, {
                name: name,
                level: level,
                schedule: schedule
            });
            alert("Updated successfully!");
        } else {
            // Logic ADD NEW
            await addDoc(collection(db, "classes"), {
                uid: user.uid, // Gắn class này với user đang login
                name: name,
                level: level,
                schedule: schedule,
                createdAt: new Date()
            });
            alert("Added successfully!");
        }

        modal.classList.add('hidden');
        loadClasses(user.uid); // Load lại danh sách

    } catch (error) {
        console.error("Error saving:", error);
        alert("Error: " + error.message);
    } finally {
        btn.innerText = originalText;
        btn.disabled = false;
    }
});

// --- 4. XỬ LÝ DELETE ---
window.deleteClass = async (id) => {
    if (confirm("Are you sure you want to delete this class?")) {
        try {
            await deleteDoc(doc(db, "classes", id));
            // Xóa thẻ khỏi giao diện ngay lập tức mà không cần load lại trang
            document.getElementById(`card-${id}`).remove();
        } catch (error) {
            alert("Error deleting: " + error.message);
        }
    }
};