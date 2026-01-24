// FILE: JS/branchs.js
// Quản lý các cơ sở MindX

import {
    collection, addDoc, getDocs, doc, deleteDoc, updateDoc, query, where
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { auth, db } from "./common/firebase_config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

// ===== DOM ELEMENTS =====
const branchsList = document.getElementById('branchsList');
const modal = document.getElementById('branchsModal');
const branchsForm = document.getElementById('branchsForm');
const openAddModalBtn = document.getElementById('openAddModalBtn');
const closeModalBtn = document.getElementById('closeModalBtn');

let isEditing = false;

// ===== AUTH CHECK =====
onAuthStateChanged(auth, (user) => {
    if (user) {
        loadbranchses(user.uid);
    } else {
        window.location.href = "login.html";
    }
});

// ===== LOAD branchsES FROM FIREBASE =====
async function loadbranchses(userId) {
    branchsList.innerHTML = '<p>Loading...</p>';
    try {
        const q = query(collection(db, "branchses"), where("uid", "==", userId));
        const querySnapshot = await getDocs(q);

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
            alert("❌ Vui lòng nhập mã cơ sở!");
            btn.innerText = originalText;
            btn.disabled = false;
            return;
        }

        // Kiểm tra trùng mã cơ sở (chỉ khi thêm mới hoặc thay đổi mã)
        if (!isEditing || document.getElementById('branchsId').value === '') {
            const q = query(
                collection(db, "branchses"), 
                where("uid", "==", auth.currentUser.uid),
                where("code", "==", code)
            );
            const existingDocs = await getDocs(q);
            
            if (!existingDocs.empty) {
                // Nếu đang edit, kiểm tra xem có phải cùng document không
                const currentId = document.getElementById('branchsId').value;
                const isDuplicate = existingDocs.docs.some(doc => doc.id !== currentId);
                
                if (isDuplicate || !isEditing) {
                    alert(`❌ Mã cơ sở "${code}" đã tồn tại! Vui lòng chọn mã khác.`);
                    btn.innerText = originalText;
                    btn.disabled = false;
                    return;
                }
            }
        }

        const branchsData = {
            uid: auth.currentUser.uid,
            code,
            name,
            address: address || "",
            phone: phone || "",
            updatedAt: new Date()
        };

        if (isEditing) {
            const id = document.getElementById('branchsId').value;
            await updateDoc(doc(db, "branchses", id), branchsData);
            alert("✅ Updated successfully!");
        } else {
            branchsData.createdAt = new Date();
            await addDoc(collection(db, "branchses"), branchsData);
            alert("✅ Added successfully!");
        }

        modal.classList.add('hidden');
        loadbranchses(auth.currentUser.uid);

    } catch (error) {
        console.error("Error saving:", error);
        alert("❌ Error: " + error.message);
    } finally {
        btn.innerText = originalText;
        btn.disabled = false;
    }
});

// ===== XÓA branchs =====
async function deletebranchs(id) {
    if (!confirm("⚠️ Bạn có chắc chắn muốn xóa cơ sở này?\n\nLưu ý: Các lớp học đã tạo với cơ sở này sẽ không bị ảnh hưởng.")) {
        return;
    }

    try {
        await deleteDoc(doc(db, "branchses", id));
        alert("✅ Deleted successfully!");
        loadbranchses(auth.currentUser.uid);
    } catch (error) {
        console.error("Error deleting:", error);
        alert("❌ Error deleting: " + error.message);
    }
}

// Auto uppercase mã cơ sở khi gõ
document.getElementById('branchsCode').addEventListener('input', (e) => {
    e.target.value = e.target.value.toUpperCase();
});