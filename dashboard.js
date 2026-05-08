import { ref, onValue, set, update, push, remove } from "https://www.gstatic.com/firebasejs/12.12.1/firebase-database.js";
import { onAuthStateChanged, signOut, updatePassword as fbUpdatePassword, reauthenticateWithCredential, EmailAuthProvider } from "https://www.gstatic.com/firebasejs/12.12.1/firebase-auth.js";

// --- GLOBAL VARIABLES ---
let currentUser = null;
let userAccount = { name: "", phone: "" };
let activeCameras = [];
let globalContacts = [];
let notifications = [];

// --- BOOTSTRAP CHECK ---
const bootApp = setInterval(() => {
    if (window.auth && window.rtdb) {
        clearInterval(bootApp);
        startSession();
    }
}, 50);

function startSession() {
    onAuthStateChanged(window.auth, (user) => {
        if (user) {
            currentUser = user;
            syncUserData(user.uid);
        } else {
            // Using replace to prevent going back to dashboard after logout
            window.location.replace('index.html'); 
        }
    });
}

// --- 1. FIREBASE DATA SYNC ---
function syncUserData(uid) {
    const userRef = ref(window.rtdb, `users/${uid}`);
    
    onValue(userRef, (snapshot) => {
        const data = snapshot.val();
        if (data) {
            userAccount.name = data.name || "";
            userAccount.phone = data.phone || "";
            activeCameras = data.cameraIds || [];
            
            if (data.emergencyContacts) {
                globalContacts = Object.entries(data.emergencyContacts).map(([id, val]) => ({
                    id: id,
                    name: val.name,
                    phone: val.phone
                }));
            } else {
                globalContacts = [];
            }

            const nameInput = document.getElementById('acc-name-input');
            const phoneInput = document.getElementById('acc-phone-input');
            if (nameInput) nameInput.value = userAccount.name;
            if (phoneInput) phoneInput.value = userAccount.phone;

            renderCameras();
            renderSidebarContacts();
            syncAlerts(activeCameras);
        }
    });
}

function syncAlerts(myCams) {
    const alertsRef = ref(window.rtdb, 'alerts');
    onValue(alertsRef, (snapshot) => {
        const allAlerts = snapshot.val() || {};
        notifications = Object.entries(allAlerts)
            .map(([id, data]) => ({ id, ...data }))
            .filter(alert => myCams.includes(alert.camId))
            .reverse();
        
        renderNotifs();
    });
}

// --- 2. PROFILE & PASSWORD FUNCTIONS ---
window.updateProfile = function() {
    const t = translations[localStorage.getItem("lang") || "en"];
    const name = document.getElementById('acc-name-input').value;
    const phone = document.getElementById('acc-phone-input').value;

    update(ref(window.rtdb, `users/${currentUser.uid}`), {
        name: name,
        phone: phone
    }).then(() => alert(t.profile_updated));
};

window.verifyOldPassword = function() {
    const t = translations[localStorage.getItem("lang") || "en"];
    const oldPswd = document.getElementById('old-pswd').value;

    if (!oldPswd) return alert("Please enter current password.");

    const credential = EmailAuthProvider.credential(currentUser.email, oldPswd);

    reauthenticateWithCredential(currentUser, credential)
        .then(() => {
            document.getElementById('pswd-flow').classList.add('hidden');
            document.getElementById('new-pswd-section').classList.remove('hidden');
        })
        .catch((error) => {
            alert(error.message);
        });
};

window.updatePassword = function() {
    const t = translations[localStorage.getItem("lang") || "en"];
    const newPswd = document.getElementById('new-pswd').value;

    if (newPswd.length < 6) return alert("Password should be at least 6 characters.");

    fbUpdatePassword(currentUser, newPswd)
        .then(() => {
            alert("Password Updated Successfully");
            document.getElementById('new-pswd').value = "";
            document.getElementById('old-pswd').value = "";
            document.getElementById('new-pswd-section').classList.add('hidden');
            document.getElementById('pswd-flow').classList.remove('hidden');
        })
        .catch((error) => alert(error.message));
};

