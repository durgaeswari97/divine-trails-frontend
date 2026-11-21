import { useState, useEffect, useRef, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  NavLink,
  Navigate,
  useNavigate,
  useParams,
  useLocation,
} from "react-router-dom";
import { useTranslation } from "react-i18next";
import LanguageSwitcher from "./LanguageSwitcher";
import "./App.css";
import temples from "./temples.js";
import { getAllUpcoming, getUpcomingFestivals, getNextDate } from "./festivalDates.js";
import {
  loginAdmin,
  fetchTemples as fetchTemplesFromApi,
  updateTempleFacilities as apiUpdateTempleFacilities,
  updateTempleContact as apiUpdateTempleContact,
  updateTempleDailyPooja as apiUpdateTempleDailyPooja,
  updateTempleServiceFees as apiUpdateTempleServiceFees,
  updateTempleEvents as apiUpdateTempleEvents,
  updateTempleHospitality as apiUpdateTempleHospitality,
  fetchFestivals as fetchFestivalsFromApi,
  createFestival as apiCreateFestival,
  addFestivalDates as apiAddFestivalDates,
  submitTempleRequest,
  fetchTempleRequests,
  updateRequestStatus as apiUpdateRequestStatus,
  deleteTempleRequest,
  submitFeedback,
  SERVER_ORIGIN,
} from "./api.js";
import { Geolocation } from '@capacitor/geolocation';
import L from "leaflet";
import "leaflet/dist/leaflet.css";
// =========================
// ADMIN SESSION HELPERS
// Single source of truth for what's stored after login:
// { token, email, role, templeIds }. role is "superAdmin" | "templeAdmin".
// The session is kept in sessionStorage (not localStorage), so it ends
// automatically when the tab or browser is closed. If an admin leaves
// without pressing Logout, the next visit starts logged out and the
// "Admin Login" button shows again.
// =========================
const ADMIN_SESSION_KEY = "adminSession";

// One-time cleanup: earlier versions saved the session in localStorage,
// where it stayed for days. Remove any such leftover so it cannot keep
// an old browser logged in.
try {
  localStorage.removeItem(ADMIN_SESSION_KEY);
} catch {
  /* storage not available */
}

function getAdminSession() {
  try {
    const raw = sessionStorage.getItem(ADMIN_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function setAdminSession(session) {
  sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(session));
}

function clearAdminSession() {
  sessionStorage.removeItem(ADMIN_SESSION_KEY);
}

// Wrap any admin-only route with this. No valid session -> bounce to login.
function RequireAdminAuth({ children }) {
  const session = getAdminSession();
  if (!session || !session.token) {
    return <Navigate to="/admin-login" replace />;
  }
  return children;
}

// Builds a name-based Google Maps search URL so the pin always shows
// the place name — the stored mapsLink is often a coordinate-drop-pin
// share link and doesn't carry the name.
function buildMapsSearchUrl(name, address) {
  const query = [name, address].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
// =========================
// LOOKUP TABLES
// Facility data is now grouped into 6 categories (30 fields total).
// Hospitality data is now grouped into 11 categories.
// See temples.js for the full data shape.
// Display labels for categories/hospitality now come from i18n via
// t("facilities.categories.<key>") / t("hospitality.labels.<key>")
// so they translate with the rest of the site. These lookup tables
// keep only the language-independent bits (icons).
// =========================
const FACILITY_CATEGORY_ICONS = {
  basicAmenities: "🧺",
  religiousServices: "🛕",
  transportAccess: "🚌",
  informationCommunication: "ℹ️",
  healthSafety: "🚑",
  devoteeConvenience: "🙏",
};

// ---------- "Nearest places" chatbot (free, rule-based — no AI API) ----------
// Matches a temple name and a hospitality category out of whatever the
// visitor typed, then answers directly from the same temple.hospitality
// data the Hospitality module already renders. No external API, no
// running cost — just keyword matching against data already in the app.
const CHATBOT_CATEGORY_KEYWORDS = {
  hospital: ["hospital", "medical", "doctor", "clinic", "மருத்துவமனை", "अस्पताल"],
  policeStation: ["police", "காவல்", "पुलिस"],
  restaurant: ["food", "eat", "restaurant", "dine", "சாப்பாடு", "உணவகம்", "खाना", "भोजन", "रेस्तरां", "रेस्टोरेंट"],
  accommodation: ["stay", "accommodation", "lodge", "room", "hotel", "தங்குமிடம்", "விடுதி", "ठहरने", "होटल", "आवास"],
  nearestAirport: ["airport", "flight", "விமான", "एयरपोर्ट", "हवाई अड्डा"],
  nearestRailwayStation: ["railway", "train", "ரயில்", "रेलवे", "ट्रेन"],
  nearestBusStand: ["bus stand", "bus", "பேருந்து", "बस", "बस स्टैंड"],
  atmBank: ["atm", "bank", "cash", "வங்கி", "ஏடிஎம்", "बैंक", "एटीएम"],
  petrolBunk: ["petrol", "fuel", "bunk", "gas station", "பெட்ரோல்", "पेट्रोल"],
  poojaShop: ["pooja shop", "pooja item", "flowers", "camphor", "பூஜை பொருட்கள்", "पूजा सामग्री", "पूजा"],
};

// Plain Levenshtein edit distance — used to tolerate small spelling
// differences (very common with Tamil/Hindi transliteration, since
// there's no single "correct" spelling for a phonetic name like
// Marudamalai — e.g. a visitor typing "मरुदमलऐ" versus the stored
// "मरुदमलाई" share no substring at all under a strict .includes()
// check, even though they're clearly the same word to a person).
function levenshteinDistance(a, b) {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j - 1], dp[i - 1][j], dp[i][j - 1]);
    }
  }
  return dp[m][n];
}

// Returns how closely `needle` matches somewhere in `haystack`: 0 for
// an exact match, a positive edit-distance for a fuzzy one, or
// Infinity if it doesn't match at all (see fuzzyContains below for
// the matching rules). Lower is better; this lets a caller compare
// several candidates and pick the closest one instead of just the
// first one that clears the threshold.
function fuzzyMatchScore(haystack, needle) {
  const h = haystack.toLowerCase();
  const n = needle.toLowerCase();
  if (!n) return Infinity;
  if (h.includes(n)) return 0;

  // Very short needles (e.g. "atm", "बस") have too few characters for
  // edit-distance tolerance to mean anything — almost any short,
  // unrelated substring of ordinary text sits within 1 edit of them
  // (e.g. "बस" matched inside "के पास" here). Require an exact match
  // for these instead of a fuzzy one; only longer words get the
  // fuzzy fallback below.
  if (n.length < 4) return Infinity;

  const maxDistance = Math.max(1, Math.floor(n.length * 0.3));
  let best = Infinity;
  for (let start = 0; start < h.length; start++) {
    for (let lenDelta = -2; lenDelta <= 2; lenDelta++) {
      const winLen = n.length + lenDelta;
      if (winLen <= 0 || start + winLen > h.length) continue;
      const window = h.slice(start, start + winLen);
      const d = levenshteinDistance(window, n);
      if (d <= maxDistance && d < best) best = d;
    }
  }
  return best;
}

// True if `needle` appears in `haystack` exactly, OR closely enough
// (within ~30% edit distance, minimum 1 character of slack) in some
// same-length-ish window of it — tolerates minor spelling/transliteration
// differences without needing any external library or API.
function fuzzyContains(haystack, needle) {
  return fuzzyMatchScore(haystack, needle) !== Infinity;
}

// Every temple's stored name follows "<Place> [Deity] கோவில்/Temple/
// मंदिर" — e.g. "பேரூர் பட்டீஸ்வரர் கோவில்". shortTempleName() strips
// only the generic trailing word, leaving "பேரூர் பட்டீஸ்வரர்" as the
// match target. But visitors almost always refer to a temple by its
// PLACE name alone ("பேரூர்"), not the deity name bundled into the
// official record — so a plain "பேரூர்" is too short/different from
// "பேரூர் பட்டீஸ்வரர்" to pass fuzzyContains' similarity threshold,
// and the temple never gets identified. Adding just the first word
// of each core name as its own candidate fixes that.
function firstWord(str) {
  if (!str) return "";
  return str.trim().split(/\s+/)[0];
}

// Many temple names here deliberately share a common deity suffix
// ("Koniamman", "Masaniamman", "VanaBadra Kaliamman" all end in
// "amman"), so one temple's name can accidentally fuzzy-match
// another's. Picking the FIRST temple whose name clears the fuzzy
// threshold (the old .find() approach) meant an earlier, worse,
// merely-approximate match could win over an exact match for the
// right temple sitting later in the list. Instead, score every
// temple and keep the one with the closest match overall — an exact
// match (score 0) always beats any fuzzy one.
function matchTempleFromText(text) {
  let best = null;
  let bestScore = Infinity;
  for (const temple of temples) {
    const coreEn = shortTempleName(temple.name);
    const coreTa = shortTempleName(temple.name_ta);
    const coreHi = shortTempleName(temple.name_hi);
    const candidates = [
      temple.name,
      temple.name_ta,
      temple.name_hi,
      coreEn,
      coreTa,
      coreHi,
      firstWord(coreEn),
      firstWord(coreTa),
      firstWord(coreHi),
    ].filter(Boolean);
    const score = Math.min(...candidates.map((name) => fuzzyMatchScore(text, name)));
    if (score < bestScore) {
      bestScore = score;
      best = temple;
    }
  }
  return best;
}

function matchCategoryFromText(text) {
  for (const [category, keywords] of Object.entries(CHATBOT_CATEGORY_KEYWORDS)) {
    if (keywords.some((kw) => fuzzyContains(text, kw))) {
      return category;
    }
  }
  return null;
}

// Building "temple-க்கு" ("to/near the temple") by literally
// concatenating "க்கு" after the Tamil name is wrong whenever the
// name ends in a pulli consonant. Every temple's Tamil name in this
// app ends with the fixed generic word "கோவில்" (a pulli-ல் ending),
// so that literal concatenation always produced "கோவில்க்கு" instead
// of the grammatically correct "கோவிலுக்கு" — the trailing pulli is
// dropped and a euphonic "u" inserted before the dative suffix.
// Since every Tamil temple name here ends the same fixed way, this
// one substitution covers all of them without needing general Tamil
// grammar rules for every possible word ending.
function templeDativeForm(name, lang) {
  if (lang !== "ta" || !name) return name;
  if (name.endsWith("கோவில்")) {
    return name.slice(0, -1) + "ுக்கு";
  }
  return `${name}க்கு`; // fallback, matches the old (imperfect) behaviour
}

// Detects which script the user actually typed the question in, so
// the reply can match the QUESTION's language rather than blindly
// following the site's global language toggle. Without this, a
// visitor browsing the Hindi version of the site who types an
// English question still gets a Hindi reply, because t/i18n.language
// reflect the site-wide setting, not the message just typed.
function detectQueryLanguage(text) {
  if (/[\u0900-\u097F]/.test(text)) return "hi"; // Devanagari
  if (/[\u0B80-\u0BFF]/.test(text)) return "ta"; // Tamil script
  return "en";
}

// Builds the bot's reply as plain text. t/lang are passed in so the
// static parts of the reply (labels, prompts) follow the language the
// question was asked in (see detectQueryLanguage), same as every
// other module.
function buildChatbotReply(text, t, lang) {
  const temple = matchTempleFromText(text);
  const category = matchCategoryFromText(text);

  if (temple && category) {
    const places = temple.hospitality?.[category] || [];
    const templeName = templeDativeForm(localize(temple, "name", lang), lang);
    const categoryLabel = t(`hospitality.labels.${category}`);
    if (places.length === 0) {
      return t("chatbot.noPlacesFound", { category: categoryLabel, temple: templeName });
    }
    const lines = places.map((p) => {
      let line = `\u2022 ${localize(p, "name", lang)}`;
      if (p.distance) line += ` \u2014 ${p.distance}`;
      if (p.contact) line += ` \u2014 📞 ${p.contact}`;
      return line;
    });
    return `${t("chatbot.foundIntro", { category: categoryLabel, temple: templeName })}\n${lines.join("\n")}`;
  }

  if (temple && !category) {
    return t("chatbot.askCategory", { temple: templeDativeForm(localize(temple, "name", lang), lang) });
  }

  if (!temple && category) {
    return t("chatbot.askTemple", { category: t(`hospitality.labels.${category}`) });
  }

  return t("chatbot.fallbackHelp");
}

const HOSPITALITY_ICONS = {
  nearestAirport: "✈️",
  nearestRailwayStation: "🚆",
  nearestBusStand: "🚌",
  policeStation: "🚓",
  hospital: "🏥",
  restaurant: "🍽️",
  accommodation: "🏨",
  atmBank: "🏧",
  petrolBunk: "⛽",
  poojaShop: "🛍️",
  other: "📍",
};

// Real photos shown on each Hospitality card instead of the emoji
// icons above. Files live in /public/hospitality/ (see App.css for
// the .service-card-image sizing).
const HOSPITALITY_IMAGES = {
  nearestAirport: "/hospitality/airport.jpg",
  nearestRailwayStation: "/hospitality/junction.jpg",
  nearestBusStand: "/hospitality/busstand.jpg",
  policeStation: "/hospitality/police-station.jpg",
  hospital: "/hospitality/hospital.jpg",
  restaurant: "/hospitality/restaurant.png",
  accommodation: "/hospitality/accom.png",
  atmBank: "/hospitality/atm.jpg",
  petrolBunk: "/hospitality/petrol bunk.jpg",
  poojaShop: "/hospitality/poojaitems.jpg",
  other: "/hospitality/attractions.jpg",
};

// Maps the raw status strings stored in temples.js to i18n keys under
// "status.*" so the same underlying data can be displayed in any language.
// Note: "Unknown" isn't in this map — translateStatus() below sends it
// straight to "status.notAvailable" so it always shows as Not Available.
const STATUS_KEY_MAP = {
  Available: "available",
  Limited: "limited",
  "Not Available": "notAvailable",
  "Needs Maintenance": "needsMaintenance",
  Good: "good",
  Moderate: "moderate",
  Crowded: "crowded",
};

function translateStatus(t, status) {
  // "Unknown" is shown to visitors as "Not Available" — the underlying
  // "Unknown" value is kept as-is everywhere else (comfort score, admin
  // dropdown, etc.), this only changes the displayed word.
  if (status === "Unknown") return t("status.notAvailable");
  const key = STATUS_KEY_MAP[status];
  return key ? t(`status.${key}`) : status;
}

// Maps i18n language codes to BCP-47 locale tags for date formatting
// (month names in the Festival Calendar / banner etc.)
const DATE_LOCALE_MAP = { en: "en-IN", ta: "ta-IN", hi: "hi-IN" };

function getDateLocale(language) {
  return DATE_LOCALE_MAP[language] || "en-IN";
}

// 👇 ADD THIS RIGHT HERE (new code)
// Picks the Tamil/Hindi version of a data field (name_ta, name_hi, etc.)
// Falls back to the English field if a translation is missing.
function localize(obj, field, lang) {
  if (!obj) return "";
  if (lang === "en") return obj[field];
  return obj[`${field}_${lang}`] || obj[field];
}

// Every temple's name ends with the same generic word ("Temple" /
// "கோவில்" / "मंदिर") — fine on its own, but wasted, cramped space when
// it repeats across every single column of the comparison table header
// (used only there, not anywhere else the temple name is shown).
const TEMPLE_NAME_SUFFIXES = ["Temple", "கோவில்", "मंदिर"];
function shortTempleName(name) {
  if (!name) return "";
  for (const suffix of TEMPLE_NAME_SUFFIXES) {
    if (name.endsWith(` ${suffix}`)) {
      return name.slice(0, -(suffix.length + 1)).trim();
    }
  }
  return name;
}

// Drives an auto-scrolling marquee that the user can ALSO grab and
// scroll/swipe themselves. The old approach (CSS @keyframes animating
// `transform: translateX` on a track inside an `overflow: hidden`
// viewport) looks like a marquee but physically can't be touched — it's
// not a scroll container at all, it's a clipped, animated box. This
// hook instead auto-advances a real `overflow-x: auto` container's
// native `scrollLeft`, which means:
//   - Touch/trackpad/click-drag scrolling works out of the box, because
//     the browser is doing real scrolling, not faking it.
//   - Auto-scroll pauses the moment the user touches/clicks/hovers the
//     strip, and resumes on its own shortly after they let go — so it
//     never fights the user's own scroll gesture.
// The content must be duplicated once in the JSX (two copies back to
// back, same as the old marquee setup) so wrapping scrollLeft back by
// exactly half the scrollWidth at the halfway point is seamless.
function useAutoScrollMarquee(ref, { pxPerFrame = 0.6, resumeDelay = 1800 } = {}) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    let frameId = null;
    let paused = false;
    let resumeTimer = null;

    const step = () => {
      if (!paused && el) {
        el.scrollLeft += pxPerFrame;
        const halfWidth = el.scrollWidth / 2;
        if (el.scrollLeft >= halfWidth) {
          el.scrollLeft -= halfWidth;
        }
      }
      frameId = requestAnimationFrame(step);
    };
    frameId = requestAnimationFrame(step);

    const pause = () => {
      paused = true;
      if (resumeTimer) clearTimeout(resumeTimer);
    };
    const scheduleResume = () => {
      if (resumeTimer) clearTimeout(resumeTimer);
      resumeTimer = setTimeout(() => {
        paused = false;
      }, resumeDelay);
    };

    // Touch/mouse interaction pauses it; scroll events (from that
    // interaction, or a trackpad/shift-wheel gesture) push the resume
    // timer out further so it doesn't kick back in mid-gesture.
    el.addEventListener("pointerdown", pause);
    el.addEventListener("pointerup", scheduleResume);
    el.addEventListener("pointercancel", scheduleResume);
    el.addEventListener("mouseenter", pause);
    el.addEventListener("mouseleave", scheduleResume);
    el.addEventListener("scroll", scheduleResume, { passive: true });

    return () => {
      cancelAnimationFrame(frameId);
      if (resumeTimer) clearTimeout(resumeTimer);
      el.removeEventListener("pointerdown", pause);
      el.removeEventListener("pointerup", scheduleResume);
      el.removeEventListener("pointercancel", scheduleResume);
      el.removeEventListener("mouseenter", pause);
      el.removeEventListener("mouseleave", scheduleResume);
      el.removeEventListener("scroll", scheduleResume);
    };
  }, [ref, pxPerFrame, resumeDelay]);
}

const PLACEHOLDER_IMAGE = "https://picsum.photos/seed/temple-placeholder/600/400";

// Shared fallback so a missing/broken image never shows the broken-icon
// glyph -- swaps to a reliable sample photo instead.
function handleImageError(e) {
  e.target.onerror = null;
  e.target.src = PLACEHOLDER_IMAGE;
}

function statusIcon(status) {
  if (status === "Available") return "✅";
  if (status === "Unknown") return "❌";
  if (status === "Not Available") return "❌";
  return "⚠️";
}

function formatOpeningHours(openingHours, t) {
  if (!openingHours) return t("common.timingNotAvailable");

  const { morningOpen, morningClose, eveningOpen, eveningClose } = openingHours;

  const morning =
    morningOpen && morningClose ? `${morningOpen} - ${morningClose}` : null;

  const evening =
    eveningOpen && eveningClose ? `${eveningOpen} - ${eveningClose}` : null;

  if (morning && evening) return `${morning}  |  ${evening}`;
  if (morning) return morning;
  if (evening) return evening;

  return t("common.timingNotAvailable");
}

// =========================
// COMFORT SCORE UTILITY
// (Now flattens all 6 facility categories / 30 fields per temple)
// =========================

const statusScoreMap = {
  Available: 10,
  Good: 9,
  Limited: 5,
  Moderate: 5,
  Unknown: 5,
  "Needs Maintenance": 3,
  Crowded: 3,
  "Not Available": 0,
};

function calculateComfortScore(temple) {
  const categories = Object.values(temple.facilities);

  let total = 0;
  let count = 0;

  categories.forEach((categoryFields) => {
    Object.values(categoryFields).forEach((field) => {
      const status = field?.status ?? field;
      const score =
        statusScoreMap[status] !== undefined ? statusScoreMap[status] : 5;

      total += score;
      count += 1;
    });
  });

  if (count === 0) return 0;

  const average = total / count;
  return Math.round(average * 10) / 10;
}

