// File: JS/login.js

// 1. Import đúng đường dẫn
import { signInWithEmailAndPassword } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { auth } from "./common/firebase_config.js"; // Dấu chấm (.) nghĩa là cùng thư mục cha JS

console.log("File login.js đã được load!"); // Dòng này để test xem file có chạy không

const loginForm = document.getElementById('loginForm');

if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault(); // QUAN TRỌNG: Ngăn trang web tự load lại
        console.log("Nút Login đã được bấm!");

        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;

        try {
            const userCredential = await signInWithEmailAndPassword(auth, email, password);
            console.log("Đăng nhập thành công:", userCredential.user);

            alert("Login Success!");
            // Chuyển trang: Vì đang ở folder HTML, gọi tên file cùng folder là được
            window.location.href = "dashboards.html";

        } catch (error) {
            console.error("Lỗi:", error.code, error.message);
            alert("Lỗi: " + error.message);
        }
    });
} else {
    console.error("Lỗi: Không tìm thấy Form có id='loginForm' trong HTML");
}