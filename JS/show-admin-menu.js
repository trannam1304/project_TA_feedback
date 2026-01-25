// JS/show-admin-menu.js
// Show/hide admin menu based on user role

import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { auth, db } from "./common/firebase_config.js";

console.log("🔍 [Admin Menu] Script loaded");

onAuthStateChanged(auth, async (user) => {
  console.log("🔍 [Admin Menu] Auth state changed, user:", user?.email || "null");
  
  if (!user) {
    console.log("❌ [Admin Menu] No user logged in");
    return;
  }

  try {
    // Get user role from Firestore
    console.log("🔍 [Admin Menu] Fetching user data from Firestore...");
    const userDocRef = doc(db, "users", user.uid);
    const userDoc = await getDoc(userDocRef);
    
    if (userDoc.exists()) {
      const userData = userDoc.data();
      console.log("✅ [Admin Menu] User data:", userData);
      
      // Check if admin
      if (userData.role === 'admin') {
        console.log("✅ [Admin Menu] User is ADMIN - Showing admin menu");
        
        // Show all admin-only links
        const adminLinks = document.querySelectorAll('.admin-only');
        console.log("🔍 [Admin Menu] Found admin links:", adminLinks.length);
        
        adminLinks.forEach((link, index) => {
          link.style.display = 'flex';
          console.log(`✅ [Admin Menu] Shown link ${index + 1}:`, link.href);
        });
        
        // Also show in localStorage for backup
        const localUser = JSON.parse(localStorage.getItem('mx_user') || '{}');
        localUser.role = 'admin';
        localStorage.setItem('mx_user', JSON.stringify(localUser));
        
      } else {
        console.log("⚠️ [Admin Menu] User is NOT admin, role:", userData.role);
      }
    } else {
      console.log("⚠️ [Admin Menu] User document not found in Firestore");
    }
  } catch (error) {
    console.error("❌ [Admin Menu] Error:", error);
  }
});