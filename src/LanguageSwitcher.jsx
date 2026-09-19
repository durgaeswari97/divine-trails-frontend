// LanguageSwitcher.jsx
import { useTranslation } from "react-i18next";

const LANGUAGES = [
  { code: "ta", label: "தமிழ்" },
  { code: "en", label: "English" },
  { code: "hi", label: "हिन्दी" },
];

export default function LanguageSwitcher() {
  const { i18n } = useTranslation();

  const handleChange = (e) => {
    const lang = e.target.value;
    i18n.changeLanguage(lang);
    localStorage.setItem("appLanguage", lang);
    document.documentElement.lang = lang;
  };

  return (
    <div className="language-switcher">
      <select value={i18n.language} onChange={handleChange} aria-label="Select language">
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.label}
          </option>
        ))}
      </select>
    </div>
  );
}