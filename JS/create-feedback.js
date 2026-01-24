// JS/create-feedback.js — Hệ thống đánh giá với tiêu chí + AI tổng hợp
import { collection, getDocs, doc, setDoc, addDoc, query, where } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { db, auth } from "./common/firebase_config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

console.log("create-feedback.js loaded - Rating System with AI");

/* GEMINI API */
const GEMINI_API_KEY = "AIzaSyClDXni1vpzGlgavky0fsvKwG4F1cM1gUw";
const GEMINI_API_URL = "https://generativelanguage.googleapis.com/v1/models/gemini-2.5-flash:generateContent";

/* TIÊU CHÍ ĐÁNH GIÁ VÀ NHẬN XÉT MẪU */
const CRITERIA = [
  {
    id: 'communication',
    name: '[COD] Kỹ năng giao tiếp, hợp tác',
    ratings: {
      1: 'Học viên cần cải thiện nhiều về kỹ năng giao tiếp và làm việc nhóm',
      2: 'Học viên còn hạn chế trong việc giao tiếp và làm việc nhóm',
      3: 'Học viên có khả năng giao tiếp và làm việc nhóm ở mức cơ bản',
      4: 'Học viên có tinh thần tích cực khi thực hiện thảo luận, tương tác với Giáo viên. Học viên biết quan tâm đến bạn bè, chia sẻ ý tưởng và không ngại thuyết trình trước lớp nhưng trình bày còn chưa mạch lạc',
      5: 'Học viên thể hiện xuất sắc kỹ năng giao tiếp và làm việc nhóm'
    }
  },
  {
    id: 'problem_solving',
    name: '[COD] Kỹ năng giải quyết vấn đề',
    ratings: {
      1: 'Học viên gặp nhiều khó khăn trong việc giải quyết vấn đề',
      2: 'Học viên cần hỗ trợ nhiều để giải quyết vấn đề',
      3: 'Học viên biết cách chia vấn đề lớn thành các vấn đề nhỏ hơn và lần lượt giải quyết. Học viên tìm ra được giải pháp cải thiện qua việc thử nghiệm liên tục và dần hoàn thiện sản phẩm',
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
      4: 'Tốc độ sử dụng chuột/bàn phím tốt, Học viên đã biết gõ phím 2 tay, ở tốc độ vừa phải. Học viên tìm kiếm thông tin trực tuyến, sử dụng email để đăng nhập vào các công cụ hỗ trợ xây dựng dự án và vận dụng các nguyên tắc về an toàn trên không gian mạng',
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
      4: 'Học viên chú ý lắng nghe bài giảng tốt, giáo viên ít phải nhắc nhở. Học viên chấp hành tốt các quy định, nội quy lớp học',
      5: 'Học viên thể hiện thái độ học tập xuất sắc'
    }
  },
  {
    id: 'computational_thinking',
    name: '[COD] Tư duy máy tính, tư duy thuật toán',
    ratings: {
      1: 'Học viên cần phát triển nhiều hơn về tư duy logic',
      2: 'Học viên cần hỗ trợ để phát triển tư duy thuật toán',
      3: 'Học viên tìm ra được logic chung trong quá trình phân tích vấn đề và nhận thấy được tính kế thừa, tận suất lặp lại khi sử dụng câu lệnh. Học viên mô tả được thuật toán thành ngôn ngữ code tương ứng',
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
      3: 'Học viên nắm được hết các kiến thức cơ bản nhưng còn hay quên, mất nhiều thời gian để ghi nhớ và cần ôn tập thêm',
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
      3: 'Học viên có những ý tưởng cá nhân để giải quyết vấn đề tuy nhiên chưa có tính ứng dụng và tính thuyết phục cao. Hình thành ý tưởng xây dựng dự án riêng, mang màu sắc cá nhân nhưng chưa đủ hấp dẫn',
      4: 'Học viên có tư duy sáng tạo tốt',
      5: 'Học viên thể hiện tư duy sáng tạo vượt trội'
    }
  }
];

/* STATE */
let currentStep = 1;
let selectedClassId = null;
let selectedClassName = "";
let selectedStudentId = null;
let selectedStudentName = "";
let selectedSessionNum = null;
let selectedSessionId = null;
let selectedRatings = {}; // {criterion_id: rating_level}
let strengthsInput = "";
let improvementsInput = "";

/* DOM helpers */
const $ = id => document.getElementById(id);
const btnNext = $('btnNext');
const btnPrev = $('btnPrev');
function safeAddListener(el, evt, fn) { if (!el) return; el.addEventListener(evt, fn); }

/* Auth */
onAuthStateChanged(auth, (user) => {
  if (user) {
    fetchClasses(user.uid);
    renderSessionSelection();
    updateWizardUI();
  } else {
    window.location.href = "login.html";
  }
});

/* STEP 1: fetch classes */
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
  
  // Reset student selection and hide rating section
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
      div.onclick = () => {
        document.querySelectorAll('#studentList .selection-card').forEach(c => c.classList.remove('selected'));
        div.classList.add('selected');
        selectedStudentId = docSnap.id;
        selectedStudentName = data.name || "";
        
        // Update student label
        const label = $('selectedStudentLabel');
        if (label) label.textContent = selectedStudentName;
        
        // Show rating section and render criteria
        const ratingSection = $('ratingSection');
        if (ratingSection) {
          ratingSection.classList.remove('hidden');
          ratingSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        
        // Reset ratings for new student
        selectedRatings = {};
        renderRatingCriteria();
      };
      list.appendChild(div);
    });
  } catch (err) {
    console.error('fetchStudents error', err);
    list.innerHTML = `<p>Error loading students: ${err.message}</p>`;
  }
}

