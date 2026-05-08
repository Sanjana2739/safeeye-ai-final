import { ref, onValue, remove } from "https://www.gstatic.com/firebasejs/12.12.1/firebase-database.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.12.1/firebase-auth.js";

let historyData = [];
let currentUser = null;
let activeCameras = [];
let listenersAttached = false;

// Converts numbers to localized format
const tNum = (val) => {
    const lang = localStorage.getItem("lang") || "en";
    if (!val) return "-";
    const num = String(val).replace(/[^0-9.]/g, '');
    if (isNaN(num) || num === "") return val;
    return new Intl.NumberFormat({en:'en-US', hi:'hi-IN', kn:'kn-IN', mr:'mr-IN'}[lang] || 'en-US').format(num);
};

const tDate = (dateStr) => {
    const lang = localStorage.getItem("lang") || "en";
    // If dateStr is missing, we just return an empty string or the raw value
    if (!dateStr || dateStr === 0) return ""; 
    try {
        return new Intl.DateTimeFormat({en:'en-GB', hi:'hi-IN', kn:'kn-IN', mr:'mr-IN'}[lang] || 'en-GB').format(new Date(dateStr));
    } catch(e) { return ""; }
};

const localizeNumber = (num) => {

    const lang = localStorage.getItem("lang") || "en";

    const maps = {
        hi: "०१२३४५६७८९",
        mr: "०१२३४५६७८९",
        kn: "೦೧೨೩೪೫೬೭೮೯"
    };

    if (!maps[lang]) return num;

    return num.toString().replace(/\d/g, d => maps[lang][d]);
};

const localizeTime = (timeStr) => {

    if (!timeStr) return "-";

    const lang = localStorage.getItem("lang") || "en";
    const t = translations[lang];

    let result = timeStr
        .replace("AM", t.am || "AM")
        .replace("PM", t.pm || "PM");

    return localizeNumber(result);
};

const anomalyColors = {
    "Fire": "var(--clr-fire)",
    "Smoke": "var(--clr-smoke)",
    "Fight": "var(--clr-fight)",
    "Knife": "var(--clr-knife)",
    "Handgun": "var(--clr-handgun)"
};

function getT() {
    const lang = localStorage.getItem("lang") || "en";
    return translations[lang] || translations['en'];
}

// UI FUNCTIONS
function toggleTheme() {
    document.body.classList.toggle('light-mode');
}

function logout() {
    const t = getT();
    if (confirm(t.confirm_logout)) {
        window.location.href = 'index.html';
    }
}

function changeLanguage(lang) {
    localStorage.setItem("lang", lang);
    applyTranslations();
    applyFilters();
}

function applyTranslations() {
    const t = getT();

    document.querySelectorAll("[data-i18n]").forEach(el => {
        const key = el.dataset.i18n;
        if (t[key]) el.innerText = t[key];
    });

    document.querySelectorAll("[data-i18n-placeholder]").forEach(el => {
        const key = el.dataset.i18nPlaceholder;
        if (t[key]) el.placeholder = t[key];
    });

    const sel = document.getElementById("lang-select");
    if (sel) sel.value = localStorage.getItem("lang") || "en";
}

