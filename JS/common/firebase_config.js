// File: js/common/config.js

// Import các hàm từ thư viện Firebase (Dùng đường dẫn CDN để không cần cài đặt phức tạp)
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

// --- THAY THẾ BẰNG THÔNG TIN PROJECT CỦA BẠN ---
const firebaseConfig = {
    apiKey: "AIzaSyCYft03v6uQ8NhpR-x4sZY-C4Yea_G0c0M",
    authDomain: "mindxta-33c9b.firebaseapp.com",
    projectId: "mindxta-33c9b",
    storageBucket: "mindxta-33c9b.firebasestorage.app",
    messagingSenderId: "620601749824",
    appId: "1:620601749824:web:beff6f51d13507686e4aa5",
    measurementId: "G-N1CZLSXZ7M"
};

// Khởi tạo Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Export ra để các file khác dùng
export { auth, db };