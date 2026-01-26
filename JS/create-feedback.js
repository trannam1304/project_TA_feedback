import { collection, getDocs, doc, setDoc, addDoc, query, where, getDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { db, auth } from "./common/firebase_config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

console.log("create-feedback.js loaded - Rating System with AI + Session Requirements");


const GEMINI_API_KEY = "AIzaSyABs_-CuYYu6iPUikSqVVy_xMUvBpQdmY4";
const GEMINI_API_URL = "https://generativelanguage.googleapis.com/v1/models/gemini-2.5-flash:generateContent";


const CRITERIA = [
  {
    id: 'communication',
    name: '[COD] Kỹ năng giao tiếp, hợp tác',
    ratings: {
      1: 'Học viên cần cải thiện nhiều về kỹ năng giao tiếp và làm việc nhóm',
      2: 'Học viên còn hạn chế trong việc giao tiếp và làm việc nhóm',
      3: 'Học viên có khả năng giao tiếp và làm việc nhóm ở mức cơ bản',
      4: 'Học viên có tinh thần tích cực khi thực hiện thảo luận, tương tác với Giáo viên',
      5: 'Học viên thể hiện xuất sắc kỹ năng giao tiếp và làm việc nhóm'
    }
  },
  {
    id: 'problem_solving',
    name: '[COD] Kỹ năng giải quyết vấn đề',
    ratings: {
      1: 'Học viên gặp nhiều khó khăn trong việc giải quyết vấn đề',
      2: 'Học viên cần hỗ trợ nhiều để giải quyết vấn đề',
      3: 'Học viên biết cách chia vấn đề lớn thành các vấn đề nhỏ hơn',
      4: 'Học viên có khả năng giải quyết vấn đề tốt',
      5: 'Học viên thể hiện kỹ năng giải quyết vấn đề xuất sắc'
    }
  },
  {
    id: 'computer_skills',
    name: '[COD] Kỹ năng sử dụng máy tính',
    ratings: {
      1: 'Học viên cần làm quen nhiều hơn với máy tính',
      2: 'Học viên còn chậm trong thao tác với máy tính',
      3: 'Học viên có kỹ năng sử dụng máy tính cơ bản',
      4: 'Tốc độ sử dụng chuột/bàn phím tốt',
      5: 'Học viên sử dụng máy tính thành thạo'
    }
  },
  {
    id: 'attitude',
    name: '[COD] Thái độ học tập trên lớp',
    ratings: {
      1: 'Học viên cần cải thiện thái độ học tập',
      2: 'Học viên còn phân tâm trong giờ học',
      3: 'Học viên có thái độ học tập tốt',
      4: 'Học viên chú ý lắng nghe bài giảng tốt',
      5: 'Học viên thể hiện thái độ học tập xuất sắc'
    }
  },
  {
    id: 'computational_thinking',
    name: '[COD] Tư duy máy tính, tư duy thuật toán',
    ratings: {
      1: 'Học viên cần phát triển nhiều hơn về tư duy logic',
      2: 'Học viên cần hỗ trợ để phát triển tư duy thuật toán',
      3: 'Học viên tìm ra được logic chung trong quá trình phân tích vấn đề',
      4: 'Học viên có tư duy thuật toán tốt',
      5: 'Học viên thể hiện tư duy thuật toán xuất sắc'
    }
  },
  {
    id: 'knowledge',
    name: '[COD] Kiến thức học viên đã được học tại lớp',
    ratings: {
      1: 'Học viên cần ôn tập và củng cố kiến thức nhiều hơn',
      2: 'Học viên nắm được một số kiến thức cơ bản',
      3: 'Học viên nắm được hết các kiến thức cơ bản',
      4: 'Học viên nắm vững kiến thức đã học',
      5: 'Học viên thể hiện sự tiếp thu kiến thức xuất sắc'
    }
  },
  {
    id: 'creativity',
    name: '[COD] Tư duy sáng tạo',
    ratings: {
      1: 'Học viên cần khuyến khích phát triển tư duy sáng tạo',
      2: 'Học viên còn ngại thử nghiệm và sáng tạo',
      3: 'Học viên có những ý tưởng cá nhân để giải quyết vấn đề',
      4: 'Học viên có tư duy sáng tạo tốt',
      5: 'Học viên thể hiện tư duy sáng tạo vượt trội'
    }
  }
];

/* STATE */
let currentStep = 1;
let selectedClassId = null;
let selectedClassName = "";
let selectedClassType = "";
let selectedClassLevel = "";
let selectedStudentId = null;
let selectedStudentName = "";
let selectedSessionNum = null;
let selectedSessionId = null;
let selectedRatings = {};
let sessionRequirementsRatings = {};
let sessionRequirements = [];
let strengthsInput = "";
let improvementsInput = "";

const $ = id => document.getElementById(id);
const btnNext = $('btnNext');
const btnPrev = $('btnPrev');
function safeAddListener(el, evt, fn) { if (!el) return; el.addEventListener(evt, fn); }

// ADD: toast + confirm helpers (paste near top of the file)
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

onAuthStateChanged(auth, (user) => {
  if (user) {
    // pass both uid and email so mentors can find classes assigned to them by uid or email
    fetchClasses(user.uid, user.email);
    renderSessionSelection();
    updateWizardUI();
  } else {
    window.location.href = "login.html";
  }
});


async function fetchClasses(uid, userEmail) {
  const list = $('classList');
  if (!list) return;
  list.innerHTML = 'Loading classes...';
  try {
    // gather classes from different queries and merge to avoid duplicates
    const docsMap = new Map();

    // 1) classes owned by user
    const qOwner = query(collection(db, "classes"), where("uid", "==", uid));
    const snapOwner = await getDocs(qOwner);
    snapOwner.forEach(d => docsMap.set(d.id, d));

    // 2) classes where user is listed as mentor by uid
    const qMentorUid = query(collection(db, "classes"), where("mentors", "array-contains", uid));
    const snapMentorUid = await getDocs(qMentorUid);
    snapMentorUid.forEach(d => docsMap.set(d.id, d));

    // 3) compatibility: classes where mentorEmails contains user email (if legacy data)
    if (userEmail) {
      const qMentorEmail = query(collection(db, "classes"), where("mentorEmails", "array-contains", userEmail));
      const snapMentorEmail = await getDocs(qMentorEmail);
      snapMentorEmail.forEach(d => docsMap.set(d.id, d));
    }

    list.innerHTML = '';
    if (docsMap.size === 0) { list.innerHTML = "<p>No classes found.</p>"; return; }

    // render merged unique classes
    docsMap.forEach((docSnap) => {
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
        selectedClassType = data.type || "";
        selectedClassLevel = data.level || "";
        if (btnNext) btnNext.disabled = false;
      };
      list.appendChild(div);
    });

  } catch (err) {
    console.error('fetchClasses error', err);
    list.innerHTML = `<p>Error loading classes: ${err.message}</p>`;
  }
}

