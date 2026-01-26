
import { collection, getDocs, doc, setDoc, addDoc, deleteDoc, query, where, getDoc, updateDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { db, auth } from "./common/firebase_config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

console.log("class-details.js loaded");

// Global variables
let classId = null;
let currentClassData = null;
let isEditingStudent = false;
let currentEditStudentId = null;

// DOM Elements
const $ = id => document.getElementById(id);
const studentListEl = $('studentList');
const mentorListEl = $('mentorList');
const classNameHeader = $('classNameHeader');
const classLevelBadge = $('classLevelBadge');
const classScheduleText = $('classScheduleText');
const btnAddStudent = $('btnAddStudent');
const studentModal = $('studentModal');
const mentorModal = $('mentorModal');
const tabStudents = $('tabStudents');
const tabMentors = $('tabMentors');
const studentsTab = $('studentsTab');
const mentorsTab = $('mentorsTab');

// Toast helper functions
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

// Helper function để lấy attendance từ student data
function getAttendanceFor(studentData, sessionIndex) {
  // 1) studentData.attendance -> map session_{i}: 'present'|'late'|'absent'
  if (studentData && studentData.attendance) {
    // support keys like "1", "session_1", "session1"
    const keys = [`session_${sessionIndex}`, `session${sessionIndex}`, `${sessionIndex}`];
    for (const k of keys) {
      if (studentData.attendance[k] !== undefined) return String(studentData.attendance[k]);
    }
    // or map by numeric index inside attendance as array
    if (Array.isArray(studentData.attendance) && studentData.attendance[sessionIndex - 1] !== undefined) {
      return String(studentData.attendance[sessionIndex - 1]);
    }
  }

  // 2) studentData.sessions -> array where index (sessionIndex-1) is status
  if (Array.isArray(studentData.sessions) && studentData.sessions[sessionIndex - 1] !== undefined) {
    return String(studentData.sessions[sessionIndex - 1]);
  }

  // 3) studentData.attendanceRecords -> [{session:1, status:'late'}, ...]
  if (Array.isArray(studentData.attendanceRecords)) {
    const rec = studentData.attendanceRecords.find(r => Number(r.session) === Number(sessionIndex));
    if (rec && rec.status !== undefined) return String(rec.status);
  }

  // 4) fallback: check directly 'session_{i}' fields on studentDoc root
  const altKeys = [`session_${sessionIndex}`, `session${sessionIndex}`, `s${sessionIndex}`];
  for (const k of altKeys) {
    if (studentData && studentData[k] !== undefined) return String(studentData[k]);
  }

  return null; // unknown
}

// Save attendance status to Firebase
async function saveAttendanceStatus(studentId, sessionIndex, status) {
  try {
    const studentRef = doc(db, "classes", classId, "students", studentId);
    const studentDoc = await getDoc(studentRef);
    
    if (!studentDoc.exists()) {
      showToast('error', 'Không tìm thấy học sinh');
      return false;
    }
    
    const studentData = studentDoc.data();
    const attendance = studentData.attendance || {};
    
    // Update attendance for this session
    attendance[`session_${sessionIndex}`] = status;
    
    await updateDoc(studentRef, {
      attendance: attendance,
      updatedAt: new Date()
    });
    
    return true;
  } catch (error) {
    console.error('Error saving attendance:', error);
    showToast('error', 'Lỗi khi lưu điểm danh');
    return false;
  }
}

// Render bảng điểm danh với dropdown
function renderAttendanceTable(students) {
  const table = document.getElementById('attendanceTable');
  if (!table) return;

  table.innerHTML = '';

  // Tạo header
  const thead = document.createElement('thead');
  const headerRow = document.createElement('tr');

  const thStudent = document.createElement('th');
  thStudent.textContent = 'Học sinh';
  thStudent.style.cssText = 'padding: 12px 16px; background: #f8fafc; border-bottom: 2px solid #e5e7eb; font-weight: 600; text-align: left; position: sticky; left: 0; z-index: 20;';
  headerRow.appendChild(thStudent);

  for (let i = 1; i <= 14; i++) {
    const th = document.createElement('th');
    th.textContent = `Buổi ${i}`;
    th.style.cssText = 'padding: 12px 8px; background: #f8fafc; border-bottom: 2px solid #e5e7eb; font-weight: 600; text-align: center; white-space: nowrap; min-width: 140px;';
    headerRow.appendChild(th);
  }
  thead.appendChild(headerRow);
  table.appendChild(thead);

  // Tạo body
  const tbody = document.createElement('tbody');

  if (students.length === 0) {
    const emptyRow = document.createElement('tr');
    const emptyCell = document.createElement('td');
    emptyCell.colSpan = 15;
    emptyCell.className = 'no-attendance';
    emptyCell.textContent = 'Chưa có học sinh trong lớp này.';
    emptyRow.appendChild(emptyCell);
    tbody.appendChild(emptyRow);
  } else {
    students.forEach(student => {
      const tr = document.createElement('tr');
      tr.dataset.studentId = student._id; // Add student ID as data attribute

      // Cell tên học sinh
      const tdName = document.createElement('td');
      tdName.className = 'student-name-cell';
      tdName.innerHTML = `
        <div class="student-avatar">${student.name ? student.name.charAt(0).toUpperCase() : 'S'}</div>
        <div>
          <div style="font-weight: 600; margin-bottom: 2px;">${student.name || 'Unnamed Student'}</div>
          <div style="font-size: 12px; color: #6b7280;">${student.note || 'No note'}</div>
        </div>
      `;
      tdName.style.cssText = 'padding: 8px 16px; background: white; border-bottom: 1px solid #f3f4f6; position: sticky; left: 0; z-index: 5;';
      tr.appendChild(tdName);

      // Tạo cell cho từng buổi (1-14)
      for (let i = 1; i <= 14; i++) {
        const td = document.createElement('td');
        td.style.cssText = 'padding: 8px; border-bottom: 1px solid #f3f4f6; text-align: center;';

        const container = document.createElement('div');
        container.className = 'attendance-cell-container';

        // Check if student is active
        const isActive = student.status !== false;

        if (!isActive) {
          // Show X for inactive students
          container.classList.add('attendance-cell-disabled');
          const disabledMarker = document.createElement('div');
          disabledMarker.className = 'disabled-marker';
          disabledMarker.textContent = '✕';
          disabledMarker.title = 'Học sinh không hoạt động';
          container.appendChild(disabledMarker);
        } else {
          // Show normal dropdown for active students
          const select = document.createElement('select');
          select.className = 'attendance-select';
          
          // Get current status
          const raw = getAttendanceFor(student, i);
          const status = raw ? String(raw).toLowerCase() : '';
          
          // Determine current value
          let currentValue = '';
          if (status === 'present' || status === 'có mặt') {
            currentValue = 'present';
          } else if (status === 'late' || status === 'đi trễ' || status === 'ditre') {
            currentValue = 'late';
          } else if (status === 'absent' || status === 'vắng' || status === 'vang') {
            currentValue = 'absent';
          }

          // Add options
          const options = [
            { value: '', label: '-- Chọn --', className: '' },
            { value: 'present', label: 'Đúng giờ', className: 'status-present' },
            { value: 'late', label: 'Đi trễ', className: 'status-late' },
            { value: 'absent', label: 'Vắng', className: 'status-absent' }
          ];

          options.forEach(opt => {
            const option = document.createElement('option');
            option.value = opt.value;
            option.textContent = opt.label;
            if (opt.value === currentValue) {
              option.selected = true;
            }
            select.appendChild(option);
          });

          // Apply color class based on current value
          if (currentValue) {
            select.classList.add(`status-${currentValue}`);
          }

          // Handle dropdown change
          select.addEventListener('change', async (e) => {
            const newStatus = e.target.value;
            
            // Update visual style
            select.classList.remove('status-present', 'status-late', 'status-absent');
            if (newStatus) {
              select.classList.add(`status-${newStatus}`);
            }
            
            // Save to Firebase
            const saved = await saveAttendanceStatus(student._id, i, newStatus);
            if (saved) {
              showToast('success', `Đã cập nhật điểm danh buổi ${i} cho ${student.name}`, 2000);
              
              // Update feedback icon visibility
              updateFeedbackIconVisibility(container, newStatus);
            }
          });

          container.appendChild(select);

          // Add feedback icon button (only show if present or late)
          if (currentValue === 'present' || currentValue === 'late') {
            const feedbackBtn = createFeedbackButton(student, i);
            container.appendChild(feedbackBtn);
          }
        }

        td.appendChild(container);
        tr.appendChild(td);
      }

      tbody.appendChild(tr);
    });
  }

  table.appendChild(tbody);
}

// Create feedback icon button
function createFeedbackButton(student, sessionNum) {
  const btn = document.createElement('button');
  btn.className = 'feedback-icon-btn';
  btn.title = 'Tạo feedback cho buổi này';
  btn.innerHTML = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <path d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
    </svg>
  `;
  
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    // Navigate to create-feedback with pre-filled data
    const url = `create-feedback.html?classId=${encodeURIComponent(classId)}&studentId=${encodeURIComponent(student._id)}&session=${sessionNum}`;
    window.location.href = url;
  });
  
  return btn;
}

// Update feedback icon visibility based on status
function updateFeedbackIconVisibility(container, status) {
  // Remove existing feedback button if any
  const existingBtn = container.querySelector('.feedback-icon-btn');
  if (existingBtn) {
    existingBtn.remove();
  }
  
  // Add feedback button if status is present or late
  if (status === 'present' || status === 'late') {
    // Get student data from the row
    const row = container.closest('tr');
    const nameCell = row.querySelector('.student-name-cell');
    const studentName = nameCell.querySelector('div > div:first-child').textContent;
    
    // Find session number
    const cell = container.closest('td');
    const cellIndex = Array.from(row.children).indexOf(cell);
    const sessionNum = cellIndex; // since first column is name
    
    // Get student ID from students array (need to pass this differently)
    // For now, we'll add it as data attribute during rendering
    const studentId = row.dataset.studentId;
    
    if (studentId) {
      const feedbackBtn = createFeedbackButton({ _id: studentId, name: studentName }, sessionNum);
      container.appendChild(feedbackBtn);
    }
  }
}

// Load danh sách học sinh
async function loadStudents() {
  try {
    const studentsRef = collection(db, "classes", classId, "students");
    const q = studentsRef;
    const querySnapshot = await getDocs(q);

    const studentArr = [];
    querySnapshot.forEach((docSnap) => {
      studentArr.push({ ...docSnap.data(), _id: docSnap.id });
    });

    // Render student list
    if (studentListEl) {
      if (studentArr.length === 0) {
        studentListEl.innerHTML = '<p style="padding: 20px; color: #9ca3af">No students yet.</p>';
      } else {
        studentListEl.innerHTML = studentArr
          .map((s) => {
            const learningMethod = s.learningMethod || 'OFFLINE';
            const isActive = s.status !== false; // Default true if not set
            
            // Learning method badge styling
            let methodClass = 'method-offline';
            if (learningMethod === 'RECORD') methodClass = 'method-record';
            else if (learningMethod === 'HYBRID') methodClass = 'method-hybrid';
            else if (learningMethod === 'ONLINE') methodClass = 'method-online';
            
            return `
              <div class="list-item">
                <div class="item-info">
                  <div class="item-avatar">${s.name ? s.name.charAt(0).toUpperCase() : 'S'}</div>
                  <div>
                    <div class="item-name">${s.name || 'Unnamed Student'}</div>
                    <div class="item-meta">${s.note || 'No note'}</div>
                  </div>
                </div>
                <div>
                  <select class="learning-method-select" data-student-id="${s._id}" onchange="updateLearningMethod('${s._id}', this.value)">
                    <option value="OFFLINE" ${learningMethod === 'OFFLINE' ? 'selected' : ''}>OFFLINE</option>
                    <option value="ONLINE" ${learningMethod === 'ONLINE' ? 'selected' : ''}>ONLINE</option>
                    <option value="HYBRID" ${learningMethod === 'HYBRID' ? 'selected' : ''}>HYBRID</option>
                    <option value="RECORD" ${learningMethod === 'RECORD' ? 'selected' : ''}>RECORD</option>
                  </select>

                </div>
                <div class="status-toggle-container">
                  <label class="toggle-switch">
                    <input type="checkbox" ${isActive ? 'checked' : ''} onchange="updateStudentStatus('${s._id}', this.checked)">
                    <span class="toggle-slider"></span>
                  </label>
                  <span class="status-label">${isActive ? 'Active' : 'Inactive'}</span>
                </div>
                <div class="item-actions">
                  <button class="btn-icon" onclick="editStudent('${s._id}')" title="Edit">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
                    </svg>
                  </button>
                  <button class="btn-icon btn-danger" onclick="deleteStudent('${s._id}')" title="Delete">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 011.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                    </svg>
                  </button>
                </div>
              </div>
            `;
          })
          .join('');
      }
    }

    // Render attendance table
    renderAttendanceTable(studentArr);

  } catch (error) {
    console.error('Error loading students:', error);
    if (studentListEl) {
      studentListEl.innerHTML = '<p style="padding: 20px; color: #ef4444">Error loading students.</p>';
    }
    showToast('error', 'Failed to load students');
  }
}

// Update learning method
window.updateLearningMethod = async function(studentId, method) {
  try {
    await updateDoc(doc(db, "classes", classId, "students", studentId), {
      learningMethod: method,
      updatedAt: new Date()
    });
    
    showToast('success', `Đã cập nhật Learning Method thành ${method}`, 2000);
    await loadStudents();
  } catch (error) {
    console.error('Error updating learning method:', error);
    showToast('error', 'Lỗi khi cập nhật Learning Method');
  }
};

// Update student status
window.updateStudentStatus = async function(studentId, isActive) {
  try {
    await updateDoc(doc(db, "classes", classId, "students", studentId), {
      status: isActive,
      updatedAt: new Date()
    });
    
    showToast('success', `Đã ${isActive ? 'bật' : 'tắt'} trạng thái học sinh`, 2000);
    await loadStudents();
  } catch (error) {
    console.error('Error updating student status:', error);
    showToast('error', 'Lỗi khi cập nhật trạng thái');
  }
};

// Load mentors
async function loadMentors() {
  try {
    if (!currentClassData) return;
    
    const mentors = currentClassData.mentors || [];
    
    if (mentorListEl) {
      if (mentors.length === 0) {
        mentorListEl.innerHTML = '<div class="empty-mentors"><p>No mentors assigned yet.</p></div>';
      } else {
        // Fetch mentor details
        const mentorPromises = mentors.map(async (mentorId) => {
          try {
            const userDoc = await getDoc(doc(db, "users", mentorId));
            if (userDoc.exists()) {
              const userData = userDoc.data();
              return { 
                id: mentorId, 
                name: userData.displayName || userData.name || userData.email || 'Unknown Mentor',
                email: userData.email || 'No email',
                ...userData 
              };
            }
            return { id: mentorId, name: 'Unknown Mentor', email: 'unknown@email.com' };
          } catch (err) {
            console.error('Error fetching mentor:', err);
            return { id: mentorId, name: 'Unknown Mentor', email: 'unknown@email.com' };
          }
        });
        
        const mentorDetails = await Promise.all(mentorPromises);
        
        mentorListEl.innerHTML = mentorDetails
          .map((mentor) => {
            return `
              <div class="mentor-item">
                <div class="mentor-info">
                  <div class="mentor-avatar">${mentor.name ? mentor.name.charAt(0).toUpperCase() : 'M'}</div>
                  <div>
                    <div class="mentor-name">${mentor.name || 'Unknown Mentor'}</div>
                    <div class="mentor-email-text">${mentor.email || 'No email'}</div>
                  </div>
                </div>
                <div style="font-size: 13px; color: #6b7280;">${mentor.email || 'No email'}</div>
                <div style="text-align: right;">
                  <button class="remove-mentor-btn" onclick="removeMentor('${mentor.id}')">Remove</button>
                </div>
              </div>
            `;
          })
          .join('');
        
        // Render mentor attendance table
        renderMentorAttendanceTable(mentorDetails);
      }
    }
  } catch (error) {
    console.error('Error loading mentors:', error);
    if (mentorListEl) {
      mentorListEl.innerHTML = '<div class="empty-mentors"><p style="color: #ef4444;">Error loading mentors.</p></div>';
    }
  }
}

// Save mentor attendance status to Firebase
async function saveMentorAttendanceStatus(mentorId, sessionIndex, status) {
  try {
    const classRef = doc(db, "classes", classId);
    const classDoc = await getDoc(classRef);
    
    if (!classDoc.exists()) {
      showToast('error', 'Không tìm thấy lớp học');
      return false;
    }
    
    const classData = classDoc.data();
    const mentorAttendance = classData.mentorAttendance || {};
    
    // Create mentor attendance object if not exists
    if (!mentorAttendance[mentorId]) {
      mentorAttendance[mentorId] = {};
    }
    
    // Update attendance for this session
    mentorAttendance[mentorId][`session_${sessionIndex}`] = status;
    
    await updateDoc(classRef, {
      mentorAttendance: mentorAttendance,
      updatedAt: new Date()
    });
    
    return true;
  } catch (error) {
    console.error('Error saving mentor attendance:', error);
    showToast('error', 'Lỗi khi lưu điểm danh mentor');
    return false;
  }
}

// Get mentor attendance for a session
function getMentorAttendanceFor(mentorId, sessionIndex) {
  if (!currentClassData || !currentClassData.mentorAttendance) return null;
  
  const mentorAttendance = currentClassData.mentorAttendance[mentorId];
  if (!mentorAttendance) return null;
  
  const keys = [`session_${sessionIndex}`, `session${sessionIndex}`, `${sessionIndex}`];
  for (const k of keys) {
    if (mentorAttendance[k] !== undefined) return String(mentorAttendance[k]);
  }
  
  return null;
}

// Render mentor attendance table
function renderMentorAttendanceTable(mentors) {
  const table = document.getElementById('mentorAttendanceTable');
  if (!table) return;

  table.innerHTML = '';

  // Create header
  const thead = document.createElement('thead');
  const headerRow = document.createElement('tr');

  const thMentor = document.createElement('th');
  thMentor.textContent = 'Mentor';
  thMentor.style.cssText = 'padding: 12px 16px; background: #f8fafc; border-bottom: 2px solid #e5e7eb; font-weight: 600; text-align: left; position: sticky; left: 0; z-index: 20;';
  headerRow.appendChild(thMentor);

  for (let i = 1; i <= 14; i++) {
    const th = document.createElement('th');
    th.textContent = `Buổi ${i}`;
    th.style.cssText = 'padding: 12px 8px; background: #f8fafc; border-bottom: 2px solid #e5e7eb; font-weight: 600; text-align: center; white-space: nowrap; min-width: 140px;';
    headerRow.appendChild(th);
  }
  thead.appendChild(headerRow);
  table.appendChild(thead);

  // Create body
  const tbody = document.createElement('tbody');

  if (mentors.length === 0) {
    const emptyRow = document.createElement('tr');
    const emptyCell = document.createElement('td');
    emptyCell.colSpan = 15;
    emptyCell.className = 'no-attendance';
    emptyCell.textContent = 'Chưa có mentor trong lớp này.';
    emptyRow.appendChild(emptyCell);
    tbody.appendChild(emptyRow);
  } else {
    mentors.forEach(mentor => {
      const tr = document.createElement('tr');
      tr.dataset.mentorId = mentor.id;

      // Cell tên mentor
      const tdName = document.createElement('td');
      tdName.className = 'student-name-cell';
      tdName.innerHTML = `
        <div class="mentor-avatar" style="background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);">${mentor.name ? mentor.name.charAt(0).toUpperCase() : 'M'}</div>
        <div>
          <div style="font-weight: 600; margin-bottom: 2px;">${mentor.name || 'Unknown Mentor'}</div>
          <div style="font-size: 12px; color: #6b7280;">${mentor.email || 'No email'}</div>
        </div>
      `;
      tdName.style.cssText = 'padding: 8px 16px; background: white; border-bottom: 1px solid #f3f4f6; position: sticky; left: 0; z-index: 5;';
      tr.appendChild(tdName);

      // Create cell for each session (1-14)
      for (let i = 1; i <= 14; i++) {
        const td = document.createElement('td');
        td.style.cssText = 'padding: 8px; border-bottom: 1px solid #f3f4f6; text-align: center;';

        const container = document.createElement('div');
        container.className = 'attendance-cell-container';

        const select = document.createElement('select');
        select.className = 'attendance-select';
        
        // Get current status
        const raw = getMentorAttendanceFor(mentor.id, i);
        const status = raw ? String(raw).toLowerCase() : '';
        
        let currentValue = '';
        if (status === 'present' || status === 'taught' || status === 'có mặt') {
          currentValue = 'present';
        } else if (status === 'absent' || status === 'vắng') {
          currentValue = 'absent';
        }

        // Add options
        const options = [
          { value: '', label: '-- Chọn --' },
          { value: 'present', label: 'Có dạy' },
          { value: 'absent', label: 'Vắng' }
        ];

        options.forEach(opt => {
          const option = document.createElement('option');
          option.value = opt.value;
          option.textContent = opt.label;
          if (opt.value === currentValue) {
            option.selected = true;
          }
          select.appendChild(option);
        });

        if (currentValue) {
          select.classList.add(`status-${currentValue}`);
        }

        // Handle dropdown change
        select.addEventListener('change', async (e) => {
          const newStatus = e.target.value;
          
          select.classList.remove('status-present', 'status-absent');
          if (newStatus) {
            select.classList.add(`status-${newStatus}`);
          }
          
          const saved = await saveMentorAttendanceStatus(mentor.id, i, newStatus);
          if (saved) {
            showToast('success', `Đã cập nhật điểm danh buổi ${i} cho mentor ${mentor.name}`, 2000);
          }
        });

        container.appendChild(select);
        td.appendChild(container);
        tr.appendChild(td);
      }

      tbody.appendChild(tr);
    });
  }

  table.appendChild(tbody);
}

// Load class info
async function loadClassInfo() {
  try {
    const classRef = doc(db, "classes", classId);
    const classDoc = await getDoc(classRef);
    
    if (!classDoc.exists()) {
      showToast('error', 'Class not found');
      window.location.href = 'classes.html';
      return;
    }
    
    currentClassData = classDoc.data();
    
    // Update header
    if (classNameHeader) {
      classNameHeader.textContent = currentClassData.name || currentClassData.fullName || 'Unknown Class';
    }
    
    if (classLevelBadge) {
      classLevelBadge.textContent = currentClassData.level || 'N/A';
    }
    
    if (classScheduleText) {
      classScheduleText.textContent = currentClassData.schedule || 'No schedule';
    }
  } catch (error) {
    console.error('Error loading class info:', error);
    showToast('error', 'Failed to load class information');
  }
}

// Delete student
window.deleteStudent = async function(studentId) {
  const confirmed = await showConfirm('Bạn có chắc chắn muốn xóa học sinh này?');
  if (!confirmed) return;
  
  try {
    await deleteDoc(doc(db, "classes", classId, "students", studentId));
    showToast('success', 'Đã xóa học sinh');
    await loadStudents();
  } catch (error) {
    console.error('Error deleting student:', error);
    showToast('error', 'Lỗi khi xóa học sinh');
  }
};

// Edit student
window.editStudent = async function(studentId) {
  try {
    const studentRef = doc(db, "classes", classId, "students", studentId);
    const studentDoc = await getDoc(studentRef);
    
    if (!studentDoc.exists()) {
      showToast('error', 'Không tìm thấy học sinh');
      return;
    }
    
    const studentData = studentDoc.data();
    
    // Set edit mode
    isEditingStudent = true;
    currentEditStudentId = studentId;
    
    // Update modal title and button
    const modalTitle = document.getElementById('studentModalTitle');
    const submitBtn = document.getElementById('submitStudentBtn');
    if (modalTitle) modalTitle.textContent = 'Edit Student';
    if (submitBtn) submitBtn.textContent = 'Update';
    
    // Fill form with student data
    document.getElementById('studentId').value = studentId;
    document.getElementById('studentName').value = studentData.name || '';
    document.getElementById('studentNote').value = studentData.note || '';
    
    const learningMethodSelect = document.getElementById('studentLearningMethod');
    if (learningMethodSelect) {
      learningMethodSelect.value = studentData.learningMethod || 'OFFLINE';
    }
    
    const statusCheckbox = document.getElementById('studentStatus');
    if (statusCheckbox) {
      statusCheckbox.checked = studentData.status !== false;
      // Update label
      const statusLabel = statusCheckbox.parentElement.parentElement.querySelector('.status-label');
      if (statusLabel) {
        statusLabel.textContent = studentData.status !== false ? 'Active' : 'Inactive';
      }
    }
    
    // Show modal
    studentModal.classList.remove('hidden');
    
  } catch (error) {
    console.error('Error loading student for edit:', error);
    showToast('error', 'Lỗi khi tải thông tin học sinh');
  }
};

// Remove mentor
window.removeMentor = async function(mentorId) {
  const confirmed = await showConfirm('Bạn có chắc chắn muốn xóa mentor này khỏi lớp?');
  if (!confirmed) return;
  
  try {
    const classRef = doc(db, "classes", classId);
    const mentors = currentClassData.mentors || [];
    const updatedMentors = mentors.filter(id => id !== mentorId);
    
    await updateDoc(classRef, {
      mentors: updatedMentors
    });
    
    showToast('success', 'Đã xóa mentor');
    await loadClassInfo(); // Reload class data
    await loadMentors();
  } catch (error) {
    console.error('Error removing mentor:', error);
    showToast('error', 'Lỗi khi xóa mentor');
  }
};

// Open add mentor modal
function openAddMentorModal() {
  if (mentorModal) {
    mentorModal.classList.remove('hidden');
  }
}

// --- START: ADMIN Add Mentor button (replace old dynamic append logic) ---
const headerActions = document.querySelector('.header-actions');

// create button once (but append later if admin)
const btnAddMentor = document.createElement('button');
btnAddMentor.className = 'btn-primary';
btnAddMentor.style.marginLeft = '10px';
btnAddMentor.id = 'btnAddMentor';
btnAddMentor.innerHTML = `
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
    <path d="M12 5v14M5 12h14" />
  </svg>
  Add Mentor
`;

// append the button only after we confirm the user's role is admin
async function maybeShowAddMentorForAdmin(user) {
  try {
    if (!user || !headerActions) return;
    // read users/{uid} to get role (same pattern as classes.js)
    const userDoc = await getDoc(doc(db, "users", user.uid));
    const role = userDoc && userDoc.exists() ? (userDoc.data().role || null) : null;

    if (role === 'admin') {
      // avoid double-append
      if (!document.getElementById('btnAddMentor')) {
        headerActions.appendChild(btnAddMentor);
        btnAddMentor.addEventListener('click', openAddMentorModal);
      }
    } else {
      // remove if previously appended for some reason
      const existing = document.getElementById('btnAddMentor');
      if (existing) existing.remove();
    }
  } catch (err) {
    console.error('maybeShowAddMentorForAdmin error', err);
  }
}
// --- END: ADMIN Add Mentor button ---

// Initialize modals
function initModals() {
  // Student modal
  const studentForm = document.getElementById('studentForm');
  const closeModalBtn = document.getElementById('closeModalBtn');
  
  if (btnAddStudent) {
    btnAddStudent.addEventListener('click', () => {
      // Reset to add mode
      isEditingStudent = false;
      currentEditStudentId = null;
      
      // Update modal title and button
      const modalTitle = document.getElementById('studentModalTitle');
      const submitBtn = document.getElementById('submitStudentBtn');
      if (modalTitle) modalTitle.textContent = 'Add New Student';
      if (submitBtn) submitBtn.textContent = 'Add';
      
      // Reset form
      studentForm.reset();
      document.getElementById('studentId').value = '';
      document.getElementById('studentLearningMethod').value = 'OFFLINE';
      document.getElementById('studentStatus').checked = true;
      
      // Show modal
      studentModal.classList.remove('hidden');
    });
  }
  
  if (closeModalBtn) {
    closeModalBtn.addEventListener('click', () => {
      studentModal.classList.add('hidden');
      isEditingStudent = false;
      currentEditStudentId = null;
    });
  }
  
  // Status toggle label update in modal
  const studentStatusCheckbox = document.getElementById('studentStatus');
  if (studentStatusCheckbox) {
    studentStatusCheckbox.addEventListener('change', (e) => {
      const label = e.target.closest('.status-toggle-container').querySelector('.status-label');
      if (label) {
        label.textContent = e.target.checked ? 'Active' : 'Inactive';
      }
    });
  }
  
  if (studentForm) {
    studentForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      
      const name = document.getElementById('studentName').value.trim();
      const note = document.getElementById('studentNote').value.trim();
      const learningMethod = document.getElementById('studentLearningMethod').value;
      const status = document.getElementById('studentStatus').checked;
      
      if (!name) {
        showToast('error', 'Vui lòng nhập tên học sinh');
        return;
      }
      
      try {
        if (isEditingStudent && currentEditStudentId) {
          // UPDATE MODE
          const studentRef = doc(db, "classes", classId, "students", currentEditStudentId);
          
          await updateDoc(studentRef, {
            name: name,
            note: note,
            learningMethod: learningMethod,
            status: status,
            updatedAt: new Date()
          });
          
          showToast('success', `Đã cập nhật học sinh "${name}"`);
          
        } else {
          // ADD MODE
          // Kiểm tra xem học sinh đã tồn tại chưa
          const studentsRef = collection(db, "classes", classId, "students");
          const q = query(studentsRef, where("name", "==", name));
          const snapshot = await getDocs(q);
          
          if (!snapshot.empty) {
            showToast('error', 'Học sinh đã tồn tại trong lớp');
            return;
          }
          
          // Thêm học sinh mới
          await addDoc(studentsRef, {
            name: name,
            note: note,
            learningMethod: learningMethod,
            status: status,
            attendance: {}, // Initialize empty attendance object
            createdAt: new Date(),
            updatedAt: new Date()
          });
          
          showToast('success', `Đã thêm học sinh "${name}"`);
        }
        
        // Reset form and close modal
        studentForm.reset();
        studentModal.classList.add('hidden');
        isEditingStudent = false;
        currentEditStudentId = null;
        
        // Reload students
        await loadStudents();
        
      } catch (error) {
        console.error('Error saving student:', error);
        showToast('error', 'Lỗi khi lưu thông tin học sinh.');
      }
    });
  }
  
  // Mentor modal
  const mentorForm = document.getElementById('mentorForm');
  const closeMentorModalBtn = document.getElementById('closeMentorModalBtn');
  
  // REMOVED: Old mentor button creation logic - replaced by maybeShowAddMentorForAdmin function above
  
  if (closeMentorModalBtn) {
    closeMentorModalBtn.addEventListener('click', () => {
      mentorModal.classList.add('hidden');
    });
  }
  
  if (mentorForm) {
    mentorForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      
      const email = document.getElementById('mentorEmail').value.trim();
      
      if (!email) {
        showToast('error', 'Vui lòng nhập email mentor');
        return;
      }
      
      try {
        // Tìm user bằng email
        const usersRef = collection(db, "users");
        const q = query(usersRef, where("email", "==", email));
        const snapshot = await getDocs(q);
        
        if (snapshot.empty) {
          showToast('error', 'Không tìm thấy mentor với email này');
          return;
        }
        
        const userDoc = snapshot.docs[0];
        const userId = userDoc.id;
        const userData = userDoc.data();
        
        // Kiểm tra xem mentor đã được thêm chưa
        const classRef = doc(db, "classes", classId);
        const classDoc = await getDoc(classRef);
        const classData = classDoc.data();
        
        const existingMentors = classData.mentors || [];
        if (existingMentors.includes(userId)) {
          showToast('error', 'Mentor đã có trong lớp');
          return;
        }
        
        // Thêm mentor vào lớp - FIXED: use spread operator
        await updateDoc(classRef, {
          mentors: [...existingMentors, userId]
        });
        
        showToast('success', `Đã thêm mentor "${userData.name || email}"`);
        mentorForm.reset();
        mentorModal.classList.add('hidden');
        await loadMentors();
      } catch (error) {
        console.error('Error adding mentor:', error);
        showToast('error', 'Lỗi khi thêm mentor.');
      }
    });
  }
  
  // Đóng modal khi click bên ngoài
  [studentModal, mentorModal].forEach(modal => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.classList.add('hidden');
      }
    });
  });
}

// Khởi tạo tabs
function initTabs() {
  if (tabStudents && tabMentors) {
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
  }
}

// Lấy classId từ URL
function getClassIdFromURL() {
  const urlParams = new URLSearchParams(window.location.search);
  return urlParams.get('id') || urlParams.get('classId') || null;
}

// Main initialization
document.addEventListener('DOMContentLoaded', () => {
  // Get classId from URL
  classId = getClassIdFromURL();
  
  if (!classId) {
    showToast('error', 'No class ID provided');
    window.location.href = 'classes.html';
    return;
  }
  
  // Set global variable for window
  window.classId = classId;
  
  // Initialize UI
  initTabs();
  initModals();
  
  // Check auth and load data
  onAuthStateChanged(auth, async (user) => {
    if (user) {
      try {
        // show admin controls if needed
        await maybeShowAddMentorForAdmin(user);

        await loadClassInfo();
        await loadStudents();
        await loadMentors();
      } catch (error) {
        console.error('Error initializing class details:', error);
        showToast('error', 'Error loading class data');
      }
    } else {
      window.location.href = 'login.html';
    }
  });
});

// Logout handler
document.addEventListener('click', (e) => {
  if (e.target.id === 'btnLogout') {
    e.preventDefault();
    auth.signOut().then(() => {
      window.location.href = 'login.html';
    }).catch((error) => {
      console.error('Logout error:', error);
      showToast('error', 'Logout failed');
    });
  }
});

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
  // ESC để đóng modal
  if (e.key === 'Escape') {
    if (!studentModal.classList.contains('hidden')) {
      studentModal.classList.add('hidden');
    }
    if (!mentorModal.classList.contains('hidden')) {
      mentorModal.classList.add('hidden');
    }
  }
  
  // Ctrl+Enter để submit form
  if (e.ctrlKey && e.key === 'Enter') {
    const activeModal = !studentModal.classList.contains('hidden') ? studentModal : 
                       !mentorModal.classList.contains('hidden') ? mentorModal : null;
    
    if (activeModal) {
      const form = activeModal.querySelector('form');
      if (form) {
        form.requestSubmit();
      }
    }
  }
});