/* Render rating criteria */
function renderRatingCriteria() {
  const container = $('criteriaContainer');
  if (!container) return;
  
  container.innerHTML = '';
  
  CRITERIA.forEach(criterion => {
    const criterionDiv = document.createElement('div');
    criterionDiv.className = 'criterion-item';
    criterionDiv.style.cssText = 'margin-bottom: 30px; padding: 20px; background: #f9fafb; border-radius: 8px; border: 1px solid #e5e7eb;';
    
    // Criterion name
    const nameDiv = document.createElement('div');
    nameDiv.style.cssText = 'font-weight: 600; margin-bottom: 15px; color: #1f2937;';
    nameDiv.textContent = criterion.name;
    criterionDiv.appendChild(nameDiv);
    
    // Rating buttons 1-5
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
        renderRatingCriteria(); // Re-render to update selection
        showRatingComment(criterion, i);
      };
      
      ratingDiv.appendChild(btn);
    }
    
    criterionDiv.appendChild(ratingDiv);
    
    // Comment area for selected rating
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
          maxOutputTokens: 1800,
        }
      })
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`API Error: ${errorData.error?.message || response.statusText}`);
    }

    const data = await response.json();
    console.log('🔍 API Response:', data);
    
    if (data.candidates && data.candidates[0]) {
      const candidate = data.candidates[0];
      
      // Check if response was truncated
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
    alert("Vui lòng chọn học sinh!");
    return;
  }
  
  // Check if all criteria are rated
  const unratedCriteria = CRITERIA.filter(c => !selectedRatings[c.id]);
  if (unratedCriteria.length > 0) {
    alert(`Vui lòng đánh giá đầy đủ tất cả tiêu chí!\n\nChưa đánh giá: ${unratedCriteria.map(c => c.name).join(', ')}`);
    return;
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
    // Get strengths and improvements
    const strengths = $('inpStrengths')?.value || "";
    const improvements = $('inpImprovements')?.value || "";
    
    // Build compact ratings summary
    let ratingsText = '';
    CRITERIA.forEach(criterion => {
      const rating = selectedRatings[criterion.id];
      const comment = criterion.ratings[rating];
      // Shorten criterion name
      const shortName = criterion.name.replace('[COD] ', '');
      ratingsText += `- ${shortName}: ${rating}/5 - ${comment}\n`;
    });
    
    const prompt = `Tạo nhận xét tổng hợp cho học viên ${selectedStudentName} - Lớp ${selectedClassName} - Buổi ${selectedSessionNum}/14

ĐÁNH GIÁ:
${ratingsText}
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
    console.log('📝 Prompt length:', prompt.length);
    const feedback = await callGeminiAPI(prompt);
    
    // Validate feedback length
    if (!feedback || feedback.trim().length < 50) {
      throw new Error('Feedback quá ngắn hoặc bị lỗi. Vui lòng thử lại!');
    }
    
    console.log('✅ Generated feedback:', feedback.length, 'characters');
    
    if (txt) txt.value = feedback;
    if (area) area.scrollIntoView({ behavior: 'smooth' });
    
  } catch (error) {
    console.error('❌ Error:', error);
    if (txt) {
      txt.value = `❌ Lỗi khi tạo feedback: ${error.message}\n\n📌 Nguyên nhân có thể:\n- API key hết hạn hoặc không hợp lệ\n- Kết nối mạng không ổn định\n- API Gemini đang quá tải\n\n💡 Vui lòng thử lại sau vài giây hoặc kiểm tra console (F12) để xem chi tiết lỗi.`;
    }
    alert(`⚠️ Không thể tạo feedback!\n\nLỗi: ${error.message}\n\nVui lòng kiểm tra console (F12) để biết thêm chi tiết.`);
  } finally {
    btn.textContent = originalText;
    btn.disabled = false;
  }
});

/* Save to History */
safeAddListener($('btnSaveToHistory'), 'click', async () => {
  const txt = $('aiTextarea');
  if (!txt || !txt.value) {
    alert("Feedback trống!");
    return;
  }
  
  if (!selectedClassId || !selectedStudentId) {
    alert("Thiếu thông tin lớp hoặc học sinh!");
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
      ratings: selectedRatings,
      strengths: strengths,
      improvements: improvements,
      session: selectedSessionId || null,
      sessionNumber: selectedSessionNum || null,
      createdAt: new Date(),
      type: "AI Generated with Ratings"
    });
    
    alert('✅ Đã lưu thành công!');
    window.location.href = 'history.html';
  } catch (err) {
    alert(`Lỗi: ${err.message}`);
    console.error(err);
    btn.textContent = orig;
    btn.disabled = false;
  }
});

/* Navigation */
safeAddListener(btnNext, 'click', async () => {
  if (currentStep === 1) {
    if (!selectedClassId) {
      alert("Vui lòng chọn lớp!");
      return;
    }
    currentStep = 2;
    renderSessionSelection();
  } else if (currentStep === 2) {
    if (!selectedSessionNum) {
      alert("Vui lòng chọn buổi học!");
      return;
    }
    currentStep = 3;
  } else if (currentStep === 3) {
    // Save strengths and improvements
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