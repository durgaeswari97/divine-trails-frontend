// =========================
// FESTIVAL DATES
// Tamil festival dates for 2026 and 2027.
// Dates are based on Tamil lunar calendar calculations.
// templeIds: which temples celebrate this festival (matches temples.js id field)
// name_ta / name_hi / description_ta / description_hi: translated fields.
//   Use localize(obj, "name", i18n.language) instead of obj.name directly
//   so the Festival Banner / Calendar switch language fully.
// When backend is ready: swap this static data with Calendarific API response.
// =========================

export const festivalDates = [
  // ── MURUGAN FESTIVALS ──────────────────────────────────────────
  {
    name: "Thaipoosam",
    name_ta: "தைப்பூசம்",
    name_hi: "थैपूसम்",
    dates: ["2026-02-01", "2027-01-23"],
    templeIds: [1, 4, 5, 9],
    description: "Major festival dedicated to Lord Murugan. Devotees carry Kavadi as an act of devotion.",
    description_ta: "முருகப் பெருமானுக்கு அர்ப்பணிக்கப்பட்ட முக்கிய திருவிழா. பக்தர்கள் காவடி எடுத்து வழிபடுகின்றனர்.",
    description_hi: "भगवान मुरुगन को समर्पित प्रमुख त्योहार। भक्त भक्ति के प्रतीक के रूप में कावड़ी उठाते हैं।",
    icon: "🛕",
  },
  {
    name: "Panguni Uthiram",
    name_ta: "பங்குனி உத்திரம்",
    name_hi: "पंगुनी उत्तिरम்",
    dates: ["2026-04-01", "2027-03-22"],
    templeIds: [1, 2, 3, 5, 9],
    description: "Celestial wedding festival celebrated across Murugan and Shiva temples.",
    description_ta: "முருகன் மற்றும் சிவன் கோவில்களில் கொண்டாடப்படும் திருக்கல்யாண திருவிழா.",
    description_hi: "मुरुगन और शिव मंदिरों में मनाया जाने वाला दिव्य विवाह उत्सव।",
    icon: "🌸",
  },
  {
    name: "Vaikasi Visakam",
    name_ta: "வைகாசி விசாகம்",
    name_hi: "वैकासी विशाखम்",
    dates: ["2026-05-31", "2027-05-20"],
    templeIds: [1, 4, 9],
    description: "Birth star of Lord Murugan — grand procession with chariot festival.",
    description_ta: "முருகப் பெருமானின் பிறந்த நட்சத்திரம் — தேர் திருவிழாவுடன் பெரிய ஊர்வலம்.",
    description_hi: "भगवान मुरुगन का जन्म नक्षत्र — रथ उत्सव के साथ भव्य शोभायात्रा।",
    icon: "⭐",
  },
  {
    name: "Skanda Sashti",
    name_ta: "ஸ்கந்த சஷ்டி",
    name_hi: "स्कंद षष्ठी",
    dates: ["2026-11-14", "2027-11-04"],
    templeIds: [1, 4, 9],
    description: "Six-day festival commemorating Lord Murugan's victory over demon Soorapadman.",
    description_ta: "சூரபத்மனை முருகப் பெருமான் வென்ற நிகழ்வை நினைவுகூரும் ஆறு நாள் திருவிழா.",
    description_hi: "भगवान मुरुगन की सूरपद्मन पर विजय की याद में मनाया जाने वाला छह दिवसीय उत्सव।",
    icon: "⚔️",
  },
  {
    name: "Karthigai Deepam",
    name_ta: "கார்த்திகை தீபம்",
    name_hi: "कार्तिगई दीपम்",
    dates: ["2026-11-24", "2027-12-12"],
    templeIds: [1, 2, 10],
    description: "Festival of lights — lamps lit across the temple in honour of Lord Murugan and Shiva.",
    description_ta: "விளக்குகளின் திருவிழா — முருகன் மற்றும் சிவனை போற்றி கோவில் முழுவதும் தீபங்கள் ஏற்றப்படும்.",
    description_hi: "दीपों का त्योहार — भगवान मुरुगन और शिव के सम्मान में मंदिर भर में दीप जलाए जाते हैं।",
    icon: "🪔",
  },
  {
    name: "Adi Pathinettu",
    name_ta: "ஆடி பதினெட்டு",
    name_hi: "आडी पथिनेट्टु",
    dates: ["2026-08-03", "2027-08-03"],
    templeIds: [1],
    description: "18th day of Tamil month Adi — special puja at Marudamalai Temple.",
    description_ta: "தமிழ் மாதம் ஆடியின் 18ஆம் நாள் — மருதமலை கோவிலில் சிறப்பு பூஜை.",
    description_hi: "तमिल माह आडी का 18वाँ दिन — मरुदमलाई मंदिर में विशेष पूजा।",
    icon: "🛕",
  },
  {
    name: "Aipasi Sura Samharam",
    name_ta: "ஐப்பசி சூரசம்ஹாரம்",
    name_hi: "ऐप्पासी सूरसंहारम்",
    dates: ["2026-11-14", "2027-11-04"],
    templeIds: [4],
    description: "Murugan's victory over Soorapadman — dramatic enactment at Anuvavi Temple.",
    description_ta: "சூரபத்மனை முருகன் வென்ற நிகழ்வு — அனுவாவி கோவிலில் நாடக வடிவில் நடத்தப்படும்.",
    description_hi: "सूरपद्मन पर मुरुगन की विजय — अनुवावी मंदिर में नाटकीय रूप से प्रस्तुत।",
    icon: "🔱",
  },

  // ── SHIVA FESTIVALS ────────────────────────────────────────────
  {
    name: "Maha Shivaratri",
    name_ta: "மகா சிவராத்திரி",
    name_hi: "महा शिवरात्रि",
    dates: ["2026-02-15", "2027-03-06"],
    templeIds: [2, 7, 8, 9, 10],
    description: "The great night of Lord Shiva — all-night vigil with abhishekam and special pujas.",
    description_ta: "சிவபெருமானின் மாபெரும் இரவு — முழு இரவும் அபிஷேகம் மற்றும் சிறப்பு பூஜைகளுடன் விழிப்பு.",
    description_hi: "भगवान शिव की महान रात्रि — अभिषेक और विशेष पूजाओं के साथ रात्रि जागरण।",
    icon: "🌙",
  },
  {
    name: "Margazhi Tiruvadhirai",
    name_ta: "மார்கழி திருவாதிரை",
    name_hi: "मार्गழி तिरुवधिरई",
    dates: ["2026-12-24", "2027-12-13"],
    templeIds: [2],
    description: "Arudra Darshan — Lord Nataraja's cosmic dance celebrated at Perur Temple.",
    description_ta: "அருத்ரா தரிசனம் — பேரூர் கோவிலில் நடராஜரின் அண்டப் பேரியக்க நடனம் கொண்டாடப்படும்.",
    description_hi: "अरुद्र दर्शन — पेरूर मंदिर में भगवान नटराज के ब्रह्मांडीय नृत्य का उत्सव।",
    icon: "💃",
  },
  {
    name: "Annabishekam",
    name_ta: "அன்னாபிஷேகம்",
    name_hi: "अन्नाभिषेकम்",
    dates: ["2026-10-25", "2027-11-13"],
    templeIds: [9, 10],
    description: "Lord Shiva abhishekam performed with cooked rice — Aipasi Poornima.",
    description_ta: "சமைத்த சாதத்தால் சிவபெருமானுக்கு அபிஷேகம் — ஐப்பசி பௌர்ணமி.",
    description_hi: "पके हुए चावल से भगवान शिव का अभिषेक — ऐप्पासी पूर्णिमा।",
    icon: "🍚",
  },
  {
    name: "Thiru Karthigai",
    name_ta: "திருக்கார்த்திகை",
    name_hi: "थिरु कार्तिगई",
    dates: ["2026-11-24", "2027-12-12"],
    templeIds: [8, 9],
    description: "Festival of lamps — rows of oil lamps lit around the temple.",
    description_ta: "விளக்குகளின் திருவிழா — கோவிலைச் சுற்றி வரிசையாக எண்ணெய் விளக்குகள் ஏற்றப்படும்.",
    description_hi: "दीपों का उत्सव — मंदिर के चारों ओर तेल के दीपों की पंक्तियाँ जलाई जाती हैं।",
    icon: "🕯️",
  },
  {
    name: "Chithra Pournami Girivalam",
    name_ta: "சித்திரா பௌர்ணமி கிரிவலம்",
    name_hi: "चित्रा पूर्णिमा गिरिवलम்",
    dates: ["2026-05-01", "2027-04-20"],
    templeIds: [10],
    description: "Full moon circumambulation of Dharmalinga Hill — thousands of devotees participate.",
    description_ta: "தர்மலிங்க மலையை சுற்றி வரும் பௌர்ணமி கிரிவலம் — ஆயிரக்கணக்கான பக்தர்கள் பங்கேற்பர்.",
    description_hi: "धर्मलिंग पहाड़ी की पूर्णिमा परिक्रमा — हजारों भक्त भाग लेते हैं।",
    icon: "🌕",
  },
  {
    name: "Monthly Pradosham",
    name_ta: "மாதாந்திர பிரதோஷம்",
    name_hi: "मासिक प्रदोषम்",
    dates: [
      // 2026 Dates
      "2026-01-01", "2026-01-16", "2026-01-30", "2026-02-14",
      "2026-03-01", "2026-03-16", "2026-03-30", "2026-04-14",
      "2026-04-29", "2026-05-14", "2026-05-28", "2026-06-12",
      "2026-06-27", "2026-07-12", "2026-07-26", "2026-08-10",
      "2026-08-25", "2026-09-08", "2026-09-24", "2026-10-08",
      "2026-10-23", "2026-11-06", "2026-11-22", "2026-12-06", "2026-12-21",
      // 2027 Dates
      "2027-01-05", "2027-01-20", "2027-02-03", "2027-02-18",
      "2027-03-05", "2027-03-20", "2027-04-04", "2027-04-19",
      "2027-05-04", "2027-05-18", "2027-06-02", "2027-06-17",
      "2027-07-01", "2027-07-16", "2027-07-31", "2027-08-14",
      "2027-08-29", "2027-09-13", "2027-09-28", "2027-10-12",
      "2027-10-27", "2027-11-11", "2027-11-26", "2027-12-11", "2027-12-26"
    ],
    templeIds: [2],
    description: "Bi-monthly Shiva puja observed on Trayodashi (13th day of lunar fortnight).",
    description_ta: "சந்திர பட்சத்தின் 13ஆம் நாள் திரயோதசியில் கொண்டாடப்படும் இருமாத சிவ பூஜை.",
    description_hi: "चंद्र पक्ष के 13वें दिन त्रयोदशी पर मनाई जाने वाली द्विमासिक शिव पूजा।",
    icon: "🛕",
  },

  // ── AMMAN FESTIVALS ────────────────────────────────────────────
  {
    name: "Navaratri",
    name_ta: "நவராத்திரி",
    name_hi: "नवरात्रि",
    dates: ["2026-10-11", "2027-09-30"],
    templeIds: [2, 5, 6, 9],
    description: "Nine nights festival honouring Goddess Durga, Lakshmi and Saraswathi.",
    description_ta: "துர்க்கை, லக்ஷ்மி மற்றும் சரஸ்வதி தேவியரை போற்றும் ஒன்பது இரவு திருவிழா.",
    description_hi: "देवी दुर्गा, लक्ष्मी और सरस्वती को समर्पित नौ रातों का उत्सव।",
    icon: "🌺",
  },
  {
    name: "Masani Amman Thiruvizha",
    name_ta: "மசானி அம்மன் திருவிழா",
    name_hi: "मसानी अम्मन तिरुविझा",
    dates: ["2026-02-17", "2027-02-06"],
    templeIds: [7],
    description: "Main annual festival at Anaimalai Masaniamman Temple — Thai Amavasai / Panguni month.",
    description_ta: "ஆனைமலை மசானியம்மன் கோவிலின் முக்கிய வருடாந்திர திருவிழா — தை அமாவாசை / பங்குனி மாதம்.",
    description_hi: "आनैमलई मसानीअम्मन मंदिर का मुख्य वार्षिक उत्सव — थई अमावासई / पंगुनी माह।",
    icon: "🎊",
  },
  {
    name: "Mayana Puja",
    name_ta: "மயான பூஜை",
    name_hi: "मयान पूजा",
    dates: ["2026-02-15", "2027-03-06"],
    templeIds: [7],
    description: "Elumbukkadi ritual performed on Maha Shivaratri night at Masaniamman Temple.",
    description_ta: "மசானியம்மன் கோவிலில் மகா சிவராத்திரி இரவில் நடத்தப்படும் எலும்புக்கடி சடங்கு.",
    description_hi: "मसानीअम्मन मंदिर में महा शिवरात्रि की रात होने वाला एलुम्बुक्कडी अनुष्ठान।",
    icon: "🔥",
  },
  {
    name: "Aadi Kundam",
    name_ta: "ஆடி குண்டம்",
    name_hi: "आडी कुंडम்",
    dates: ["2026-07-28", "2027-07-20"],
    templeIds: [8],
    description: "15-day main festival at Vanabadrakaliamman Temple — fire-walking ritual.",
    description_ta: "வனபத்ரகாளியம்மன் கோவிலின் 15 நாள் முக்கிய திருவிழா — தீ மிதிக்கும் சடங்கு.",
    description_hi: "वनभद्रकालीअम्मन मंदिर का 15 दिवसीय मुख्य उत्सव — अग्नि पर चलने की रस्म।",
    icon: "🔥",
  },
  {
    name: "Aadi Velli",
    name_ta: "ஆடி வெள்ளி",
    name_hi: "आडी वेल्ली",
    dates: [
      "2026-07-17", "2026-07-24", "2026-07-31", "2026-08-07", "2026-08-14",
      "2027-07-23", "2027-07-30", "2027-08-06", "2027-08-13"
    ],
    templeIds: [5, 9],
    description: "Fridays in Tamil month Aadi — special puja for Goddess Amman.",
    description_ta: "தமிழ் மாதம் ஆடியில் வரும் வெள்ளிக்கிழமைகள் — அம்மன் தேவிக்கான சிறப்பு பூஜை.",
    description_hi: "तमिल माह आडी के शुक्रवार — देवी अम्मन के लिए विशेष पूजा।",
    icon: "🌼",
  },
  {
    name: "Car Festival",
    name_ta: "தேர் திருவிழா",
    name_hi: "रथ उत्सव",
    dates: ["2026-03-04", "2027-03-12"],
    templeIds: [5],
    description: "Grand chariot procession at Koniamman Temple — March every year.",
    description_ta: "கோனியம்மன் கோவிலில் நடைபெறும் பெரிய தேர் ஊர்வலம் — ஆண்டுதோறும் மார்ச் மாதம்.",
    description_hi: "कोनियम्मन मंदिर में भव्य रथ यात्रा — हर वर्ष मार्च में।",
    icon: "🚗",
  },

  // ── VINAYAGAR FESTIVALS ────────────────────────────────────────
  {
    name: "Ganesh Chaturthi",
    name_ta: "விநாயகர் சதுர்த்தி",
    name_hi: "गणेश चतुर्थी",
    dates: ["2026-09-14", "2027-09-04"],
    templeIds: [3],
    description: "Main annual festival at Eachanari Vinayagar Temple — grand celebrations.",
    description_ta: "ஈச்சனாரி விநாயகர் கோவிலின் முக்கிய வருடாந்திர திருவிழா — பிரம்மாண்ட கொண்டாட்டங்கள்.",
    description_hi: "इच्चनारी विनायगर मंदिर का मुख्य वार्षिक उत्सव — भव्य समारोह।",
    icon: "🐘",
  },
  {
    name: "Vinayaka Chaturthi",
    name_ta: "விநாயக சதுர்த்தி",
    name_hi: "विनायक चतुर्थी",
    dates: ["2026-09-14", "2027-09-04"],
    templeIds: [9],
    description: "Vinayaga Chaturthi puja at Sangameswarar Temple.",
    description_ta: "சங்கமேஸ்வரர் கோவிலில் விநாயக சதுர்த்தி பூஜை.",
    description_hi: "संगमेश्वरर मंदिर में विनायक चतुर्थी पूजा।",
    icon: "🐘",
  },

  // ── VISHNU / RANGANATHAR FESTIVALS ────────────────────────────
  {
    name: "Brahmotsavam",
    name_ta: "பிரம்மோற்சவம்",
    name_hi: "ब्रह्मोत्सवम்",
    dates: ["2026-02-20", "2027-03-11"],
    templeIds: [1, 6],
    description: "15-day grand festival — chariot procession on full moon day of Masi month.",
    description_ta: "15 நாள் பிரம்மாண்ட திருவிழா — மாசி மாத பௌர்ணமி நாளில் தேர் ஊர்வலம்.",
    description_hi: "15 दिवसीय भव्य उत्सव — मासी माह की पूर्णिमा पर रथ यात्रा।",
    icon: "🎺",
  },
  {
    name: "Vaikunta Ekadasi",
    name_ta: "வைகுண்ட ஏகாதசி",
    name_hi: "वैकुंठ एकादशी",
    dates: ["2026-12-20", "2027-12-09"],
    templeIds: [6],
    description: "Sacred Ekadasi — gates of Vaikuntam (heaven) are believed to open. Special darshan.",
    description_ta: "புனித ஏகாதசி — வைகுண்ட வாசல் திறக்கும் என நம்பப்படுகிறது. சிறப்பு தரிசனம்.",
    description_hi: "पवित्र एकादशी — माना जाता है कि वैकुंठ के द्वार खुलते हैं। विशेष दर्शन।",
    icon: "🌟",
  },
  {
    name: "Ramanuja Jayanthi",
    name_ta: "ராமானுஜ ஜெயந்தி",
    name_hi: "रामानुज जयंती",
    dates: ["2026-05-06", "2027-04-26"],
    templeIds: [6],
    description: "Birth anniversary of Sri Ramanujacharya — special pujas at Ranganathar Temple.",
    description_ta: "ஸ்ரீ ராமானுஜாச்சாரியாரின் பிறந்த நாள் — ரங்கநாதர் கோவிலில் சிறப்பு பூஜைகள்.",
    description_hi: "श्री रामानुजाचार्य की जयंती — रंगनाथर मंदिर में विशेष पूजा।",
    icon: "📿",
  },

  // ── COMMON FESTIVALS (all / most temples) ─────────────────────
  {
    name: "Tamil New Year",
    name_ta: "தமிழ் புத்தாண்டு",
    name_hi: "तमिल नव वर्ष",
    dates: ["2026-04-14", "2027-04-14"],
    templeIds: [1, 7, 8],
    description: "Tamil New Year (Chithirai 1) — special pujas at all temples.",
    description_ta: "தமிழ் புத்தாண்டு (சித்திரை 1) — அனைத்து கோவில்களிலும் சிறப்பு பூஜைகள்.",
    description_hi: "तमिल नव वर्ष (चित्तिराई 1) — सभी मंदिरों में विशेष पूजा।",
    icon: "🎉",
  },
  {
    name: "Pongal",
    name_ta: "பொங்கல்",
    name_hi: "पोंगल",
    dates: ["2026-01-14", "2027-01-15"],
    templeIds: [5, 8],
    description: "Tamil harvest festival — thanksgiving puja at temples.",
    description_ta: "தமிழர்களின் அறுவடைத் திருவிழா — கோவில்களில் நன்றி பூஜை.",
    description_hi: "तमिल फसल उत्सव — मंदिरों में धन्यवाद पूजा।",
    icon: "🌾",
  },
  {
    name: "Deepavali",
    name_ta: "தீபாவளி",
    name_hi: "दीपावली",
    dates: ["2026-11-08", "2027-10-29"],
    templeIds: [5, 8],
    description: "Festival of lights — special abishekam and lamp lighting ceremonies.",
    description_ta: "விளக்குகளின் திருவிழா — சிறப்பு அபிஷேகம் மற்றும் தீப ஏற்றும் நிகழ்ச்சிகள்.",
    description_hi: "दीपों का त्योहार — विशेष अभिषेक और दीप प्रज्वलन समारोह।",
    icon: "🎆",
  },
  {
    name: "Monthly Pournami",
    name_ta: "மாதாந்திர பௌர்ணமி",
    name_hi: "मासिक पूर्णिमा",
    dates: [
      // 2026 Dates
      "2026-01-03", "2026-02-01", "2026-03-03", "2026-04-01", "2026-05-01",
      "2026-05-30", "2026-06-29", "2026-07-29", "2026-08-28", "2026-09-26",
      "2026-10-25", "2026-11-24", "2026-12-24",
      // 2027 Dates
      "2027-01-22", "2027-02-20", "2027-03-22", "2027-04-20", "2027-05-20",
      "2027-06-18", "2027-07-18", "2027-08-17", "2027-09-15", "2027-10-15",
      "2027-11-14", "2027-12-13"
    ],
    templeIds: [1, 5, 10],
    description: "Full moon day — special abhishekam and Girivalam at temples.",
    description_ta: "பௌர்ணமி நாள் — கோவில்களில் சிறப்பு அபிஷேகம் மற்றும் கிரிவலம்.",
    description_hi: "पूर्णिमा का दिन — मंदिरों में विशेष अभिषेक और गिरिवलम्।",
    icon: "🌕",
  },
];

