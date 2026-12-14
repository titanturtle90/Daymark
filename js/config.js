/*
 * Firebase settings for your Daymark project.
 *
 * Firebase console → Project settings → General → Your apps → Web app →
 * "SDK setup and configuration" → Config. Paste the values below.
 *
 * Leave this as null to use Daymark in "this phone only" mode
 * (entries are saved in the browser and never leave the device).
 */
window.DAYMARK_FIREBASE_CONFIG = {
  apiKey: "AIzaSyAoyfZxM2aqhXpqlVtwpNNdmdYtu6G_qUU",
  authDomain: "daymark-19a58.firebaseapp.com",
  projectId: "daymark-19a58",
  storageBucket: "daymark-19a58.firebasestorage.app",
  messagingSenderId: "901555261359",
  appId: "1:901555261359:web:bb2a199fbabf40558ca95a"
};

// Public key for the daily reminder's push notifications (not a secret).
// It comes from the Cloud Shell setup in README → "Daily reminder".
// Without it (null), Settings shows the reminder as not set up.
window.DAYMARK_PUSH_KEY = "BGigaRPExW3fbwijGVbIGj95mwY5DWR7-evAwzVwGw8ouHHrIzjVeeRXJq3g-xYW1ItsvfM2vzuHpSSVmVkwX6k";

// Voice entries: "Tell me about your day", sorted into sections by Claude.
// Turn on once the sortDay function and its API key are set up
// (README → "Voice entries"). While false, + opens the typing editor.
window.DAYMARK_VOICE = false;

/* Example:
window.DAYMARK_FIREBASE_CONFIG = {
  apiKey: "AIza...",
  authDomain: "daymark-12345.firebaseapp.com",
  projectId: "daymark-12345",
  storageBucket: "daymark-12345.firebasestorage.app",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abcdef"
};
*/