// --- 2. LOGOUT FUNCTION (Fixed with Service Check) ---
window.logout = async function() {
    const lang = localStorage.getItem("lang") || "en";
    const t = translations[lang] || {};
    
    const confirmMsg = t.confirm_logout || "Are you sure you want to logout?";

    if (confirm(confirmMsg)) {
        try {
            if (window.auth) {
                // Ensure signOut is imported at the top of your dashboard.js
                await signOut(window.auth);
                console.log("User signed out.");
                window.location.replace('index.html');
            } else {
                console.error("Auth service missing during logout attempt.");
                alert("Error: Auth service not initialized. Please refresh.");
            }
        } catch (error) {
            console.error("Logout Error:", error);
            alert("Logout failed: " + error.message);
        }
    }
};

// --- 3. CAMERA MANAGEMENT ---
window.renderCameras = function() {
    const t = translations[localStorage.getItem("lang") || "en"];
    const list = document.getElementById('camera-list');
    if (!list) return;

    list.innerHTML = activeCameras.map((cam, i) => `
        <div class="cam-item">
            <span>${cam}</span>
            <button onclick="removeCamera(${i})" style="background:#ef4444; color:white; border:none; border-radius:4px; padding:5px 10px; cursor:pointer;">
                ${t.delete}
            </button>
        </div>
    `).join('');
};

window.addCamera = function() {
    const val = document.getElementById('new-cam-id').value;
    if (val && !activeCameras.includes(val)) {
        activeCameras.push(val);
        update(ref(window.rtdb, `users/${currentUser.uid}`), {
            cameraIds: activeCameras
        });
        document.getElementById('new-cam-id').value = "";
    }
};

window.removeCamera = function(index) {
    const t = translations[localStorage.getItem("lang") || "en"];
    if (activeCameras.length > 1) {
        activeCameras.splice(index, 1);
        update(ref(window.rtdb, `users/${currentUser.uid}`), {
            cameraIds: activeCameras
        });
    } else {
        alert(t.min_camera);
    }
};

// --- 4. EMERGENCY CONTACTS ---
window.saveGlobalContact = function() {
    const t = translations[localStorage.getItem("lang") || "en"];
    const name = document.getElementById('new-contact-name').value;
    const code = document.getElementById('country-code').value;
    const num = document.getElementById('new-contact-num').value;

    if (name && num.length === 10) {
        const contactRef = ref(window.rtdb, `users/${currentUser.uid}/emergencyContacts`);
        push(contactRef, {
            name: name.toUpperCase(),
            phone: `${code}${num}`
        });
        document.getElementById('new-contact-name').value = "";
        document.getElementById('new-contact-num').value = "";
        alert(t.contact_added);
    } else {
        alert(t.invalid_contact);
    }
};

window.renderSidebarContacts = function() {
    const t = translations[localStorage.getItem("lang") || "en"];
    const container = document.getElementById('sidebar-custom-contacts');
    if (!container) return;

    container.innerHTML = globalContacts.map((c) => `
        <div class="contact-row-custom">
            <span class="contact-info">${c.name}: ${localizeNumber(c.phone)}</span>
            <button class="btn-delete-small" onclick="deleteCustomContact('${c.id}')">
                ${t.delete}
            </button>
        </div>
    `).join('');
};

window.deleteCustomContact = function(contactId) {
    const t = translations[localStorage.getItem("lang") || "en"];
    if (confirm(t.confirm_delete_contact)) {
        remove(ref(window.rtdb, `users/${currentUser.uid}/emergencyContacts/${contactId}`));
    }
};

