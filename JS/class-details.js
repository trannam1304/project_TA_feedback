import { doc, getDoc, collection, addDoc, updateDoc, arrayUnion, onSnapshot, deleteDoc, query, orderBy, getDocs, where, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { db } from "./common/firebase_config.js";

// 1. DOM ELEMENTS
const modal = document.getElementById('studentModal');
const btnAddStudent = document.getElementById('btnAddStudent');
const btnCloseModal = document.getElementById('closeModalBtn');
const studentForm = document.getElementById('studentForm');
const studentListEl = document.getElementById('studentList');
const classNameHeader = document.getElementById('classNameHeader');
const classLevelBadge = document.getElementById('classLevelBadge');
const classScheduleText = document.getElementById('classScheduleText');

// 2. CHECK USER ROLE
const mxUser = JSON.parse(localStorage.getItem('mx_user') || '{}');
const isAdmin = mxUser.role === 'admin';

// 3. GET CLASS ID FROM URL
const urlParams = new URLSearchParams(window.location.search);
const classId = urlParams.get('id');

if (!classId) {
    showToast('error', 'Invalid class ID. Chuyển về trang lớp.');
    window.location.href = 'classes.html';
}

// 4. INITIALIZE FIRESTORE
// Use shared `db` from common/firebase_config.js so the SDK is initialized once (same as other pages).

// ---- Notification helpers ----

/* Simple toast */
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

/* Promise-based confirm modal */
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

// 5. DYNAMICALLY ADD "ADD MENTOR" BUTTON FOR ADMIN
let btnAddMentor = null;
if (isAdmin && btnAddStudent && btnAddStudent.parentNode) {
    btnAddMentor = document.createElement('button');
    btnAddMentor.id = 'btnAddMentor';
    btnAddMentor.className = 'btn-secondary';
    btnAddMentor.style.marginLeft = '12px';
    btnAddMentor.innerHTML = `
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M12 5v14M5 12h14"></path>
        </svg>
        Add Mentor
    `;
    btnAddStudent.parentNode.insertBefore(btnAddMentor, btnAddStudent.nextSibling);

    // Click handler to add mentor by email
    btnAddMentor.addEventListener('click', async () => {
        if (!isAdmin) {
            showToast('error', 'Chỉ admin mới có quyền thêm mentor vào lớp này.');
            return;
        }

        const email = prompt("Nhập email mentor cần thêm vào lớp:");
        if (!email) return;

        try {
            // Find user by email in "users" collection
            const usersQ = query(collection(db, "users"), where("email", "==", email));
            const usersSnap = await getDocs(usersQ);
            if (usersSnap.empty) {
                showToast('warn', 'Không tìm thấy mentor với email này.');
                return;
            }

            const userDoc = usersSnap.docs[0];
            const userData = userDoc.data();

            // Validate role (optional safety)
            if (userData.role && userData.role !== 'mentor' && userData.role !== 'admin') {
                const ok = await showConfirm(`Tài khoản này có role="${userData.role}". Bạn vẫn muốn thêm làm mentor?`);
                if (!ok) return;
            }

            // Keep the legacy subcollection (optional) + update the class doc mentors array
            await addDoc(collection(db, "classes", classId, "mentors"), {
                uid: userDoc.id,
                email: userData.email || email,
                displayName: userData.displayName || userData.name || "",
                addedAt: new Date()
            });

            // --- NEW: add mentor uid + email into class doc for compatibility ---
            await updateDoc(doc(db, "classes", classId), {
                mentors: arrayUnion(userDoc.id),
                mentorEmails: arrayUnion(userData.email || email)
            });

            showToast('success', '✅ Đã thêm mentor vào lớp.');
        } catch (err) {
            console.error("Lỗi khi thêm mentor:", err);
            showToast('error', 'Lỗi khi thêm mentor: ' + (err.message || String(err)));
        }
    });
}

// 6. LOAD CLASS DETAILS
async function loadClassDetails() {
    try {
        const classRef = doc(db, "classes", classId);
        const classSnap = await getDoc(classRef);
        
        if (classSnap.exists()) {
            const classData = classSnap.data();
            
            // Update header with class info
            classNameHeader.textContent = classData.name || "Unnamed Class";
            
            // Update level badge
            classLevelBadge.textContent = classData.level || "Unknown Level";
            classLevelBadge.className = 'badge ' + (classData.level?.toLowerCase() || 'default');
            
            // Update schedule
            if (classData.schedule) {
                classScheduleText.textContent = `Schedule: ${classData.schedule}`;
            } else {
                classScheduleText.textContent = "No schedule set";
            }
        } else {
            classNameHeader.textContent = "Class Not Found";
            classLevelBadge.textContent = "Error";
            classScheduleText.textContent = "Class does not exist";
        }
    } catch (error) {
        console.error("Error loading class details:", error);
        classNameHeader.textContent = "Error Loading Class";
    }
}

// 7. LOAD STUDENTS
function loadStudents() {
    try {
        const studentsRef = collection(db, "classes", classId, "students");
        // NOTE: remove orderBy here — currently orderBy is not imported / some documents lack createdAt,
        // which causes the query to throw and onSnapshot to never run.
        const q = studentsRef;
        
        // Real-time listener for students
        onSnapshot(q, (snapshot) => {
            studentListEl.innerHTML = '';
            
            if (snapshot.empty) {
                studentListEl.innerHTML = '<p style="padding: 20px; color: #6b7280">No students in this class yet.</p>';
                return;
            }
            
            snapshot.forEach((doc) => {
                const student = doc.data();
                const studentId = doc.id;
                
                const studentItem = document.createElement('div');
                studentItem.className = 'list-item';
                studentItem.innerHTML = `
                    <span>${student.name || 'Unnamed Student'}</span>
                    <span>${student.note || '-'}</span>
                    <span style="text-align: right">
                        <button class="btn-icon delete-student" data-id="${studentId}">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                            </svg>
                        </button>
                    </span>
                `;
                
                studentListEl.appendChild(studentItem);
            });
            
            // Add event listeners to delete buttons
            document.querySelectorAll('.delete-student').forEach(btn => {
                btn.addEventListener('click', async (e) => {
                    const studentId = e.currentTarget.getAttribute('data-id');
                    if (await showConfirm('Are you sure you want to delete this student?')) {
                        try {
                            await deleteDoc(doc(db, "classes", classId, "students", studentId));
                            showToast('success', 'Đã xóa học sinh.');
                        } catch (error) {
                            console.error("Error deleting student:", error);
                            showToast('error', 'Lỗi khi xóa học sinh: ' + (error.message || String(error)));
                        }
                    }
                });
            });
        });
    } catch (error) {
        console.error("Error loading students:", error);
        studentListEl.innerHTML = '<p style="padding: 20px; color: #ef4444">Error loading students</p>';
    }
}

// 8. MODAL FUNCTIONS
function openModal() {
    modal.classList.remove('hidden');
    document.getElementById('studentName').focus();
}

function closeModal() {
    modal.classList.add('hidden');
    studentForm.reset();
}

// 9. EVENT LISTENERS
btnAddStudent.addEventListener('click', openModal);
btnCloseModal.addEventListener('click', closeModal);

modal.addEventListener('click', (e) => {
    if (e.target === modal) {
        closeModal();
    }
});

// 10. FORM SUBMISSION
studentForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const name = document.getElementById('studentName').value.trim();
    const note = document.getElementById('studentNote').value.trim();
    
    if (!name) {
        showToast('error', 'Please enter student name');
        return;
    }
    
    try {
        await addDoc(collection(db, "classes", classId, "students"), {
            name: name,
            note: note,
            createdAt: new Date()
        });
        
        closeModal();
        showToast('success', '✅ Đã thêm học sinh vào lớp.');
    } catch (error) {
        console.error("Error adding student:", error);
        showToast('error', 'Lỗi khi thêm học sinh: ' + error.message);
    }
});

// 11. KEYBOARD SHORTCUTS
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
        closeModal();
    }
});

// 12. INITIALIZE PAGE
window.addEventListener('DOMContentLoaded', () => {
    loadClassDetails();
    loadStudents();
});