// Helper: get upcoming festivals (next N days) for a specific temple
export function getUpcomingFestivals(templeId, days = 30) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const future = new Date(today);
  future.setDate(future.getDate() + days);

  const results = [];

  festivalDates.forEach((festival) => {
    if (templeId !== null && templeId !== undefined && !festival.templeIds.includes(templeId)) {
      return;
    }

    festival.dates.forEach((dateStr) => {
      const d = new Date(dateStr);
      if (d >= today && d <= future) {
        results.push({
          ...festival,
          nextDate: dateStr,
          daysAway: Math.round((d - today) / (1000 * 60 * 60 * 24)),
        });
      }
    });
  });

  return results.sort((a, b) => new Date(a.nextDate) - new Date(b.nextDate));
}

// Helper: get next upcoming date for a single festival name
export function getNextDate(festivalName) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const festival = festivalDates.find((f) => f.name === festivalName);
  if (!festival) return null;

  const futureDates = festival.dates
    .filter((d) => new Date(d) >= today)
    .sort((a, b) => new Date(a) - new Date(b));

  return futureDates.length > 0 ? futureDates[0] : null;
}

// Helper: get ALL upcoming festivals sorted by date (for calendar page)
export function getAllUpcoming(days = 365) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const future = new Date(today);
  future.setDate(future.getDate() + days);

  const results = [];

  festivalDates.forEach((festival) => {
    festival.dates.forEach((dateStr) => {
      const d = new Date(dateStr);
      if (d >= today && d <= future) {
        results.push({
          ...festival,
          nextDate: dateStr,
          daysAway: Math.round((d - today) / (1000 * 60 * 60 * 24)),
        });
      }
    });
  });

  return results.sort((a, b) => new Date(a.nextDate) - new Date(b.nextDate));
}