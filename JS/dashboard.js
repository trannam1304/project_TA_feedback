import {
    getFirestore, collection, query, where, getDocs, getCountFromServer, Timestamp
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { auth, db } from "./common/firebase_config.js";

// DOM Elements
const userNameDisplay = document.querySelector('.welcome-text h1'); // Chỗ hiển thị "Welcome back!"
const statClasses = document.getElementById('statClasses');
const statStudents = document.getElementById('statStudents');
const statFeedbacks = document.getElementById('statFeedbacks');
const statWeek = document.getElementById('statWeek');

// --- MAIN LOGIC ---
onAuthStateChanged(auth, (user) => {
    if (user) {
        // 1. Hiển thị tên user
        // Nếu user có displayName thì hiện, không thì hiện email, cắt lấy phần trước @
        const displayName = user.displayName || user.email.split('@')[0];
        // Giữ lại icon vẫy tay 👋
        if (userNameDisplay) userNameDisplay.innerHTML = `Welcome back, ${displayName}! 👋`;

        // 2. Tải số liệu thống kê
        loadDashboardStats(user.uid);
    } else {
        window.location.href = "login.html";
    }
});

async function loadDashboardStats(uid) {
    try {
        // --- A. ĐẾM SỐ LỚP HỌC (TOTAL CLASSES) ---
        // Query: Lấy tất cả lớp của user hiện tại
        const classesQuery = query(collection(db, "classes"), where("uid", "==", uid));

        // Dùng getCountFromServer để đếm nhanh
        const classSnapshot = await getCountFromServer(classesQuery);
        const totalClasses = classSnapshot.data().count;

        // Cập nhật UI
        if (statClasses) statClasses.innerText = totalClasses;


        // --- B. ĐẾM SỐ FEEDBACK (TOTAL FEEDBACKS) ---
        const feedbackColl = collection(db, "feedbacks");
        const feedbackQuery = query(feedbackColl, where("uid", "==", uid));

        const feedbackSnapshot = await getCountFromServer(feedbackQuery);
        const totalFeedbacks = feedbackSnapshot.data().count;

        if (statFeedbacks) statFeedbacks.innerText = totalFeedbacks;


        // --- C. ĐẾM FEEDBACK TUẦN NÀY (THIS WEEK) ---
        // Tính thời gian cách đây 7 ngày
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

        const weekQuery = query(
            feedbackColl,
            where("uid", "==", uid),
            where("createdAt", ">=", sevenDaysAgo) // Lọc những bài tạo sau ngày này
        );

        // Lưu ý: Query này cần Composite Index (UID + createdAt). 
        // Nếu lỗi, bạn check console và tạo index như bài trước.
        try {
            const weekSnapshot = await getCountFromServer(weekQuery);
            if (statWeek) statWeek.innerText = weekSnapshot.data().count;
        } catch (err) {
            console.warn("Chưa tạo Index cho This Week, hiển thị tạm 0");
            if (statWeek) statWeek.innerText = "-";
        }


        // --- D. ĐẾM TỔNG HỌC SINH (TOTAL STUDENTS) ---
        // *Khó nhất*: Vì học sinh nằm trong sub-collection của từng lớp
        // Cách làm: Lấy danh sách ID các lớp -> Lặp qua từng lớp -> Đếm học sinh -> Cộng dồn

        // 1. Lấy danh sách các lớp về trước (cần doc.id)
        const classDocsSnap = await getDocs(classesQuery);

        let totalStudentsCount = 0;

        // Tạo một mảng các Promise để đếm song song (cho nhanh)
        const countPromises = classDocsSnap.docs.map(async (classDoc) => {
            const studentsColl = collection(db, "classes", classDoc.id, "students");
            const studentSnap = await getCountFromServer(studentsColl);
            return studentSnap.data().count;
        });

        // Chờ tất cả phép đếm xong
        const results = await Promise.all(countPromises);

        // Cộng tổng lại
        totalStudentsCount = results.reduce((sum, count) => sum + count, 0);

        if (statStudents) statStudents.innerText = totalStudentsCount;

    } catch (error) {
        console.error("Lỗi tải thống kê:", error);
    }
}