function getComfortLabel(score, t) {
  if (score >= 8) return { label: t("comfort.excellent"), className: "comfort-high" };
  if (score >= 6) return { label: t("comfort.good"), className: "comfort-medium" };
  if (score >= 4) return { label: t("comfort.average"), className: "comfort-low-medium" };
  return { label: t("comfort.needsImprovement"), className: "comfort-low" };
}

// =========================
// ACCESSIBILITY BADGE UTILITY
// =========================
function getAccessibilityInfo(temple, t) {
  const percent = temple.accessibilityScore?.percent ?? 0;
  const pct = percent <= 1 ? Math.round(percent * 100) : Math.round(percent);
  if (pct >= 75) return { label: t("accessibilityBadge.fully"), className: "access-badge-high", show: true, pct };
  if (pct >= 50) return { label: t("accessibilityBadge.partially"), className: "access-badge-medium", show: true, pct };
  return { label: "", className: "", show: false, pct };
}


function AccessibilityBadge({ temple, showPercent = false }) {
  const { t } = useTranslation();
  const { label, className, show, pct } = getAccessibilityInfo(temple, t);
  if (!show) return null;
  return (
    <span className={`access-badge ${className}`}>
      {label}
      {showPercent ? ` - ${pct}%` : ""}
    </span>
  );
}

// Small custom tooltip — click the ⓘ to open a styled popover, click
// anywhere else to close it. Used instead of the native `title`
// attribute, which renders as a plain unstyled browser box that can
// overlap card text and looks inconsistent with the rest of the site.
// Simple stroke-based eye / eye-off icons for the password show/hide
// toggle — plain SVG instead of emoji (🙈 etc.) for a cleaner, more
// professional look that matches the rest of the site's line-icon style.
function EyeIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOffIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a20.3 20.3 0 0 1 5.06-5.94M9.9 4.24A10.4 10.4 0 0 1 12 4c7 0 11 8 11 8a20.3 20.3 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  );
}

function InfoTooltip({ text }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [open]);

  return (
    <span className="info-tooltip-wrap" ref={wrapRef}>
      <button
        type="button"
        className="score-info-icon"
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          setOpen((prev) => !prev);
        }}
        aria-label={text}
      >
        ⓘ
      </button>
      {open && <span className="info-tooltip-popover">{text}</span>}
    </span>
  );
}

function ComfortBadge({ score }) {
  const { t } = useTranslation();
  const { label, className } = getComfortLabel(score, t);

  return (
    <div className={`comfort-badge ${className}`}>
      <span className="comfort-score-value">{score}/10</span>
      <span className="comfort-score-label">{label}</span>
      <InfoTooltip text={t("temples.comfortScoreInfo")} />
    </div>
  );
}

// =========================
// FESTIVAL REMINDER BANNER
// Shows upcoming festivals within 7 days — site-wide top banner
// =========================

