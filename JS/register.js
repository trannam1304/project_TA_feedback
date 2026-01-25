import { createUserWithEmailAndPassword, updateProfile } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { doc, setDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { auth, db } from "./common/firebase_config.js";

const registerForm = document.getElementById('registerForm');
const btnRegister = document.getElementById('btnRegister');

registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const fullname = document.getElementById('fullname').value;
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    const role = document.getElementById('role').value;

    const originalBtnText = btnRegister.innerText;
    btnRegister.innerText = "Creating Account...";
    btnRegister.disabled = true;

    try {
        // 1. Tạo tài khoản trên Firebase Auth
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;

        // 2. Cập nhật tên hiển thị
        await updateProfile(user, {
            displayName: fullname
        });

        // 3. Lưu thông tin user vào Firestore (bao gồm role)
        await setDoc(doc(db, "users", user.uid), {
            uid: user.uid,
            displayName: fullname,
            email: email,
            role: role,
            createdAt: new Date(),
            isActive: true
        });

        console.log("Đăng ký thành công:", user);
        alert(`Account created successfully! Welcome ${fullname} (${role})`);

        // 4. Chuyển hướng dựa trên role
        if (role === 'admin') {
            window.location.href = "admin-users.html";
        } else {
            window.location.href = "dashboards.html";
        }

    } catch (error) {
        console.error("Lỗi:", error);
        let message = error.message;

        if (error.code === 'auth/email-already-in-use') {
            message = "Email này đã được sử dụng.";
        } else if (error.code === 'auth/weak-password') {
            message = "Mật khẩu quá yếu (cần ít nhất 6 ký tự).";
        }

        alert("Đăng ký thất bại: " + message);
    } finally {
        btnRegister.innerText = originalBtnText;
        btnRegister.disabled = false;
    }
});