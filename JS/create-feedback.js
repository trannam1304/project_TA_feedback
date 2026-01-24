// JS/create-feedback.js — render 14 static sessions in UI (no fetching sessions docs)
import { collection, getDocs, doc, setDoc, addDoc, query, where } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { db, auth } from "./common/firebase_config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

console.log("create-feedback.js loaded (static session UI)");

/* STATE */
let currentStep = 1;
let selectedClassId = null;
let selectedClassName = "";
let selectedStudentId = null;
let selectedStudentName = "";
let selectedSessionNum = null;
let selectedSessionId = null;

/* DOM helpers */
const $ = id => document.getElementById(id);
const btnNext = $('btnNext');
const btnPrev = $('btnPrev');
function safeAddListener(el, evt, fn) { if (!el) return; el.addEventListener(evt, fn); }

/* Auth -> load classes */
onAuthStateChanged(auth, (user) => {
  if (user) {
    fetchClasses(user.uid);
    // render static session selection so UI always shows 14 boxes
    renderSessionSelection();
    updateWizardUI();
  } else {
    window.location.href = "login.html";
  }
});

/* STEP 1: fetch classes (unchanged) */
async function fetchClasses(uid) {
  const list = $('classList');
  if (!list) return;
  list.innerHTML = 'Loading classes...';
  try {
    const q = query(collection(db, "classes"), where("uid", "==", uid));
    const snapshot = await getDocs(q);
    list.innerHTML = '';
    if (snapshot.empty) { list.innerHTML = "<p>No classes found.</p>"; return; }
    snapshot.forEach(docSnap => {
      const data = docSnap.data() || {};
      const div = document.createElement('div');
      div.className = 'selection-card';
      div.innerHTML = `
        <div class="avatar-circle">${data.name ? data.name.charAt(0) : 'C'}</div>
        <div><strong>${data.name || 'Unnamed'}</strong><br><small>${data.level || ''}</small></div>
      `;
      div.onclick = () => {
        document.querySelectorAll('#classList .selection-card').forEach(c => c.classList.remove('selected'));
        div.classList.add('selected');
        selectedClassId = docSnap.id;
        selectedClassName = data.name || "";
        // auto-move to step 2
        currentStep = 2;
        renderSessionSelection(); // ensure session boxes present
        updateWizardUI();
      };
      list.appendChild(div);
    });
  } catch (err) {
    console.error('fetchClasses error', err);
    list.innerHTML = `<p>Error loading classes: ${err.message}</p>`;
  }
}

/* STEP 2: render 14 static session boxes - FIXED VERSION */
function renderSessionSelection() {
  const container = $('sessionSelection');
  if (!container) {
    console.error('❌ sessionSelection container NOT FOUND!');
    return;
  }
  
  console.log('✅ Rendering 14 session boxes...');
  container.innerHTML = ''; // Clear existing content
  
  // Create 14 session boxes
  for (let i = 1; i <= 14; i++) {
    const box = document.createElement('div');
    box.className = 'session-box';
    
    // If this session was already selected, mark it
    if (selectedSessionNum === i) {
      box.classList.add('selected');
    }
    
    // Set content
    box.innerHTML = `<span>Buổi ${i}</span>`;
    
    // Click handler
    box.onclick = () => {
      console.log(`📌 Session ${i} clicked`);
      
      // Update selection
      selectedSessionNum = i;
      selectedSessionId = `session_${i}`;
      
      // Update UI
      container.querySelectorAll('.session-box').forEach(b => b.classList.remove('selected'));
      box.classList.add('selected');
      
      // Enable Next button
      if (btnNext) {
        btnNext.disabled = false;
        console.log('✅ Next button enabled');
      }
    };
    
    container.appendChild(box);
  }
  
  console.log(`✅ Successfully created ${container.children.length} session boxes`);
  
  // Debug: Check if boxes are visible
  const boxes = container.querySelectorAll('.session-box');
  console.log('Session boxes:', boxes.length, 'Display:', container.style.display);
}