/* =========================
   RENDER HISTORY
========================= */
/* =========================
   RENDER HISTORY (Aligned with Dashboard)
========================= */
function renderHistory(dataToRender) {
    const container = document.getElementById('history-list');
    if (!container) return;

    const t = getT();
    const data = dataToRender || historyData;

    if (data.length === 0) {
        container.innerHTML = `<div style="text-align:center; margin-top:50px; color:white; opacity:0.5;">${t.hist_no_records || "No records found"}</div>`;
        return;
    }

    container.innerHTML = data.map(item => {
        let rawType = (item.type || "").toString().trim().toLowerCase();
        let normalizedType = "";

        // Normalization logic
        if (rawType.includes("fire")) normalizedType = "Fire";
        else if (rawType.includes("smoke")) normalizedType = "Smoke";
        else if (rawType.includes("fight")) normalizedType = "Fight";
        else if (rawType.includes("knife")) normalizedType = "Knife";
        else if (rawType.includes("handgun") || rawType.includes("gun")) normalizedType = "Handgun";
        else normalizedType = item.type || "Unknown";

        const typeText = t[rawType + "_type"] || t[rawType] || normalizedType;
        const actionText = item.actionType === "Declined"
            ? (t.decline || "Declined")
            : (t.emergency || "Emergency");

        // Map to Dashboard-style CSS variables
        const cardColor = anomalyColors[normalizedType] || '#4b5563';

        return `
        <div class="notif-card" style="background-color: ${cardColor}; margin-bottom: 12px;">

            ${item.image ? `
                <img src="${item.image}"
                     class="notif-image"
                     onclick="window.open('${item.image}','_blank')"
                     style="width:100%; max-height:200px; object-fit:cover; border-radius:10px; margin-bottom:10px; cursor:pointer;">
            ` : ""}

            <div class="notif-main">
                <div class="notif-text">
                    <div style="display:flex; align-items:center; gap:10px; margin-bottom: 5px;">
                        <strong>${String(typeText).toUpperCase()} ${t.detected || "DETECTED"}!</strong>
                        <span style="background: rgba(0,0,0,0.2); padding: 2px 8px; border-radius: 4px; font-size: 0.7em; color: #ffda34; text-transform: uppercase;">
                            ${actionText}
                        </span>
                    </div>

                    ${t.camera || "Camera"}: ${item.camId || "-"} | 
                    ${t.confidence || "Conf"}: ${
                        localizeNumber(
                            Math.round((parseFloat(item.conf) || 0) * 100)
                        )
                    }% | 

                    ${t.time || "Time"}: ${
                        localizeTime(item.time || "-")
                    }

                    ${item.date ? ` | ${localizeNumber(item.date)}` : ""}

                    <br>

                    <small style="opacity: 0.9;">
                        ${t.hist_action_by || "Handled by"}: <b>${item.actionBy || "-"}</b> 
                        ${t.on || "on"} ${localizeNumber(tDate(item.actionTimestamp))}
                    </small>
                </div>

                <div class="notif-actions">
                    <button class="btn-delete-small" onclick="console.log('CLICKED:', '${item.id}', '${item.camId}'); deleteHistoryItem('${item.id}','${item.camId}')">
                        ${t.delete || "Delete"}
                    </button>
                </div>
            </div>
        </div>`;
    }).join('');
}

/* =========================
   FILTERS (FIXED PROPERLY)
========================= */
function applyFilters() {

    let rawData = historyData;

    const nameVal =
        document.getElementById('filter-name')?.value?.toLowerCase() || "";

    const camVal =
        document.getElementById('filter-cam')?.value?.toLowerCase() || "";

    const dateVal =
        document.getElementById('filter-date')?.value || "";

    const anomalyVal =
        document.getElementById('filter-anomaly')?.value || "All";

    const minConfidence =
        parseFloat(document.getElementById('filter-min-confidence')?.value);

    const maxConfidence =
        parseFloat(document.getElementById('filter-max-confidence')?.value);

    const sortVal =
        document.getElementById('filter-sort')?.value || "desc";

    let filtered = rawData.filter(item => {

        const matchesName =
            (item.actionBy || "").toLowerCase().includes(nameVal);

        const matchesCam =
            (item.camId || "").toLowerCase().includes(camVal);

        const matchesDate = dateVal
            ? (
                item.date &&
                item.date.split('/').reverse().join('-') === dateVal
            )
            : true;

        const matchesAnomaly =
            anomalyVal === "All" ||
            (item.type || "").toLowerCase().includes(anomalyVal.toLowerCase());

        // CONFIDENCE IN %
        const itemConf =
            Math.round((parseFloat(item.conf) || 0) * 100);

        // ONLY APPLY FILTER IF USER ENTERS VALUE
        const matchesMinConf =
            isNaN(minConfidence) || itemConf >= minConfidence;

        const matchesMaxConf =
            isNaN(maxConfidence) || itemConf <= maxConfidence;

        return matchesName &&
               matchesCam &&
               matchesDate &&
               matchesAnomaly &&
               matchesMinConf &&
               matchesMaxConf;
    });

    filtered.sort((a, b) => {
        if (sortVal === 'asc') {
            return a.id.localeCompare(b.id);
        } else {
            return b.id.localeCompare(a.id);
        }
    });

    renderHistory(filtered);
}

