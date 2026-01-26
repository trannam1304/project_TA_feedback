import { 
  doc, getDoc, collection, addDoc, updateDoc, arrayUnion, arrayRemove, 
  onSnapshot, deleteDoc, query, orderBy, getDocs, where, serverTimestamp 
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { db, auth } from "./common/firebase_config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

// 1. DOM ELEMENTS
const modal = document.getElementById('studentModal');
const mentorModal = document.getElementById('mentorModal');
const btnAddStudent = document.getElementById('btnAddStudent');
const btnCloseModal = document.getElementById('closeModalBtn');
const btnCloseMentorModal = document.getElementById('closeMentorModalBtn');
const studentForm = document.getElementById('studentForm');
const mentorForm = document.getElementById('mentorForm');
const studentListEl = document.getElementById('studentList');
const mentorListEl = document.getElementById('mentorList');
const classNameHeader = document.getElementById('classNameHeader');
const classLevelBadge = document.getElementById('classLevelBadge');
const classScheduleText = document.getElementById('classScheduleText');
const tabStudents = document.getElementById('tabStudents');
const tabMentors = document.getElementById('tabMentors');
const studentsTab = document.getElementById('studentsTab');
const mentorsTab = document.getElementById('mentorsTab');

// 2. STATE
let currentUserRole = 'mentor';
let isAdmin = false;
let classId = null;

// 3. GET CLASS ID FROM URL
const urlParams = new URLSearchParams(window.location.search);
classId = urlParams.get('id');

if (!classId) {
    showToast('error', 'Invalid class ID. Chuyển về trang lớp.');
    window.location.href = 'classes.html';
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

// 4. CHECK USER AUTH AND ROLE
onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = "login.html";
        return;
    }

    try {
        const userDoc = await getDoc(doc(db, "users", user.uid));
        if (userDoc.exists()) {
            currentUserRole = userDoc.data().role || 'mentor';
            isAdmin = currentUserRole === 'admin';
        }
        
        // Load class details và các tính năng
        loadClassDetails();
        loadStudents();
        loadMentors();
        
        // Thêm nút "Add Mentor" nếu là admin
        addMentorButton();
        
    } catch (error) {
        console.error("Error checking user role:", error);
    }
});

