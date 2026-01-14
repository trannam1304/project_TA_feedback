import { getFirestore, doc, getDoc, collection, addDoc, onSnapshot, deleteDoc, query, orderBy } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { db } from "./common/firebase_config.js";

// 1. LẤY ID LỚP TỪ URL
const urlParams = new URLSearchParams(window.location.search);
const classId = urlParams.get('id');

if (!classId) {
    alert("Không tìm thấy lớp học!");
    window.location.href = "classes.html";
}

// 2. DOM ELEMENTS
const modal = document.getElementById('studentModal');
const btnAddStudent = document.getElementById('btnAddStudent');
const btnCloseModal = document.getElementById('closeModalBtn');
const studentForm = document.getElementById('studentForm');
const studentListEl = document.getElementById('studentList');

// 3. LOAD THÔNG TIN HEADER (Tên lớp, Level)
async function loadClassInfo() {
    try {
        const docRef = doc(db, "classes", classId);
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
            const data = docSnap.data();
            document.getElementById('classNameHeader').innerText = data.name;
            document.getElementById('classScheduleText').innerText = data.schedule;

            const badge = document.getElementById('classLevelBadge');
            badge.innerText = data.level;
            badge.className = `badge badge-${data.level.toLowerCase()}`;
        } else {
            document.getElementById('classNameHeader').innerText = "Class not found";
        }
    } catch (error) {
        console.error("Lỗi tải lớp:", error);
    }
}
loadClassInfo();

// 4. LOAD DANH SÁCH HỌC SINH (REALTIME)
const studentsRef = collection(db, "classes", classId, "students");
const q = query(studentsRef, orderBy("createdAt", "desc"));

onSnapshot(q, (snapshot) => {
    studentListEl.innerHTML = ""; // Xóa list cũ

    if (snapshot.empty) {
        studentListEl.innerHTML = '<p style="padding: 32px; text-align:center; color:#6B7280;">No students yet. Click "Add Student" to start.</p>';
        return;
    }

    snapshot.forEach((doc) => {
        renderStudentRow(doc.id, doc.data());
    });
});

function renderStudentRow(id, data) {
    const initial = data.name.charAt(0).toUpperCase();
    const bgClasses = ['bg-purple', 'bg-blue', 'bg-pink'];
    const randomBg = bgClasses[Math.floor(Math.random() * bgClasses.length)];

    const html = `
        <div class="student-row">
            <div class="student-info">
                <div class="avatar ${randomBg}">${initial}</div>
                <span class="student-name">${data.name}</span>
            </div>
            <div class="student-note">${data.note || '-'}</div>
            <div class="action-buttons">
                <button class="icon-btn delete" onclick="deleteStudent('${id}')">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                </button>
            </div>
        </div>
    `;
    studentListEl.insertAdjacentHTML('beforeend', html);
}

// 5. XỬ LÝ MODAL (MỞ/ĐÓNG)
if (btnAddStudent) {
    btnAddStudent.addEventListener('click', () => {
        studentForm.reset();
        modal.classList.remove('hidden');
    });
}

if (btnCloseModal) {
    btnCloseModal.addEventListener('click', () => {
        modal.classList.add('hidden');
    });
}

// Đóng khi click ra ngoài
window.addEventListener('click', (e) => {
    if (e.target === modal) {
        modal.classList.add('hidden');
    }
});

// 6. XỬ LÝ ADD STUDENT (LƯU FIREBASE)
studentForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btnSubmit = studentForm.querySelector('.btn-submit');
    const originalText = btnSubmit.innerText;

    const name = document.getElementById('studentName').value;
    const note = document.getElementById('studentNote').value;

    try {
        btnSubmit.innerText = "Adding...";
        btnSubmit.disabled = true;

        await addDoc(studentsRef, {
            name: name,
            note: note,
            createdAt: new Date()
        });

        modal.classList.add('hidden'); // Đóng modal ngay khi xong

    } catch (error) {
        alert("Lỗi: " + error.message);
    } finally {
        btnSubmit.innerText = originalText;
        btnSubmit.disabled = false;
    }
});

// 7. XÓA HỌC SINH (Global function)
window.deleteStudent = async (studentId) => {
    if (confirm("Bạn có chắc chắn muốn xóa học sinh này?")) {
        try {
            await deleteDoc(doc(db, "classes", classId, "students", studentId));
        } catch (error) {
            alert("Lỗi xóa: " + error.message);
        }
    }
};