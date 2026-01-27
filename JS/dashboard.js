// FILE: JS/dashboard.js
// CHỨC NĂNG DUY NHẤT: load số liệu dashboard

import {
  collection,
  query,
  where,
  getDocs,
  getCountFromServer,
  doc,
  getDoc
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

// === AUTH CHECK WITH ROLE ===
onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "login.html";
    return;
  }

  // Hiển thị lời chào
  const displayName = user.displayName || user.email.split('@')[0];
  if (userNameDisplay) {
    userNameDisplay.innerHTML = `Welcome back, ${displayName}! 👋`;
  }

  // Đọc role từ users/{uid}
  let role = 'mentor';
  try {
    const userDoc = await getDoc(doc(db, "users", user.uid));
    if (userDoc.exists()) {
      role = userDoc.data().role || 'mentor';
    }
  } catch (err) {
    console.error("Failed to read user role:", err);
  }

  // Gọi loader với uid và role
  loadDashboardStats(user.uid, role);
});

// === LOAD DASHBOARD STATS WITH ADMIN/MENTOR SUPPORT ===
async function loadDashboardStats(uid, role = 'mentor') {
  try {
    const isAdmin = role === 'admin';

    // --- TOTAL CLASSES count ---
    const classesQuery = isAdmin
      ? collection(db, "classes")
      : query(collection(db, "classes"), where("mentors", "array-contains", uid));
    
    const classCount = await getCountFromServer(classesQuery);
    if (statClasses) statClasses.innerText = classCount.data().count;

    // --- TOTAL FEEDBACKS count ---
    const feedbackQuery = isAdmin
      ? collection(db, "feedbacks")
      : query(collection(db, "feedbacks"), where("uid", "==", uid));
    
    const feedbackCount = await getCountFromServer(feedbackQuery);
    if (statFeedbacks) statFeedbacks.innerText = feedbackCount.data().count;

    // --- THIS WEEK (feedbacks last 7 days) ---
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    
    try {
      const weekQuery = isAdmin
        ? query(collection(db, "feedbacks"), where("createdAt", ">=", sevenDaysAgo))
        : query(
            collection(db, "feedbacks"),
            where("uid", "==", uid),
            where("createdAt", ">=", sevenDaysAgo)
          );
      
      const weekCount = await getCountFromServer(weekQuery);
      if (statWeek) statWeek.innerText = weekCount.data().count;
    } catch (error) {
      console.warn("Week query error:", error);
      if (statWeek) statWeek.innerText = "-";
    }

    // --- TOTAL STUDENTS (sum students subcollections for classes in scope) ---
    const classSnap = await getDocs(classesQuery);
    const classDocs = classSnap.docs || [];

    // Prepare per-class arrays for charts
    const labels = [];
    const studentsPerClass = [];
    const feedbacksPerClass = [];

    // Count students per class
    const studentCountPromises = classDocs.map(docSnap =>
      getCountFromServer(collection(db, "classes", docSnap.id, "students"))
    );
    
    const studentCountsRes = await Promise.all(studentCountPromises);
    const totalStudents = studentCountsRes.reduce((sum, r) => sum + (r.data().count || 0), 0);
    
    if (statStudents) statStudents.innerText = totalStudents;

    // Count feedbacks per class
    const feedbackCountPromises = classDocs.map(docSnap => {
      const feedbackQueryForClass = isAdmin
        ? query(collection(db, "feedbacks"), where("classId", "==", docSnap.id))
        : query(
            collection(db, "feedbacks"),
            where("classId", "==", docSnap.id),
            where("uid", "==", uid)
          );
      
      return getCountFromServer(feedbackQueryForClass)
        .then(r => ({
          id: docSnap.id,
          name: docSnap.data()?.name || docSnap.id,
          feedbackCount: r.data().count || 0
        }));
    });

    const feedbackCountsRes = await Promise.all(feedbackCountPromises);

    // Fill labels & arrays
    classDocs.forEach((docSnap, idx) => {
      const name = docSnap.data()?.name || docSnap.id;
      labels.push(name.length > 18 ? name.slice(0, 18) + "…" : name);
      studentsPerClass.push(studentCountsRes[idx].data().count || 0);
      
      const fbObj = feedbackCountsRes.find(f => f.id === docSnap.id);
      feedbacksPerClass.push(fbObj ? fbObj.feedbackCount : 0);
    });

    // --- RENDER CHARTS ---
    // Ensure Chart.js is loaded in dashboards.html via CDN:
    // <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
    
    try {
      // Destroy old charts if they exist
      if (window._studentsChart) {
        window._studentsChart.destroy();
        window._studentsChart = null;
      }
      if (window._feedbacksChart) {
        window._feedbacksChart.destroy();
        window._feedbacksChart = null;
      }

      const ctxStudents = document.getElementById('chartStudentsPerClass')?.getContext('2d');
      const ctxFeedbacks = document.getElementById('chartFeedbacksPerClass')?.getContext('2d');

      // Students per class chart
      if (ctxStudents && labels.length > 0) {
        window._studentsChart = new Chart(ctxStudents, {
          type: 'bar',
          data: {
            labels: labels,
            datasets: [{
              label: 'Students',
              data: studentsPerClass,
              backgroundColor: 'rgba(54, 162, 235, 0.7)',
              borderColor: 'rgba(54, 162, 235, 1)',
              borderWidth: 1
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              title: {
                display: true,
                text: 'Students per Class'
              }
            },
            scales: {
              y: {
                beginAtZero: true,
                ticks: { precision: 0 }
              }
            }
          }
        });
      }

      // Feedbacks per class chart
      if (ctxFeedbacks && labels.length > 0) {
        window._feedbacksChart = new Chart(ctxFeedbacks, {
          type: 'bar',
          data: {
            labels: labels,
            datasets: [{
              label: 'Feedbacks',
              data: feedbacksPerClass,
              backgroundColor: 'rgba(255, 99, 132, 0.7)',
              borderColor: 'rgba(255, 99, 132, 1)',
              borderWidth: 1
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              title: {
                display: true,
                text: 'Feedbacks per Class'
              }
            },
            scales: {
              y: {
                beginAtZero: true,
                ticks: { precision: 0 }
              }
            }
          }
        });
      }
    } catch (chartErr) {
      console.warn("Chart render error:", chartErr);
    }

  } catch (err) {
    console.error("Dashboard load error:", err);
  }
}