/* STEP 2: render 14 session boxes */
function renderSessionSelection() {
  const container = $('sessionSelection');
  if (!container) return;
  container.innerHTML = '';
  
  for (let i = 1; i <= 14; i++) {
    const box = document.createElement('div');
    box.className = 'session-box';
    if (selectedSessionNum === i) box.classList.add('selected');
    box.innerHTML = `<span>Buổi ${i}</span>`;
    box.onclick = () => {
      selectedSessionNum = i;
      selectedSessionId = `session_${i}`;
      container.querySelectorAll('.session-box').forEach(b => b.classList.remove('selected'));
      box.classList.add('selected');
      if (btnNext) btnNext.disabled = false;
    };
    container.appendChild(box);
  }
}

/* STEP 4: fetch students */
async function fetchStudents() {
  const list = $('studentList');
  if (!list) return;
  list.innerHTML = 'Loading students...';
  
  selectedStudentId = null;
  selectedStudentName = "";
  const ratingSection = $('ratingSection');
  if (ratingSection) ratingSection.classList.add('hidden');
  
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
        
        const label = $('selectedStudentLabel');
        if (label) label.textContent = selectedStudentName;
        
        const ratingSection = $('ratingSection');
        if (ratingSection) {
          ratingSection.classList.remove('hidden');
          ratingSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        
        selectedRatings = {};
        sessionRequirementsRatings = {};
        
        await loadSessionRequirements();
        renderRatingCriteria();
      };
      list.appendChild(div);
    });
  } catch (err) {
    console.error('fetchStudents error', err);
    list.innerHTML = `<p>Error loading students: ${err.message}</p>`;
  }
}


