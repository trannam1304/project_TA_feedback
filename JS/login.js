// File: JS/login.js
import { signInWithEmailAndPassword } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { auth } from "./common/firebase_config.js";

console.log("File login.js đã được load!");

const loginForm = document.getElementById('loginForm');

if (loginForm) {
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    console.log("Nút Login đã được bấm!");

    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;

    try {
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      console.log("Đăng nhập thành công:", userCredential.user);

      // Lưu user tạm thời để dashboard đọc (fallback nếu onAuthState chưa kịp chạy)
      const userInfo = {
        uid: userCredential.user.uid || null,
        displayName: userCredential.user.displayName || (email.split('@')[0]),
        email: userCredential.user.email || email
      };
      localStorage.setItem('mx_user', JSON.stringify(userInfo));

      // Redirect tới dashboard
      window.location.href = "dashboards.html";

    } catch (error) {
      console.error("Lỗi:", error.code, error.message);
      alert("Lỗi: " + error.message);
    }
  });
} else {
  console.error("Lỗi: Không tìm thấy Form có id='loginForm' trong HTML");
}
