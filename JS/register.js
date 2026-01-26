// register.js (REPLACE file content)
import {
  createUserWithEmailAndPassword,
  updateProfile,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { doc, setDoc, getDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { auth, db } from "./common/firebase_config.js";

const registerForm = document.getElementById('registerForm');
const btnRegister = document.getElementById('btnRegister');

if (!registerForm) {
  console.error("Không tìm thấy form registerForm trên trang");
} else {
  // --- ACCESS GUARD: chỉ admin được mở trang này ---
  onAuthStateChanged(auth, async (user) => {
    if (!user) {
      alert('Chỉ admin mới được tạo tài khoản. Vui lòng đăng nhập bằng tài khoản admin.');
      window.location.href = "login.html";
      return;
    }

    try {
      const userDocSnap = await getDoc(doc(db, "users", user.uid));
      const userData = userDocSnap.exists() ? userDocSnap.data() : null;
      if (!userData || userData.role !== 'admin') {
        alert('Truy cập bị từ chối. Chỉ admin mới có quyền tạo tài khoản mới.');
        window.location.href = "dashboards.html";
        return;
      }
      // Nếu là admin, không cần làm gì thêm — cho phép dùng form
    } catch (err) {
      console.error('Lỗi kiểm tra quyền:', err);
      alert('Lỗi kiểm tra quyền truy cập. Vui lòng thử lại.');
      window.location.href = "dashboards.html";
      return;
    }
  });

  // Submit handler: kiểm tra lại role (phòng trường hợp token thay đổi) trước khi tiến hành
  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    // Lấy giá trị form
    const fullname = document.getElementById('fullname').value.trim();
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const role = document.getElementById('role').value;

    // Disable button
    const originalBtnText = btnRegister.innerText;
    btnRegister.innerText = "Creating account...";
    btnRegister.disabled = true;

    try {
      // Kiểm tra quyền lần cuối
      const currentUser = auth.currentUser;
      if (!currentUser) {
        alert('Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại bằng tài khoản admin.');
        window.location.href = "login.html";
        return;
      }
      const adminDoc = await getDoc(doc(db, "users", currentUser.uid));
      if (!adminDoc.exists() || adminDoc.data().role !== 'admin') {
        alert('Bạn không có quyền tạo tài khoản.');
        window.location.href = "dashboards.html";
        return;
      }

      // NOTE: createUserWithEmailAndPassword sẽ đăng nhập bằng tài khoản mới trên client.
      // Đây là hành vi mặc định của Firebase JS SDK. Để đảm bảo admin biết trạng thái
      // và có thể đăng nhập lại, ta sẽ sign out user mới sau khi tạo và redirect về login.
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const newUser = userCredential.user;

      // Update displayName cho user mới
      await updateProfile(newUser, {
        displayName: fullname
      });

      // Lưu thông tin role vào Firestore
      await setDoc(doc(db, "users", newUser.uid), {
        uid: newUser.uid,
        displayName: fullname,
        email: email,
        role: role,
        createdAt: new Date(),
        isActive: true
      });

      alert(`Tạo tài khoản thành công cho ${fullname} (${role}).\nBạn sẽ được đăng xuất khỏi tài khoản hiện tại (do giới hạn client-side). Vui lòng đăng nhập lại bằng tài khoản admin.`);

      // Sign out the newly created user (client now has the new user's session) -> back to login
      await signOut(auth);
      window.location.href = "login.html";

    } catch (error) {
      console.error("Lỗi khi tạo tài khoản:", error);
      let msg = error.message || "Tạo tài khoản thất bại.";
      if (error.code === 'auth/email-already-in-use') {
        msg = "Email này đã được sử dụng.";
      } else if (error.code === 'auth/weak-password') {
        msg = "Mật khẩu quá yếu (ít nhất 6 ký tự).";
      }
      alert("Tạo tài khoản thất bại: " + msg);
    } finally {
      btnRegister.innerText = originalBtnText;
      btnRegister.disabled = false;
    }
  });
}