async function loadSessionRequirements() {
  sessionRequirements = [];
  
  if (!selectedClassType || !selectedClassLevel || !selectedSessionNum) {
    console.log('Missing info for session requirements');
    return;
  }
  
  try {
    const docId = `${selectedClassType}_${selectedClassLevel}_${selectedSessionNum}`;
    const docRef = doc(db, "sessionRequirements", docId);
    const docSnap = await getDoc(docRef);
    
    if (docSnap.exists()) {
      const data = docSnap.data();
      sessionRequirements = data.requirements || [];
      console.log(`Found ${sessionRequirements.length} requirements for ${docId}`);
    } else {
      console.log(`No requirements found for ${docId}`);
    }
  } catch (error) {
    console.error('Error loading session requirements:', error);
  }
}

/* Render rating criteria */
function renderRatingCriteria() {
  const container = $('criteriaContainer');
  if (!container) return;
  
  container.innerHTML = '';
  
  // Render standard criteria
  CRITERIA.forEach(criterion => {
    const criterionDiv = document.createElement('div');
    criterionDiv.className = 'criterion-item';
    criterionDiv.style.cssText = 'margin-bottom: 30px; padding: 20px; background: #f9fafb; border-radius: 8px; border: 1px solid #e5e7eb;';
    
    const nameDiv = document.createElement('div');
    nameDiv.style.cssText = 'font-weight: 600; margin-bottom: 15px; color: #1f2937;';
    nameDiv.textContent = criterion.name;
    criterionDiv.appendChild(nameDiv);
    
    const ratingDiv = document.createElement('div');
    ratingDiv.style.cssText = 'display: flex; gap: 10px; margin-bottom: 15px;';
    
    for (let i = 1; i <= 5; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = i;
      btn.className = 'rating-btn';
      btn.style.cssText = `
        width: 50px; height: 50px; border-radius: 50%; 
        border: 2px solid #d1d5db; background: white; 
        cursor: pointer; font-size: 16px; font-weight: 600;
        transition: all 0.2s;
      `;
      
      if (selectedRatings[criterion.id] === i) {
        btn.style.cssText += 'background: #8B5CF6; color: white; border-color: #8B5CF6;';
      }
      
      btn.onclick = () => {
        selectedRatings[criterion.id] = i;
        renderRatingCriteria();
        showRatingComment(criterion, i);
      };
      
      ratingDiv.appendChild(btn);
    }
    
    criterionDiv.appendChild(ratingDiv);
    
    const commentDiv = document.createElement('div');
    commentDiv.id = `comment-${criterion.id}`;
    commentDiv.style.cssText = 'padding: 12px; background: white; border-radius: 6px; border-left: 3px solid #8B5CF6; color: #4b5563; font-size: 14px; line-height: 1.6;';
    
    if (selectedRatings[criterion.id]) {
      commentDiv.textContent = criterion.ratings[selectedRatings[criterion.id]];
    } else {
      commentDiv.textContent = 'Chọn mức độ để xem nhận xét mẫu';
      commentDiv.style.color = '#9ca3af';
    }
    
    criterionDiv.appendChild(commentDiv);
    container.appendChild(criterionDiv);
  });
  
  // Render session requirements if they exist
  if (sessionRequirements.length > 0) {
    const reqHeader = document.createElement('div');
    reqHeader.style.cssText = 'margin-top: 40px; margin-bottom: 20px; padding: 15px; background: #f0f9ff; border-left: 4px solid #3b82f6; border-radius: 8px;';
    reqHeader.innerHTML = `<h3 style="margin: 0; color: #1e40af; font-size: 18px;">📋 Yêu cầu buổi học ${selectedSessionNum}</h3>`;
    container.appendChild(reqHeader);
    
    sessionRequirements.forEach((requirement, index) => {
      const reqDiv = document.createElement('div');
      reqDiv.className = 'criterion-item';
      reqDiv.style.cssText = 'margin-bottom: 30px; padding: 20px; background: #fffbeb; border-radius: 8px; border: 1px solid #fde68a;';
      
      const nameDiv = document.createElement('div');
      nameDiv.style.cssText = 'font-weight: 600; margin-bottom: 15px; color: #92400e;';
      nameDiv.textContent = `${index + 1}. ${requirement}`;
      reqDiv.appendChild(nameDiv);
      
      const ratingDiv = document.createElement('div');
      ratingDiv.style.cssText = 'display: flex; gap: 10px;';
      
      for (let i = 1; i <= 5; i++) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = i;
        btn.className = 'rating-btn';
        btn.style.cssText = `
          width: 50px; height: 50px; border-radius: 50%; 
          border: 2px solid #d1d5db; background: white; 
          cursor: pointer; font-size: 16px; font-weight: 600;
          transition: all 0.2s;
        `;
        
        if (sessionRequirementsRatings[index] === i) {
          btn.style.cssText += 'background: #F59E0B; color: white; border-color: #F59E0B;';
        }
        
        btn.onclick = () => {
          sessionRequirementsRatings[index] = i;
          renderRatingCriteria();
        };
        
        ratingDiv.appendChild(btn);
      }
      
      reqDiv.appendChild(ratingDiv);
      container.appendChild(reqDiv);
    });
  }
}

