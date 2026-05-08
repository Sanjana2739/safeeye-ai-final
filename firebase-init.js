import { initializeApp } from "https://www.gstatic.com/firebasejs/12.12.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/12.12.1/firebase-auth.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/12.12.1/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyBr2wv8UbqrHZB8Gt5Io7xkWDuJn7PqOYE",
  authDomain: "safeeye-ai-6dbbd.firebaseapp.com",
  // Updated with your specific Singapore URL
  databaseURL: "https://safeeye-ai-6dbbd-default-rtdb.asia-southeast1.firebasedatabase.app/", 
  projectId: "safeeye-ai-6dbbd",
  storageBucket: "safeeye-ai-6dbbd.appspot.com",
  messagingSenderId: "144393838088",
  appId: "1:144393838088:web:466ae9f6e29721aa46bbbd",
  measurementId: "G-6MP6T098CD"
};

const app = initializeApp(firebaseConfig);
window.auth = getAuth(app);
window.rtdb = getDatabase(app);

console.log("SafeEYE AI: Connected to Singapore Realtime Database!");