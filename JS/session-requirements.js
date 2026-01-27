// FILE: JS/session-requirements.js
// Quản lý yêu cầu từng buổi học theo loại lớp và level

import {
  collection,
  addDoc,
  getDocs,
  doc,
  deleteDoc,
  query,
  where,
  setDoc,
  getDoc,
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { auth, db } from "./common/firebase_config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

console.log("session-requirements.js loaded");

// ===== LEVELS BY TYPE - GIỐNG NHƯ TRONG CLASSES.JS =====
const LEVELS_BY_TYPE = {
  ROB: ["PREB", "PREA", "PREI", "ARMB", "ARMA", "ARMI"],
  S: ["Beginner", "Advanced", "Intensive"],
  G: ["Beginner", "Advanced", "Intensive"],
  PT: ["Beginner", "Advanced", "Intensive"],
  JS: ["Beginner", "Advanced", "Intensive"],
  CS: ["Beginner", "Advanced", "Intensive"],
};

const CLASS_TYPE_NAMES = {
  ROB: "Robotics",
  S: "Scratch",
  G: "GameMaker",
  PT: "App Producer",
  JS: "Web",
  CS: "Computer Sciences",
};

// ===== STATE =====
let selectedType = "";
let selectedLevel = "";
let selectedSession = null;

// ===== DOM ELEMENTS =====
// ===== TOAST & CONFIRM (GIỐNG classes / class-details) =====
function ensureToastContainer() {
  let c = document.getElementById("toastContainer");
  if (!c) {
    c = document.createElement("div");
    c.id = "toastContainer";
    c.className = "toast-container";
    document.body.appendChild(c);
  }
  return c;
}

function showToast(type = "info", message = "", duration = 4000) {
  const container = ensureToastContainer();
  const t = document.createElement("div");
  t.className = `toast ${type}`;
  t.innerHTML = `
    <div class="msg">${message}</div>
    <button class="btn-close" aria-label="Close">&times;</button>
  `;
  container.appendChild(t);

  t.querySelector(".btn-close").onclick = () => t.remove();
  if (duration > 0) setTimeout(() => t.remove(), duration);
}

function showConfirm(message = "") {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "confirm-overlay";
    overlay.innerHTML = `
      <div class="confirm-box">
        <p>${message.replace(/\n/g, "<br>")}</p>
        <div class="confirm-actions">
          <button class="btn btn-cancel">Hủy</button>
          <button class="btn btn-ok">Xác nhận</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    overlay.querySelector(".btn-cancel").onclick = () => {
      overlay.remove();
      resolve(false);
    };
    overlay.querySelector(".btn-ok").onclick = () => {
      overlay.remove();
      resolve(true);
    };
  });
}

const classTypeSelect = document.getElementById("classType");
const classLevelSelect = document.getElementById("classLevel");
const sessionGrid = document.getElementById("sessionGrid");
const requirementsSection = document.getElementById("requirementsSection");
const requirementsList = document.getElementById("requirementsList");
const btnSave = document.getElementById("btnSave");
const savedRequirementsList = document.getElementById("savedRequirementsList");
const pasteArea = document.getElementById("pasteArea");
const btnParse = document.getElementById("btnParse");

// ===== AUTH CHECK =====
// Chỉ admin được truy cập trang Session Requirements
onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "login.html";
    return;
  }

  try {
    const userDoc = await getDoc(doc(db, "users", user.uid));
    const role = userDoc.exists() ? userDoc.data().role || "mentor" : "mentor";

    if (role !== "admin") {
      showToast("error", "Chỉ admin mới được truy cập Session Requirements");
      setTimeout(() => {
        window.location.href = "dashboards.html";
      }, 1500);
      window.location.href = "dashboards.html";
      return;
    }

    // Admin: load all saved requirements
    loadSavedRequirements(null);
    renderSessionGrid();
  } catch (err) {
    console.error("Auth role error:", err);
    window.location.href = "login.html";
  }
});

// ===== UPDATE LEVELS KHI CHỌN TYPE =====
classTypeSelect.addEventListener("change", (e) => {
  selectedType = e.target.value;
  classLevelSelect.innerHTML = '<option value="">-- Chọn level --</option>';

  if (selectedType && LEVELS_BY_TYPE[selectedType]) {
    LEVELS_BY_TYPE[selectedType].forEach((level) => {
      const option = document.createElement("option");
      option.value = level;
      option.textContent = level;
      classLevelSelect.appendChild(option);
    });
  }

  // Reset level và session selection
  selectedLevel = "";
  selectedSession = null;
  requirementsSection.style.display = "none";

  // Clear selected session
  document
    .querySelectorAll(".session-btn")
    .forEach((btn) => btn.classList.remove("selected"));

  updateSaveButton();
});

// ===== UPDATE LEVEL =====
classLevelSelect.addEventListener("change", (e) => {
  selectedLevel = e.target.value;

  // Reset session selection
  selectedSession = null;
  requirementsSection.style.display = "none";

  // Clear selected session
  document
    .querySelectorAll(".session-btn")
    .forEach((btn) => btn.classList.remove("selected"));

  updateSaveButton();
});

// ===== RENDER SESSION GRID (1-14) =====
function renderSessionGrid() {
  sessionGrid.innerHTML = "";

  for (let i = 1; i <= 14; i++) {
    const btn = document.createElement("div");
    btn.className = "session-btn";
    btn.textContent = `Buổi ${i}`;
    btn.onclick = () => selectSession(i, btn);
    sessionGrid.appendChild(btn);
  }
}

// ===== SELECT SESSION =====
function selectSession(num, element) {
  if (!selectedType || !selectedLevel) {
    showToast('warn', 'Vui lòng chọn loại lớp và level trước');
    return;
  }

  document
    .querySelectorAll(".session-btn")
    .forEach((btn) => btn.classList.remove("selected"));
  element.classList.add("selected");
  selectedSession = num;

  requirementsSection.style.display = "block";

  // Load existing requirements for this session if any
  loadExistingRequirements();

  updateSaveButton();
}

// ===== LOAD EXISTING REQUIREMENTS FOR EDITING =====
async function loadExistingRequirements() {
  if (!selectedType || !selectedLevel || !selectedSession) return;

  try {
    const docId = `${selectedType}_${selectedLevel}_${selectedSession}`;
    const docRef = doc(db, "sessionRequirements", docId);
    const docSnap = await getDoc(docRef);

    if (docSnap.exists()) {
      const data = docSnap.data();
      const requirements = data.requirements || [];

      // Clear existing inputs
      requirementsList.innerHTML = "";

      // Render existing requirements
      if (requirements.length > 0) {
        requirements.forEach((req, index) => {
          addRequirementInput(req);
        });
      } else {
        // Add one empty input
        addRequirementInput();
      }
    } else {
      // No existing requirements, start with one empty input
      requirementsList.innerHTML = "";
      addRequirementInput();
    }

    // Clear paste area
    pasteArea.value = "";
  } catch (error) {
    console.error("Error loading existing requirements:", error);
    requirementsList.innerHTML = "";
    addRequirementInput();
  }
}

// ===== PARSE PASTED TEXT =====
btnParse.addEventListener("click", () => {
  const text = pasteArea.value.trim();

  if (!text) {
    showToast('warn', 'Vui lòng paste danh sách yêu cầu');
    return;
  }

  // Split by newlines and filter empty lines
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => {
      // Remove leading dashes, bullets, or numbers
      return line
        .replace(/^[-•*]\s*/, "")
        .replace(/^\d+\.\s*/, "")
        .trim();
    })
    .filter((line) => line.length > 0);

  if (lines.length === 0) {
    showToast('error', 'Không tìm thấy yêu cầu hợp lệ');
    return;
  }

  // Clear existing inputs
  requirementsList.innerHTML = "";

  // Add each line as a requirement
  lines.forEach((line) => {
    addRequirementInput(line);
  });

  // Clear paste area
  pasteArea.value = "";

  // Show success message
  showToast('success', `Đã thêm ${lines.length} yêu cầu`, 2000);
});

// ===== ADD REQUIREMENT INPUT =====
window.addRequirementInput = function (value = "") {
  const list = requirementsList;
  const item = document.createElement("div");
  item.className = "requirement-item";

  const input = document.createElement("input");
  input.type = "text";
  input.placeholder = "Nhập yêu cầu...";
  input.className = "requirement-input";
  input.value = value;

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.textContent = "Xóa";
  deleteBtn.onclick = function () {
    removeRequirement(this);
  };

  // Hide delete button if it's the first and only input
  if (list.children.length === 0) {
    deleteBtn.style.display = "none";
  }

  item.appendChild(input);
  item.appendChild(deleteBtn);
  list.appendChild(item);

  // Show delete buttons for all items if there's more than one
  updateDeleteButtons();
};

// ===== REMOVE REQUIREMENT =====
window.removeRequirement = function (button) {
  const list = requirementsList;

  // Don't allow removing if it's the last one
  if (list.children.length <= 1) {
    showToast('warn', 'Phải có ít nhất 1 yêu cầu');

    return;
  }

  button.parentElement.remove();
  updateDeleteButtons();
};

// ===== UPDATE DELETE BUTTONS VISIBILITY =====
function updateDeleteButtons() {
  const items = requirementsList.querySelectorAll(".requirement-item");
  items.forEach((item, index) => {
    const deleteBtn = item.querySelector("button");
    if (deleteBtn) {
      deleteBtn.style.display = items.length > 1 ? "inline-block" : "none";
    }
  });
}

// ===== UPDATE SAVE BUTTON STATE =====
function updateSaveButton() {
  btnSave.disabled = !(selectedType && selectedLevel && selectedSession);
}

// ===== SAVE REQUIREMENTS =====
btnSave.addEventListener("click", async () => {
  if (!selectedType || !selectedLevel || !selectedSession) {
    showToast('error', 'Vui lòng chọn đầy đủ loại lớp, level và buổi học');
    return;
  }

  const inputs = document.querySelectorAll(".requirement-input");
  const requirements = [];

  inputs.forEach((input) => {
    const value = input.value.trim();
    if (value) {
      requirements.push(value);
    }
  });

  if (requirements.length === 0) {
    showToast('error', 'Vui lòng nhập ít nhất 1 yêu cầu');
    return;
  }

  btnSave.textContent = "Đang lưu...";
  btnSave.disabled = true;

  try {
    const docId = `${selectedType}_${selectedLevel}_${selectedSession}`;

    const typeName = CLASS_TYPE_NAMES[selectedType] || selectedType;

    await setDoc(doc(db, "sessionRequirements", docId), {
      type: selectedType,
      typeName: typeName,
      level: selectedLevel,
      session: selectedSession,
      requirements: requirements,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    showToast('success', 'Đã lưu session requirements thành công!');

    // Reset form
    resetForm();

    // Reload saved requirements list
    loadSavedRequirements(null); // Admin load tất cả
  } catch (error) {
    console.error("Error saving:", error);
    showToast('error', 'Lỗi khi lưu: ' + error.message);
  } finally {
    btnSave.textContent = "💾 Lưu yêu cầu";
    updateSaveButton();
  }
});

// ===== RESET FORM =====
function resetForm() {
  // Reset selections
  classTypeSelect.value = "";
  classLevelSelect.innerHTML = '<option value="">-- Chọn level --</option>';

  selectedType = "";
  selectedLevel = "";
  selectedSession = null;

  // Clear session selection
  document
    .querySelectorAll(".session-btn")
    .forEach((btn) => btn.classList.remove("selected"));

  // Hide requirements section
  requirementsSection.style.display = "none";

  // Reset requirements list
  requirementsList.innerHTML = "";
  addRequirementInput();

  // Clear paste area
  pasteArea.value = "";
}

// ===== LOAD SAVED REQUIREMENTS =====
async function loadSavedRequirements(userId) {
  savedRequirementsList.innerHTML =
    '<p style="color: #6b7280;">Đang tải...</p>';

  try {
    let snapshot;
    if (userId) {
      const q = query(
        collection(db, "sessionRequirements"),
        where("uid", "==", userId),
      );
      snapshot = await getDocs(q);
    } else {
      // Admin: load tất cả session requirements
      snapshot = await getDocs(collection(db, "sessionRequirements"));
    }

    if (snapshot.empty) {
      savedRequirementsList.innerHTML =
        '<p style="color: #6b7280;">Chưa có yêu cầu nào được lưu.</p>';
      return;
    }

    savedRequirementsList.innerHTML = "";

    // Sort by type, level, session
    const allRequirements = [];
    snapshot.forEach((docSnap) => {
      allRequirements.push({
        id: docSnap.id,
        data: docSnap.data(),
      });
    });

    // Sort
    allRequirements.sort((a, b) => {
      if (a.data.type !== b.data.type) {
        return a.data.type.localeCompare(b.data.type);
      }
      if (a.data.level !== b.data.level) {
        return a.data.level.localeCompare(b.data.level);
      }
      return a.data.session - b.data.session;
    });

    // Render sorted list
    allRequirements.forEach(({ id, data }) => {
      const card = document.createElement("div");
      card.className = "saved-card";

      const requirementsList = data.requirements
        .map((req) => `<li>${req}</li>`)
        .join("");
      const typeName =
        data.typeName || CLASS_TYPE_NAMES[data.type] || data.type;

      // Hiển thị uid nếu có
      const uidDisplay = data.uid
        ? `<span style="color: #6b7280; font-size: 12px; margin-left: 8px;">👤 ${data.uid.substring(0, 8)}...</span>`
        : "";

      card.innerHTML = `
                <div class="saved-card-header">
                    <div class="saved-card-title">
                        <span style="background: #8B5CF6; color: white; padding: 4px 12px; border-radius: 6px; font-size: 12px; margin-right: 8px;">${data.type}</span>
                        ${typeName} - ${data.level} - Buổi ${data.session}
                        ${uidDisplay}
                    </div>
                    <div>
                        <button class="btn-edit-saved" onclick="editRequirement('${id}', '${data.type}', '${data.level}', ${data.session})" style="background: #3b82f6; color: white; padding: 6px 12px; border: none; border-radius: 6px; cursor: pointer; margin-right: 8px; font-size: 14px;">✏️ Sửa</button>
                        <button class="btn-delete-saved" onclick="deleteRequirement('${id}')">🗑️ Xóa</button>
                    </div>
                </div>
                <ol class="saved-card-requirements">
                    ${requirementsList}
                </ol>
            `;

      savedRequirementsList.appendChild(card);
    });
  } catch (error) {
    console.error("Error loading:", error);
    savedRequirementsList.innerHTML =
      '<p style="color: #ef4444;">Lỗi tải dữ liệu</p>';
  }
}

// ===== EDIT REQUIREMENT =====
window.editRequirement = function (docId, type, level, session) {
  // Scroll to top
  window.scrollTo({ top: 0, behavior: "smooth" });

  // Set type
  classTypeSelect.value = type;
  selectedType = type;

  // Trigger change to load levels
  const changeEvent = new Event("change");
  classTypeSelect.dispatchEvent(changeEvent);

  // Wait a bit for levels to load
  setTimeout(() => {
    // Set level
    classLevelSelect.value = level;
    selectedLevel = level;

    // Select session
    const sessionBtns = document.querySelectorAll(".session-btn");
    sessionBtns.forEach((btn, index) => {
      if (index + 1 === session) {
        btn.click();
      }
    });

    updateSaveButton();
  }, 100);
};

// ===== DELETE REQUIREMENT =====
window.deleteRequirement = async function(docId) {
  const ok = await showConfirm(
    'Bạn có chắc chắn muốn xóa session requirement này?'
  );
  if (!ok) return;

  try {
    await deleteDoc(doc(db, "sessionRequirements", docId));
    showToast('success', 'Đã xóa session requirement');
    loadSavedRequirements(null);
  } catch (error) {
    console.error(error);
    showToast('error', 'Lỗi khi xóa session requirement');
  }
};

// ===== INITIALIZE =====
document.addEventListener("DOMContentLoaded", () => {
  console.log("🚀 Session Requirements page loaded");

  // Initialize with one empty requirement input
  addRequirementInput();
});