/* STEP 4: fetch students (unchanged) */
async function fetchStudents() {
  const list = $('studentList');
  if (!list) return;
  list.innerHTML = 'Loading students...';
  const wrapper = $('sessionWrapper');
  if (wrapper) wrapper.classList.add('hidden');
  try {
    const snapshot = await getDocs(collection(db, "classes", selectedClassId, "students"));
    list.innerHTML = '';
    if (snapshot.empty) { list.innerHTML = "<p>No students in this class.</p>"; return; }
    snapshot.forEach(docSnap => {
      const data = docSnap.data() || {};
      const div = document.createElement('div');
      div.className = 'selection-card';
      div.innerHTML = `
        <div class="avatar-circle" style="background:#F472B6">${data.name ? data.name.charAt(0) : 'S'}</div>
        <div><strong>${data.name || 'Unnamed Student'}</strong></div>
      `;
      div.onclick = async () => {
        document.querySelectorAll('#studentList .selection-card').forEach(c => c.classList.remove('selected'));
        div.classList.add('selected');
        selectedStudentId = docSnap.id;
        selectedStudentName = data.name || "";
        const lbl = $('selectedStudentLabel'); if (lbl) lbl.innerText = `for ${selectedStudentName}`;
        if (wrapper) wrapper.classList.remove('hidden');
        // render static student session grid (no fetching session docs)
        renderStudentSessionGridStatic();
      };
      list.appendChild(div);
    });
  } catch (err) {
    console.error('fetchStudents error', err);
    list.innerHTML = `<p>Error loading students: ${err.message}</p>`;
  }
}

/* Render session grid for selected student — STATIC 14 boxes (no fetch) */
function renderStudentSessionGridStatic() {
  const grid = $('sessionGrid');
  if (!grid) return;
  grid.innerHTML = '';
  // We intentionally DO NOT fetch session docs; all boxes start empty
  for (let i = 1; i <= 14; i++) {
    const sId = `session_${i}`;
    const box = document.createElement('div');
    box.className = `session-box ${selectedSessionNum === i ? 'selected' : ''}`;
    // No comment indicator (all blank)
    box.innerHTML = `<span>${i}</span><span class="icon"></span>`;
    box.onclick = () => {
      selectedSessionNum = i;
      selectedSessionId = sId;
      // sync highlight with step2 if present
      const sessionSelection = $('sessionSelection');
      if (sessionSelection) {
        sessionSelection.querySelectorAll('.session-box').forEach(b => {
          const n = parseInt(b.textContent.replace(/\D/g,''), 10);
          b.classList.toggle('selected', n === i);
        });
      }
      // open empty comment box
      openCommentBox(i, sId, "");
    };
    grid.appendChild(box);
  }
  // if session selected earlier, open comment box for it
  if (selectedSessionNum) {
    openCommentBox(selectedSessionNum, `session_${selectedSessionNum}`, "");
  }
}

/* open comment box (same as before) */
function openCommentBox(num, sId, oldComment) {
  const box = $('commentBox');
  if (!box) return;
  box.classList.remove('hidden');
  const title = $('selectedSessionTitle'); if (title) title.innerText = `Comment for Session ${num}`;
  const input = $('sessionCommentInput'); if (input) input.value = oldComment;
  if (input) input.focus();
  selectedSessionId = sId;
}

/* Save comment: still writes to Firestore under student sessions path (optional) */
safeAddListener($('btnSaveComment'), 'click', async () => {
  const input = $('sessionCommentInput');
  const btn = $('btnSaveComment');
  if (!input || !btn) return;
  const comment = input.value;
  const orig = btn.innerText;
  btn.innerText = "Saving..."; btn.disabled = true;
  try {
    if (!selectedClassId || !selectedStudentId || !selectedSessionId) {
      alert("Missing class / student / session. Please select again.");
      return;
    }
    const ref = doc(db, "classes", selectedClassId, "students", selectedStudentId, "sessions", selectedSessionId);
    await setDoc(ref, { comment, updatedAt: new Date() }, { merge: true });
    $('commentBox') && $('commentBox').classList.add('hidden');
    // after saving, we still render static grid (no fetch); if you want to reflect saved comment,
    // we would need to fetch sessions — you asked no fetching, so we keep grid static.
    renderStudentSessionGridStatic();
  } catch (err) {
    alert(err.message || 'Save failed');
    console.error(err);
  } finally {
    btn.innerText = orig; btn.disabled = false;
  }
});

safeAddListener($('btnCancelComment'), 'click', () => {
  const box = $('commentBox'); if (box) box.classList.add('hidden');
});

/* Navigation: 4-step flow */
safeAddListener(btnNext, 'click', async () => {
  console.log(`⏭️ Next clicked at step ${currentStep}`);
  
  if (currentStep === 1) {
    if (!selectedClassId) {
      alert("Vui lòng chọn một lớp trước.");
      return;
    }
    currentStep = 2;
    renderSessionSelection();
  } else if (currentStep === 2) {
    if (!selectedSessionNum) { 
      alert("Vui lòng chọn một buổi trước khi tiếp tục."); 
      return; 
    }
    currentStep = 3;
  } else if (currentStep === 3) {
    currentStep = 4;
    await fetchStudents();
  }
  updateWizardUI();
});

