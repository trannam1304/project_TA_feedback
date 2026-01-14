// File: JS/create-feedback.js

// 1. SỬA IMPORT: Thêm "addDoc" vào danh sách
import { collection, getDocs, doc, setDoc, addDoc, query, where, onSnapshot } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { db, auth } from "./common/firebase_config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

// STATE
let currentStep = 1;
let selectedClassId = null;
let selectedClassName = ""; // <--- THÊM BIẾN NÀY (Để lưu tên lớp)
let selectedStudentId = null;
let selectedStudentName = ""; // <--- THÊM BIẾN NÀY (Để lưu tên HS)
let currentSessionIdx = null;
let unsubscribeSessions = null;

// DOM
const btnNext = document.getElementById('btnNext');
const btnPrev = document.getElementById('btnPrev');

onAuthStateChanged(auth, (user) => {
    if (user) {
        fetchClasses(user.uid);
    } else {
        window.location.href = "login.html";
    }
});

// --- STEP 1: LOAD CLASSES ---
async function fetchClasses(uid) {
    const list = document.getElementById('classList');
    list.innerHTML = 'Loading...';

    const q = query(collection(db, "classes"), where("uid", "==", uid));
    const snapshot = await getDocs(q);

    list.innerHTML = '';
    if (snapshot.empty) list.innerHTML = "<p>No classes found.</p>";

    snapshot.forEach(docSnap => {
        const data = docSnap.data();
        const div = document.createElement('div');
        div.className = 'selection-card';
        div.innerHTML = `
            <div class="avatar-circle">C</div>
            <div><strong>${data.name}</strong><br><small>${data.level}</small></div>
        `;
        div.onclick = () => {
            document.querySelectorAll('#classList .selection-card').forEach(c => c.classList.remove('selected'));
            div.classList.add('selected');

            selectedClassId = docSnap.id;
            selectedClassName = data.name; // <--- CẬP NHẬT TÊN LỚP (Quan trọng cho History)

            btnNext.disabled = false;
        };
        list.appendChild(div);
    });
}

// --- STEP 3: LOAD STUDENTS ---
async function fetchStudents() {
    const list = document.getElementById('studentList');
    list.innerHTML = 'Loading students...';

    document.getElementById('sessionWrapper').classList.add('hidden');
    if (unsubscribeSessions) unsubscribeSessions();

    const snapshot = await getDocs(collection(db, "classes", selectedClassId, "students"));
    list.innerHTML = '';

    if (snapshot.empty) list.innerHTML = "<p>No students in this class.</p>";

    snapshot.forEach(docSnap => {
        const data = docSnap.data();
        const div = document.createElement('div');
        div.className = 'selection-card';
        div.innerHTML = `
            <div class="avatar-circle" style="background:#F472B6">${data.name.charAt(0)}</div>
            <div><strong>${data.name}</strong></div>
        `;

        div.onclick = () => {
            document.querySelectorAll('#studentList .selection-card').forEach(c => c.classList.remove('selected'));
            div.classList.add('selected');

            selectedStudentId = docSnap.id;
            selectedStudentName = data.name; // <--- CẬP NHẬT TÊN HS (Quan trọng cho History)

            document.getElementById('selectedStudentLabel').innerText = `for ${data.name}`;

            // Hiện khung Session
            document.getElementById('sessionWrapper').classList.remove('hidden');
            initSessionListener();
        };
        list.appendChild(div);
    });
}

// --- LOGIC SESSION REALTIME ---
function initSessionListener() {
    const grid = document.getElementById('sessionGrid');
    grid.innerHTML = 'Loading...';

    const sessionsRef = collection(db, "classes", selectedClassId, "students", selectedStudentId, "sessions");

    unsubscribeSessions = onSnapshot(sessionsRef, (snapshot) => {
        const savedData = {};
        snapshot.forEach(doc => {
            savedData[doc.id] = doc.data().comment;
        });

        grid.innerHTML = '';
        for (let i = 1; i <= 14; i++) {
            const sId = `session_${i}`;
            const hasComment = savedData[sId] && savedData[sId].trim() !== "";

            const box = document.createElement('div');
            box.className = `session-box ${hasComment ? 'green' : 'red'}`;
            box.innerHTML = `<span>${i}</span><span class="icon">${hasComment ? '✓' : '✕'}</span>`;

            box.onclick = () => {
                openCommentBox(i, sId, savedData[sId] || "");
            };
            grid.appendChild(box);
        }
    });
}

function openCommentBox(num, sId, oldComment) {
    currentSessionIdx = sId;
    const box = document.getElementById('commentBox');
    box.classList.remove('hidden');
    document.getElementById('selectedSessionTitle').innerText = `Comment for Session ${num}`;
    document.getElementById('sessionCommentInput').value = oldComment;
    document.getElementById('sessionCommentInput').focus();
}

