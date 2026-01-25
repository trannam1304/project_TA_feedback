// File: JS/login.js
import { signInWithEmailAndPassword } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { auth, db } from "./common/firebase_config.js";

console.log("File login.js đã được load!");

const loginForm = document.getElementById('loginForm');
const btnLogin = document.getElementById('btnLogin');

if (loginForm) {
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    console.log("Nút Login đã được bấm!");

    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;

    // Loading state
    const originalText = btnLogin.textContent;
    btnLogin.textContent = 'Logging in...';
    btnLogin.disabled = true;

    try {
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      console.log("Đăng nhập thành công:", userCredential.user);

      // Lấy thông tin role từ Firestore
      const userDoc = await getDoc(doc(db, "users", userCredential.user.uid));
      const userData = userDoc.exists() ? userDoc.data() : {};
      const role = userData.role || 'mentor';

      // Lưu user info + role vào localStorage
      const userInfo = {
        uid: userCredential.user.uid || null,
        displayName: userCredential.user.displayName || userData.displayName || email.split('@')[0],
        email: userCredential.user.email || email,
        role: role
      };
      localStorage.setItem('mx_user', JSON.stringify(userInfo));

      // ⭐ THÔNG BÁO ROLE
      const roleText = role === 'admin' ? '🔑 Admin' : '👨‍🏫 Mentor';
      alert(`✅ Login successful!\n\nWelcome: ${userInfo.displayName}\nRole: ${roleText}`);

      // Redirect dựa trên role
      if (role === 'admin') {
        window.location.href = "admin-users.html";
      } else {
        window.location.href = "dashboards.html";
      }

    } catch (error) {
      console.error("Lỗi:", error.code, error.message);
      
      let errorMessage = "Login failed!";
      if (error.code === 'auth/invalid-credential') {
        errorMessage = "Invalid email or password!";
      } else if (error.code === 'auth/user-not-found') {
        errorMessage = "User not found!";
      } else if (error.code === 'auth/wrong-password') {
        errorMessage = "Wrong password!";
      }
      
      alert("❌ " + errorMessage);
      
      btnLogin.textContent = originalText;
      btnLogin.disabled = false;
    }
  });
} else {
  console.error("Lỗi: Không tìm thấy Form có id='loginForm' trong HTML");
}