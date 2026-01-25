
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { auth, db } from "./common/firebase_config.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

onAuthStateChanged(auth, async (user) => {
  if (!user) return window.location.href = "login.html";
  try {
    const u = await getDoc(doc(db, "users", user.uid));
    const role = u.exists() ? (u.data().role || "mentor") : "mentor";
    if (role !== "admin") {
      alert("⚠️ Chỉ admin mới được truy cập Admin Page.");
      window.location.href = "dashboards.html";
    }
  } catch (e) {
    console.error("Admin page role check failed:", e);
    window.location.href = "dashboards.html";
  }
});
