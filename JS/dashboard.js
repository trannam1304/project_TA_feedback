// FILE: JS/dashboard.js
// CHỨC NĂNG DUY NHẤT: load số liệu dashboard

import {
  collection,
  query,
  where,
  getDocs,
  getCountFromServer
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { auth, db } from "./common/firebase_config.js";

// DOM
const userNameDisplay = document.getElementById('welcomeMsg');
const statClasses = document.getElementById('statClasses');
const statStudents = document.getElementById('statStudents');
const statFeedbacks = document.getElementById('statFeedbacks');
const statWeek = document.getElementById('statWeek');

// Elements for mobile sidebar toggle (may be null on desktop)
const btnToggleSidebar = document.getElementById('btnToggleSidebar');
const sidebarEl = document.getElementById('sidebar');
const mobileOverlay = document.getElementById('mobileOverlay');

/* --- Mobile sidebar behavior --- */
if (btnToggleSidebar && sidebarEl && mobileOverlay) {
  btnToggleSidebar.addEventListener('click', () => {
    const opened = sidebarEl.classList.toggle('open');
    btnToggleSidebar.setAttribute('aria-expanded', opened ? 'true' : 'false');
    mobileOverlay.classList.toggle('show', opened);
    mobileOverlay.classList.toggle('hidden', !opened);
  });

  mobileOverlay.addEventListener('click', () => {
    sidebarEl.classList.remove('open');
    btnToggleSidebar.setAttribute('aria-expanded', 'false');
    mobileOverlay.classList.remove('show');
    mobileOverlay.classList.add('hidden');
  });

  // close on Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      sidebarEl.classList.remove('open');
      btnToggleSidebar.setAttribute('aria-expanded', 'false');
      mobileOverlay.classList.remove('show');
      mobileOverlay.classList.add('hidden');
    }
  });
}

// === AUTH CHECK (GIỐNG HỆT CÁC FILE KHÁC) ===
onAuthStateChanged(auth, (user) => {
  if (!user) {
    window.location.href = "login.html";
    return;
  }

  // Hiển thị lời chào (CHỈ text, không xử lý avatar / logout)
  const displayName = user.displayName || user.email.split('@')[0];
  if (userNameDisplay) {
    userNameDisplay.innerHTML = `Welcome back, ${displayName}! 👋`;
  }

  loadDashboardStats(user.uid);
});

// === LOAD DASHBOARD STATS ===
async function loadDashboardStats(uid) {
  try {
    // A. TOTAL CLASSES
    const classQuery = query(
      collection(db, "classes"),
      where("uid", "==", uid)
    );
    const classCount = await getCountFromServer(classQuery);
    if (statClasses) statClasses.innerText = classCount.data().count;

    // B. TOTAL FEEDBACKS
    const feedbackQuery = query(
      collection(db, "feedbacks"),
      where("uid", "==", uid)
    );
    const feedbackCount = await getCountFromServer(feedbackQuery);
    if (statFeedbacks) statFeedbacks.innerText = feedbackCount.data().count;

    // C. THIS WEEK
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    try {
      const weekQuery = query(
        collection(db, "feedbacks"),
        where("uid", "==", uid),
        where("createdAt", ">=", sevenDaysAgo)
      );
      const weekCount = await getCountFromServer(weekQuery);
      if (statWeek) statWeek.innerText = weekCount.data().count;
    } catch {
      if (statWeek) statWeek.innerText = "-";
    }

    // D. TOTAL STUDENTS (tính từ sub-collection)
    const classSnap = await getDocs(classQuery);
    const countPromises = classSnap.docs.map(docSnap =>
      getCountFromServer(
        collection(db, "classes", docSnap.id, "students")
      ).then(r => r.data().count)
    );

    const results = await Promise.all(countPromises);
    const totalStudents = results.reduce((a, b) => a + b, 0);
    if (statStudents) statStudents.innerText = totalStudents;

  } catch (err) {
    console.error("Dashboard load error:", err);
  }
}