function showRatingComment(criterion, rating) {
  const commentDiv = $(`comment-${criterion.id}`);
  if (commentDiv) {
    commentDiv.textContent = criterion.ratings[rating];
    commentDiv.style.color = '#4b5563';
  }
}

/* Generate AI Feedback */
async function callGeminiAPI(prompt) {
  try {
    const response = await fetch(`${GEMINI_API_URL}?key=${GEMINI_API_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.7,
          topK: 40,
          topP: 0.95,
          maxOutputTokens: 2500,
        }
      })
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`API Error: ${errorData.error?.message || response.statusText}`);
    }

    const data = await response.json();
    
    if (data.candidates && data.candidates[0]) {
      const candidate = data.candidates[0];
      
      if (candidate.finishReason && candidate.finishReason !== 'STOP') {
        console.warn('⚠️ Response was truncated:', candidate.finishReason);
      }
      
      if (candidate.content && candidate.content.parts && candidate.content.parts[0]) {
        return candidate.content.parts[0].text;
      }
    }
    
    throw new Error('Invalid response format from API');
  } catch (error) {
    console.error('❌ Gemini API Error:', error);
    throw error;
  }
}

safeAddListener($('btnGenerateAI'), 'click', async () => {
  if (!selectedStudentId) {
    showToast('warn', 'Vui lòng chọn học sinh!');
    return;
  }
  
  // Check if all criteria are rated
  const unratedCriteria = CRITERIA.filter(c => !selectedRatings[c.id]);
  if (unratedCriteria.length > 0) {
    showToast('warn', `Vui lòng đánh giá đầy đủ tất cả tiêu chí!\n\nChưa đánh giá: ${unratedCriteria.map(c => c.name).join(', ')}`);
    return;
  }
  
  // Check if all session requirements are rated
  if (sessionRequirements.length > 0) {
    const unratedReqs = sessionRequirements.filter((_, index) => !sessionRequirementsRatings[index]);
    if (unratedReqs.length > 0) {
      showToast('warn', `Vui lòng đánh giá đầy đủ tất cả yêu cầu buổi học!\n\nChưa đánh giá: ${unratedReqs.length} yêu cầu`);
      return;
    }
  }
  
  const btn = $('btnGenerateAI');
  const area = $('aiResult');
  const txt = $('aiTextarea');
  
  const originalText = btn.textContent;
  btn.textContent = '⏳ Đang tổng hợp feedback...';
  btn.disabled = true;
  
  if (area) area.classList.remove('hidden');
  if (txt) txt.value = 'Đang tổng hợp đánh giá bằng AI...';
  
  try {
    const strengths = $('inpStrengths')?.value || "";
    const improvements = $('inpImprovements')?.value || "";
    
    // Build ratings summary
    let ratingsText = '';
    CRITERIA.forEach(criterion => {
      const rating = selectedRatings[criterion.id];
      const comment = criterion.ratings[rating];
      const shortName = criterion.name.replace('[COD] ', '');
      ratingsText += `- ${shortName}: ${rating}/5 - ${comment}\n`;
    });
    
    // Build session requirements summary
    let requirementsText = '';
    if (sessionRequirements.length > 0) {
      requirementsText = '\nYÊU CẦU BUỔI HỌC:\n';
      sessionRequirements.forEach((req, index) => {
        const rating = sessionRequirementsRatings[index];
        requirementsText += `- ${req}: ${rating}/5\n`;
      });
    }
    
    const prompt = `Tạo nhận xét tổng hợp cho học viên ${selectedStudentName} - Lớp ${selectedClassName} - Buổi ${selectedSessionNum}/14

ĐÁNH GIÁ TIÊU CHÍ CHUNG:
${ratingsText}
${requirementsText}
${strengths ? `ĐIỂM MẠNH: ${strengths}` : ''}
${improvements ? `CẦN CẢI THIỆN: ${improvements}` : ''}

YÊU CẦU:
- Viết 4-6 đầu dòng ngắn gọn, súc tích
- KHÔNG có lời chào, lời kết, lời văn xáo rỗng
- ĐI THẲNG VÀO ĐÁNH GIÁ
- Mỗi dòng 10-15 từ, tổng hợp từ các tiêu chí trên
- Format: Mỗi dòng bắt đầu bằng "Học viên..." hoặc "Có...", "Cần..."

VÍ DỤ FORMAT:
Học viên đi học đúng giờ, thái độ học tập tốt
Có tiến bộ, tập trung nghe giảng hơn
Cần luyện tập thêm để hoàn thiện khả năng lập trình

CHỈ VIẾT NHẬN XÉT, KHÔNG LỜI THỪA:`;

    console.log('📤 Sending to Gemini 2.5 Flash...');
    const feedback = await callGeminiAPI(prompt);
    
    if (!feedback || feedback.trim().length < 50) {
      throw new Error('Feedback quá ngắn hoặc bị lỗi. Vui lòng thử lại!');
    }
    
    console.log('✅ Generated feedback:', feedback.length, 'characters');
    
    if (txt) txt.value = feedback;
    if (area) area.scrollIntoView({ behavior: 'smooth' });
    
  } catch (error) {
    console.error('❌ Error:', error);
    if (txt) {
      txt.value = `❌ Lỗi khi tạo feedback: ${error.message}\n\nVui lòng thử lại sau hoặc kiểm tra console (F12).`;
    }
    showToast('error', `Không thể tạo feedback: ${error.message}`);
  } finally {
    btn.textContent = originalText;
    btn.disabled = false;
  }
});

/* Save to History */
safeAddListener($('btnSaveToHistory'), 'click', async () => {
  const txt = $('aiTextarea');
  if (!txt || !txt.value) {
    showToast('error', 'Feedback trống!');
    return;
  }
  
  if (!selectedClassId || !selectedStudentId) {
    showToast('error', 'Thiếu thông tin lớp hoặc học sinh!');
    return;
  }
  
  const btn = $('btnSaveToHistory');
  const orig = btn.textContent;
  btn.textContent = 'Đang lưu...';
  btn.disabled = true;
  
  try {
    const strengths = $('inpStrengths')?.value || "";
    const improvements = $('inpImprovements')?.value || "";
    
  await addDoc(collection(db, "feedbacks"), {
    uid: auth.currentUser.uid,
    classId: selectedClassId,
    className: selectedClassName || "Unknown",
    studentId: selectedStudentId,
    studentName: selectedStudentName || "Unknown",
    content: txt.value,
    ratings: selectedRatings,           // ← Đã lưu ratings của 7 tiêu chí
    sessionRequirementsRatings: sessionRequirementsRatings, // ← Đã lưu ratings yêu cầu buổi học
    sessionRequirements: sessionRequirements, // ← Đã lưu danh sách yêu cầu
    strengths: strengths,
    improvements: improvements,
    session: selectedSessionId || null,
    sessionNumber: selectedSessionNum || null,
    createdAt: new Date(),
    type: "AI Generated with Ratings + Session Requirements"
  });
    
    showToast('success', '✅ Đã lưu thành công!');

  } catch (err) {
    showToast('error', `Lỗi: ${err.message}`);
    console.error(err);
    btn.textContent = orig;
    btn.disabled = false;
  }
});

/* Navigation */
safeAddListener(btnNext, 'click', async () => {
  if (currentStep === 1) {
    if (!selectedClassId) {
      showToast('warn', 'Vui lòng chọn lớp!');
      return;
    }
    currentStep = 2;
    renderSessionSelection();
  } else if (currentStep === 2) {
    if (!selectedSessionNum) {
      showToast('warn', 'Vui lòng chọn buổi học!');
      return;
    }
    currentStep = 3;
  } else if (currentStep === 3) {
    strengthsInput = $('inpStrengths')?.value || "";
    improvementsInput = $('inpImprovements')?.value || "";
    
    currentStep = 4;
    await fetchStudents();
  }
  updateWizardUI();
});

safeAddListener(btnPrev, 'click', () => {
  if (currentStep === 4) currentStep = 3;
  else if (currentStep === 3) currentStep = 2;
  else if (currentStep === 2) currentStep = 1;
  updateWizardUI();
});

function updateWizardUI() {
  document.querySelectorAll('.step-content').forEach(s => s.classList.add('hidden'));
  const el = $(`step${currentStep}`);
  if (el) el.classList.remove('hidden');
  
  document.querySelectorAll('.step-indicator').forEach(ind => {
    const step = parseInt(ind.dataset.step, 10);
    if (step <= currentStep) ind.classList.add('active');
    else ind.classList.remove('active');
  });
  
  if (btnPrev) btnPrev.classList.toggle('hidden', currentStep === 1);
  
  if (btnNext) {
    if (currentStep === 4) {
      btnNext.classList.add('hidden');
    } else {
      btnNext.classList.remove('hidden');
      btnNext.textContent = "Next";
      
      if (currentStep === 1) btnNext.disabled = !selectedClassId;
      else if (currentStep === 2) btnNext.disabled = !selectedSessionNum;
      else btnNext.disabled = false;
    }
  }
}

/* Initialize */
document.addEventListener('DOMContentLoaded', () => {
  console.log('🚀 Feedback Rating System loaded');
  currentStep = 1;
  document.querySelectorAll('.step-content').forEach(s => s.classList.add('hidden'));
  const s1 = $('step1');
  if (s1) s1.classList.remove('hidden');
  
  document.querySelectorAll('.step-indicator').forEach(ind => ind.classList.remove('active'));
  const first = document.querySelector('.step-indicator[data-step="1"]');
  if (first) first.classList.add('active');
  
  renderSessionSelection();
  updateWizardUI();
});