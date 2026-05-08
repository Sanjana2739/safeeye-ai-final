import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from "https://www.gstatic.com/firebasejs/12.12.1/firebase-auth.js";
import { ref, set } from "https://www.gstatic.com/firebasejs/12.12.1/firebase-database.js";

/* 
  NOTE: We use window.auth and window.rtdb set up in firebase-init.js 
*/

const page = document.body.dataset.page;
let isLogin = true;

/* --- LANGUAGE SYSTEM --- */
const translations = {
    en: {
        login: "Login", register: "Register", namePl: "Full Name", phonePl: "10-digit number",
        camPl: "Camera ID (required)", emailPl: "Email", passPl: "Password",
        noAcc: "Don't have an account?", regLink: "Register",
        hasAcc: "Already have an account?", logLink: "Login"
    },
    hi: {
        login: "लॉगिन", register: "पंजीकरण", namePl: "पूरा नाम", phonePl: "10-अंकीय नंबर",
        camPl: "कैमरा आईडी (आवश्यक)", emailPl: "ईमेल", passPl: "पासवर्ड",
        noAcc: "खाता नहीं है?", regLink: "पंजीकरण करें",
        hasAcc: "पहले से खाता है?", logLink: "लॉगिन"
    },
    kn: {
        login: "ಲಾಗಿನ್", register: "ನೋಂದಣಿ", namePl: "ಪೂರ್ಣ ಹೆಸರು", phonePl: "10-ಅಂಕಿಯ ಸಂಖ್ಯೆ",
        camPl: "ಕ್ಯಾಮೆರಾ ಐಡಿ (ಅಗತ್ಯವಿದೆ)", emailPl: "ಇಮೇಲ್", passPl: "ಪಾಸ್‌ವರ್ಡ್",
        noAcc: "ಖಾತೆ ಇಲ್ಲವೇ?", regLink: "ನೋಂದಾಯಿಸಿ",
        hasAcc: "ಈಗಾಗಲೇ ಖಾತೆ ಇದೆಯೇ?", logLink: "ಲಾಗಿನ್"
    },
    mr: {
        login: "लॉगिन", register: "नोंदणी", namePl: "पूर्ण नाव", phonePl: "10-अंकी नंबर",
        camPl: "कॅमेरा आयडी (आवश्यक)", emailPl: "ईमेल", passPl: "पासवर्ड",
        noAcc: "खाते नाही?", regLink: "नोंदणी करा",
        hasAcc: "आधीच खाते आहे?", logLink: "लॉगिन"
    }
};

window.currentLang = localStorage.getItem('safeEyeLang') || 'en';

window.changeLanguage = function(lang) {
    window.currentLang = lang;
    localStorage.setItem('safeEyeLang', lang);
    applyTranslations();
};

function applyTranslations() {
    const t = translations[window.currentLang];
    
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (t[key]) el.innerText = t[key];
    });

    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
        const key = el.getAttribute('data-i18n-placeholder');
        if (t[key]) el.placeholder = t[key];
    });

    const formTitle = document.getElementById("form-title");
    const mainBtn = document.getElementById("main-btn");
    const toggleText = document.getElementById("toggle-text");

    if (formTitle) formTitle.innerText = isLogin ? t.login : t.register;
    if (mainBtn) mainBtn.innerText = isLogin ? t.login : t.register;
    
    if (toggleText) {
        toggleText.innerHTML = isLogin
          ? `${t.noAcc} <span onclick="toggleForm()" style="color: var(--accent); cursor: pointer;">${t.regLink}</span>`
          : `${t.hasAcc} <span onclick="toggleForm()" style="color: var(--accent); cursor: pointer;">${t.logLink}</span>`;
    }
}

/* THEME */
window.toggleTheme = function () {
  document.body.classList.toggle("light");
  localStorage.setItem("theme", document.body.classList.contains("light") ? "light" : "dark");
};

if (localStorage.getItem("theme") === "light") {
  document.body.classList.add("light");
}

/* LOGIN PAGE LOGIC */
if (page === "login") {
  window.toggleForm = function () {
    isLogin = !isLogin;
    const extraFields = document.getElementById("extra-fields");
    if (extraFields) extraFields.classList.toggle("hidden");
    applyTranslations();
  };

  window.handleAuth = async function () {
    if (!window.auth || !window.rtdb) {
        alert("Firebase is still connecting... please wait a second and try again.");
        return;
    }

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    if (!email || !password) {
      alert("Email and Password required");
      return;
    }

    if (isLogin) {
      try {
        await signInWithEmailAndPassword(window.auth, email, password);
        window.location.href = "dashboard.html";
      } catch (err) {
        alert(err.message);
      }
    } else {
      const name = document.getElementById("name").value.trim();
      const phone = document.getElementById("phone").value.trim();
      const countryCode = document.getElementById("countryCode").value;
      const cameraId = document.getElementById("cameraId").value.trim();

      if (!name || !phone || !cameraId) {
        alert("All fields are required");
        return;
      }
      if (!/^\d{10}$/.test(phone)) {
        alert("Phone must be 10 digits");
        return;
      }

      const fullPhone = countryCode + phone;

      try {
        const userCred = await createUserWithEmailAndPassword(window.auth, email, password);
        const user = userCred.user;
        
        // SAVE TO REALTIME DATABASE (NOT FIRESTORE)
        await set(ref(window.rtdb, "users/" + user.uid), {
          name: name,
          phone: fullPhone,
          cameraIds: [cameraId], // Saved as array for the many-to-many feature
          email: email,
          createdAt: new Date().toISOString()
        });
        
        alert("Registered successfully");
        window.location.href = "dashboard.html";
      } catch (err) {
        alert(err.message);
      }
    }
  };

  // Run on load
  const langSelect = document.getElementById('lang-select');
  if(langSelect) langSelect.value = window.currentLang;
  applyTranslations();
}