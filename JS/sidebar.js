// FILE: JS/sidebar.js
// Xử lý dropdown cho sidebar navigation

import { auth, db } from "./common/firebase_config.js";
import { getDoc, doc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

// Kiểm tra quyền admin và hiển thị menu admin nếu có
onAuthStateChanged(auth, async (user) => {
    if (!user) return;

    try {
        const userDoc = await getDoc(doc(db, "users", user.uid));
        const role = userDoc.exists() ? (userDoc.data().role || "mentor") : "mentor";

        if (role === "admin") {
            document.querySelectorAll('.admin-only')
                .forEach(el => el.style.display = 'block');
        }
    } catch (err) {
        console.error("Error checking admin role:", err);
    }
});

// Khởi tạo sidebar dropdown
document.addEventListener('DOMContentLoaded', () => {
    // Xử lý click dropdown
    const navParents = document.querySelectorAll('.nav-parent');
    
    navParents.forEach(parent => {
        const link = parent.querySelector('.nav-link');
        
        if (link) {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                
                // Đóng tất cả dropdown khác
                navParents.forEach(other => {
                    if (other !== parent) {
                        other.classList.remove('open');
                    }
                });
                
                // Toggle dropdown hiện tại
                parent.classList.toggle('open');
            });
        }
    });
    
    // Đóng dropdown khi click ra ngoài
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.nav-parent')) {
            navParents.forEach(parent => {
                parent.classList.remove('open');
            });
        }
    });
    
    // Active link theo URL hiện tại
    highlightActiveLink();
});

// Hàm highlight link active dựa trên URL
function highlightActiveLink() {
    const currentPath = window.location.pathname;
    const pageName = currentPath.split('/').pop() || 'index.html';
    
    // Xóa tất cả active
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
    });
    
    // Tìm và active link tương ứng
    document.querySelectorAll('.nav-item').forEach(item => {
        const href = item.getAttribute('href');
        if (href && pageName === href) {
            item.classList.add('active');
            
            // Mở dropdown cha nếu có
            const parent = item.closest('.nav-parent');
            if (parent) {
                parent.classList.add('open');
            }
        }
    });
}