// --- SAVE COMMENT ---
document.getElementById('btnSaveComment').addEventListener('click', async () => {
    const comment = document.getElementById('sessionCommentInput').value;
    const btn = document.getElementById('btnSaveComment');
    btn.innerText = "Saving...";
    try {
        const ref = doc(db, "classes", selectedClassId, "students", selectedStudentId, "sessions", currentSessionIdx);
        await setDoc(ref, { comment, updatedAt: new Date() }, { merge: true });
        document.getElementById('commentBox').classList.add('hidden');
    } catch (e) { alert(e.message); } finally { btn.innerText = "Save Comment"; }
});

document.getElementById('btnCancelComment').addEventListener('click', () => {
    document.getElementById('commentBox').classList.add('hidden');
});

// --- NAVIGATION LOGIC ---
btnNext.addEventListener('click', () => {
    if (currentStep === 1) {
        currentStep = 2; // Sang bước nhập liệu
    } else if (currentStep === 2) {
        currentStep = 3; // Sang bước chọn HS
        fetchStudents(); // Load học sinh khi vào bước 3
    }
    updateWizardUI();
});

btnPrev.addEventListener('click', () => {
    if (currentStep === 3) currentStep = 2;
    else if (currentStep === 2) currentStep = 1;
    updateWizardUI();
});

function updateWizardUI() {
    document.querySelectorAll('.step-content').forEach(s => s.classList.add('hidden'));
    document.getElementById(`step${currentStep}`).classList.remove('hidden');

    document.querySelectorAll('.step-indicator').forEach(ind => {
        const step = parseInt(ind.dataset.step);
        if (step <= currentStep) ind.classList.add('active');
        else ind.classList.remove('active');
    });

    btnPrev.classList.toggle('hidden', currentStep === 1);

    // Nút Next chỉ hiện ở Step 1 và 2. Ở Step 3 đã có nút Generate riêng.
    if (currentStep === 3) {
        btnNext.classList.add('hidden');
    } else {
        btnNext.classList.remove('hidden');
        btnNext.innerText = "Next";
        // Logic disable nút Next
        if (currentStep === 1) btnNext.disabled = !selectedClassId;
        else if (currentStep === 2) btnNext.disabled = false;
    }
}

// --- GENERATE AI ---
document.getElementById('btnGenerateAI').addEventListener('click', () => {
    const strengths = document.getElementById('inpStrengths').value;
    const improvements = document.getElementById('inpImprovements').value;

    if (!selectedStudentId) {
        alert("Please select a student first!");
        return;
    }

    const area = document.getElementById('aiResult');
    const txt = document.getElementById('aiTextarea');

    area.classList.remove('hidden');
    txt.value = `Generating feedback for student...\n\nKEY STRENGTHS:\n${strengths || '- (None provided)'}\n\nAREAS TO IMPROVE:\n${improvements || '- (None provided)'}\n\nOVERALL:\nBased on the 14 sessions data, the student has shown consistent progress...`;

    area.scrollIntoView({ behavior: 'smooth' });
});

// --- SAVE TO HISTORY ---
const btnSaveHistory = document.getElementById('btnSaveToHistory');

if (btnSaveHistory) {
    btnSaveHistory.addEventListener('click', async () => {
        console.log("Đã click nút Save History!");

        const feedbackContent = document.getElementById('aiTextarea').value;

        if (!feedbackContent) {
            alert("Feedback content is empty!");
            return;
        }
        if (!selectedClassId || !selectedStudentId) {
            alert("Missing Class or Student info. Please select again.");
            return;
        }

        const originalText = btnSaveHistory.innerText;
        btnSaveHistory.innerText = "Saving...";
        btnSaveHistory.disabled = true;

        try {
            console.log("Đang gửi dữ liệu lên Firebase...");

            // Lưu vào collection "feedbacks"
            await addDoc(collection(db, "feedbacks"), {
                uid: auth.currentUser.uid,
                classId: selectedClassId,
                className: selectedClassName || "Unknown Class", // Đã có biến này
                studentId: selectedStudentId,
                studentName: selectedStudentName || "Unknown Student", // Đã có biến này
                content: feedbackContent,
                createdAt: new Date(),
                type: "AI Generated"
            });

            console.log("Lưu thành công!");
            alert("✅ Saved to History successfully!");
            window.location.href = "history.html";

        } catch (error) {
            console.error("Lỗi khi lưu:", error);
            alert("Error saving: " + error.message);
            btnSaveHistory.innerText = originalText;
            btnSaveHistory.disabled = false;
        }
    });
} else {
    console.error("LỖI: Không tìm thấy nút có id='btnSaveToHistory' trong HTML!");
}
const strengthInput = document.getElementById('inpStrengths').value;
const improvementInput = document.getElementById('inpImprovements').value;

// Lưu vào collection "feedbacks"
await addDoc(collection(db, "feedbacks"), {
    uid: auth.currentUser.uid,
    classId: selectedClassId,
    className: selectedClassName || "Unknown Class",
    studentId: selectedStudentId,
    studentName: selectedStudentName || "Unknown Student",

    // Dữ liệu hiển thị chi tiết
    content: feedbackContent,       // Nội dung AI tạo
    strengths: strengthInput,       // <--- LƯU THÊM CÁI NÀY
    improvements: improvementInput, // <--- LƯU THÊM CÁI NÀY

    createdAt: new Date(),
    type: "AI Generated"
});