safeAddListener(btnPrev, 'click', () => {
  console.log(`⏮️ Previous clicked at step ${currentStep}`);
  
  if (currentStep === 4) currentStep = 3;
  else if (currentStep === 3) currentStep = 2;
  else if (currentStep === 2) currentStep = 1;
  updateWizardUI();
});

function updateWizardUI() {
  console.log(`🔄 Updating UI for step ${currentStep}`);
  
  // Hide all steps
  document.querySelectorAll('.step-content').forEach(s => s.classList.add('hidden'));
  
  // Show current step
  const el = $(`step${currentStep}`); 
  if (el) {
    el.classList.remove('hidden');
    console.log(`✅ Showing step${currentStep}`);
  } else {
    console.error(`❌ step${currentStep} element not found!`);
  }
  
  // Update step indicators
  document.querySelectorAll('.step-indicator').forEach(ind => {
    const step = parseInt(ind.dataset.step, 10);
    if (step <= currentStep) ind.classList.add('active'); 
    else ind.classList.remove('active');
  });
  
  // Update navigation buttons
  if (btnPrev) btnPrev.classList.toggle('hidden', currentStep === 1);
  
  if (btnNext) {
    if (currentStep === 4) { 
      btnNext.classList.add('hidden'); 
    } else { 
      btnNext.classList.remove('hidden'); 
      btnNext.innerText = "Next";
      
      // Enable/disable based on selection
      if (currentStep === 1) {
        btnNext.disabled = !selectedClassId;
      } else if (currentStep === 2) {
        btnNext.disabled = !selectedSessionNum;
      } else {
        btnNext.disabled = false;
      }
    }
  }
}

safeAddListener($('btnGenerateAI'), 'click', () => {
  const strengths = $('inpStrengths') ? $('inpStrengths').value : '';
  const improvements = $('inpImprovements') ? $('inpImprovements').value : '';
  if (!selectedStudentId) { alert("Please select a student first!"); return; }
  const area = $('aiResult'); const txt = $('aiTextarea');
  area && area.classList.remove('hidden');
  if (txt) txt.value = `Feedback for ${selectedStudentName} (Session ${selectedSessionNum})\n\nStrengths: ${strengths}\nImprovements: ${improvements}\n\n(Replace with AI result)`;
  area && area.scrollIntoView({ behavior: 'smooth' });
});

safeAddListener($('btnSaveToHistory'), 'click', async () => {
  const txt = $('aiTextarea'); if (!txt || !txt.value) { alert("Feedback empty"); return; }
  if (!selectedClassId || !selectedStudentId) { alert("Missing class or student"); return; }
  const btn = $('btnSaveToHistory'); const orig = btn.innerText; btn.innerText = 'Saving...'; btn.disabled = true;
  try {
    await addDoc(collection(db, "feedbacks"), {
      uid: auth.currentUser.uid,
      classId: selectedClassId,
      className: selectedClassName || "Unknown",
      studentId: selectedStudentId,
      studentName: selectedStudentName || "Unknown",
      content: txt.value,
      session: selectedSessionId || null,
      sessionNumber: selectedSessionNum || null,
      createdAt: new Date(),
      type: "AI Generated"
    });
    alert('Saved to history');
    window.location.href = 'history.html';
  } catch (err) {
    alert(err.message || 'Save failed'); console.error(err); btn.innerText = orig; btn.disabled = false;
  }
});

/* Initialize on page load */
document.addEventListener('DOMContentLoaded', () => {
  console.log('🚀 Page loaded - initializing...');
  
  currentStep = 1;
  
  // Hide all steps
  document.querySelectorAll('.step-content').forEach(s => s.classList.add('hidden'));
  
  // Show step 1
  const s1 = $('step1'); 
  if (s1) {
    s1.classList.remove('hidden');
    console.log('✅ Step 1 visible');
  }
  
  // Reset step indicators
  document.querySelectorAll('.step-indicator').forEach(ind => ind.classList.remove('active'));
  const first = document.querySelector('.step-indicator[data-step="1"]'); 
  if (first) first.classList.add('active');

  // Pre-render session boxes (they will be hidden until step 2)
  renderSessionSelection();
  updateWizardUI();
  
  console.log('✅ Initialization complete');
});