function FestivalBanner() {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const isHome = location.pathname === "/";
  const [dismissed, setDismissed] = useState(false);
  const [index, setIndex] = useState(0);
  // Show every upcoming festival in the next year, not just the first
  // few — the banner cycles through all of them in date order.
  const upcoming = getAllUpcoming(365);
  const bannerRef = useRef(null);

  // Same problem as the navbar (see isScrolled in Navbar()): this banner
  // is translucent so the hero video shows through it, but that only
  // looks right sitting at the very top of the page. Once the user
  // scrolls, the page's own content ends up directly behind it and
  // bleeds through — same fix, switch to a solid background as soon as
  // scrollY passes the same threshold the navbar uses.
  const [isScrolled, setIsScrolled] = useState(false);
  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [location.pathname]);

  useLayoutEffect(() => {
    const setBannerHeight = () => {
      const h =
        dismissed || upcoming.length === 0
          ? 0
          : bannerRef.current?.offsetHeight || 0;
      document.documentElement.style.setProperty("--banner-h", `${h}px`);
    };

    setBannerHeight();

    if (dismissed || upcoming.length === 0 || !bannerRef.current) return;

    const observer = new ResizeObserver(setBannerHeight);
    observer.observe(bannerRef.current);
    return () => observer.disconnect();
  }, [dismissed, upcoming.length, index]);
  // Auto-advance through the upcoming festivals every 5 seconds, looping
  // back to the first one after the last. Re-starts the timer whenever the
  // list changes or the person manually clicks an arrow (via `index` in
  // the dependency array), so it doesn't jump right after a manual click.
  useEffect(() => {
    if (upcoming.length <= 1) return;
    const timer = setInterval(() => {
      setIndex((i) => (i + 1) % upcoming.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [upcoming.length, index]);

  if (dismissed || upcoming.length === 0) return null;

  const current = upcoming[index % upcoming.length];
  const templeNames = current.templeIds
    .map((id) => localize(temples.find((t) => t.id === id), "name", i18n.language))
    .filter(Boolean)
    .join(", ");

  const showNext = () => setIndex((i) => (i + 1) % upcoming.length);
  const showPrev = () =>
    setIndex((i) => (i - 1 + upcoming.length) % upcoming.length);

  const dayLabel =
    current.daysAway === 0
      ? t("festivalBanner.today")
      : current.daysAway === 1
      ? t("festivalBanner.tomorrow")
      : t("festivalBanner.inDays", { count: current.daysAway });

  return (
      <div ref={bannerRef} className={`festival-banner ${isHome ? "festival-banner-overlay" : ""} ${isScrolled ? "festival-banner-scrolled" : ""}`}>
      <div className="festival-banner-text">
        <strong>
          {dayLabel}
          : {localize(current, "name", i18n.language)}
        </strong>
        <span> — {templeNames}</span>
      </div>

      {upcoming.length > 1 && (
        <div className="festival-banner-nav">
          <button className="festival-banner-arrow" onClick={showPrev} aria-label="Previous upcoming festival">‹</button>
          <span className="festival-banner-count">{(index % upcoming.length) + 1}/{upcoming.length}</span>
          <button className="festival-banner-arrow" onClick={showNext} aria-label="Next upcoming festival">›</button>
        </div>
      )}

      <button
        className="festival-banner-close"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss"
      >
        ✕
      </button>
    </div>
  );
}

// =========================
// FESTIVAL CALENDAR PAGE
// =========================

const MONTH_KEYS = [
  "all", "jan", "feb", "mar", "apr", "may", "jun",
  "jul", "aug", "sep", "oct", "nov", "dec",
];

function FestivalCalendar() {
  const { t, i18n } = useTranslation();
  const [filterTemple, setFilterTemple] = useState("All");
  const [filterMonth, setFilterMonth] = useState("all");

  const allFestivals = getAllUpcoming(365);
  const dateLocale = getDateLocale(i18n.language);

  const filtered = allFestivals.filter((f) => {
    const templeMatch =
      filterTemple === "All" ||
      f.templeIds.includes(Number(filterTemple));
    const monthMatch =
      filterMonth === "all" ||
      new Date(f.nextDate).getMonth() ===
        MONTH_KEYS.indexOf(filterMonth) - 1;
    return templeMatch && monthMatch;
  });

  // Group by month
  const grouped = {};
  filtered.forEach((f) => {
    const d = new Date(f.nextDate);
    const key = d.toLocaleString(dateLocale, { month: "long", year: "numeric" });
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(f);
  });

  return (
    <main className="page calendar-page">
      <div className="page-hero-band">
        <span className="page-hero-icon">🗓️</span>
        <p className="label">{t("festivalCalendar.label")}</p>
        <h1>{t("festivalCalendar.title")}</h1>
      </div>

      {/* Filters */}
      <div className="festival-filter-bar">
        <div className="filter-group">
          <label>{t("festivalCalendar.templeLabel")}</label>
          <select
            className="temple-select festival-select"
            value={filterTemple}
            onChange={(e) => setFilterTemple(e.target.value)}
          >
            <option value="All">{t("festivalCalendar.allTemples")}</option>
            {temples.map((temple) => (
              <option key={temple.id} value={temple.id}>
                {localize(temple, "name", i18n.language)}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label>{t("festivalCalendar.monthLabel")}</label>
          <div className="filter-chips">
            {MONTH_KEYS.map((m) => (
              <button
                key={m}
                className={
                  filterMonth === m
                    ? "filter-chip filter-chip-active"
                    : "filter-chip"
                }
                onClick={() => setFilterMonth(m)}
              >
                {t(`festivalCalendar.months.${m}`)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Festival list grouped by month */}
      {Object.keys(grouped).length === 0 ? (
        <p className="no-results">{t("festivalCalendar.noFestivals")}</p>
      ) : (
        Object.entries(grouped).map(([month, festivals]) => (
          <div key={month} className="festival-month-group">
            <h2 className="festival-month-heading">{month}</h2>
            <div className="festival-cards">
              {festivals.map((f, i) => {
                const d = new Date(f.nextDate);
                const templeNames = f.templeIds
                  .map((id) => localize(temples.find((t) => t.id === id), "name", i18n.language))
                  .filter(Boolean);
                return (
                  <div key={i} className="festival-card">
                    <div className="festival-card-left">
                      <div className="festival-date-box">
                        <span className="festival-day">
                          {d.getDate()}
                        </span>
                        <span className="festival-month-short">
                          {d.toLocaleString(dateLocale, { month: "short" })}
                        </span>
                      </div>
                    </div>
                    <div className="festival-card-right">
                      <div className="festival-card-title">
                        <h3>{localize(f, "name", i18n.language)}</h3>
                        {f.daysAway === 0 && (
                          <span className="festival-today-tag">{t("festivalCalendar.todayTag")}</span>
                        )}
                        {f.daysAway <= 7 && f.daysAway > 0 && (
                          <span className="festival-soon-tag">
                            {t("festivalCalendar.daysAwayTag", { count: f.daysAway })}
                          </span>
                        )}
                      </div>
                      <p className="festival-desc">{localize(f, "description", i18n.language)}</p>
                      <div className="festival-temple-tags">
                        {templeNames.map((name) => (
                          <span key={name} className="festival-temple-tag">
                            {name}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}
    </main>
  );
}

// =========================
// DISTANCE / TRAVEL TIME UTILITY
// (Used by the Multi-Temple Planner — unaffected by the schema change)
// =========================

function getDistanceKm(lat1, lng1, lat2, lng2) {
  const R = 6371; // Earth radius in km

  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

function estimateTravelMinutes(distanceKm) {
  const avgCitySpeedKmph = 30; // assumption for local city travel
  return Math.round((distanceKm / avgCitySpeedKmph) * 60);
}

// Real road travel time via OSRM's free public routing server (no API key).
// Falls back to the straight-line estimate above if OSRM is unreachable,
// rate-limited, or returns no route (e.g. offline, or points across water).
// NOTE: router.project-osrm.org is a shared DEMO server — fine for
// development/testing, but for real production traffic you'd want to
// self-host OSRM (or switch to Google Maps Directions API) since the
// demo server has no uptime/rate-limit guarantees.
async function fetchRoadTravelMinutes(lat1, lng1, lat2, lng2, fallbackDistanceKm) {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${lng1},${lat1};${lng2},${lat2}?overview=false`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("OSRM request failed");

    const data = await res.json();
    const durationSeconds = data?.routes?.[0]?.duration;
    if (data.code !== "Ok" || typeof durationSeconds !== "number") {
      throw new Error("No route found");
    }

    return Math.max(1, Math.round(durationSeconds / 60));
  } catch {
    return estimateTravelMinutes(fallbackDistanceKm);
  }
}

// Turns a typed place name (anywhere in the world) into {lat, lng} using
// OpenStreetMap's free Nominatim service. Used by the Planner's optional
// "Starting point" box. Returns null if nothing was found.
async function geocodePlace(placeName, lang) {
  // Allow pasting coordinates straight from Google Maps, e.g. "9.4749669, 77.8099295"
  const coord = placeName.match(/^\s*(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/);
  if (coord) {
    const lat = parseFloat(coord[1]);
    const lng = parseFloat(coord[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
  }
  // Long street addresses often fail as one string, so retry with the
  // leading part (door no./street) dropped each time.
  const parts = placeName.split(",").map((x) => x.trim()).filter(Boolean);
  for (let i = 0; i < Math.min(parts.length, 3); i++) {
    const found = await geocodeOnce(parts.slice(i).join(", "), lang);
    if (found) return found;
  }
  return null;
}

// Turns live {lat, lng} into a readable place name (OpenStreetMap, free).
async function reversePlace(lat, lng, lang) {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&zoom=14&accept-language=${encodeURIComponent(
      lang || "en"
    )}&lat=${lat}&lon=${lng}`;
    const res = await fetch(url);
    if (!res.ok) return "";
    const data = await res.json();
    const a = data.address || {};
    return (
      [a.suburb || a.village || a.neighbourhood, a.city || a.town || a.county, a.state]
        .filter(Boolean)
        .join(", ") || data.display_name || ""
    );
  } catch {
    return "";
  }
}

async function geocodeOnce(placeName, lang) {
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=${encodeURIComponent(
      lang || "en"
    )}&q=${encodeURIComponent(placeName)}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    if (!Array.isArray(data) || !data.length) return null;
    return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
  } catch {
    return null;
  }
}

function formatMinutes(minutes) {
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;

  if (hrs === 0) return `${mins} min`;
  return `${hrs}h ${mins}m`;
}
// ==========================================
// DYNAMIC FESTIVAL REMINDER BANNER
// Automatically switches to next events!
// (Currently not mounted anywhere in <App />, kept translated for
// when/if it gets wired back in.)
// ==========================================
function FestivalReminderBanner() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [reminded, setReminded] = useState(false);
  const [visible, setVisible] = useState(true);

  // Extract all festival events dynamically from temples array
  const allUpcomingEvents = temples.flatMap((temple) =>
    (temple.events || []).map((eventName) => ({
      title: eventName,
      templeName: temple.name,
      templeId: temple.id,
    }))
  );

  // Fallback list if temples array is empty
  const eventsList = allUpcomingEvents.length > 0 ? allUpcomingEvents : [
    { title: "Maha Shivaratri Special Abhishekam", templeName: "Perur Pateeswarar Temple", templeId: 1 },
    { title: "Thaipoosam Celebration", templeName: "Marudhamalai Temple", templeId: 2 },
    { title: "Panguni Uthiram Festival", templeName: "Echanari Vinayagar Temple", templeId: 3 }
  ];

  const currentEvent = eventsList[currentIndex];

  const handleNextEvent = () => {
    setReminded(false);
    // Loop back to start if reached the end of list
    if (currentIndex + 1 < eventsList.length) {
      setCurrentIndex(currentIndex + 1);
    } else {
      setCurrentIndex(0);
    }
  };

  if (!visible || !currentEvent) return null;

  return (
    <div className="reminder-banner">
      <div className="reminder-content">
        <span className="reminder-icon">🪔</span>
        <div className="reminder-text">
          <strong>{t("festivalReminder.upcomingEvent")}</strong> {currentEvent.title} {t("festivalReminder.at")}{" "}
          <span>{currentEvent.templeName}</span>
        </div>
      </div>

      <div className="reminder-actions">
        <button
          className={`reminder-btn ${reminded ? "reminded" : ""}`}
          onClick={() => setReminded(!reminded)}
        >
          {reminded ? t("festivalReminder.reminderSet") : t("festivalReminder.setReminder")}
        </button>

        {/* Next Event Button to see what's after this */}
        <button className="reminder-view-btn" onClick={handleNextEvent}>
          {t("festivalReminder.nextEvent")}
        </button>

        <button
          className="reminder-view-btn"
          onClick={() => navigate("/calendar")}
        >
          {t("festivalReminder.viewCalendar")}
        </button>

        <button className="reminder-close" onClick={() => setVisible(false)}>
          ✕
        </button>
      </div>
    </div>
  );
}

// =========================
// NAVBAR
// =========================

function Navbar() {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const isHome = location.pathname === "/";
  const [sosOpen, setSosOpen] = useState(false);
  const closeMenu = () => {};
  const navRef = useRef(null);
  const navMarqueeRef = useRef(null);
  useAutoScrollMarquee(navMarqueeRef, { pxPerFrame: 0.6 });

  const isAdminLoggedIn = !!getAdminSession()?.token;

  // Navbar is translucent so each page's own background photo shows
  // through it (see .navbar's rgba background in App.css) — but that
  // only looks right while the page is scrolled to the very top. Once
  // the user scrolls down, the page's OWN scrolling content (temple
  // cards, text, etc.) ends up directly behind the navbar and bleeds
  // through it in an overlapping, messy way instead of just a calm
  // background tint. Reference site (incredibleindia.gov.in) handles
  // this by staying translucent only at the top, then switching to a
  // solid navbar the moment you scroll — same fix here via a small
  // scroll listener + the .navbar-scrolled class in App.css.
  const [isScrolled, setIsScrolled] = useState(false);
  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [location.pathname]);

  // Measures the navbar's *actual* rendered height (which varies — single
  // row on desktop, two rows on mobile where the logo/admin row and the
  // Home...SOS marquee stack, and taller still in Tamil since its text
  // runs wider) and exposes it as --navbar-h so the festival banner and
  // hero section below can follow it exactly instead of relying on
  // guessed pixel breakpoints (60px/116px etc.) that drift out of sync.
  useLayoutEffect(() => {
    const setNavHeight = () => {
      const h = navRef.current?.offsetHeight || 60;
      document.documentElement.style.setProperty("--navbar-h", `${h}px`);
    };

    setNavHeight();
    if (!navRef.current) return;

    const observer = new ResizeObserver(setNavHeight);
    observer.observe(navRef.current);
    return () => observer.disconnect();
  }, [i18n.language, isHome]);

  // SOS now scrolls inside the marquee, on both desktop/tab AND mobile —
  // styled as plain text (see .nav-marquee-sos in App.css) so it reads
  // exactly like Home/Temples/etc, with the page's own background
  // showing through behind the letters instead of a solid pill.
  const renderSOS = (keyPrefix) => (
    <button
      key={`${keyPrefix}-sos`}
      type="button"
      className="nav-marquee-sos"
      aria-label={t("sos.openAria")}
      onClick={() => {
        closeMenu();
        setSosOpen(true);
      }}
    >
      <span className="nav-marquee-sos-icon">🆘</span>
      <span>{t("sos.openLabel")}</span>
    </button>
  );

  // The 8 nav links + SOS, as a function so it can be rendered twice
  // for the marquee (each copy needs its own unique keys). Admin Login
  // is NOT part of this scrolling set anymore — it's always a static
  // button (see .navbar-right below), on both desktop/tab and mobile.
  const renderNavItems = (keyPrefix) => (
    <>
      <NavLink key={`${keyPrefix}-home`} to="/" end onClick={closeMenu}>{t("nav.home")}</NavLink>
      <NavLink key={`${keyPrefix}-temples`} to="/temples" onClick={closeMenu}>{t("nav.temples")}</NavLink>
      <NavLink key={`${keyPrefix}-calendar`} to="/calendar" onClick={closeMenu}>{t("nav.festivals")}</NavLink>
      <NavLink key={`${keyPrefix}-planner`} to="/planner" onClick={closeMenu}>{t("nav.planner")}</NavLink>
      <NavLink key={`${keyPrefix}-hospitality`} to="/hospitality" onClick={closeMenu}>{t("nav.hospitality")}</NavLink>
      <NavLink key={`${keyPrefix}-feedback`} to="/feedback" onClick={closeMenu}>{t("nav.feedback")}</NavLink>
      <NavLink key={`${keyPrefix}-requests`} to="/requests" onClick={closeMenu}>{t("nav.requests")}</NavLink>
      <NavLink key={`${keyPrefix}-compare`} to="/compare" onClick={closeMenu}>{t("nav.compare")}</NavLink>
      {renderSOS(keyPrefix)}
    </>
  );

  return (
    <>
      <nav ref={navRef} className={`navbar ${isHome ? "navbar-overlay" : ""} ${isScrolled ? "navbar-scrolled" : ""}`}>
        {/* Grouped so logo + Admin Login + Language can never split across
           two lines on their own (see .navbar-top-row in App.css) — the
           outer .navbar only ever has to arrange two things: this block,
           and the marquee below it. */}
        <div className="navbar-top-row">
          <Link to="/" className="logo" onClick={closeMenu}>
            <img
              src="/logo/Smalllogo-temple.jpg"
              alt="Divine Trails"
              onError={(e) => {
                e.target.onerror = null;
                e.target.src =
                  "https://picsum.photos/seed/divinetrails-logo/60/60";
              }}
            />
            <span>{t("nav.logoName")}</span>
          </Link>

          <div className="navbar-right">
            {/* Admin Login — always static (never scrolls), on both
               desktop/tab and mobile. On mobile this sits on the same
               top row as the logo (row 1), right side, next to Language;
               the marquee (Home...SOS) becomes its own row below via
               CSS — see .navbar / .nav-links mobile rules in App.css. */}
            {/* Always labelled "Admin Login". If the admin already has a
               session in this tab it goes straight to the dashboard,
               otherwise to the login page. The session lives in
               sessionStorage, so closing the tab ends it (TC21). */}
            <Link
              to={isAdminLoggedIn ? "/admin-dashboard" : "/admin-login"}
              className="admin-button admin-button-desktop"
            >
              {t("nav.adminLogin")}
            </Link>

            <LanguageSwitcher />
          </div>
        </div>

        <div className="nav-links">
          <div className="nav-marquee-viewport" ref={navMarqueeRef}>
            <div className="nav-marquee-track">
              {renderNavItems("a")}
              {renderNavItems("b")}
            </div>
          </div>
        </div>
      </nav>

      {sosOpen && <SOSModal onClose={() => setSosOpen(false)} />}
    </>
  );
}


// =========================
// SOS / EMERGENCY MODULE
// Floating button available on every page. Shows India-wide emergency
// helplines, and when the visitor is on a temple's details page, also
// shows the nearest police station & hospital pulled from that
// temple's own hospitality data.
// =========================

const NATIONAL_EMERGENCY_CONTACTS = [
  { key: "emergency", number: "112", icon: "🚨" },
  { key: "police", number: "100", icon: "🚓" },
  { key: "ambulance", number: "108", icon: "🚑" },
  { key: "fire", number: "101", icon: "🔥" },
  { key: "womenHelpline", number: "1091", icon: "🆘" },
  { key: "disasterManagement", number: "1070", icon: "🌪️" },
];

// Strips everything except digits/+ so tel: links dial cleanly
// even when the stored number has spaces or dashes.
function buildTelLink(number) {
  return `tel:${String(number).replace(/[^\d+]/g, "")}`;
}

// Reads the current route to figure out which temple (if any) is
// being viewed, so the SOS panel can surface local emergency contacts.
function useCurrentTemple() {
  const location = useLocation();
  const match = location.pathname.match(/^\/temple\/(\d+)/);
  if (!match) return null;
  return temples.find((temple) => temple.id === Number(match[1])) ?? null;
}

function SOSContactRow({ role, place }) {
  const { t, i18n } = useTranslation();
  if (!place) return null;

  return (
    <div className="sos-contact-row">
      <div className="sos-contact-info">
        <p className="sos-contact-role">{role}</p>
        <p className="sos-contact-name">{localize(place, "name", i18n.language)}</p>
        {place.distance && (
          <p className="sos-contact-meta">📏 {t("sos.distanceAway", { distance: place.distance })}</p>
        )}
      </div>

      <div className="sos-contact-actions">
        {place.contact && (
          <a className="sos-call-button" href={buildTelLink(place.contact)}>
            {t("sos.call")}
          </a>
        )}
        {place.mapsLink && (
          <a
            className="sos-map-button"
            href={buildMapsSearchUrl(place.name, place.address)}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("sos.map")}
          </a>
        )}
      </div>
    </div>
  );
}

function SOSModal({ onClose }) {
  const { t, i18n } = useTranslation();   
  const temple = useCurrentTemple();
  const nearestPolice = temple?.hospitality?.policeStation?.[0];
  const nearestHospital = temple?.hospitality?.hospital?.[0];
  const hasLocalHelp = Boolean(nearestPolice || nearestHospital);

  return (
    <div className="sos-overlay" onClick={onClose}>
      <div
        className="sos-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t("sos.openAria")}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sos-modal-header">
          <h2>{t("sos.title")}</h2>
          <button
            type="button"
            className="sos-close-button"
            onClick={onClose}
            aria-label={t("sos.closeAria")}
          >
            ✕
          </button>
        </div>

        <section className="sos-section">
          <h3>{t("sos.nationalNumbers")}</h3>

          <div className="sos-national-grid">
            {NATIONAL_EMERGENCY_CONTACTS.map((contact) => (
              <a
                key={contact.number}
                className="sos-national-card"
                href={buildTelLink(contact.number)}
              >
                <span className="sos-national-icon">{contact.icon}</span>
                <span className="sos-national-label">{t(`sos.contacts.${contact.key}`)}</span>
                <span className="sos-national-number">{contact.number}</span>
              </a>
            ))}
          </div>
        </section>

        {temple && (
          <section className="sos-section">
            <h3>{t("sos.nearestHelp", { temple: localize(temple, "name", i18n.language) })}</h3>

            {hasLocalHelp ? (
              <div className="sos-local-contacts">
                <SOSContactRow role={t("sos.police")} place={nearestPolice} />
                <SOSContactRow role={t("sos.hospital")} place={nearestHospital} />
              </div>
            ) : (
              <p className="sos-hint">
                {t("sos.noLocalHelp")}
              </p>
            )}
          </section>
        )}

        {!temple && (
          <p className="sos-hint">
            {t("sos.openTempleHint")}
          </p>
        )}
      </div>
    </div>
  );
}


// =========================
// HOME MODULE
// =========================

function Home() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const homeCardsRef = useRef(null);
  useAutoScrollMarquee(homeCardsRef, { pxPerFrame: 0.5 });

  return (
    <>
      <section className="hero hero-video-section">
        <video
          className="hero-video"
          autoPlay
          muted
          loop
          playsInline
          poster="/logo/Mainlogo-temple.jpg"
        >
          <source src="/hero-video.mp4" type="video/mp4" />
        </video>
        <div className="hero-video-overlay"></div>

        <div className="hero-content hero-content-overlay">
          <p className="label">{t("home.heroLabel")}</p>

          <h1>
            {t("home.heroTitleLine1")}
            <br />
            {t("home.heroTitleLine2")}
          </h1>

          <p>
            {t("home.heroDesc")}
          </p>

          <div className="hero-button-group">
            <button onClick={() => navigate("/temples")}>
              {t("home.exploreBtn")}
            </button>

            <button
              className="secondary-button"
              onClick={() => navigate("/planner")}
            >
              {t("home.planBtn")}
            </button>
          </div>
        </div>
      </section>

      <section className="home-section">
        <p className="label">{t("home.sectionLabel")}</p>
        <h2>{t("home.sectionTitle")}</h2>

        <div className="home-cards" ref={homeCardsRef}>
          <div className="home-cards-track">
            {[1, 2].map((copy) => (
              <div className="home-cards-set" key={copy}>
                <div className="home-card">
                  <div className="home-card-img-wrap">
                    <img
                      src="/info/Temple discovery.jpg"
                      alt="Temple Discovery"
                      className="home-card-img"
                    />
                  </div>
                  <h3>{t("home.card1Title")}</h3>
                  <p>{t("home.card1Desc")}</p>
                </div>

                <div className="home-card">
                  <div className="home-card-img-wrap">
                    <img
                      src="/info/Visitor_Facility_Centre.jpg"
                      alt="Facility Information"
                      className="home-card-img"
                    />
                  </div>
                  <h3>{t("home.card2Title")}</h3>
                  <p>{t("home.card2Desc")}</p>
                </div>

                <div className="home-card">
                  <div className="home-card-img-wrap">
                    <img
                      src="/info/Hospitality.png"
                      alt="Hospitality Services"
                      className="home-card-img"
                    />
                  </div>
                  <h3>{t("home.card3Title")}</h3>
                  <p>{t("home.card3Desc")}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

// =========================
// TEMPLES MODULE (directory / search)
// =========================
const ACCESSIBILITY_FILTER_OPTIONS = [
  { value: "all", labelKey: "all" },
  { value: "accessible", labelKey: "accessible" },
  { value: "full", labelKey: "full" },
  { value: "partial", labelKey: "partial" },
];

const SORT_OPTIONS = [
  { value: "default", labelKey: "default" },
  { value: "comfortDesc", labelKey: "comfortDesc" },
  { value: "ratingDesc", labelKey: "ratingDesc" },
  { value: "accessibilityDesc", labelKey: "accessibilityDesc" },
  { value: "nameAsc", labelKey: "nameAsc" },
];

function getAccessibilityPercent(temple) {
  const percent = temple.accessibilityScore?.percent ?? 0;
  return percent <= 1 ? Math.round(percent * 100) : Math.round(percent);
}

function matchesAccessibilityFilter(temple, accessibilityFilter) {
  const pct = getAccessibilityPercent(temple);
  if (accessibilityFilter === "full") return pct >= 75;
  if (accessibilityFilter === "partial") return pct >= 50 && pct < 75;
  if (accessibilityFilter === "accessible") return pct >= 50;
  return true;
}

function sortTemples(templeList, sortBy) {
  const sorted = [...templeList];
  if (sortBy === "comfortDesc") {
    sorted.sort((a, b) => calculateComfortScore(b) - calculateComfortScore(a));
  } else if (sortBy === "ratingDesc") {
    sorted.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
  } else if (sortBy === "accessibilityDesc") {
    sorted.sort((a, b) => getAccessibilityPercent(b) - getAccessibilityPercent(a));
  } else if (sortBy === "nameAsc") {
    sorted.sort((a, b) => a.name.localeCompare(b.name));
  }
  return sorted;
}

  function Temples() {
  const { t, i18n } = useTranslation();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [accessibilityFilter, setAccessibilityFilter] = useState("all");
  const [sortBy, setSortBy] = useState("default");
  const navigate = useNavigate();

  // Keep the filter *value* as the raw English category (used for matching
  // temple.category below), but show the localized (Tamil/Hindi) label to
  // the user. Falls back to English if a temple is missing category_ta/hi.
  const categoryLabels = {};
  temples.forEach((temple) => {
    if (!categoryLabels[temple.category]) {
      categoryLabels[temple.category] = localize(temple, "category", i18n.language);
    }
  });
  const categoryOptions = Object.keys(categoryLabels);

  const hasActiveFilters =
    search !== "" ||
    categoryFilter !== "all" ||
    accessibilityFilter !== "all" ||
    sortBy !== "default";

  const clearFilters = () => {
    setSearch("");
    setCategoryFilter("all");
    setAccessibilityFilter("all");
    setSortBy("default");
  };

  const searchedTemples = temples.filter((temple) => {
    const query = search.toLowerCase();
    return (
      temple.name.toLowerCase().includes(query) ||
      temple.location.toLowerCase().includes(query) ||
      temple.deity.toLowerCase().includes(query) ||
      temple.category.toLowerCase().includes(query)
    );
  });

  const categoryFilteredTemples = searchedTemples.filter((temple) =>
    categoryFilter === "all" ? true : temple.category === categoryFilter
  );

  const accessibilityFilteredTemples = categoryFilteredTemples.filter((temple) =>
    matchesAccessibilityFilter(temple, accessibilityFilter)
  );

  const filteredTemples = sortTemples(accessibilityFilteredTemples, sortBy);
  return (
    <main className="page temples-page">
      <div className="page-hero-band">
        <span className="page-hero-icon">🛕</span>
        <p className="label">{t("temples.label")}</p>
        <h1>{t("temples.title")}</h1>
      </div>

      <input
        className="search-box"
        type="text"
        placeholder={t("temples.searchPlaceholder")}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      <div className="filter-bar">
        <div className="filter-field">
          <label>{t("temples.categoryLabel")}</label>
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="all">{t("temples.allCategories")}</option>
            {categoryOptions.map((category) => (
              <option key={category} value={category}>{categoryLabels[category]}</option>
            ))}
          </select>
        </div>

        <div className="filter-field">
          <label>{t("temples.accessibilityLabel")}</label>
          <select value={accessibilityFilter} onChange={(e) => setAccessibilityFilter(e.target.value)}>
            {ACCESSIBILITY_FILTER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{t(`temples.accessibilityOptions.${option.labelKey}`)}</option>
            ))}
          </select>
        </div>

        <div className="filter-field">
          <label>{t("temples.sortLabel")}</label>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{t(`temples.sortOptions.${option.labelKey}`)}</option>
            ))}
          </select>
        </div>

        {hasActiveFilters && (
          <button type="button" className="filter-clear-button" onClick={clearFilters}>
            {t("temples.clearFilters")}
          </button>
        )}
      </div>

      <p className="filter-results-count">
        {t("temples.showing", { count: filteredTemples.length, total: temples.length })}
      </p>

      {filteredTemples.length === 0 && (
        <p className="filter-empty-state">
          {t("temples.noMatch")}
        </p>
      )}

      <div className="temple-grid">
        {filteredTemples.map((temple) => (
          <div className="temple-card" key={temple.id}>
            <div className="temple-icon">
              <img
                src={temple.image || PLACEHOLDER_IMAGE}
                alt={localize(temple, "name", i18n.language)}
                onError={handleImageError}
              />
            </div>

            <div className="temple-card-top-row">
              <p className="temple-category">{localize(temple, "category", i18n.language)}</p>
              <ComfortBadge score={calculateComfortScore(temple)} />
            </div>

            <h2>{localize(temple, "name", i18n.language)}</h2>
            <p>🙏 {localize(temple, "deity", i18n.language)}</p>
           <p>📍 {localize(temple, "location", i18n.language)}</p>

            <p className="rating">
              {temple.rating != null ? (
                <>⭐ {temple.rating}<InfoTooltip text={t("temples.ratingInfo")} /></>
              ) : (
                t("temples.notRatedYet")
              )}
            </p>

            <AccessibilityBadge temple={temple} showPercent />
              <button onClick={() => navigate(`/temple/${temple.id}`)}>
                {t("temples.viewDetails")}
              </button>
          </div>
        ))}
      </div>
    </main>
  );
}

// =========================
// TEMPLE DETAILS
// (Facilities are now rendered dynamically — 6 categories, 30 fields —
// instead of the old 6 hardcoded <Facility /> components.)
// =========================

// Maps a notice's "type" to the i18n keys that render its message —
// "upcoming" is shown before effectiveDate (includes the date, as advance
// notice), "active" is shown once that date has passed (no date, since
// it's just an ongoing rule at that point).
// Add a new entry here whenever a new notice type is introduced in
// temples.js (each notice object needs { type, effectiveDate }).
const NOTICE_MESSAGE_KEYS = {
  mobileBan: {
    upcoming: "templeDetails.mobileBanNotice",
    active: "templeDetails.mobileBanNoticeActive",
  },
};

function TempleNotices({ notices, language }) {
  const { t } = useTranslation();
  if (!notices || notices.length === 0) return null;

  const locale = getDateLocale(language);
  const today = new Date();

  return (
    <div className="temple-notice-list">
      {notices.map((notice, i) => {
        const keys = NOTICE_MESSAGE_KEYS[notice.type];
        if (!keys) return null;

        const effectiveDate = notice.effectiveDate ? new Date(notice.effectiveDate) : null;
        const isActive = effectiveDate ? effectiveDate <= today : true;

        // Once the effective date has passed, drop the date and show the
        // plain "active" wording instead of "...from 1 September 2026".
        if (isActive) {
          return (
            <div className="temple-notice-banner" key={`${notice.type}-${i}`}>
              {t(keys.active)}
            </div>
          );
        }

        const formattedDate = effectiveDate
          ? effectiveDate.toLocaleDateString(locale, {
              year: "numeric",
              month: "long",
              day: "numeric",
            })
          : "";

        return (
          <div className="temple-notice-banner" key={`${notice.type}-${i}`}>
            {t(keys.upcoming, { date: formattedDate })}
          </div>
        );
      })}
    </div>
  );
}

function TempleDetails() {
  const { t, i18n } = useTranslation();
  const { id } = useParams();
  const temple = temples.find((item) => item.id === Number(id));

  if (!temple) {
    return <h1>{t("templeDetails.notFound")}</h1>;
  }

  return (
    <main className="page temple-details-page">
      <div className="details-header">
        <div className="large-temple-icon">
          <img
            src={temple.image || PLACEHOLDER_IMAGE}
            alt={localize(temple, "name", i18n.language)}
            onError={handleImageError}
          />
        </div>

        <div>
          <p className="label">{t("templeDetails.label")}</p>
          <h1>{localize(temple, "name", i18n.language)}</h1>

          <p>📍 {temple.address ? localize(temple, "address", i18n.language) : localize(temple, "location", i18n.language)}</p>
          <p>🙏 {localize(temple, "deity", i18n.language)}</p>
          <p>🕒 {formatOpeningHours(temple.openingHours, t)}</p>

          {temple.hrceManaged === "Yes" && (
            <p className="hrce-badge">{t("templeDetails.hrceManaged")}</p>
          )}
        </div>
      </div>

      <TempleNotices notices={temple.notices} language={i18n.language} />

      <section className="details-section">
        <h2>{t("templeDetails.availableFacilities")}</h2>

        {Object.entries(temple.facilities).map(
          ([categoryKey, categoryFields]) => (
            <div className="facility-category-block" key={categoryKey}>
              <h3>
                {FACILITY_CATEGORY_ICONS[categoryKey]}{" "}
                {t(`facilities.categories.${categoryKey}`)}
              </h3>

              <div className="facility-grid">
                {Object.entries(categoryFields).map(
                  ([facilityKey, field]) => (
                    <FacilityChip
                      key={facilityKey}
                      label={
                        field.customLabel
                          ? localize(field, "customLabel", i18n.language)
                          : t(`facilities.items.${facilityKey}`)
                      }
                      field={field}
                    />
                  )
                )}
              </div>
            </div>
          )
        )}
      </section>
      <section className="details-section">
        <h2>{t("templeDetails.serviceFeeDetails")}</h2>
        {temple.serviceFees && temple.serviceFees.length > 0 ? (
  <div className="service-list">
    {temple.serviceFees.map((service, i) => (
      <div className="service-item" key={`${service.item}-${i}`}>
        <div className="service-item-content">

          <div className="service-item-name">
            <span className="service-icon">🎫</span>
            <span>{localize(service, "item", i18n.language)}</span>
          </div>

          {service.remarks && (
            <div className="service-item-remarks">
              {localize(service, "remarks", i18n.language)}
            </div>
          )}

        </div>

        <div className="service-item-price">
          {service.amount}
        </div>
      </div>
    ))}
  </div>
) : (
  <p className="pooja-schedule-empty">
    {t("templeDetails.noServiceFee")}
  </p>
)}
      </section>
      <section className="details-section">
        <h2>{t("templeDetails.dailyPoojaSchedule")}</h2>

        {temple.dailyPooja && temple.dailyPooja.length > 0 ? (
          <div className="pooja-schedule-list">
            {temple.dailyPooja.map((pooja, i) => (
              <div className="pooja-item" key={`${pooja.name}-${i}`}>
  <div className="pooja-item-content">

    <div className="pooja-item-name">
      <span className="pooja-icon">🕉️</span>
      <span>{localize(pooja, "name", i18n.language)}</span>
    </div>

    {pooja.remarks && (
      <div className="pooja-item-remarks">
        {localize(pooja, "remarks", i18n.language)}
      </div>
    )}

  </div>

  <div className="pooja-item-time">
    {pooja.timing}
  </div>
</div>
            ))}
          </div>
        ) : (
          <p className="pooja-schedule-empty">
            {t("templeDetails.noDailyPooja")}
          </p>
        )}
      </section>

      <section className="details-section">
        <h2>{t("templeDetails.specialEvents")}</h2>
        <div className="event-list">
          {temple.events.map((event, i) => {
            const localizedEvent =
              i18n.language === "ta"
                ? temple.events_ta?.[i] || event
                : i18n.language === "hi"
                ? temple.events_hi?.[i] || event
                : event;
            return (
              <div className="event-item" key={event}>
                📅 {localizedEvent}
              </div>
            );
          })}
        </div>
      </section>

      {(temple.contact?.phone ||
        temple.contact?.eoName ||
        temple.contact?.eoEmail) && (
        <section className="details-section">
          <h2>{t("templeDetails.templeContact")}</h2>

          <div className="event-list">
            {temple.contact.phone && (
              <div className="event-item">📞 {temple.contact.phone}</div>
            )}
            {temple.contact.eoName && (
              <div className="event-item">
                👤 {t("templeDetails.executiveOfficer", { name: localize(temple.contact, "eoName", i18n.language) })}
              </div>
            )}
            {temple.contact.eoEmail && (
              <div className="event-item">✉️ {temple.contact.eoEmail}</div>
            )}
          </div>
        </section>
      )}

      {temple.sourceUrl && (
        <p className="source-link">
          <a href={temple.sourceUrl} target="_blank" rel="noopener noreferrer">
            {t("templeDetails.officialWebsite")}
          </a>
        </p>
      )}
    </main>
  );
}

// =========================
// FACILITY CHIP
// (Replaces the old image-based <Facility /> component — there's no
// individual icon image for each of the 30 facility fields, so this
// reuses the existing .facility-card styling with a status icon instead.)
//
// Clicking an "Available" card now opens a full HR&CE-style detail popup
// (count / location / description / photo) via FacilityDetailModal,
// instead of just toggling the location text inline. Facilities that only
// have status+location (no count/details/image yet) still work fine —
// the modal just shows what's there and falls back to
// common.locationNotDocumented when nothing is.
// =========================

function FacilityChip({ label, field }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const isAvailable = field.status === "Available";

  return (
    <>
      <div className="facility-card">
        <h3>
          {statusIcon(field.status)} {label}
        </h3>
        <p>{translateStatus(t, field.status)}</p>

        {isAvailable && (
          <button
            type="button"
            className="facility-view-details-btn"
            onClick={() => setOpen(true)}
          >
            {t("common.tapToSeeLocation")}
          </button>
        )}
      </div>

      {open && (
        <FacilityDetailModal
          label={label}
          field={field}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

// =========================
// FACILITY DETAIL MODAL
// (HR&CE-style popup — title bar, count, location, description, photo.
// Mirrors the SOSModal overlay pattern so it behaves/feels consistent
// with the rest of the site.)
// =========================

function FacilityDetailModal({ label, field, onClose }) {
  const { t, i18n } = useTranslation();
  const location = localize(field, "location", i18n.language);
  const details = localize(field, "details", i18n.language);

  return createPortal(
    // Portalled straight to document.body instead of rendering inline
    // in the page tree. Reason: the page wrapper (.temple-details-page
    // etc.) uses isolation:isolate so its own background photo layers
    // correctly (see App.css) — but that also traps any z-index inside
    // it to its own local stacking context, so this modal's z-index
    // could never actually rise above the sticky Navbar (a sibling
    // context) no matter how high its z-index was set — it looked
    // "hidden behind" the navbar/banner. Rendering to document.body
    // escapes that trap entirely.
    <div className="facility-modal-overlay" onClick={onClose}>
      <div
        className="facility-modal"
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header + photo stay pinned at the top of the modal while the
            count/location/details text underneath scrolls independently. */}
        <div className="facility-modal-sticky-top">
          <div className="facility-modal-header">
            <h2>{label}</h2>
            <button
              type="button"
              className="facility-modal-close"
              onClick={onClose}
              aria-label={t("common.close")}
            >
              ✕
            </button>
          </div>

          {field.image && (
            <img
              className="facility-modal-image"
              src={field.image}
              alt={label}
              onError={handleImageError}
            />
          )}
        </div>

        <div className="facility-modal-body">
          {field.count != null && (
            <p className="facility-modal-row">
              <span className="facility-modal-label">
                {t("facilityDetail.count")}
              </span>{" "}
              - {field.count}
            </p>
          )}

          <p className="facility-modal-row">
            <span className="facility-modal-label">
              {t("facilityDetail.location")}
            </span>{" "}
            - {location || t("common.locationNotDocumented")}
          </p>

          {details && (
            <p className="facility-modal-row facility-modal-details">
              <span className="facility-modal-label">
                {t("facilityDetail.details")}
              </span>{" "}
              - {details}
            </p>
          )}
        </div>

        <div className="facility-modal-footer">
          <button type="button" className="facility-modal-hide" onClick={onClose}>
            {t("facilityDetail.hide")}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

// =========================
// MULTI-TEMPLE DARSHAN PLANNER
// (Unaffected by the facility/hospitality schema change — still uses
// lat, lng and avgVisitDuration exactly as before.)
// =========================

// Shows the user's start point on an OpenStreetMap map (free, no API key).
// The pin can be dragged (or the map tapped) to set the exact spot.
function LocationMap({ location, accuracy, onPick }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const circleRef = useRef(null);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  useEffect(() => {
    const map = L.map(containerRef.current).setView([10.9, 78.0], 7);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "© OpenStreetMap contributors",
    }).addTo(map);
    map.on("click", (e) => onPickRef.current(e.latlng.lat, e.latlng.lng));
    mapRef.current = map;
    setTimeout(() => map.invalidateSize(), 250);
    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !location) return;
    const latlng = [location.lat, location.lng];

    if (!markerRef.current) {
      const icon = L.divIcon({
        html: '<div style="font-size:30px;line-height:30px">📍</div>',
        className: "",
        iconSize: [30, 30],
        iconAnchor: [15, 30],
      });
      markerRef.current = L.marker(latlng, { draggable: true, icon }).addTo(map);
      markerRef.current.on("dragend", () => {
        const pos = markerRef.current.getLatLng();
        onPickRef.current(pos.lat, pos.lng);
      });
      map.setView(latlng, accuracy > 5000 ? 11 : 15);
    } else {
      markerRef.current.setLatLng(latlng);
      map.setView(latlng, map.getZoom());
    }

    if (circleRef.current) {
      circleRef.current.remove();
      circleRef.current = null;
    }
    if (accuracy > 0) {
      circleRef.current = L.circle(latlng, {
        radius: accuracy,
        weight: 1,
        color: "#8a3a14",
        fillOpacity: 0.1,
      }).addTo(map);
    }
  }, [location, accuracy]);

  // isolation keeps the map's internal z-indexes below the sticky header
  return (
    <div
      ref={containerRef}
      style={{
        height: "300px",
        width: "100%",
        borderRadius: "12px",
        isolation: "isolate",
        margin: "12px 0",
      }}
    />
  );
}

function Planner() {
  const { t, i18n } = useTranslation();
  const [selectedIds, setSelectedIds] = useState([]);
  const [availableHours, setAvailableHours] = useState(0);
  const [itinerary, setItinerary] = useState(null);
  const [locationStatus, setLocationStatus] = useState("idle"); // idle | loading | denied | unavailable
  const [itineraryLoading, setItineraryLoading] = useState(false);
  // "best" = shortest total trip (auto order), "mine" = exactly the order the user tapped
  const [routeMode, setRouteMode] = useState("best");
  // Where the user is starting from (live GPS or a typed place). Kept so
  // that removing a stop re-builds the route from the same start point.
  const [originLocation, setOriginLocation] = useState(null);
  const [startPlace, setStartPlace] = useState("");
  const [startPlaceError, setStartPlaceError] = useState(false);
  const [detectedName, setDetectedName] = useState("");
  const [gpsAccuracy, setGpsAccuracy] = useState(0); // metres; big = approximate (PC Wi-Fi/IP)
  const [showManualStart, setShowManualStart] = useState(false);
  const [locationError, setLocationError] = useState(""); // "" | "blocked" | "failed"
  const manualPinRef = useRef(false); // true once the user has set the pin / typed a place
  const lastNamedRef = useRef(null); // where we last asked for a place name

  // Small inline 3-language helper for the new "Starting point" texts, so
  // the i18n JSON files don't need to be touched at all.
  const tx = (en, ta, hi) =>
    i18n.language === "ta" ? ta : i18n.language === "hi" ? hi : en;

  // Auto-detects the user's location as soon as the Planner opens, so no
  // typing is needed. If permission is denied / GPS fails, the optional
  // "Starting point" box appears as a fallback (locationStatus "denied").
  const detectLocation = async () => {
    setLocationStatus("loading");
    setLocationError("");
    try {
      // On the web the browser itself shows the permission popup when
      // getCurrentPosition is called, so a "not granted yet" answer here
      // must NOT stop us (that was wrongly treated as "denied" before).
      try {
        const permStatus = await Geolocation.checkPermissions();
        if (permStatus.location !== "granted") {
          await Geolocation.requestPermissions();
        }
      } catch {
        /* web / unsupported: fall through to getCurrentPosition */
      }

      let position;
      try {
        position = await Geolocation.getCurrentPosition({
          enableHighAccuracy: true,
          timeout: 10000,
        });
      } catch (firstError) {
        if (firstError && firstError.code === 1) throw firstError; // really denied
        // Slow GPS / PC: retry with network (Wi-Fi) based location
        position = await Geolocation.getCurrentPosition({
          enableHighAccuracy: false,
          timeout: 15000,
          maximumAge: 60000,
        });
      }

      const loc = { lat: position.coords.latitude, lng: position.coords.longitude };
      setOriginLocation(loc);
      setGpsAccuracy(position.coords.accuracy || 0);
      setLocationStatus("granted");
      // Very rough fix (PC / weak GPS): open the "Starting point" box and
      // map pin straight away so the user can confirm the real spot.
      if ((position.coords.accuracy || 0) > 1500) setShowManualStart(true);
      setDetectedName(await reversePlace(loc.lat, loc.lng, i18n.language));
      return loc;
    } catch (err) {
      const msg = String((err && err.message) || "").toLowerCase();
      const blocked = (err && err.code === 1) || msg.includes("denied");
      setLocationError(blocked ? "blocked" : "failed");
      setLocationStatus("denied");
      return null;
    }
  };

  useEffect(() => {
    detectLocation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // User dragged the pin / tapped the map: that exact spot becomes the start.
  const handleMapPick = async (lat, lng) => {
    manualPinRef.current = true;
    const loc = { lat, lng };
    setOriginLocation(loc);
    setGpsAccuracy(0);
    setLocationStatus("granted");
    setShowManualStart(false);
    setStartPlaceError(false);
    setDetectedName(await reversePlace(lat, lng, i18n.language));
  };

  // Live tracking: keeps refining the position while the Planner is open
  // (GPS usually gets more accurate after a few seconds). Stops updating
  // as soon as the user sets the pin by hand.
  useEffect(() => {
    let watchId = null;
    let cancelled = false;
    (async () => {
      try {
        watchId = await Geolocation.watchPosition(
          { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
          async (position) => {
            if (cancelled || manualPinRef.current || !position) return;
            const loc = { lat: position.coords.latitude, lng: position.coords.longitude };
            setOriginLocation(loc);
            setGpsAccuracy(position.coords.accuracy || 0);
            setLocationStatus("granted");
            const last = lastNamedRef.current;
            const movedFar =
              !last ||
              Math.abs(last.lat - loc.lat) + Math.abs(last.lng - loc.lng) > 0.002; // ~200 m
            if (movedFar) {
              lastNamedRef.current = loc;
              const name = await reversePlace(loc.lat, loc.lng, i18n.language);
              if (!cancelled && !manualPinRef.current && name) setDetectedName(name);
            }
          }
        );
      } catch {
        /* permission denied: the manual box / map pin still work */
      }
    })();
    return () => {
      cancelled = true;
      if (watchId) Geolocation.clearWatch({ id: watchId });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleTemple = (id) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((item) => item !== id));
    } else if (selectedIds.length < 4) {
      setSelectedIds([...selectedIds, id]);
    } else {
      alert(t("planner.selectMax"));
    }
  };

  // Builds the timeline. `fromLocation` (if provided) is the user's live
  // {lat, lng} — when present, the first stop gets a real travel time from
  // where the user actually is, instead of starting the clock at 0.
  const buildItinerary = async (fromLocation, idsOverride, modeOverride) => {
    const mode = modeOverride ?? routeMode;
    const ids = idsOverride ?? selectedIds;
    const selectedTemples = ids.map((id) =>
      temples.find((temple) => temple.id === id)
    );

    // Greedy nearest-neighbor ordering (straight-line distance is fine
    // just for deciding stop ORDER — the actual travel-time numbers shown
    // to the user come from real road routing below, not this distance).
    // Picks the stop ORDER (straight-line distance is fine just for
    // deciding order — the travel times shown come from real road routing
    // below). With the user's location known and a handful of temples
    // (max 4 here = 24 possibilities), every possible order is tried and
    // the one with the SHORTEST TOTAL trip (user -> stop 1 -> ... -> last)
    // is used. Without a location it falls back to the old behaviour:
    // start with the first temple tapped, then nearest-next.
    let route;
    if (mode === "mine") {
      // "My order": keep the temples exactly in the order the user tapped them
      route = [...selectedTemples];
    } else if (fromLocation && selectedTemples.length <= 6) {
      const permutations = (arr) =>
        arr.length <= 1
          ? [arr]
          : arr.flatMap((item, i) =>
              permutations([...arr.slice(0, i), ...arr.slice(i + 1)]).map((rest) => [item, ...rest])
            );
      let bestTotal = Infinity;
      route = selectedTemples;
      permutations(selectedTemples).forEach((order) => {
        let total = getDistanceKm(fromLocation.lat, fromLocation.lng, order[0].lat, order[0].lng);
        for (let i = 1; i < order.length; i++) {
          total += getDistanceKm(order[i - 1].lat, order[i - 1].lng, order[i].lat, order[i].lng);
        }
        if (total < bestTotal) {
          bestTotal = total;
          route = order;
        }
      });
    } else {
      route = [selectedTemples[0]];
      const remaining = selectedTemples.slice(1);
      while (remaining.length > 0) {
        const last = route[route.length - 1];
        let nearestIndex = 0;
        let nearestDistance = Infinity;
        remaining.forEach((temple, index) => {
          const distance = getDistanceKm(last.lat, last.lng, temple.lat, temple.lng);
          if (distance < nearestDistance) {
            nearestDistance = distance;
            nearestIndex = index;
          }
        });
        route.push(remaining[nearestIndex]);
        remaining.splice(nearestIndex, 1);
      }
    }

    // Real road travel time for every leg, fetched from OSRM in parallel
    // (each leg is independent, so no need to wait for them one at a time).
    const travelTimes = await Promise.all(
      route.map((temple, index) => {
        if (index === 0) {
          // Real travel time from the user's live location to the first
          // stop (only known if geolocation succeeded — otherwise this
          // leg is 0, same as before).
          if (!fromLocation) return Promise.resolve(0);
          const distance = getDistanceKm(
            fromLocation.lat,
            fromLocation.lng,
            temple.lat,
            temple.lng
          );
          return fetchRoadTravelMinutes(
            fromLocation.lat,
            fromLocation.lng,
            temple.lat,
            temple.lng,
            distance
          );
        }

        const previous = route[index - 1];
        const distance = getDistanceKm(previous.lat, previous.lng, temple.lat, temple.lng);
        return fetchRoadTravelMinutes(
          previous.lat,
          previous.lng,
          temple.lat,
          temple.lng,
          distance
        );
      })
    );

    // Build the timeline
    let currentTime = 0;
    const totalBudgetMinutes = availableHours * 60;

    const stops = route.map((temple, index) => {
      const travelTime = travelTimes[index];
      currentTime += travelTime;

      const arrival = currentTime;
      currentTime += temple.avgVisitDuration ?? 45;
      const departure = currentTime;

      return {
        temple,
        travelTime,
        arrival,
        departure,
        fitsInBudget: departure <= totalBudgetMinutes,
      };
    });

    setItinerary(stops);
  };

  const generatePlan = async () => {
    if (selectedIds.length < 2) {
      alert(t("planner.selectMin"));
      return;
    }

    setStartPlaceError(false);

    // If the user typed a starting point, use that (works from anywhere
    // in the world, no GPS needed). Otherwise fall through to live GPS.
    if (startPlace.trim()) {
      setLocationStatus("loading");
      const typedLocation = await geocodePlace(startPlace.trim(), i18n.language);
      if (!typedLocation) {
        setLocationStatus("idle");
        setStartPlaceError(true);
        return;
      }
      setLocationStatus("granted");
      manualPinRef.current = true;
      setDetectedName(startPlace.trim());
      setGpsAccuracy(0);
      setShowManualStart(false);
      setOriginLocation(typedLocation);
      setItineraryLoading(true);
      buildItinerary(typedLocation).finally(() => setItineraryLoading(false));
      return;
    }

    // Use the auto-detected location; if it isn't available yet, try again.
    const loc = originLocation || (await detectLocation());
    setItineraryLoading(true);
    buildItinerary(loc || null).finally(() => setItineraryLoading(false));
  };

  // Clears everything and takes the user back to a blank slate so they
  // can plan a trip to a completely different set of temples.
  const resetPlanner = () => {
    setSelectedIds([]);
    setItinerary(null);
    setAvailableHours(0);
    setStartPlace("");
    setStartPlaceError(false);
  };

  // Drops a single temple out of the current plan and re-builds the
  // route with whatever's left — no need to clear everything and start
  // over just because one stop doesn't fit anymore. Doesn't re-ask for
  // geolocation (that prompt already happened once for this session);
  // it just re-runs the nearest-neighbor ordering + real travel times
  // for the remaining stops.
  // Switching "Best route" / "My order" re-builds the plan right away
  // if one is already on screen.
  const changeRouteMode = (mode) => {
    setRouteMode(mode);
    if (itinerary && selectedIds.length >= 2) {
      setItineraryLoading(true);
      buildItinerary(originLocation, undefined, mode).finally(() => setItineraryLoading(false));
    }
  };

  const removeTempleFromPlan = (id) => {
    const updatedIds = selectedIds.filter((item) => item !== id);
    setSelectedIds(updatedIds);

    if (updatedIds.length < 2) {
      // Not enough stops left to form a route — just clear the result
      // and let the temple grid above show what's still selected (if any).
      setItinerary(null);
      return;
    }

    setItineraryLoading(true);
    buildItinerary(originLocation, updatedIds).finally(() => setItineraryLoading(false));
  };

  return (
    <main className="page planner-page">
      <div className="page-hero-band">
        <span className="page-hero-icon">🗺️</span>
        <p className="label">{t("planner.label")}</p>
        <h1>{t("planner.title")}</h1>
      </div>

      <p className="planner-subtext">
        {t("planner.subtitle")}
      </p>

      <div className="planner-select-grid">
        {temples.map((temple) => (
          <button
            key={temple.id}
            className={
              selectedIds.includes(temple.id)
                ? "selected-temple-button"
                : "temple-compare-button"
            }
            onClick={() => toggleTemple(temple.id)}
          >
            {localize(temple, "name", i18n.language)}
          </button>
        ))}
      </div>

      <div className="planner-time-input">
        <label>{t("planner.availableTime")}</label>

        <input
          type="number"
          min="1"
          max="12"
          value={availableHours === 0 ? "" : availableHours}
          onChange={(e) => setAvailableHours(Number(e.target.value))}
        />

        <button onClick={generatePlan} disabled={itineraryLoading}>
          {itineraryLoading ? "..." : t("planner.generateItinerary")}
        </button>
      </div>

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: "8px",
          margin: "10px 0",
        }}
      >
        <strong>{tx("Route order:", "பயண வரிசை:", "यात्रा क्रम:")}</strong>
        {[
          ["best", tx("Best route (shortest trip)", "சிறந்த வழி (குறைந்த பயணம்)", "सबसे अच्छा रास्ता (कम यात्रा)")],
          ["mine", tx("My order (as I tapped)", "என் வரிசை (நான் தேர்ந்தெடுத்தபடி)", "मेरा क्रम (जैसे मैंने चुना)")],
        ].map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            onClick={() => changeRouteMode(mode)}
            disabled={itineraryLoading}
            style={{
              padding: "6px 12px",
              borderRadius: "999px",
              border: "1px solid #8a3a14",
              cursor: "pointer",
              background: routeMode === mode ? "#8a3a14" : "transparent",
              color: routeMode === mode ? "#fff" : "#8a3a14",
            }}
          >
            {routeMode === mode ? "✓ " : ""}
            {label}
          </button>
        ))}
      </div>

      {locationStatus === "granted" && detectedName && (
        <p className="planner-location-status">
          📍 {tx("Starting from", "புறப்படும் இடம்", "यहाँ से शुरुआत")}: {detectedName}
          {originLocation && (
            <span style={{ opacity: 0.7, fontSize: "0.85em" }}>
              {" "}
              ({originLocation.lat.toFixed(5)}, {originLocation.lng.toFixed(5)}
              {gpsAccuracy > 0 ? ` ±${Math.round(gpsAccuracy)} m` : ""})
            </span>
          )}
          {" "}
          <button
            type="button"
            className="planner-clear-btn"
            style={{ marginLeft: "8px" }}
            onClick={() => setShowManualStart(true)}
          >
            {tx("Wrong? Change", "தவறா? மாற்று", "गलत? बदलें")}
          </button>
          <button
            type="button"
            className="planner-clear-btn"
            style={{ marginLeft: "8px" }}
            onClick={() => {
              manualPinRef.current = false;
              setOriginLocation(null);
              setDetectedName("");
              detectLocation();
            }}
          >
            {tx("Detect again", "மீண்டும் கண்டறி", "फिर से खोजें")}
          </button>
        </p>
      )}

      {locationStatus === "granted" && gpsAccuracy > 500 && (
        <p className="planner-location-status">
          ⚠️{" "}
          {tx(
            `Approximate location (about ${Math.round(gpsAccuracy / 1000)} km off). This is common on a PC — use your phone for exact GPS, or tap "Wrong? Change".`,
            `தோராயமான இருப்பிடம் (சுமார் ${Math.round(gpsAccuracy / 1000)} கி.மீ வேறுபாடு இருக்கலாம்). கணினியில் இது சாதாரணம் — துல்லியமான GPS-க்கு மொபைலை பயன்படுத்தவும் அல்லது "தவறா? மாற்று" அழுத்தவும்.`,
            `अनुमानित स्थान (लगभग ${Math.round(gpsAccuracy / 1000)} किमी का अंतर हो सकता है)। PC पर यह सामान्य है — सटीक GPS के लिए फ़ोन इस्तेमाल करें या "गलत? बदलें" दबाएँ।`
          )}
        </p>
      )}

      <LocationMap location={originLocation} accuracy={gpsAccuracy} onPick={handleMapPick} />
      <p className="planner-location-status">
        {tx(
          "Drag the 📍 pin or tap the map to set your exact starting spot.",
          "துல்லியமான இடத்திற்கு 📍 குறியை இழுக்கவும் அல்லது வரைபடத்தில் தட்டவும்.",
          "सटीक स्थान के लिए 📍 पिन खींचें या मानचित्र पर टैप करें।"
        )}
      </p>

      {locationStatus === "denied" && (
        <p className="planner-location-status">
          {locationError === "blocked"
            ? tx(
                "Location is blocked for this site. Click the 🔒 / location icon in the address bar → set Location to Allow → refresh the page. Or drag the pin on the map.",
                "இந்த தளத்திற்கு இருப்பிடம் தடுக்கப்பட்டுள்ளது. முகவரிப் பட்டியில் உள்ள 🔒 / இருப்பிட குறியை அழுத்தி Location-ஐ Allow செய்து பக்கத்தை Refresh செய்யவும். அல்லது வரைபடத்தில் குறியை இழுக்கவும்.",
                "इस साइट के लिए लोकेशन ब्लॉक है। एड्रेस बार में 🔒 / लोकेशन आइकन दबाकर Location को Allow करें और पेज रीफ्रेश करें। या मानचित्र पर पिन खींचें।"
              )
            : tx(
                "Could not get your location (GPS/Wi-Fi is slow or off). Tap \"Detect again\", or drag the pin on the map.",
                "இருப்பிடத்தை பெற முடியவில்லை (GPS/Wi-Fi மெதுவாக அல்லது அணைந்துள்ளது). \"மீண்டும் கண்டறி\" அழுத்தவும் அல்லது வரைபடத்தில் குறியை இழுக்கவும்.",
                "लोकेशन नहीं मिल पाई (GPS/Wi-Fi धीमा या बंद है)। \"फिर से खोजें\" दबाएँ या मानचित्र पर पिन खींचें।"
              )}{" "}
          <button
            type="button"
            className="planner-clear-btn"
            onClick={() => {
              manualPinRef.current = false;
              detectLocation();
            }}
          >
            {tx("Detect again", "மீண்டும் கண்டறி", "फिर से खोजें")}
          </button>
        </p>
      )}

      {(locationStatus === "denied" || startPlaceError || showManualStart) && (
      <div className="planner-time-input">
        <label>
          {tx("Starting point", "புறப்படும் இடம்", "शुरुआती स्थान")}
        </label>
        <input
          type="text"
          style={{ width: "100%", maxWidth: "320px" }}
          value={startPlace}
          onChange={(e) => setStartPlace(e.target.value)}
          placeholder={tx(
            "Enter your starting point (town / area / city)",
            "புறப்படும் இடத்தை உள்ளிடவும் (ஊர் / பகுதி / நகரம்)",
            "शुरुआती स्थान दर्ज करें (शहर / इलाका)"
          )}
        />
      </div>
      )}

      {startPlaceError && (
        <p className="planner-location-status">
          {tx(
            "Could not find that place. Please try a different name.",
            "அந்த இடம் கிடைக்கவில்லை. வேறு பெயரை முயற்சிக்கவும்.",
            "वह स्थान नहीं मिला। कृपया दूसरा नाम आज़माएँ।"
          )}
        </p>
      )}

      {locationStatus === "loading" && (
        <p className="planner-location-status">{t("planner.locatingYou")}</p>
      )}
      {locationStatus === "denied" && (
        <p className="planner-location-status">{t("planner.locationDenied")}</p>
      )}
      {itineraryLoading && locationStatus !== "loading" && (
        <p className="planner-location-status">
          {t("planner.calculatingRoutes", "Calculating real road travel times...")}
        </p>
      )}

      {itinerary && (
        <div className="itinerary-timeline">
          <div className="itinerary-timeline-header">
            <h2>{t("planner.suggestedRoute")}</h2>
            <button type="button" className="planner-clear-btn" onClick={resetPlanner}>
              ✕ {t("planner.clearTrip", "Clear & Plan New Trip")}
            </button>
          </div>

          {itinerary.map((stop, index) => (
            <div className="itinerary-stop" key={stop.temple.id}>
              {index === 0 && stop.travelTime > 0 && (
                <div className="travel-connector">
                  🚗 {t("planner.travelFromYou", { min: stop.travelTime })}
                </div>
              )}
              {index > 0 && (
                <div className="travel-connector">
                  🚗 {t("planner.travelMin", { min: stop.travelTime })}
                </div>
              )}

              <div
                className={
                  stop.fitsInBudget
                    ? "itinerary-card"
                    : "itinerary-card itinerary-card-overtime"
                }
              >
                <div className="itinerary-card-header">
                  <h3>{localize(stop.temple, "name", i18n.language)}</h3>
                  <div className="itinerary-card-header-right">
                    <ComfortBadge score={calculateComfortScore(stop.temple)} />
                    <button
                      type="button"
                      className="itinerary-remove-btn"
                      title={t("planner.removeStop", "Remove this temple from the plan")}
                      aria-label={t("planner.removeStop", "Remove this temple from the plan")}
                      onClick={() => removeTempleFromPlan(stop.temple.id)}
                    >
                      ✕
                    </button>
                  </div>
                </div>

                <p>📍 {localize(stop.temple, "location", i18n.language)}</p>

                <p>
                  ⏱️ {t("planner.arrive")}: {formatMinutes(stop.arrival)}
                  {" — "}
                  {t("planner.depart")}: {formatMinutes(stop.departure)}
                </p>

                {!stop.fitsInBudget && (
                  <p className="overtime-warning">
                    {t("planner.overtimeWarning")}
                  </p>
                )}
              </div>
            </div>
          ))}

          <div className="itinerary-summary">
            {t("planner.totalDuration", {
              used: formatMinutes(itinerary[itinerary.length - 1].departure),
              available: formatMinutes(availableHours * 60),
            })}
          </div>
        </div>
      )}
    </main>
  );
}

// =========================
// HOSPITALITY MODULE
// (Now renders all 11 categories dynamically instead of 4 hardcoded ones.)
// =========================

function Hospitality() {
  const { t, i18n } = useTranslation();
  const [selectedTemple, setSelectedTemple] = useState(temples[0]);

  return (
    <main className="page hospitality-page">
      <h1>{t("hospitality.title")}</h1>

      <select
        className="temple-select"
        value={selectedTemple.id}
        onChange={(e) => {
          const selected = temples.find(
            (temple) => temple.id === Number(e.target.value)
          );
          setSelectedTemple(selected);
        }}
      >
        {temples.map((temple) => (
          <option key={temple.id} value={temple.id}>
            {localize(temple, "name", i18n.language)}
          </option>
        ))}
      </select>

      <h2 className="selected-temple">{localize(selectedTemple, "name", i18n.language)}</h2>

      <div className="hospitality-grid">
        {Object.keys(HOSPITALITY_ICONS).map((key) => (
          <Service
            key={key}
            title={t(`hospitality.labels.${key}`)}
            image={HOSPITALITY_IMAGES[key]}
            places={selectedTemple.hospitality[key]}
            temple={selectedTemple}
          />
        ))}
      </div>
    </main>
  );
}

function Service({ title, image, places, temple }) {
  const { t, i18n } = useTranslation();
  const [show, setShow] = useState(false);
  const count = (places ?? []).length;

  return (
    <>
      <div className="service-card">
        <img src={image} alt={title} className="service-card-image" />

        <h3>{title}</h3>
        <p>{t("hospitality.foundNearby", { count })}</p>

        <button
          className="details-btn"
          onClick={() => setShow(true)}
          disabled={count === 0}
        >
          {count === 0 ? t("hospitality.noDataYet") : t("hospitality.viewDetails")}
        </button>
      </div>

      {show && (
        <HospitalityPlacesModal
          title={title}
          places={places}
          temple={temple}
          onClose={() => setShow(false)}
        />
      )}
    </>
  );
}

// Same popup pattern as FacilityDetailModal on the temple page (dark
// overlay, centered card, sticky header with a close button) so "View
// Details" here feels consistent with "Tap to see location" elsewhere,
// instead of pushing the page down with an inline list.
function HospitalityPlacesModal({ title, places, temple, onClose }) {
  const { t, i18n } = useTranslation();
  // Every distance in hospitality data (e.g. "6.9 km") was measured in
  // Google Maps starting from the temple itself — but the card only
  // ever showed the bare number, with no indication of what it was
  // measured FROM. Reusing the temple's own address field (already
  // localized via address/address_ta/address_hi, same field shown on
  // the temple detail page) instead of hardcoding a separate list, so
  // it can never drift out of sync with the temple's real address.
  const originAddress = localize(temple, "address", i18n.language);

  return createPortal(
    // Same portal fix as FacilityDetailModal above — escapes the
    // hospitality-page's isolated stacking context so this modal can
    // actually render above the sticky navbar/festival banner instead
    // of appearing to hide behind them.
    <div className="facility-modal-overlay" onClick={onClose}>
      <div
        className="facility-modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="facility-modal-sticky-top">
          <div className="facility-modal-header">
            <h2>{title}</h2>
            <button
              type="button"
              className="facility-modal-close"
              onClick={onClose}
              aria-label={t("common.close")}
            >
              ✕
            </button>
          </div>
        </div>

        <div className="facility-modal-body">
          {(places ?? []).map((place, index) => (
            <div key={index} className="place-card">
              <h4>{localize(place, "name", i18n.language)}</h4>
              {place.address && <p>{localize(place, "address", i18n.language)}</p>}
              {place.distance && (
                <p className="place-distance-row">
                  📏 {place.distance}
                  <InfoTooltip
                    text={t("hospitality.distanceOrigin", { origin: originAddress })}
                  />
                </p>
              )}
              {place.contact && <p>📞 {place.contact}</p>}
              {place.notes && <p className="place-notes">{localize(place, "notes", i18n.language)}</p>}
              {place.mapsLink && (
                <a
                  className="place-maps-link"
                  href={buildMapsSearchUrl(place.name, place.address)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("hospitality.viewOnMap")}
                </a>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
}

// =========================
// FEEDBACK MODULE
// =========================

// The form shows translated rating labels, but the backend stores the
// English labels, so each option submits a fixed key that is mapped here.
const FEEDBACK_RATING_LABELS = {
  excellent: "⭐⭐⭐⭐⭐ Excellent",
  good: "⭐⭐⭐⭐ Good",
  average: "⭐⭐⭐ Average",
  poor: "⭐⭐ Poor",
};

function Feedback() {
  const { t, i18n } = useTranslation();
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // POST /api/feedback (api.js -> submitFeedback). The form fields are read
  // with FormData from their `name` attributes, so the inputs stay uncontrolled.
  const handleSubmit = async (e) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const temple = temples.find((tp) => tp.id === Number(data.get("templeId")));
    const rating = FEEDBACK_RATING_LABELS[data.get("rating")];
    if (!temple || !rating) return;

    setSubmitting(true);
    setError("");
    try {
      await submitFeedback({
        templeId: temple.id,
        templeName: temple.name, // English name, as stored in MongoDB
        rating,
        message: String(data.get("message") || "").trim(),
        visitorName: String(data.get("visitorName") || "").trim(),
        visitorAge: Number(data.get("visitorAge")),
        visitorPlace: String(data.get("visitorPlace") || "").trim(),
        visitorMobile: String(data.get("visitorMobile") || "").trim(),
        language: String(i18n.language || "en").slice(0, 2),
      });
      setSubmitted(true);
    } catch (err) {
      console.error("Feedback submit failed:", err);
      setError(
        t("feedback.submitError", {
          defaultValue: "Could not submit feedback. Please try again.",
        })
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="page feedback-page">
      <p className="label">{t("feedback.label")}</p>
      <h1>{t("feedback.title")}</h1>

      {!submitted ? (
        <form className="feedback-form feedback-form-split" onSubmit={handleSubmit}>
          <div className="feedback-form-col">
            <h3 className="feedback-section-heading">
              {t("feedback.visitorDetailsHeading")}
            </h3>

            <label>{t("feedback.visitorName")}</label>
            <input
              type="text"
              required
              name="visitorName"
              placeholder={t("feedback.visitorNamePlaceholder")}
            />

            <label>{t("feedback.visitorAge")}</label>
            <input
              type="number"
              min="1"
              max="120"
              required
              name="visitorAge"
              placeholder={t("feedback.visitorAgePlaceholder")}
            />

            <label>{t("feedback.visitorPlace")}</label>
            <input
              type="text"
              required
              name="visitorPlace"
              placeholder={t("feedback.visitorPlacePlaceholder")}
            />

            <label>{t("feedback.visitorMobile")}</label>
            <input
              type="tel"
              required
              pattern="[0-9]{10}"
              title={t("feedback.visitorMobileHint")}
              name="visitorMobile"
              placeholder={t("feedback.visitorMobilePlaceholder")}
            />
          </div>

          <div className="feedback-form-col">
            <h3 className="feedback-section-heading">
              {t("feedback.visitExperienceHeading")}
            </h3>

            <label>{t("feedback.selectTemple")}</label>

            <select name="templeId" required>
              <option value="">{t("feedback.selectTemple")}</option>
              {temples.map((temple) => (
                <option key={temple.id} value={temple.id}>
                  {localize(temple, "name", i18n.language)}
                </option>
              ))}
            </select>

            <label>{t("feedback.facilityRating")}</label>

            <select name="rating" required>
              <option value="">{t("feedback.selectRating")}</option>
              <option value="excellent">{t("feedback.ratings.excellent")}</option>
              <option value="good">{t("feedback.ratings.good")}</option>
              <option value="average">{t("feedback.ratings.average")}</option>
              <option value="poor">{t("feedback.ratings.poor")}</option>
            </select>

            <label>{t("feedback.yourFeedback")}</label>

            <textarea
              name="message"
              rows="6"
              placeholder={t("feedback.feedbackPlaceholder")}
              required
            />
          </div>

          {error && (
            <p role="alert" style={{ color: "#b3261e", gridColumn: "1 / -1", textAlign: "center" }}>
              {error}
            </p>
          )}
          <button type="submit" className="feedback-submit-full" disabled={submitting}>
            {t("feedback.submit")}
          </button>
        </form>
      ) : (
        <div className="success-message">
          <div>✅</div>
          <h2>{t("feedback.thankYou")}</h2>
          <p>{t("feedback.submittedMsg")}</p>
        </div>
      )}
    </main>
  );
}

// =========================
// VISITOR REQUESTS MODULE
// Lets a visitor submit one of 3 request types for a specific temple:
//   newFacility   — suggest a facility that doesn't exist yet
//   reportProblem — flag an issue with an existing facility
//   general       — anything else
// =========================
// VISITOR REQUESTS MODULE
// Lets a visitor submit one of 3 request types for a specific temple:
//   newFacility   — suggest a facility that doesn't exist yet
//   reportProblem — flag an issue with an existing facility
//   general       — anything else
// Submitted via submitTempleRequest() (api.js — POST /api/requests) and
// shown in the Admin Panel per-temple, where an admin can Accept/Deny it.
// =========================

function TempleRequests() {
  const { t, i18n } = useTranslation();
  const [templeId, setTempleId] = useState("");
  const [requestType, setRequestType] = useState("newFacility");

  const [facilityName, setFacilityName] = useState("");
  const [categoryKey, setCategoryKey] = useState(
    Object.keys(FACILITY_CATEGORY_ICONS)[0]
  );
  const [facilityKey, setFacilityKey] = useState("");
  const [message, setMessage] = useState("");

  // Photos attached to a "newFacility" suggestion, so the admin can see
  // what the visitor is describing. Uploaded for real on submit (see
  // handleSubmit) — this local preview is just for the form itself.
  const [facilityImages, setFacilityImages] = useState([]); // [{ file, previewUrl }]

  const [visitorName, setVisitorName] = useState("");
  const [visitorMobile, setVisitorMobile] = useState("");
  const [visitorEmail, setVisitorEmail] = useState("");

  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const handleImageChange = (e) => {
    const files = Array.from(e.target.files || []);
    const withPreviews = files.map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
    }));
    setFacilityImages((prev) => [...prev, ...withPreviews]);
    e.target.value = ""; // allow re-selecting the same file again
  };

  const removeFacilityImage = (index) => {
    setFacilityImages((prev) => {
      URL.revokeObjectURL(prev[index].previewUrl);
      return prev.filter((_, i) => i !== index);
    });
  };

  const selectedTemple = temples.find((tpl) => tpl.id === Number(templeId));

  // Flat list of {facilityKey, categoryKey, label} for the "report a
  // problem" dropdown, built from whichever temple is currently selected.
  const templeFacilityOptions = selectedTemple
    ? Object.entries(selectedTemple.facilities).flatMap(
        ([catKey, fields]) =>
          Object.entries(fields).map(([fKey, field]) => ({
            facilityKey: fKey,
            categoryKey: catKey,
            label: field.customLabel
              ? localize(field, "customLabel", i18n.language)
              : t(`facilities.items.${fKey}`),
          }))
      )
    : [];

  const resetForm = () => {
    setRequestType("newFacility");
    setFacilityName("");
    setCategoryKey(Object.keys(FACILITY_CATEGORY_ICONS)[0]);
    setFacilityKey("");
    setMessage("");
    setFacilityImages([]);
    setVisitorName("");
    setVisitorMobile("");
    setVisitorEmail("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedTemple || submitting) return;

    setSubmitError("");
    setSubmitting(true);

    const formData = new FormData();
    formData.append("templeId", selectedTemple.id);
    formData.append("type", requestType);
    formData.append("visitorName", visitorName.trim());
    formData.append("visitorMobile", visitorMobile.trim());
    if (visitorEmail.trim()) {
      formData.append("visitorEmail", visitorEmail.trim());
    }
    // So the accept/deny notification can go back in the same language
    // the visitor used the site in.
    formData.append("language", i18n.language);

    if (requestType === "newFacility") {
      formData.append("facilityName", facilityName.trim());
      formData.append("categoryKey", categoryKey);
      formData.append("message", message.trim());
    } else if (requestType === "reportProblem") {
      const chosen = templeFacilityOptions.find(
        (opt) => opt.facilityKey === facilityKey
      );
      formData.append("facilityKey", facilityKey);
      formData.append("facilityLabel", chosen ? chosen.label : facilityKey);
      formData.append("message", message.trim());
    } else {
      formData.append("message", message.trim());
    }

    facilityImages.forEach((img) => {
      formData.append("photos", img.file);
    });

    try {
      await submitTempleRequest(formData);
      setSubmitted(true);
      resetForm();
    } catch (err) {
      setSubmitError(
        err.message ||
          t("requests.submitError", "Something went wrong. Please try again.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="page requests-page">
      <p className="label">{t("requests.label")}</p>
      <h1>{t("requests.title")}</h1>

      {!submitted ? (
        <form className="requests-form" onSubmit={handleSubmit}>
          <label>{t("requests.selectTemple")}</label>
          <select
            required
            value={templeId}
            onChange={(e) => {
              setTempleId(e.target.value);
              setFacilityKey("");
            }}
          >
            <option value="">{t("requests.selectTemple")}</option>
            {temples.map((temple) => (
              <option key={temple.id} value={temple.id}>
                {localize(temple, "name", i18n.language)}
              </option>
            ))}
          </select>

          <label>{t("requests.requestType")}</label>
          <div className="requests-type-toggle">
            {["newFacility", "reportProblem", "general"].map((type) => (
              <button
                type="button"
                key={type}
                className={
                  "requests-type-btn" +
                  (requestType === type ? " requests-type-btn-active" : "")
                }
                onClick={() => setRequestType(type)}
              >
                {REQUEST_TYPE_ICONS[type]} {t(`requests.types.${type}`)}
              </button>
            ))}
          </div>

          {requestType === "newFacility" && (
            <>
              <label>{t("requests.facilityName")}</label>
              <input
                type="text"
                required
                value={facilityName}
                placeholder={t("requests.facilityNamePlaceholder")}
                onChange={(e) => setFacilityName(e.target.value)}
              />

              <label>{t("admin.addFacilityCategory")}</label>
              <select
                value={categoryKey}
                onChange={(e) => setCategoryKey(e.target.value)}
              >
                {Object.keys(FACILITY_CATEGORY_ICONS).map((catKey) => (
                  <option key={catKey} value={catKey}>
                    {FACILITY_CATEGORY_ICONS[catKey]}{" "}
                    {t(`facilities.categories.${catKey}`)}
                  </option>
                ))}
              </select>

              <label>{t("requests.reasonLabel")}</label>
              <textarea
                rows="4"
                value={message}
                placeholder={t("requests.reasonPlaceholder")}
                onChange={(e) => setMessage(e.target.value)}
              />

              <label>{t("requests.uploadPhotos")}</label>
              <div className="file-upload-field">
                <input
                  type="file"
                  id="facility-upload-new"
                  accept="image/*"
                  multiple
                  onChange={handleImageChange}
                  className="image-upload-input"
                />
                <label htmlFor="facility-upload-new" className="file-upload-btn">
                  {t("requests.chooseFiles")}
                </label>
                <span className="file-upload-status">
                  {facilityImages.length > 0
                    ? t("requests.filesChosenCount", { count: facilityImages.length })
                    : t("requests.noFileChosen")}
                </span>
              </div>

              {facilityImages.length > 0 && (
                <div className="image-preview-grid">
                  {facilityImages.map((img, i) => (
                    <div className="image-preview-item" key={i}>
                      <img src={img.previewUrl} alt={`upload-${i}`} />
                      <button
                        type="button"
                        className="remove-image-btn"
                        onClick={() => removeFacilityImage(i)}
                        aria-label="Remove image"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {requestType === "reportProblem" && (
            <>
              <label>{t("requests.selectFacility")}</label>
              <select
                required
                value={facilityKey}
                onChange={(e) => setFacilityKey(e.target.value)}
                disabled={!selectedTemple}
              >
                <option value="">{t("requests.selectFacility")}</option>
                {templeFacilityOptions.map((opt) => (
                  <option key={opt.facilityKey} value={opt.facilityKey}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <label>{t("requests.problemLabel")}</label>
              <textarea
                rows="4"
                required
                value={message}
                placeholder={t("requests.problemPlaceholder")}
                onChange={(e) => setMessage(e.target.value)}
              />

              <label>{t("requests.uploadPhotos")}</label>
              <div className="file-upload-field">
                <input
                  type="file"
                  id="facility-upload-problem"
                  accept="image/*"
                  multiple
                  onChange={handleImageChange}
                  className="image-upload-input"
                />
                <label htmlFor="facility-upload-problem" className="file-upload-btn">
                  {t("requests.chooseFiles")}
                </label>
                <span className="file-upload-status">
                  {facilityImages.length > 0
                    ? t("requests.filesChosenCount", { count: facilityImages.length })
                    : t("requests.noFileChosen")}
                </span>
              </div>

              {facilityImages.length > 0 && (
                <div className="image-preview-grid">
                  {facilityImages.map((img, i) => (
                    <div className="image-preview-item" key={i}>
                      <img src={img.previewUrl} alt={`upload-${i}`} />
                      <button
                        type="button"
                        className="remove-image-btn"
                        onClick={() => removeFacilityImage(i)}
                        aria-label="Remove image"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {requestType === "general" && (
            <>
              <label>{t("requests.generalLabel")}</label>
              <textarea
                rows="5"
                required
                value={message}
                placeholder={t("requests.generalPlaceholder")}
                onChange={(e) => setMessage(e.target.value)}
              />
            </>
          )}

          <h3 className="requests-section-heading">
            {t("feedback.visitorDetailsHeading")}
          </h3>

          <label>{t("feedback.visitorName")}</label>
          <input
            type="text"
            required
            value={visitorName}
            placeholder={t("feedback.visitorNamePlaceholder")}
            onChange={(e) => setVisitorName(e.target.value)}
          />

          <label>{t("feedback.visitorMobile")}</label>
          <input
            type="tel"
            required
            pattern="[0-9]{10}"
            title={t("feedback.visitorMobileHint")}
            value={visitorMobile}
            placeholder={t("feedback.visitorMobilePlaceholder")}
            onChange={(e) => setVisitorMobile(e.target.value)}
          />

          <label>{t("requests.visitorEmail", "Email (optional)")}</label>
          <input
            type="email"
            value={visitorEmail}
            placeholder={t("requests.visitorEmailPlaceholder", "Enter your email")}
            onChange={(e) => setVisitorEmail(e.target.value)}
          />

          {submitError && <p className="error-message">{submitError}</p>}

          <button type="submit" disabled={submitting}>
            {submitting ? "…" : t("requests.submit")}
          </button>
        </form>
      ) : (
        <div className="success-message">
          <div>✅</div>
          <h2>{t("requests.thankYou")}</h2>
          <p>{t("requests.submittedMsg")}</p>
          <button
            type="button"
            className="requests-another-btn"
            onClick={() => setSubmitted(false)}
          >
            {t("requests.submitAnother")}
          </button>
        </div>
      )}
    </main>
  );
}

function Compare() {
  const { t, i18n } = useTranslation();
  const [selected, setSelected] = useState([]);
  const [showComparison, setShowComparison] = useState(false);

  const handleSelect = (temple) => {
    const exists = selected.find((item) => item.id === temple.id);

    // Selecting/deselecting temples changes what the table would show,
    // so hide the old table until the person explicitly compares again.
    setShowComparison(false);

    if (exists) {
      setSelected(selected.filter((item) => item.id !== temple.id));
    } else if (selected.length < 3) {
      setSelected([...selected, temple]);
    } else {
      alert(t("compare.maxCompare"));
    }
  };

  // All temples share the same facility shape, so we can build the row
  // list from whichever temple is selected first.
  const facilityRows =
    selected.length > 0
      ? Object.entries(selected[0].facilities).flatMap(
          ([categoryKey, fields]) =>
            Object.entries(fields).map(([facilityKey, field]) => ({
              categoryKey,
              facilityKey,
              label: field.customLabel
                ? localize(field, "customLabel", i18n.language)
                : t(`facilities.items.${facilityKey}`),
            }))
        )
      : [];

  return (
    <main className="page compare-page">
      <p className="label">{t("compare.label")}</p>
      <h1>{t("compare.title")}</h1>

      <div className="compare-select-grid">
        {temples.map((temple) => (
          <button
            className={
              selected.find((item) => item.id === temple.id)
                ? "selected-temple-button"
                : "temple-compare-button"
            }
            key={temple.id}
            onClick={() => handleSelect(temple)}
          >
            {localize(temple, "name", i18n.language)}
          </button>
        ))}
      </div>

      <button
        type="button"
        className="compare-generate-btn"
        onClick={() => {
          if (selected.length < 2) {
            alert(t("compare.selectMin", "Please select at least 2 temples to compare."));
            return;
          }
          setShowComparison(true);
        }}
      >
        {t("compare.compareBtn", "Compare")}
      </button>

      {selected.length >= 2 && showComparison && (
        <div className="comparison-table-wrapper">
          <button
            type="button"
            className="comparison-close-btn"
            aria-label={t("common.close")}
            onClick={() => {
              setShowComparison(false);
              setSelected([]);
            }}
          >
            ✕
          </button>

          <div className="comparison-table">
          <div className="comparison-row comparison-header">
            <div>{t("compare.facility")}</div>
            {selected.map((temple) => (
              <div key={temple.id} title={localize(temple, "name", i18n.language)}>
                {shortTempleName(localize(temple, "name", i18n.language))}
              </div>
            ))}
          </div>

          <div className="comparison-row">
            <div>{t("compare.comfortScore")}</div>
            {selected.map((temple) => (
              <div key={temple.id}>{calculateComfortScore(temple)}/10</div>
            ))}
          </div>

          <div className="comparison-row">
            <div>{t("compare.rating")}</div>
            {selected.map((temple) => (
              <div key={temple.id}>
                {temple.rating != null ? `⭐ ${temple.rating}` : t("compare.notRated")}
              </div>
            ))}
          </div>

          <div className="comparison-row">
            <div>{t("compare.accessibilityScore")}</div>
            {selected.map((temple) => (
              <div key={temple.id}>
                {temple.accessibilityScore
                  ? `${temple.accessibilityScore.percent}%`
                  : t("compare.notRated")}
              </div>
            ))}
          </div>

          {facilityRows.map(({ categoryKey, facilityKey, label }) => (
            <div className="comparison-row" key={`${categoryKey}-${facilityKey}`}>
              <div>{label}</div>
              {selected.map((temple) => (
                <div key={temple.id}>
                  {translateStatus(t, temple.facilities[categoryKey]?.[facilityKey]?.status ?? "Unknown")}
                </div>
              ))}
            </div>
          ))}
          </div>
        </div>
      )}
    </main>
  );
}

// =========================
// ADMIN LOGIN
// =========================

// Generates a random 6-character alphanumeric code, avoiding characters
// that are easy to confuse (0/O, 1/I/l) for readability.
function generateCaptchaCode(length = 6) {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < length; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

// Draws the code onto a canvas with noise lines + slight per-letter jitter
// so it can't be trivially read by simple OCR/scrapers.
function CaptchaCanvas({ code }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#eeeeee";
    ctx.fillRect(0, 0, w, h);

    // noise lines (kept faint and few — just texture, not obstruction)
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = `rgba(${100 + Math.random() * 80}, ${100 + Math.random() * 80}, ${100 + Math.random() * 80}, 0.35)`;
      ctx.beginPath();
      ctx.moveTo(Math.random() * w, Math.random() * h);
      ctx.lineTo(Math.random() * w, Math.random() * h);
      ctx.stroke();
    }

    // noise dots (light sprinkle, not enough to obscure letters)
    for (let i = 0; i < 25; i++) {
      ctx.fillStyle = `rgba(${120 + Math.random() * 100}, ${120 + Math.random() * 100}, ${120 + Math.random() * 100}, 0.5)`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
    }

    // characters — small jitter only, no rotation, generous spacing so
    // letters never touch or overlap.
    const charWidth = w / code.length;
    ctx.font = "bold 26px 'Courier New', monospace";
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    for (let i = 0; i < code.length; i++) {
      const x = charWidth * i + charWidth / 2;
      const y = h / 2 + (Math.random() * 4 - 2);
      ctx.fillStyle = `rgb(${10 + Math.random() * 40}, ${10 + Math.random() * 40}, ${10 + Math.random() * 40})`;
      ctx.fillText(code[i], x, y);
    }
  }, [code]);

  return <canvas ref={canvasRef} width={210} height={56} className="admin-captcha-canvas" />;
}

function AdminLogin() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [captchaCode, setCaptchaCode] = useState(() => generateCaptchaCode());
  const [captchaInput, setCaptchaInput] = useState("");

  const refreshCaptcha = () => {
    setCaptchaCode(generateCaptchaCode());
    setCaptchaInput("");
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");

    if (captchaInput.trim().toUpperCase() !== captchaCode) {
      setError(t("admin.captchaMismatch"));
      refreshCaptcha();
      return;
    }

    setLoading(true);

    try {
      // POST /api/auth/login -> { token, email, role, templeIds }
      const data = await loginAdmin(email, password);
      setAdminSession({
        token: data.token,
        email: data.email,
        role: data.role,
        templeIds: data.templeIds || [],
      });
      navigate("/admin-dashboard");
    } catch (err) {
      setError(err.message || t("admin.invalidCredentials"));
      refreshCaptcha();
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="page login-page">
      <p className="label">{t("admin.accessLabel")}</p>
      <h1>{t("admin.loginTitle")}</h1>

      <form className="feedback-form" onSubmit={handleLogin}>
        <label>{t("admin.email")}</label>
        <input
          type="email"
          placeholder={t("admin.emailPlaceholder")}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <label>{t("admin.password")}</label>
        <div className="password-field-wrap">
          <input
            type={showPassword ? "text" : "password"}
            placeholder={t("admin.passwordPlaceholder")}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <button
            type="button"
            className="password-toggle-btn"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? t("admin.hidePassword") : t("admin.showPassword")}
            title={showPassword ? t("admin.hidePassword") : t("admin.showPassword")}
          >
            {showPassword ? <EyeOffIcon /> : <EyeIcon />}
          </button>
        </div>

        <div className="admin-captcha-wrap">
          <CaptchaCanvas code={captchaCode} />
          <button
            type="button"
            className="admin-captcha-refresh"
            onClick={refreshCaptcha}
            aria-label={t("admin.captchaRefresh")}
            title={t("admin.captchaRefresh")}
          >
            🔄
          </button>
        </div>

        <label>{t("admin.captchaLabel")}</label>
        <input
          type="text"
          placeholder={t("admin.captchaPlaceholder")}
          value={captchaInput}
          onChange={(e) => setCaptchaInput(e.target.value)}
          autoComplete="off"
          required
        />

        {error && <p className="error-message">{error}</p>}

        <button type="submit" disabled={loading}>
          {loading ? "..." : t("admin.loginBtn")}
        </button>
      </form>
    </main>
  );
}

// =========================
// ADMIN DASHBOARD
// (Facility form is now generated dynamically — 6 categories, 30 fields —
// instead of 6 hardcoded <select> blocks. Scales automatically if more
// facility fields are added to temples.js later.)
// =========================

// "Unknown" is intentionally not offered here: it is displayed as "Not Available"
// in every language, so listing it made "Not Available" appear twice in the dropdown.
const ADMIN_STATUS_OPTIONS = ["Available", "Limited", "Not Available", "Needs Maintenance"];

// =========================
// VISITOR REQUESTS
// Visitors submit one of 3 request types from /requests:
//   - newFacility:   suggest a facility that doesn't exist yet at a temple
//   - reportProblem: flag an issue with an existing facility
//   - general:       any other open-text request/suggestion
// Requests live in the backend (POST /api/requests, GET/PATCH under
// /api/requests/:templeId — see api.js) — no local store here anymore.
// =========================

const REQUEST_TYPE_ICONS = {
  newFacility: "🆕",
  reportProblem: "⚠️",
  general: "💬",
};

// Official reasons an admin can pick when denying a request. The keys must
// match DENY_REASONS in server/utils/notifyTemplates.js. The English text is
// the fallback; translate via admin.denyReasons.<key> in the locale files.
const DENY_REASON_DEFAULTS = {
  budget: "Budget / funds are not available at present",
  technical: "Not technically feasible at this temple (space, structure or safety)",
  approval: "Requires approval from a higher authority (HR&CE / Government)",
  inProgress: "Already planned or work is in progress",
  duplicate: "Duplicate of an existing request",
  insufficient: "Not enough information to act on this request",
  other: "Other (see note)",
};

function AdminDashboard() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const session = getAdminSession(); // { token, email, role, templeIds }

  // ---- Temples this admin is allowed to see/edit ----
  // superAdmin -> every temple from the DB. templeAdmin -> only the
  // temples whose _id is in session.templeIds. The frontend filter here
  // is for UX only (hiding options); the real security check is the
  // requireTempleAccess middleware on the backend PATCH route.
  const [allTemples, setAllTemples] = useState([]);
  const [templesLoading, setTemplesLoading] = useState(true);
  const [templesError, setTemplesError] = useState("");
  const [selectedTemple, setSelectedTemple] = useState(null);
  const [facilities, setFacilities] = useState(null);
  const [message, setMessage] = useState("");

  const handleLogout = () => {
    clearAdminSession();
    navigate("/admin-login");
  };

  useEffect(() => {
    let cancelled = false;

    async function loadTemples() {
      setTemplesLoading(true);
      setTemplesError("");
      try {
        const data = await fetchTemplesFromApi(); // GET /api/temples
        if (cancelled) return;

        const visible =
          session?.role === "superAdmin"
            ? data
            : data.filter((temple) =>
                (session?.templeIds || []).some(
                  (id) => id.toString() === temple._id.toString()
                )
              );

        setAllTemples(visible);
        if (visible.length > 0) {
          setSelectedTemple(visible[0]);
          setFacilities(visible[0].facilities);
        }
      } catch (err) {
        if (!cancelled) setTemplesError(err.message || "Failed to load temples");
      } finally {
        if (!cancelled) setTemplesLoading(false);
      }
    }

    loadTemples();
    return () => {
      cancelled = true;
    };
  }, []);

  // ---- Add-on (custom) facility form state ----
  const emptyNewFacility = {
    categoryKey: Object.keys(FACILITY_CATEGORY_ICONS)[0],
    name: "",
    status: "Available",
    count: "",
    location: "",
    details: "",
    image: "",
  };
  const [newFacility, setNewFacility] = useState(emptyNewFacility);
  const [addMessage, setAddMessage] = useState("");

  // ---- Visitor requests list (per selected temple) ----
  const [templeRequests, setTempleRequests] = useState([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [requestsError, setRequestsError] = useState("");
  const [requestsTick, setRequestsTick] = useState(0);
  // requestId currently mid-decision, so its buttons can show a spinner
  // and the rest of the list stays clickable while it's in flight.
  const [decidingRequestId, setDecidingRequestId] = useState(null);
  // requestId currently being deleted — separate from decidingRequestId so
  // an Accept/Deny in flight on one card doesn't disable Delete on others.
  const [deletingRequestId, setDeletingRequestId] = useState(null);

  useEffect(() => {
    if (!selectedTemple) {
      setTempleRequests([]);
      return;
    }

    let cancelled = false;
    setRequestsLoading(true);
    setRequestsError("");

    fetchTempleRequests(selectedTemple.id, session?.token)
      .then((data) => {
        if (!cancelled) setTempleRequests(data);
      })
      .catch((err) => {
        if (!cancelled) setRequestsError(err.message || "Failed to load requests");
      })
      .finally(() => {
        if (!cancelled) setRequestsLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTemple, requestsTick]);

  // ---- Deny dialog (official reason + optional note) ----
  const [denyTarget, setDenyTarget] = useState(null); // requestId being denied
  const [denyReasonKey, setDenyReasonKey] = useState("");
  const [denyNote, setDenyNote] = useState("");
  const [denyError, setDenyError] = useState("");

  const openDenyDialog = (requestId) => {
    setDenyTarget(requestId);
    setDenyReasonKey("");
    setDenyNote("");
    setDenyError("");
  };

  const closeDenyDialog = () => setDenyTarget(null);

  const sendDecision = (requestId, status, adminNote, reasonKey) => {
    setDecidingRequestId(requestId);
    return apiUpdateRequestStatus(
      selectedTemple.id,
      requestId,
      status,
      adminNote,
      session?.token,
      reasonKey
    )
      .then(() => {
        setRequestsTick((tick) => tick + 1);
        return true;
      })
      .catch((err) => {
        alert(err.message || "Failed to update request");
        return false;
      })
      .finally(() => {
        setDecidingRequestId(null);
      });
  };

  // currentStatus is the request's status before this click. Changing an
  // already-decided request re-sends the visitor an email, so ask first.
  const handleRequestDecision = (requestId, status, currentStatus = "Pending") => {
    if (currentStatus !== "Pending") {
      const sure = window.confirm(
        t(
          "admin.requestsChangeConfirm",
          "This request was already decided. Changing it will send the visitor a new email. Continue?"
        )
      );
      if (!sure) return;
    }

    if (status === "Denied") {
      openDenyDialog(requestId);
      return;
    }
    sendDecision(requestId, status);
  };

  // Moves a decided request back to Pending (e.g. clicked by mistake).
  // The backend does not notify the visitor for this.
  const handleReopenRequest = (requestId) => {
    const sure = window.confirm(
      t(
        "admin.requestsReopenConfirm",
        "Move this request back to Pending? The visitor will not be notified."
      )
    );
    if (!sure) return;
    sendDecision(requestId, "Pending");
  };

  const confirmDeny = async () => {
    if (!denyReasonKey) {
      setDenyError(t("admin.denyReasonRequired", "Please choose a reason."));
      return;
    }
    if (denyReasonKey === "other" && !denyNote.trim()) {
      setDenyError(t("admin.denyNoteRequired", "Please add a note for \u201cOther\u201d."));
      return;
    }
    const ok = await sendDecision(denyTarget, "Denied", denyNote.trim(), denyReasonKey);
    if (ok) closeDenyDialog();
  };

  const handleDeleteRequest = (requestId) => {
    const confirmed = window.confirm(
      t("admin.requestsDeleteConfirm", "Delete this request permanently? This can't be undone.")
    );
    if (!confirmed) return;

    setDeletingRequestId(requestId);
    deleteTempleRequest(selectedTemple.id, requestId, session?.token)
      .then(() => {
        setRequestsTick((tick) => tick + 1);
      })
      .catch((err) => {
        alert(err.message || "Failed to delete request");
      })
      .finally(() => {
        setDeletingRequestId(null);
      });
  };

  const handleTempleChange = (e) => {
    const templeId = e.target.value;
    const temple = allTemples.find((item) => item._id === templeId);
    if (!temple) return;

    setSelectedTemple(temple);
    setFacilities(temple.facilities);
    setMessage("");
    setAddMessage("");
    setRequestsTick(0);

    // Keep the new Temple Details / Hospitality forms in sync with
    // whichever temple is now selected — same idea as setFacilities above.
    setContact(temple.contact || {});
    setContactMessage("");
    setDailyPooja(temple.dailyPooja || []);
    setPoojaMessage("");
    setServiceFees(temple.serviceFees || []);
    setFeesMessage("");
    setEvents(temple.events || []);
    setEventsMessage("");
    setHospitalityCategory(HOSPITALITY_CATEGORY_KEYS[0]);
    setHospitalityPlaces(temple.hospitality?.[HOSPITALITY_CATEGORY_KEYS[0]] || []);
    setHospitalityMessage("");
  };

  const handleFacilityChange = (categoryKey, facilityKey, newStatus) => {
    setFacilities({
      ...facilities,
      [categoryKey]: {
        ...facilities[categoryKey],
        [facilityKey]: {
          ...facilities[categoryKey][facilityKey],
          status: newStatus,
        },
      },
    });
  };

  const handleNewFacilityChange = (field, value) => {
    setNewFacility({ ...newFacility, [field]: value });
  };

  const handleAddFacility = (e) => {
    e.preventDefault();
    if (!newFacility.name.trim()) return;

    // Turn "Free Wifi Zone" into a stable, unique-ish key: freeWifiZone_1723...
    const slug = newFacility.name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+(.)/g, (_, c) => c.toUpperCase())
      .replace(/[^a-zA-Z0-9]/g, "");
    const facilityKey = `custom_${slug}_${Date.now()}`;

    const updatedCategory = {
      ...facilities[newFacility.categoryKey],
      [facilityKey]: {
        status: newFacility.status,
        customLabel: newFacility.name.trim(),
        count: newFacility.count ? Number(newFacility.count) : null,
        location: newFacility.location.trim() || null,
        location_ta: null,
        location_hi: null,
        details: newFacility.details.trim() || null,
        details_ta: null,
        details_hi: null,
        image: newFacility.image.trim() || null,
      },
    };

    const updatedFacilities = {
      ...facilities,
      [newFacility.categoryKey]: updatedCategory,
    };

    setFacilities(updatedFacilities);
    setAddMessage(""); // clear while saving

    apiUpdateTempleFacilities(selectedTemple.id, updatedFacilities, session?.token)
      .then(() => {
        selectedTemple.facilities = updatedFacilities;
        setNewFacility(emptyNewFacility);
        setAddMessage(t("admin.updateSuccess"));
      })
      .catch((err) => {
        setAddMessage(err.message || "Failed to save");
      });
  };

  const handleUpdate = () => {
    setMessage(""); // clear while saving

    // PATCH /api/temples/:id/facilities — backend re-checks role/templeIds
    // via requireAdmin + requireTempleAccess, so this is the real security
    // boundary, not just the hidden dropdown option.
    apiUpdateTempleFacilities(selectedTemple.id, facilities, session?.token)
      .then(() => {
        selectedTemple.facilities = facilities;
        setMessage(t("admin.updateSuccess"));
      })
      .catch((err) => {
        setMessage(err.message || "Failed to save");
      });
  };

  // ---- Temple Details: Contact ----
  const [contact, setContact] = useState(selectedTemple?.contact || {});
  const [contactMessage, setContactMessage] = useState("");

  const handleContactChange = (field, value) => {
    setContact({ ...contact, [field]: value });
  };

  const handleContactSave = () => {
    setContactMessage("");
    apiUpdateTempleContact(selectedTemple.id, contact, session?.token)
      .then(() => {
        selectedTemple.contact = contact;
        setContactMessage(t("admin.updateSuccess"));
      })
      .catch((err) => setContactMessage(err.message || "Failed to save"));
  };

  // ---- Temple Details: Daily Pooja Schedule ----
  const [dailyPooja, setDailyPooja] = useState(selectedTemple?.dailyPooja || []);
  const [poojaMessage, setPoojaMessage] = useState("");

  const handlePoojaRowChange = (index, field, value) => {
    const updated = [...dailyPooja];
    updated[index] = { ...updated[index], [field]: value };
    setDailyPooja(updated);
  };

  const handlePoojaAddRow = () => {
    setDailyPooja([...dailyPooja, { name: "", timing: "", remarks: "" }]);
  };

  const handlePoojaRemoveRow = (index) => {
    setDailyPooja(dailyPooja.filter((_, i) => i !== index));
  };

  const handlePoojaSave = () => {
    setPoojaMessage("");
    apiUpdateTempleDailyPooja(selectedTemple.id, dailyPooja, session?.token)
      .then(() => {
        selectedTemple.dailyPooja = dailyPooja;
        setPoojaMessage(t("admin.updateSuccess"));
      })
      .catch((err) => setPoojaMessage(err.message || "Failed to save"));
  };

  // ---- Temple Details: Service & Fee Details ----
  const [serviceFees, setServiceFees] = useState(selectedTemple?.serviceFees || []);
  const [feesMessage, setFeesMessage] = useState("");

  const handleFeeRowChange = (index, field, value) => {
    const updated = [...serviceFees];
    updated[index] = { ...updated[index], [field]: value };
    setServiceFees(updated);
  };

  const handleFeeAddRow = () => {
    setServiceFees([...serviceFees, { item: "", remarks: "", amount: "" }]);
  };

  const handleFeeRemoveRow = (index) => {
    setServiceFees(serviceFees.filter((_, i) => i !== index));
  };

  const handleFeesSave = () => {
    setFeesMessage("");
    apiUpdateTempleServiceFees(selectedTemple.id, serviceFees, session?.token)
      .then(() => {
        selectedTemple.serviceFees = serviceFees;
        setFeesMessage(t("admin.updateSuccess"));
      })
      .catch((err) => setFeesMessage(err.message || "Failed to save"));
  };

  // ---- Temple Details: Special Events ----
  const [events, setEvents] = useState(selectedTemple?.events || []);
  const [eventsMessage, setEventsMessage] = useState("");

  const handleEventChange = (index, value) => {
    const updated = [...events];
    updated[index] = value;
    setEvents(updated);
  };

  const handleEventAddRow = () => {
    setEvents([...events, ""]);
  };

  const handleEventRemoveRow = (index) => {
    setEvents(events.filter((_, i) => i !== index));
  };

  const handleEventsSave = () => {
    setEventsMessage("");
    apiUpdateTempleEvents(selectedTemple.id, events, session?.token)
      .then(() => {
        selectedTemple.events = events;
        setEventsMessage(t("admin.updateSuccess"));
      })
      .catch((err) => setEventsMessage(err.message || "Failed to save"));
  };

  // ---- Hospitality: Add / edit nearby places ----
  // hospitality shape: { restaurant: [ {name,distance,contact,address,notes,mapsLink} ], ... }
  const HOSPITALITY_CATEGORY_KEYS = [
    "nearestAirport",
    "nearestRailwayStation",
    "nearestBusStand",
    "policeStation",
    "hospital",
    "restaurant",
    "accommodation",
    "atmBank",
    "petrolBunk",
    "poojaShop",
    "other",
  ];
  const [hospitalityCategory, setHospitalityCategory] = useState(HOSPITALITY_CATEGORY_KEYS[0]);
  const [hospitalityPlaces, setHospitalityPlaces] = useState(
    selectedTemple?.hospitality?.[HOSPITALITY_CATEGORY_KEYS[0]] || []
  );
  const [hospitalityMessage, setHospitalityMessage] = useState("");

  const handleHospitalityCategoryChange = (key) => {
    setHospitalityCategory(key);
    setHospitalityPlaces(selectedTemple?.hospitality?.[key] || []);
    setHospitalityMessage("");
  };

  const handleHospitalityPlaceChange = (index, field, value) => {
    const updated = [...hospitalityPlaces];
    updated[index] = { ...updated[index], [field]: value };
    setHospitalityPlaces(updated);
  };

  const handleHospitalityAddPlace = () => {
    setHospitalityPlaces([
      ...hospitalityPlaces,
      { name: "", distance: "", contact: "", address: "", notes: "", mapsLink: "" },
    ]);
  };

  const handleHospitalityRemovePlace = (index) => {
    setHospitalityPlaces(hospitalityPlaces.filter((_, i) => i !== index));
  };

  const handleHospitalitySave = () => {
    setHospitalityMessage("");
    apiUpdateTempleHospitality(
      selectedTemple.id,
      { [hospitalityCategory]: hospitalityPlaces },
      session?.token
    )
      .then(() => {
        selectedTemple.hospitality = {
          ...selectedTemple.hospitality,
          [hospitalityCategory]: hospitalityPlaces,
        };
        setHospitalityMessage(t("admin.updateSuccess"));
      })
      .catch((err) => setHospitalityMessage(err.message || "Failed to save"));
  };

  // ---- Festivals: add new festival / add dates to existing ----
  const emptyNewFestival = { name: "", dates: "", description: "", icon: "" };
  const [newFestival, setNewFestival] = useState(emptyNewFestival);
  const [festivalMessage, setFestivalMessage] = useState("");
  const [festivalMode, setFestivalMode] = useState("new"); // "new" | "addDates"
  const [existingFestivalName, setExistingFestivalName] = useState("");

  const parseDatesInput = (raw) =>
    raw
      .split(",")
      .map((d) => d.trim())
      .filter(Boolean);

  const handleFestivalCreate = (e) => {
    e.preventDefault();
    setFestivalMessage("");

    const dates = parseDatesInput(newFestival.dates);
    if (!newFestival.name || dates.length === 0) {
      setFestivalMessage("Name and at least one date are required");
      return;
    }

    apiCreateFestival(
      {
        name: newFestival.name,
        dates,
        templeIds: [selectedTemple.id],
        description: newFestival.description,
        icon: newFestival.icon,
      },
      session?.token
    )
      .then(() => {
        setFestivalMessage(t("admin.updateSuccess"));
        setNewFestival(emptyNewFestival);
      })
      .catch((err) => setFestivalMessage(err.message || "Failed to create festival"));
  };

  const handleFestivalAddDates = (e) => {
    e.preventDefault();
    setFestivalMessage("");

    const dates = parseDatesInput(newFestival.dates);
    if (!existingFestivalName || dates.length === 0) {
      setFestivalMessage("Festival name and at least one date are required");
      return;
    }

    apiAddFestivalDates(existingFestivalName, dates, session?.token)
      .then(() => {
        setFestivalMessage(t("admin.updateSuccess"));
        setNewFestival(emptyNewFestival);
      })
      .catch((err) => setFestivalMessage(err.message || "Failed to update festival dates"));
  };

  const categoryCount = selectedTemple ? Object.keys(selectedTemple.facilities).length : 0;
  const facilityCount = selectedTemple
    ? Object.values(selectedTemple.facilities).reduce(
        (sum, fields) => sum + Object.keys(fields).length,
        0
      )
    : 0;

  if (templesLoading) {
    return (
      <main className="page admin-dashboard">
        <p>{t("common.loading", "Loading...")}</p>
      </main>
    );
  }

  if (templesError) {
    return (
      <main className="page admin-dashboard">
        <p className="error-message">{templesError}</p>
      </main>
    );
  }

  if (!selectedTemple) {
    return (
      <main className="page admin-dashboard">
        <p className="error-message">
          {t("admin.noTemplesAssigned", "No temples are assigned to this account yet.")}
        </p>
        <button onClick={handleLogout}>{t("admin.logoutBtn", "Logout")}</button>
      </main>
    );
  }

  return (
    <main className="page admin-dashboard">
      <div
        className="admin-header-row"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "1rem",
        }}
      >
        <div>
          <p className="label">{t("admin.panelLabel")}</p>
          <h1>{t("admin.dashboardTitle")}</h1>
        </div>
        <button
          type="button"
          className="admin-button logout-btn"
          onClick={handleLogout}
        >
          {t("admin.logoutBtn", "Logout")}
        </button>
      </div>

      <div className="dashboard-cards">
        <div className="dashboard-card">
          <h2>{allTemples.length}</h2>
          <p>{t("admin.totalTemples")}</p>
        </div>

        <div className="dashboard-card">
          <h2>{facilityCount}</h2>
          <p>{t("admin.facilitiesTracked", { count: categoryCount })}</p>
        </div>

        <div className="dashboard-card">
          <h2>{t("admin.active")}</h2>
          <p>{t("admin.systemStatus")}</p>
        </div>
      </div>

      <section className="admin-section">
        <h2>{t("admin.updateFacilities")}</h2>

        {allTemples.length > 1 ? (
          <>
            <label>{t("admin.selectTemple")}</label>
            <select
              className="temple-select"
              value={selectedTemple._id}
              onChange={handleTempleChange}
            >
              {allTemples.map((temple) => (
                <option key={temple._id} value={temple._id}>
                  {localize(temple, "name", i18n.language)}
                </option>
              ))}
            </select>
          </>
        ) : (
          <h3 className="single-temple-name">
            {localize(selectedTemple, "name", i18n.language)}
          </h3>
        )}

        <div className="admin-facility-form">
          {Object.entries(facilities).map(([categoryKey, categoryFields]) => (
            <div className="admin-facility-category" key={categoryKey}>
              <h3>
                {FACILITY_CATEGORY_ICONS[categoryKey]}{" "}
                {t(`facilities.categories.${categoryKey}`)}
              </h3>

              {Object.entries(categoryFields).map(([facilityKey, field]) => (
                <div className="admin-facility-row" key={facilityKey}>
                  <label>
                    {field.customLabel
                      ? localize(field, "customLabel", i18n.language)
                      : t(`facilities.items.${facilityKey}`)}
                  </label>
                  <select
                    value={field.status === "Unknown" ? "Not Available" : field.status}
                    onChange={(e) =>
                      handleFacilityChange(categoryKey, facilityKey, e.target.value)
                    }
                  >
                    {ADMIN_STATUS_OPTIONS.map((status) => (
                      <option key={status} value={status}>
                        {translateStatus(t, status)}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          ))}

          <button onClick={handleUpdate}>{t("admin.updateBtn")}</button>

          {message && <p className="success-text">{message}</p>}
        </div>
      </section>

      {/* ------------------------------------------------------------
          TEMPLE DETAILS: Contact, Daily Pooja Schedule, Service & Fee
          Details, Special Events — each has its own save button since
          they map to separate PATCH endpoints on the backend. */}
      <section className="admin-section">
        <h2>{t("templeDetails.templeContact")}</h2>
        <div className="admin-facility-row">
          <label>{t("admin.contactPhone", "Phone")}</label>
          <input
            type="text"
            value={contact.phone || ""}
            onChange={(e) => handleContactChange("phone", e.target.value)}
          />
        </div>
        <div className="admin-facility-row">
          <label>{t("admin.contactEoName", "Executive Officer Name")}</label>
          <input
            type="text"
            value={contact.eoName || ""}
            onChange={(e) => handleContactChange("eoName", e.target.value)}
          />
        </div>
        <div className="admin-facility-row">
          <label>{t("admin.contactEoEmail", "Executive Officer Email")}</label>
          <input
            type="text"
            value={contact.eoEmail || ""}
            onChange={(e) => handleContactChange("eoEmail", e.target.value)}
          />
        </div>
        <button onClick={handleContactSave}>{t("admin.updateBtn")}</button>
        {contactMessage && <p className="success-text">{contactMessage}</p>}
      </section>

      <section className="admin-section">
        <h2>{t("templeDetails.dailyPoojaSchedule")}</h2>
        {dailyPooja.map((row, index) => (
          <div className="admin-facility-row" key={index}>
            <input
              type="text"
              placeholder={t("admin.poojaName", "Pooja name")}
              value={row.name || ""}
              onChange={(e) => handlePoojaRowChange(index, "name", e.target.value)}
            />
            <input
              type="text"
              placeholder={t("admin.poojaTiming", "Timing, e.g. 6:00 AM")}
              value={row.timing || ""}
              onChange={(e) => handlePoojaRowChange(index, "timing", e.target.value)}
            />
            <input
              type="text"
              placeholder={t("admin.poojaRemarks", "Remarks (optional)")}
              value={row.remarks || ""}
              onChange={(e) => handlePoojaRowChange(index, "remarks", e.target.value)}
            />
            <button type="button" onClick={() => handlePoojaRemoveRow(index)}>
              {t("admin.removeRow", "Remove")}
            </button>
          </div>
        ))}
        <button type="button" onClick={handlePoojaAddRow}>
          {t("admin.addRow", "+ Add Row")}
        </button>
        <button onClick={handlePoojaSave}>{t("admin.updateBtn")}</button>
        {poojaMessage && <p className="success-text">{poojaMessage}</p>}
      </section>

      <section className="admin-section">
        <h2>{t("templeDetails.serviceFeeDetails")}</h2>
        {serviceFees.map((row, index) => (
          <div className="admin-facility-row" key={index}>
            <input
              type="text"
              placeholder={t("admin.feeItem", "Item")}
              value={row.item || ""}
              onChange={(e) => handleFeeRowChange(index, "item", e.target.value)}
            />
            <input
              type="text"
              placeholder={t("admin.feeAmount", "Amount, e.g. ₹100")}
              value={row.amount || ""}
              onChange={(e) => handleFeeRowChange(index, "amount", e.target.value)}
            />
            <input
              type="text"
              placeholder={t("admin.feeRemarks", "Remarks (optional)")}
              value={row.remarks || ""}
              onChange={(e) => handleFeeRowChange(index, "remarks", e.target.value)}
            />
            <button type="button" onClick={() => handleFeeRemoveRow(index)}>
              {t("admin.removeRow", "Remove")}
            </button>
          </div>
        ))}
        <button type="button" onClick={handleFeeAddRow}>
          {t("admin.addRow", "+ Add Row")}
        </button>
        <button onClick={handleFeesSave}>{t("admin.updateBtn")}</button>
        {feesMessage && <p className="success-text">{feesMessage}</p>}
      </section>

      <section className="admin-section">
        <h2>{t("templeDetails.specialEvents")}</h2>
        {events.map((eventText, index) => (
          <div className="admin-facility-row" key={index}>
            <input
              type="text"
              placeholder={t("admin.eventPlaceholder", "e.g. Karthigai Deepam - Special Abhishekam")}
              value={eventText}
              onChange={(e) => handleEventChange(index, e.target.value)}
            />
            <button type="button" onClick={() => handleEventRemoveRow(index)}>
              {t("admin.removeRow", "Remove")}
            </button>
          </div>
        ))}
        <button type="button" onClick={handleEventAddRow}>
          {t("admin.addRow", "+ Add Row")}
        </button>
        <button onClick={handleEventsSave}>{t("admin.updateBtn")}</button>
        {eventsMessage && <p className="success-text">{eventsMessage}</p>}
      </section>

      {/* ------------------------------------------------------------
          HOSPITALITY: add/edit nearby places for the selected temple,
          one category at a time (airport, railway, hospital, etc.) —
          matches the shape templeController.updateTempleHospitality
          expects: { <categoryKey>: [ {name, distance, ...}, ... ] } */}
      <section className="admin-section">
        <h2>{t("hospitality.title")}</h2>
        <label>{t("admin.hospitalityCategory", "Category")}</label>
        <select
          className="temple-select"
          value={hospitalityCategory}
          onChange={(e) => handleHospitalityCategoryChange(e.target.value)}
        >
          {HOSPITALITY_CATEGORY_KEYS.map((key) => (
            <option key={key} value={key}>
              {t(`hospitality.labels.${key}`)}
            </option>
          ))}
        </select>

        {hospitalityPlaces.map((place, index) => (
          <div className="admin-facility-category" key={index}>
            <div className="admin-facility-row">
              <input
                type="text"
                placeholder={t("admin.placeName", "Name")}
                value={place.name || ""}
                onChange={(e) => handleHospitalityPlaceChange(index, "name", e.target.value)}
              />
              <input
                type="text"
                placeholder={t("admin.placeDistance", "Distance, e.g. 2.5 km")}
                value={place.distance || ""}
                onChange={(e) => handleHospitalityPlaceChange(index, "distance", e.target.value)}
              />
            </div>
            <div className="admin-facility-row">
              <input
                type="text"
                placeholder={t("admin.placeContact", "Contact number")}
                value={place.contact || ""}
                onChange={(e) => handleHospitalityPlaceChange(index, "contact", e.target.value)}
              />
              <input
                type="text"
                placeholder={t("admin.placeAddress", "Address")}
                value={place.address || ""}
                onChange={(e) => handleHospitalityPlaceChange(index, "address", e.target.value)}
              />
            </div>
            <div className="admin-facility-row">
              <input
                type="text"
                placeholder={t("admin.placeNotes", "Notes (optional)")}
                value={place.notes || ""}
                onChange={(e) => handleHospitalityPlaceChange(index, "notes", e.target.value)}
              />
              <input
                type="text"
                placeholder={t("admin.placeMapsLink", "Google Maps link (optional)")}
                value={place.mapsLink || ""}
                onChange={(e) => handleHospitalityPlaceChange(index, "mapsLink", e.target.value)}
              />
            </div>
            <button type="button" onClick={() => handleHospitalityRemovePlace(index)}>
              {t("admin.removeRow", "Remove")}
            </button>
          </div>
        ))}
        <button type="button" onClick={handleHospitalityAddPlace}>
          {t("admin.addPlace", "+ Add Place")}
        </button>
        <button onClick={handleHospitalitySave}>{t("admin.updateBtn")}</button>
        {hospitalityMessage && <p className="success-text">{hospitalityMessage}</p>}
      </section>

      {/* ------------------------------------------------------------
          FESTIVALS: create a brand-new festival (scoped to the currently
          selected temple), or add future dates to an existing one —
          e.g. extending Karthigai Deepam from 2026-2027 into 2028+. */}
      <section className="admin-section">
        <h2>{t("festivalCalendar.title")}</h2>

        <div className="requests-type-toggle">
          <button
            type="button"
            className={`requests-type-btn ${festivalMode === "new" ? "requests-type-btn-active" : ""}`}
            onClick={() => setFestivalMode("new")}
          >
            {t("admin.newFestival", "New Festival")}
          </button>
          <button
            type="button"
            className={`requests-type-btn ${festivalMode === "addDates" ? "requests-type-btn-active" : ""}`}
            onClick={() => setFestivalMode("addDates")}
          >
            {t("admin.addDatesToExisting", "Add Dates to Existing")}
          </button>
        </div>

        {festivalMode === "new" ? (
          <form onSubmit={handleFestivalCreate} className="admin-add-facility-form">
            <label>{t("admin.festivalName", "Festival Name")}</label>
            <input
              type="text"
              value={newFestival.name}
              onChange={(e) => setNewFestival({ ...newFestival, name: e.target.value })}
              required
            />

            <label>{t("admin.festivalDates", "Dates (comma-separated, YYYY-MM-DD)")}</label>
            <input
              type="text"
              placeholder="2027-03-01, 2028-02-18"
              value={newFestival.dates}
              onChange={(e) => setNewFestival({ ...newFestival, dates: e.target.value })}
              required
            />

            <label>{t("admin.festivalDescription", "Description (optional)")}</label>
            <textarea
              value={newFestival.description}
              onChange={(e) => setNewFestival({ ...newFestival, description: e.target.value })}
            />

            <label>{t("admin.festivalIcon", "Icon (optional emoji)")}</label>
            <input
              type="text"
              value={newFestival.icon}
              onChange={(e) => setNewFestival({ ...newFestival, icon: e.target.value })}
            />

            <button type="submit">{t("admin.addFacilityBtn", "Add")}</button>
          </form>
        ) : (
          <form onSubmit={handleFestivalAddDates} className="admin-add-facility-form">
            <label>{t("admin.existingFestivalName", "Existing Festival Name")}</label>
            <input
              type="text"
              value={existingFestivalName}
              onChange={(e) => setExistingFestivalName(e.target.value)}
              required
            />

            <label>{t("admin.festivalDates", "Dates (comma-separated, YYYY-MM-DD)")}</label>
            <input
              type="text"
              placeholder="2028-03-01, 2029-02-18"
              value={newFestival.dates}
              onChange={(e) => setNewFestival({ ...newFestival, dates: e.target.value })}
              required
            />

            <button type="submit">{t("admin.addFacilityBtn", "Add")}</button>
          </form>
        )}

        {festivalMessage && <p className="success-text">{festivalMessage}</p>}
      </section>

      {/* ------------------------------------------------------------
          ADD-ON FACILITY: lets an admin add a brand-new facility to a
          temple that isn't part of the fixed 30-item list (e.g. a
          temple-specific amenity like "Free Wifi Zone"). It shows up on
          the temple page exactly like any other facility card, using
          customLabel instead of the facilities.items.* translation key. */}
      <section className="admin-section admin-add-facility-section">
        <h2>{t("admin.addFacilityTitle")}</h2>
        <p className="admin-add-facility-hint">{t("admin.addFacilityHint")}</p>

        <form className="admin-add-facility-form" onSubmit={handleAddFacility}>
          <label>{t("admin.addFacilityCategory")}</label>
          <select
            value={newFacility.categoryKey}
            onChange={(e) => handleNewFacilityChange("categoryKey", e.target.value)}
          >
            {Object.keys(FACILITY_CATEGORY_ICONS).map((categoryKey) => (
              <option key={categoryKey} value={categoryKey}>
                {FACILITY_CATEGORY_ICONS[categoryKey]}{" "}
                {t(`facilities.categories.${categoryKey}`)}
              </option>
            ))}
          </select>

          <label>{t("admin.addFacilityName")}</label>
          <input
            type="text"
            required
            value={newFacility.name}
            placeholder={t("admin.addFacilityNamePlaceholder")}
            onChange={(e) => handleNewFacilityChange("name", e.target.value)}
          />

          <label>{t("admin.addFacilityStatus")}</label>
          <select
            value={newFacility.status}
            onChange={(e) => handleNewFacilityChange("status", e.target.value)}
          >
            {ADMIN_STATUS_OPTIONS.map((status) => (
              <option key={status} value={status}>
                {translateStatus(t, status)}
              </option>
            ))}
          </select>

          <label>{t("facilityDetail.count")}</label>
          <input
            type="number"
            min="0"
            value={newFacility.count}
            placeholder={t("admin.addFacilityCountPlaceholder")}
            onChange={(e) => handleNewFacilityChange("count", e.target.value)}
          />

          <label>{t("facilityDetail.location")}</label>
          <input
            type="text"
            value={newFacility.location}
            placeholder={t("admin.addFacilityLocationPlaceholder")}
            onChange={(e) => handleNewFacilityChange("location", e.target.value)}
          />

          <label>{t("facilityDetail.details")}</label>
          <textarea
            rows="3"
            value={newFacility.details}
            placeholder={t("admin.addFacilityDetailsPlaceholder")}
            onChange={(e) => handleNewFacilityChange("details", e.target.value)}
          />

          <label>{t("admin.addFacilityImage")}</label>
          <input
            type="text"
            value={newFacility.image}
            placeholder={t("admin.addFacilityImagePlaceholder")}
            onChange={(e) => handleNewFacilityChange("image", e.target.value)}
          />

          <button type="submit">{t("admin.addFacilityBtn")}</button>

          {addMessage && <p className="success-text">{addMessage}</p>}
        </form>
      </section>

      {/* ------------------------------------------------------------
          VISITOR REQUESTS: shows the requests submitted from the public
          /requests page for whichever temple is selected above. Fetched
          from the backend (GET /api/requests/:templeId). */}
      <section className="admin-section admin-requests-section">
        <div className="admin-requests-header">
          <h2>
            {t("admin.requestsTitle", {
              temple: localize(selectedTemple, "name", i18n.language),
            })}
          </h2>
          <button
            type="button"
            className="admin-requests-refresh"
            onClick={() => setRequestsTick(requestsTick + 1)}
          >
            🔄 {t("admin.requestsRefresh")}
          </button>
        </div>

        {requestsError && <p className="error-message">{requestsError}</p>}

        {requestsLoading ? (
          <p className="admin-requests-empty">…</p>
        ) : templeRequests.length === 0 ? (
          <p className="admin-requests-empty">{t("admin.requestsEmpty")}</p>
        ) : (
          <div className="admin-requests-list">
            {templeRequests.map((req) => (
              <div className="admin-request-card" key={req._id}>
                <div className="admin-request-card-top">
                  <span className="admin-request-type-badge">
                    {REQUEST_TYPE_ICONS[req.type]}{" "}
                    {t(`requests.types.${req.type}`)}
                  </span>
                  <span
                    className={
                      "admin-request-status " +
                      (req.status === "Accepted"
                        ? "admin-request-status-accepted"
                        : req.status === "Denied"
                        ? "admin-request-status-denied"
                        : "admin-request-status-pending")
                    }
                  >
                    {req.status === "Accepted"
                      ? t("admin.requestsAccepted", "Accepted")
                      : req.status === "Denied"
                      ? t("admin.requestsDenied", "Denied")
                      : t("admin.requestsPending")}
                  </span>
                </div>

                {req.type === "newFacility" && (
                  <>
                    <p className="admin-request-main">
                      <strong>{req.facilityName}</strong>
                      {" — "}
                      {t(`facilities.categories.${req.categoryKey}`)}
                    </p>
                    {req.message && <p>{req.message}</p>}
                    {req.imageUrls && req.imageUrls.length > 0 && (
                      <div className="image-preview-grid">
                        {req.imageUrls.map((url, i) => (
                          <div className="image-preview-item" key={i}>
                            <img src={`${SERVER_ORIGIN}${url}`} alt={`${req.facilityName}-${i}`} />
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {req.type === "reportProblem" && (
                  <>
                    <p className="admin-request-main">
                      <strong>{req.facilityLabel}</strong>
                    </p>
                    {req.message && <p>{req.message}</p>}
                    {req.imageUrls && req.imageUrls.length > 0 && (
                      <div className="image-preview-grid">
                        {req.imageUrls.map((url, i) => (
                          <div className="image-preview-item" key={i}>
                            <img src={`${SERVER_ORIGIN}${url}`} alt={`${req.facilityLabel}-${i}`} />
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {req.type === "general" && <p>{req.message}</p>}

                <p className="admin-request-meta">
                  {req.visitorName} · {req.visitorMobile}
                  {req.visitorEmail ? ` · ${req.visitorEmail}` : ""} ·{" "}
                  {new Date(req.createdAt).toLocaleString()}
                </p>

                {req.status === "Denied" && req.denyReasonKey && (
                  <p className="admin-request-note">
                    <strong>{t("admin.denyReasonLabel", "Reason for denial:")}</strong>{" "}
                    {t(`admin.denyReasons.${req.denyReasonKey}`, DENY_REASON_DEFAULTS[req.denyReasonKey] || req.denyReasonKey)}
                  </p>
                )}

                {req.adminNote && (
                  <p className="admin-request-note">
                    {t("admin.requestsNoteLabel", "Note sent to visitor:")} {req.adminNote}
                  </p>
                )}

                <div className="admin-request-decision-btns">
                  {req.status !== "Accepted" && (
                    <button
                      type="button"
                      className="admin-request-accept-btn"
                      disabled={decidingRequestId === req._id}
                      onClick={() => handleRequestDecision(req._id, "Accepted", req.status)}
                    >
                      {decidingRequestId === req._id
                        ? "…"
                        : t("admin.requestsAcceptBtn", "✓ Accept")}
                    </button>
                  )}
                  {req.status !== "Denied" && (
                    <button
                      type="button"
                      className="admin-request-deny-btn"
                      disabled={decidingRequestId === req._id}
                      onClick={() => handleRequestDecision(req._id, "Denied", req.status)}
                    >
                      {decidingRequestId === req._id
                        ? "…"
                        : t("admin.requestsDenyBtn", "✕ Deny")}
                    </button>
                  )}
                  {req.status !== "Pending" && (
                    <button
                      type="button"
                      className="admin-request-delete-btn admin-request-reopen-btn"
                      disabled={decidingRequestId === req._id}
                      onClick={() => handleReopenRequest(req._id)}
                    >
                      {decidingRequestId === req._id
                        ? "…"
                        : `↺ ${t("admin.requestsReopen", "Reopen")}`}
                    </button>
                  )}
                  <button
                    type="button"
                    className="admin-request-delete-btn"
                    disabled={deletingRequestId === req._id}
                    onClick={() => handleDeleteRequest(req._id)}
                    title={t("admin.requestsDeleteBtn", "Delete")}
                  >
                    {deletingRequestId === req._id
                      ? "…"
                      : t("admin.requestsDeleteBtn", "🗑️ Delete")}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {denyTarget &&
        createPortal(
          <div className="facility-modal-overlay" onClick={closeDenyDialog}>
            <div
              className="facility-modal"
              role="dialog"
              aria-modal="true"
              aria-label={t("admin.denyDialogTitle", "Deny request")}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="facility-modal-sticky-top">
                <div className="facility-modal-header">
                  <h2>{t("admin.denyDialogTitle", "Deny request")}</h2>
                  <button
                    type="button"
                    className="facility-modal-close"
                    onClick={closeDenyDialog}
                    aria-label={t("common.close", "Close")}
                  >
                    ✕
                  </button>
                </div>
              </div>

              <div className="facility-modal-body">
                <p>
                  {t(
                    "admin.denyDialogHint",
                    "Choose the official reason. The visitor will receive it by email."
                  )}
                </p>

                <label>{t("admin.denyReasonLabelField", "Reason")}</label>
                <select
                  className="temple-select"
                  value={denyReasonKey}
                  onChange={(e) => {
                    setDenyReasonKey(e.target.value);
                    setDenyError("");
                  }}
                >
                  <option value="">{t("admin.denyReasonPlaceholder", "Select a reason")}</option>
                  {Object.keys(DENY_REASON_DEFAULTS).map((key) => (
                    <option key={key} value={key}>
                      {t(`admin.denyReasons.${key}`, DENY_REASON_DEFAULTS[key])}
                    </option>
                  ))}
                </select>

                <label>
                  {denyReasonKey === "other"
                    ? t("admin.denyNoteLabelRequired", "Note (required)")
                    : t("admin.denyNoteLabel", "Additional note (optional)")}
                </label>
                <textarea
                  rows="3"
                  maxLength={300}
                  value={denyNote}
                  placeholder={t(
                    "admin.denyNotePlaceholder",
                    "e.g. Planned for next financial year"
                  )}
                  onChange={(e) => {
                    setDenyNote(e.target.value);
                    setDenyError("");
                  }}
                />

                {denyError && <p className="error-message">{denyError}</p>}
              </div>

              <div className="facility-modal-footer">
                <button
                  type="button"
                  className="admin-request-deny-btn"
                  disabled={decidingRequestId === denyTarget}
                  onClick={confirmDeny}
                >
                  {decidingRequestId === denyTarget
                    ? "…"
                    : t("admin.denyConfirmBtn", "Confirm denial")}
                </button>
                <button
                  type="button"
                  className="facility-modal-hide"
                  onClick={closeDenyDialog}
                >
                  {t("admin.denyCancelBtn", "Cancel")}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </main>
  );
}


// =========================
// MAIN APP
// =========================

// Floating "nearest places" chatbot — free, rule-based (see
// buildChatbotReply above), available on every page. A visitor can ask
// things like "nearest hospital to Marudamalai temple" and get an
// answer straight from the same hospitality data the Hospitality
// module already shows, with no AI API and no running cost.
function TempleChatbot() {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([]);
  const listRef = useRef(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, open]);

  const handleSend = (e) => {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;

    const queryLang = detectQueryLanguage(text);
    const queryT = i18n.getFixedT(queryLang);
    const reply = buildChatbotReply(text, queryT, queryLang);
    setMessages((prev) => [
      ...prev,
      { sender: "user", text },
      { sender: "bot", text: reply },
    ]);
    setInput("");
  };

  return (
    <>
      <button
        type="button"
        className="chatbot-fab"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={t("chatbot.toggleLabel", "Ask about nearby places")}
        title={t("chatbot.toggleLabel", "Ask about nearby places")}
      >
        {open ? "✕" : "💬"}
      </button>

      {open && (
        <div className="chatbot-panel">
          <div className="chatbot-header">
            <span>🤖 {t("chatbot.title", "Nearby Places Assistant")}</span>
            <button
              type="button"
              className="chatbot-close-btn"
              onClick={() => setOpen(false)}
              aria-label={t("common.close", "Close")}
            >
              ✕
            </button>
          </div>

          <div className="chatbot-messages" ref={listRef}>
            {messages.length === 0 && (
              <div className="chatbot-bubble chatbot-bubble-bot">
                {t("chatbot.greeting", "Ask me things like \u201cnearest hospital to Marudamalai temple\u201d or \u201cwhere can I eat near Perur temple\u201d.")}
              </div>
            )}
            {messages.map((m, i) => (
              <div
                key={i}
                className={m.sender === "user" ? "chatbot-bubble chatbot-bubble-user" : "chatbot-bubble chatbot-bubble-bot"}
              >
                {m.text.split("\n").map((line, li) => (
                  <div key={li}>{line}</div>
                ))}
              </div>
            ))}
          </div>

          <form className="chatbot-input-row" onSubmit={handleSend}>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t("chatbot.placeholder", "e.g. nearest hospital to Marudamalai temple")}
            />
            <button type="submit">{t("chatbot.send", "Send")}</button>
          </form>
        </div>
      )}
    </>
  );
}


// =========================
// Live data overlay: public pages still read the bundled temples.js
// (so the app works instantly and offline), then this merges the latest
// MongoDB data from GET /api/temples on top of it. Admin edits made in the
// dashboard therefore show up for visitors on their next page load.
// If the API is down or slow, the bundled data simply stays as fallback.
// =========================
function hydrateTemplesFromApi(apiTemples) {
  if (!Array.isArray(apiTemples) || apiTemples.length === 0) return false;
  apiTemples.forEach((apiTemple) => {
    const existing = temples.find((t) => t.id === apiTemple.id);
    if (existing) Object.assign(existing, apiTemple); // same object, so old references update too
    else temples.push(apiTemple);
  });
  return true;
}

function App() {
  const [, setTemplesVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchTemplesFromApi()
      .then((data) => {
        if (!cancelled && hydrateTemplesFromApi(data)) {
          setTemplesVersion((v) => v + 1); // re-render with fresh data
        }
      })
      .catch(() => {
        /* keep bundled temples.js as fallback */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <BrowserRouter>
      <Navbar />
      <FestivalBanner />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/temples" element={<Temples />} />
        <Route path="/temple/:id" element={<TempleDetails />} />
        <Route path="/calendar" element={<FestivalCalendar />} /> {/* NEW ROUTE */}
        <Route path="/planner" element={<Planner />} />
        <Route path="/hospitality" element={<Hospitality />} />
        <Route path="/feedback" element={<Feedback />} />
        <Route path="/requests" element={<TempleRequests />} />
        <Route path="/compare" element={<Compare />} />
        <Route path="/admin-login" element={<AdminLogin />} />
        <Route
          path="/admin-dashboard"
          element={
            <RequireAdminAuth>
              <AdminDashboard />
            </RequireAdminAuth>
          }
        />
      </Routes>
      <TempleChatbot />
    </BrowserRouter>
  );
}

export default App;