// --- 5. NOTIFICATIONS & HISTORY ---
window.renderNotifs = function() {

    const t = translations[localStorage.getItem("lang") || "en"];
    const area = document.getElementById('notif-area');

    if (!area) return;

    area.innerHTML = notifications.map(n => {

        let typeKey =
            n.type.toLowerCase() === 'fire'
                ? 'fire_type'
                : n.type.toLowerCase();

        const typeText = t[typeKey] || n.type;

        let cardColor = "";

        switch(n.type.toLowerCase()) {

            case 'fire':
                cardColor = 'var(--card-fire)';
                break;

            case 'smoke':
                cardColor = 'var(--card-smoke)';
                break;

            case 'knife':
                cardColor = 'var(--card-knife)';
                break;

            case 'handgun':
                cardColor = 'var(--card-handgun)';
                break;

            case 'fight':
                cardColor = 'var(--card-fight)';
                break;

            default:
                cardColor = '#4b5563';
        }

        return `

        <div class="notif-card"
             style="background-color:${cardColor}; opacity:1 !important;">

            ${n.image ? `
                <img src="${n.image}"
                     class="notif-image"
                     onclick="window.open('${n.image}','_blank')">
            ` : ""}

            <div class="notif-main">

                <div class="notif-text">

                    <strong>
                        ${typeText.toUpperCase()} ${t.detected}!
                    </strong>

                    <br>

                    ${t.time}: ${localizeTime(n.time)}
                    ${n.date ? ` | ${localizeDate(n.date)}` : ""} |

                    ${t.camera}: ${n.camId} |

                    ${t.confidence}:
                    ${localizeNumber(
                        Math.round((parseFloat(n.conf) || 0) * 100)
                    )}%

                </div>

                <div class="notif-actions">

                    <button class="btn decline"
                            onclick="decline('${n.id}')">

                        ${t.decline}

                    </button>

                    <button class="btn emergency"
                            onclick="toggleEmergency('${n.id}')">

                        ${t.emergency}

                    </button>

                </div>

            </div>

            <div class="emergency-panel"
                 id="emerg-${n.id}"
                 style="display:none; margin-top:10px;">

                <div class="clickable-contact"
                     onclick="triggerCall('100', '${n.id}')">

                    ${t.police}: ${localizeNumber(100)}

                </div>

                <div class="clickable-contact"
                     onclick="triggerCall('101', '${n.id}')">

                    ${t.fire}: ${localizeNumber(101)}

                </div>

                <div class="clickable-contact"
                     onclick="triggerCall('102', '${n.id}')">

                    ${t.ambulance}: ${localizeNumber(102)}

                </div>

                ${globalContacts.map(c => `

                    <div class="clickable-contact"
                         onclick="triggerCall('${c.phone}', '${n.id}')">

                        ${c.name}: ${localizeNumber(c.phone)}

                    </div>

                `).join('')}

            </div>

        </div>

        `;
    }).join('');
};

window.decline = function(id) {
    const t = translations[localStorage.getItem("lang") || "en"];
    if (confirm(t.confirm_decline)) {
        moveToHistory(id, "Declined");
    }
};

window.moveToHistory = function(id, actionType) {
    const notif = notifications.find(n => n.id === id);
    if (!notif) return;

    const historyRef = ref(window.rtdb, `history/${notif.camId}`);
    push(historyRef, {
        ...notif,
        actionType: actionType,
        actionBy: userAccount.name || "User",
        actionTimestamp: Date.now()
    });

    remove(ref(window.rtdb, `alerts/${id}`));
};

window.triggerCall = function(number, id) {
    const t = translations[localStorage.getItem("lang") || "en"];
    if (confirm(`${t.confirm_call} ${localizeNumber(number)}?`)) {
        moveToHistory(id, "Emergency");
        window.location.href = `tel:${number}`;
    }
};

window.toggleEmergency = function(id) {
    const panel = document.getElementById(`emerg-${id}`);
    const isVisible = panel.style.display === 'block';
    document.querySelectorAll('.emergency-panel').forEach(p => p.style.display = 'none');
    panel.style.display = isVisible ? 'none' : 'block';
};

// --- 6. UTILS (TRANSLATIONS & UI) ---
window.changeLanguage = function(lang) {
    localStorage.setItem("lang", lang);
    applyTranslations();
    renderNotifs();
    renderCameras();
    renderSidebarContacts();
};