/* =========================
   DELETE
========================= */
function deleteHistoryItem(id, camId) {
    const t = getT();

    console.log("CLICKED:", id, camId);

    if (!id || !camId) {
        console.error("Missing ID or camId");
        return;
    }

    if (confirm(t.hist_delete_confirm || "Delete this record?")) {

        const itemRef = ref(window.rtdb, `history/${camId}/${id}`);

        remove(itemRef)
            .then(() => {
                console.log("Deleted:", camId, id);

                // 🔥 instant UI update
                historyData = historyData.filter(item => item.id !== id);
                applyFilters();
            })
            .catch(err => {
                console.error("Delete failed:", err);
            });
    }
}

// Make sure it's global for the onclick to work
window.deleteHistoryItem = deleteHistoryItem;

/* =========================
   DELETE ALL
========================= */
function deleteAllHistory() {
    const t = getT();

    if (historyData.length === 0) return;

    if (confirm(t.hist_delete_all_confirm || "Delete ALL records?")) {
        activeCameras.forEach(camId => {
            remove(ref(window.rtdb, `history/${camId}`));
        });
    }
}

/* =========================
   FIREBASE BOOT
========================= */
const boot = setInterval(() => {
    if (window.auth && window.rtdb) {
        clearInterval(boot);
        startHistory();
    }
}, 50);

function startHistory() {
    onAuthStateChanged(window.auth, (user) => {
        if (!user) {
            window.location.href = "index.html";
            return;
        }

        currentUser = user;

        const userRef = ref(window.rtdb, `users/${user.uid}`);
        onValue(userRef, (snap) => {
            const data = snap.val();
            activeCameras = data?.cameraIds || [];

            syncHistory();
        });
    });
}

function syncHistory() {
    if (listenersAttached) return;
    listenersAttached = true;

    let camDataMap = {};
    let updateTimeout = null;

    activeCameras.forEach(camId => {
        const historyRef = ref(window.rtdb, `history/${camId}`);

        onValue(historyRef, (snapshot) => {
            const data = snapshot.val() || {};

            // Map and ensure numeric types immediately
            camDataMap[camId] = Object.entries(data).map(([id, val]) => ({
                id,
                ...val,
                actionTimestamp: val.actionTimestamp ? Number(val.actionTimestamp) : 0,
                camId
            }));

            // Clear previous timeout to "debounce" the render
            clearTimeout(updateTimeout);
            
            updateTimeout = setTimeout(() => {
                // Combine all camera data into one flat array
                historyData = Object.values(camDataMap).flat();
                console.log("History Updated. Total records:", historyData.length);
                applyFilters();
            }, 150); // Increased to 150ms to allow all cameras to report in
        });
    });
}

/* =========================
   INIT
========================= */
document.addEventListener('DOMContentLoaded', () => {
    applyTranslations();
});

// 🔥 MAKE FUNCTIONS GLOBAL (REQUIRED FOR onclick)

window.deleteHistoryItem = deleteHistoryItem;
window.deleteAllHistory = deleteAllHistory;
window.applyFilters = applyFilters;
window.changeLanguage = changeLanguage;
window.toggleTheme = toggleTheme;
window.logout = logout;