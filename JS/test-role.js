// TEST ROLE SCRIPT - Paste vào Console (F12)
// Copy toàn bộ và paste, nhấn Enter

console.log("=== 🔍 ROLE DEBUG TEST ===\n");

(async () => {
  try {
    // 1. Check Firebase
    const { auth, db } = await import("../JS/common/firebase_config.js");
    const { doc, getDoc } = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js");
    
    console.log("✅ Firebase imported successfully");
    console.log("Current user:", auth.currentUser?.email || "Not logged in");
    
    if (!auth.currentUser) {
      console.error("❌ No user logged in!");
      return;
    }
    
    // 2. Check Firestore user data
    const userDocRef = doc(db, "users", auth.currentUser.uid);
    const userDoc = await getDoc(userDocRef);
    
    if (userDoc.exists()) {
      const userData = userDoc.data();
      console.log("✅ Firestore user data:", userData);
      console.log("📌 Role:", userData.role);
      console.log("📌 Is Admin?", userData.role === 'admin');
    } else {
      console.error("❌ User document not found in Firestore!");
      console.log("💡 Suggestion: Run register again or manually create user document");
    }
    
    // 3. Check localStorage
    const localUser = localStorage.getItem('mx_user');
    if (localUser) {
      console.log("✅ localStorage user:", JSON.parse(localUser));
    } else {
      console.log("⚠️ No user in localStorage");
    }
    
    // 4. Check admin menu elements
    const adminLinks = document.querySelectorAll('.admin-only');
    console.log("🔍 Admin menu links found:", adminLinks.length);
    adminLinks.forEach((link, i) => {
      console.log(`  Link ${i + 1}:`, {
        text: link.textContent.trim(),
        href: link.href,
        display: link.style.display,
        visible: link.style.display !== 'none'
      });
    });
    
  } catch (error) {
    console.error("❌ Error:", error);
  }
  
  console.log("\n=== END TEST ===");
})();