// 5. ADD MENTOR BUTTON DYNAMICALLY
function addMentorButton() {
    const headerActions = document.querySelector('.header-actions');
    if (!headerActions || !isAdmin) return;
    
    const btnAddMentor = document.createElement('button');
    btnAddMentor.id = 'btnAddMentor';
    btnAddMentor.className = 'btn-secondary';
    btnAddMentor.style.marginLeft = '10px';
    btnAddMentor.innerHTML = `
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M12 5v14M5 12h14"></path>
        </svg>
        Add Mentor
    `;
    
    btnAddMentor.addEventListener('click', () => {
        openMentorModal();
    });
    
    headerActions.appendChild(btnAddMentor);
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

// 8. LOAD MENTORS
function loadMentors() {
    try {
        // Load từ subcollection "mentors" (legacy)
        const mentorsRef = collection(db, "classes", classId, "mentors");
        const q = mentorsRef;
        
        // Real-time listener for mentors
        onSnapshot(q, (snapshot) => {
            mentorListEl.innerHTML = '';
            
            if (snapshot.empty) {
                mentorListEl.innerHTML = `
                    <div class="empty-mentors">
                        <p>No mentors assigned to this class yet.</p>
                        ${isAdmin ? '<p><button id="addFirstMentor" class="btn-text" style="color: #4f46e5; margin-top: 10px;">Add first mentor</button></p>' : ''}
                    </div>
                `;
                
                if (isAdmin) {
                    document.getElementById('addFirstMentor')?.addEventListener('click', openMentorModal);
                }
                return;
            }
            
            snapshot.forEach((doc) => {
                const mentor = doc.data();
                const mentorId = doc.id;
                
                // Tạo avatar từ tên hoặc email
                const displayName = mentor.displayName || mentor.name || mentor.email || 'Unknown';
                const initials = displayName.charAt(0).toUpperCase();
                
                const mentorItem = document.createElement('div');
                mentorItem.className = 'mentor-item';
                mentorItem.innerHTML = `
                    <div class="mentor-info">
                        <div class="mentor-avatar">${initials}</div>
                        <div>
                            <div class="mentor-name">${displayName}</div>
                            <div class="mentor-uid" style="font-size: 12px; color: #9ca3af;">ID: ${mentor.uid?.substring(0, 8)}...</div>
                        </div>
                    </div>
                    <div>${mentor.email || 'No email'}</div>
                    <div style="text-align: right">
                        ${isAdmin ? `<button class="remove-mentor-btn" data-id="${mentorId}" data-uid="${mentor.uid}" data-email="${mentor.email}">Remove</button>` : ''}
                    </div>
                `;
                
                mentorListEl.appendChild(mentorItem);
            });
            
            // Add event listeners to remove buttons
            document.querySelectorAll('.remove-mentor-btn').forEach(btn => {
                btn.addEventListener('click', async (e) => {
                    const mentorId = e.currentTarget.getAttribute('data-id');
                    const mentorUid = e.currentTarget.getAttribute('data-uid');
                    const mentorEmail = e.currentTarget.getAttribute('data-email');
                    
                    if (await showConfirm('Are you sure you want to remove this mentor from the class?')) {
                        try {
                            // Xóa từ subcollection
                            await deleteDoc(doc(db, "classes", classId, "mentors", mentorId));
                            
                            // Cập nhật class document: xóa uid và email từ arrays
                            const classRef = doc(db, "classes", classId);
                            await updateDoc(classRef, {
                                mentors: arrayRemove(mentorUid),
                                mentorEmails: arrayRemove(mentorEmail)
                            });
                            
                            showToast('success', '✅ Đã xóa mentor khỏi lớp.');
                        } catch (error) {
                            console.error("Error removing mentor:", error);
                            showToast('error', 'Lỗi khi xóa mentor: ' + (error.message || String(error)));
                        }
                    }
                });
            });
        });
    } catch (error) {
        console.error("Error loading mentors:", error);
        mentorListEl.innerHTML = '<div class="empty-mentors"><p>Error loading mentors</p></div>';
    }
}

// 9. MODAL FUNCTIONS
function openModal() {
    modal.classList.remove('hidden');
    document.getElementById('studentName').focus();
}

function closeModal() {
    modal.classList.add('hidden');
    studentForm.reset();
}

function openMentorModal() {
    if (!isAdmin) {
        showToast('error', 'Chỉ admin mới có quyền thêm mentor vào lớp này.');
        return;
    }
    
    mentorModal.classList.remove('hidden');
    document.getElementById('mentorEmail').focus();
}

function closeMentorModal() {
    mentorModal.classList.add('hidden');
    mentorForm.reset();
}

// 10. TAB SWITCHING
tabStudents.addEventListener('click', () => {
    tabStudents.classList.add('active');
    tabMentors.classList.remove('active');
    studentsTab.classList.add('active');
    mentorsTab.classList.remove('active');
});

tabMentors.addEventListener('click', () => {
    tabMentors.classList.add('active');
    tabStudents.classList.remove('active');
    mentorsTab.classList.add('active');
    studentsTab.classList.remove('active');
});

// 11. EVENT LISTENERS
btnAddStudent.addEventListener('click', openModal);
btnCloseModal.addEventListener('click', closeModal);

if (btnCloseMentorModal) {
    btnCloseMentorModal.addEventListener('click', closeMentorModal);
}

modal.addEventListener('click', (e) => {
    if (e.target === modal) {
        closeModal();
    }
});

mentorModal.addEventListener('click', (e) => {
    if (e.target === mentorModal) {
        closeMentorModal();
    }
});

// 12. FORM SUBMISSION - STUDENT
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

// 13. FORM SUBMISSION - MENTOR
mentorForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const email = document.getElementById('mentorEmail').value.trim().toLowerCase();
    
    if (!email) {
        showToast('error', 'Vui lòng nhập email mentor');
        return;
    }
    
    const submitBtn = mentorForm.querySelector('.btn-submit');
    const originalText = submitBtn.textContent;
    submitBtn.textContent = "Đang thêm...";
    submitBtn.disabled = true;
    
    try {
        // Tìm user bằng email
        const usersQ = query(collection(db, "users"), where("email", "==", email));
        const usersSnap = await getDocs(usersQ);
        
        if (usersSnap.empty) {
            showToast('warn', 'Không tìm thấy người dùng với email này.');
            submitBtn.textContent = originalText;
            submitBtn.disabled = false;
            return;
        }
        
        const userDoc = usersSnap.docs[0];
        const userData = userDoc.data();
        const userId = userDoc.id;
        
        // Kiểm tra xem mentor đã có trong lớp chưa
        const mentorsQ = query(collection(db, "classes", classId, "mentors"), where("uid", "==", userId));
        const existingMentorSnap = await getDocs(mentorsQ);
        
        if (!existingMentorSnap.empty) {
            showToast('warn', 'Mentor đã có trong lớp này.');
            submitBtn.textContent = originalText;
            submitBtn.disabled = false;
            return;
        }
        
        // Thêm vào subcollection mentors
        await addDoc(collection(db, "classes", classId, "mentors"), {
            uid: userId,
            email: userData.email || email,
            displayName: userData.displayName || userData.name || "",
            name: userData.name || "",
            addedAt: new Date()
        });
        
        // Cập nhật class document với uid và email trong arrays
        const classRef = doc(db, "classes", classId);
        await updateDoc(classRef, {
            mentors: arrayUnion(userId),
            mentorEmails: arrayUnion(userData.email || email),
            updatedAt: new Date()
        });
        
        closeMentorModal();
        showToast('success', '✅ Đã thêm mentor vào lớp.');
        
        // Chuyển sang tab mentors
        tabMentors.click();
        
    } catch (error) {
        console.error("Error adding mentor:", error);
        showToast('error', 'Lỗi khi thêm mentor: ' + error.message);
    } finally {
        submitBtn.textContent = originalText;
        submitBtn.disabled = false;
    }
});

// 14. KEYBOARD SHORTCUTS
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        if (!modal.classList.contains('hidden')) {
            closeModal();
        }
        if (!mentorModal.classList.contains('hidden')) {
            closeMentorModal();
        }
    }
});

// 15. INITIALIZE PAGE
window.addEventListener('DOMContentLoaded', () => {
    // Tabs functionality sẽ được kích hoạt sau khi auth check
});