window.applyTranslations = function() {
    const lang = localStorage.getItem("lang") || "en";
    const t = translations[lang];
    if (!t) return;
    document.querySelectorAll("[data-i18n]").forEach(el => {
        const key = el.dataset.i18n;
        if (t[key]) el.innerText = t[key];
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach(el => {
        const key = el.dataset.i18nPlaceholder;
        if (t[key]) el.placeholder = t[key];
    });
    document.querySelectorAll("[data-num]").forEach(el => {
        el.innerText = localizeNumber(el.dataset.num);
    });
    const sel = document.getElementById("lang-select");
    if (sel) sel.value = lang;
};

window.localizeNumber = function(num) {
    const lang = localStorage.getItem("lang") || "en";
    const maps = { hi: "०१२३४५६७८९", mr: "०१२३४५६७८९", kn: "೦೧೨೩೪೫೬೭೮೯" };
    if (!maps[lang]) return num;
    return num.toString().replace(/\d/g, d => maps[lang][d]);
};

window.localizeTime = function(timeStr) {
    const lang = localStorage.getItem("lang") || "en";
    const t = translations[lang];
    if (!t) return timeStr;
    let result = timeStr.replace("AM", t.am || "AM").replace("PM", t.pm || "PM");
    return localizeNumber(result);
};

window.localizeDate = function(dateStr) {

    if (!dateStr) return "";

    return localizeNumber(dateStr);
};

// --- 7. CORE UI ACTIONS ---
window.toggleTheme = function() { 
    document.body.classList.toggle('light-mode'); 
    const isLight = document.body.classList.contains('light-mode');
    localStorage.setItem('theme', isLight ? 'light' : 'dark');
};

window.toggleSidebar = function() { 
    const sidebar = document.getElementById('sidebar');
    if (sidebar) {
        sidebar.classList.toggle('open');
    }
};

window.toggleSection = function(id) {
    const el = document.getElementById(id);
    if (!el) return;
    const isHidden = el.classList.contains('hidden');
    document.querySelectorAll('.sidebar-manage-panel').forEach(p => p.classList.add('hidden'));
    if (isHidden) el.classList.remove('hidden');
};

window.declineAll = function() {
    const t = translations[localStorage.getItem("lang") || "en"];
    if (notifications.length === 0) return;
    if (confirm(t.confirm_decline_all || "Decline all alerts?")) {
        notifications.forEach(n => moveToHistory(n.id, "Declined All"));
    }
};

// --- 8. INITIALIZATION & EVENT LISTENERS ---

// --- 8. INITIALIZATION & BOOTLOADER ---

/**
 * setupUIListeners: Binds clicks to buttons only after 
 * Firebase services are confirmed to be ready.
 */
function setupUIListeners() {
    console.log("SafeEYE AI: Binding UI Listeners...");

    // --- ADD THESE LINES HERE ---
    // This connects your JS functions to the HTML onclick buttons
    window.decline = decline;
    window.toggleEmergency = toggleEmergency;
    window.triggerCall = triggerCall;
    window.moveToHistory = moveToHistory;
    window.declineAll = declineAll;
    window.updateProfile = updateProfile;
    window.verifyOldPassword = verifyOldPassword;
    window.updatePassword = updatePassword;
    window.addCamera = addCamera;
    window.removeCamera = removeCamera;
    window.saveGlobalContact = saveGlobalContact;
    window.deleteCustomContact = deleteCustomContact;
    window.toggleSection = toggleSection;
    // ----------------------------

    // Logout Button
    const logoutBtn = document.querySelector('.logout-link');
    if (logoutBtn) {
        logoutBtn.onclick = (e) => {
            e.preventDefault();
            window.logout(); 
        };
    }

    // Sidebar Toggle
    const sidebarBtn = document.querySelector('.slider-toggle');
    if (sidebarBtn) {
        sidebarBtn.onclick = (e) => {
            e.preventDefault();
            window.toggleSidebar();
        };
    }

    // Theme Toggle
    const themeBtn = document.querySelector('.icon-btn');
    if (themeBtn) {
        themeBtn.onclick = (e) => {
            e.preventDefault();
            window.toggleTheme();
        };
    }

    // Language Selector
    const langSelect = document.getElementById("lang-select");
    if (langSelect) {
        langSelect.onchange = (e) => {
            window.changeLanguage(e.target.value);
        };
    }

    
    // Initial translation run
    applyTranslations();
}

// THE BOOTLOADER: This waits for firebase-init.js to finish
document.addEventListener('DOMContentLoaded', () => {
    // Check if theme was saved
    if (localStorage.getItem('theme') === 'light') {
        document.body.classList.add('light-mode');
    }

    const bootInterval = setInterval(() => {
        if (window.auth && window.rtdb) {
            console.log("SafeEYE AI: Firebase services detected.");
            clearInterval(bootInterval);
            
            // Start the session (from your Section 0)
            startSession(); 
            
            // Bind all button clicks
            setupUIListeners();
        }
    }, 50);
});