// FORCE ADMIN ROLE SCRIPT
// Paste vào Console (F12) để tự động sửa role thành admin

console.log("=== 🔧 FORCE ADMIN ROLE ===\n");

(async () => {
  try {
    const { auth, db } = await import("../JS/common/firebase_config.js");
    const { doc, setDoc, getDoc } = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js");
    
    if (!auth.currentUser) {
      console.error("❌ You must be logged in first!");
      return;
    }
    
    const user = auth.currentUser;
    console.log("Current user:", user.email);
    
    // Update Firestore
    const userDocRef = doc(db, "users", user.uid);
    
    // Get existing data first
    const existingDoc = await getDoc(userDocRef);
    const existingData = existingDoc.exists() ? existingDoc.data() : {};
    
    // Merge with admin role
    await setDoc(userDocRef, {
      ...existingData,
      uid: user.uid,
      displayName: user.displayName || user.email.split('@')[0],
      email: user.email,
      role: 'admin', // ← FORCE ADMIN
      isActive: true,
      updatedAt: new Date()
    }, { merge: true });
    
    console.log("✅ Firestore updated: role = admin");
    
    // Update localStorage
    const userInfo = {
      uid: user.uid,
      displayName: user.displayName || user.email.split('@')[0],
      email: user.email,
      role: 'admin'
    };
    localStorage.setItem('mx_user', JSON.stringify(userInfo));
    console.log("✅ localStorage updated: role = admin");
    
    console.log("\n✅ SUCCESS! Role changed to ADMIN");
    console.log("💡 Now refresh the page (F5) to see admin menu");
    
  } catch (error) {
    console.error("❌ Error:", error);
  }
})();