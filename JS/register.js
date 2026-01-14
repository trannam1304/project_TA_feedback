import { createUserWithEmailAndPassword, updateProfile } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
// Dấu ./ nghĩa là tìm folder 'common' ngay bên trong folder 'JS'
import { auth } from "./common/firebase_config.js";

const registerForm = document.getElementById('registerForm');
const btnRegister = document.getElementById('btnRegister');

registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const fullname = document.getElementById('fullname').value;
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;

    // Hiệu ứng loading
    const originalBtnText = btnRegister.innerText;
    btnRegister.innerText = "Creating Account...";
    btnRegister.disabled = true;

    try {
        // 1. Tạo tài khoản trên Firebase Auth
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;

        // 2. Cập nhật tên hiển thị (DisplayName)
        await updateProfile(user, {
            displayName: fullname
        });

        console.log("Đăng ký thành công:", user);
        alert("Account created successfully! Welcome " + fullname);

        // 3. Chuyển hướng vào trang chính
        window.location.href = "classes.html";

    } catch (error) {
        console.error("Lỗi:", error);
        let message = error.message;

        // Xử lý một số lỗi thường gặp để thông báo dễ hiểu hơn
        if (error.code === 'auth/email-already-in-use') {
            message = "Email này đã được sử dụng.";
        } else if (error.code === 'auth/weak-password') {
            message = "Mật khẩu quá yếu (cần ít nhất 6 ký tự).";
        }

        alert("Đăng ký thất bại: " + message);
    } finally {
        // Trả lại nút bấm
        btnRegister.innerText = originalBtnText;
        btnRegister.disabled = false;
    }
});