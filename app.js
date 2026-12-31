const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "webp"];
const SIGNATURE_BASES = {
  "مراقبة الأجهزة الدقيقة": "sign_instruments",
  "مراقبة الكهرباء": "sign_electrical",
  "مراقبة التخطيط": "sign_planning",
  "مراقبة الميكانيك": "sign_mechanical",
  "مراقبة التشغيل": "sign_operation",
  "مراقبة الخدمات والتدريب": "sign_services",
  "مراقبة المختبر": "sign_lab",
  "مراقبة الأمن والسلامة": "sign_safety"
};

let currentLang = "ar";
let currentUser = null;
let selectedSafetyDept = "ALL";
let visitorCounter = 0;
let materialCounter = 0;
let cachedRequests = [];
let escortValidityMap = {};

function getTodayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function setupDateConstraints() {
  const today = getTodayISO();
  const dateFrom = document.getElementById("dateFrom");
  const dateTo = document.getElementById("dateTo");
  if (!dateFrom || !dateTo) return;

  dateFrom.setAttribute("min", today);
  dateTo.setAttribute("min", dateFrom.value && dateFrom.value >= today ? dateFrom.value : today);

  const validateFrom = () => {
    const t = getTodayISO();
    if (dateFrom.value && dateFrom.value < t) {
      alert(currentLang === "en" ? "⚠️ Cannot select a past date before today." : "⚠️ لا يمكن اختيار تاريخ قديم قبل تاريخ اليوم.");
      dateFrom.value = t;
    }
    const minEnd = dateFrom.value && dateFrom.value >= t ? dateFrom.value : t;
    dateTo.setAttribute("min", minEnd);
    if (dateTo.value && dateTo.value < minEnd) dateTo.value = minEnd;
  };

  const validateTo = () => {
    const t = getTodayISO();
    const minAllowed = dateFrom.value && dateFrom.value >= t ? dateFrom.value : t;
    if (dateTo.value && dateTo.value < minAllowed) {
      alert(currentLang === "en" ? "⚠️ End date must be on or after start date." : "⚠️ تاريخ (إلى) يجب أن يكون بعد أو مساوياً لتاريخ (من).");
      dateTo.value = minAllowed;
    }
  };

  dateFrom.addEventListener("change", validateFrom);
  dateFrom.addEventListener("input", validateFrom);
  dateTo.addEventListener("change", validateTo);
  dateTo.addEventListener("input", validateTo);
}

function tryNextLogoExt(imgEl) {
  const current = parseInt(imgEl.dataset.extIdx || "0", 10) + 1;
  imgEl.dataset.extIdx = current;
  if (current >= IMAGE_EXTENSIONS.length) { imgEl.style.display = "none"; return; }
  imgEl.src = `logo.${IMAGE_EXTENSIONS[current]}`;
}

function tryNextImgInline(el, base, idx) {
  if (idx >= IMAGE_EXTENSIONS.length) { el.style.display = "none"; return; }
  el.onerror = function() { tryNextImgInline(el, base, idx + 1); };
  el.src = `${base}.${IMAGE_EXTENSIONS[idx]}`;
}

// زر موحد "اختيار الملف" يفتح القائمة الأصلية في الآيفون والأندرويد (مكتبة الصور / التقاط صورة / اختيار ملف)
function createDualAttachHTML(idPrefix, labelText, acceptStr, onchangeFn, isReq = false) {
  const chooseTxt = currentLang === "en" ? "Choose File" : "اختيار الملف";
  const nativeAccept = acceptStr.includes(".pdf") ? "image/*,.pdf" : "image/*";
  return `
    <div class="space-y-1.5">
      <label class="block text-xs font-bold text-slate-700">${labelText}</label>
      <div class="flex flex-wrap items-center gap-2">
        <label class="attach-btn cursor-pointer">
          <span>📎</span><span>${chooseTxt}</span>
          <input type="file" id="${idPrefix}" accept="${nativeAccept}" ${isReq ? "required" : ""} onchange="${onchangeFn}" class="hidden" />
        </label>
        <span id="${idPrefix}_name" class="text-[11px] font-bold text-emerald-700"></span>
      </div>
    </div>
  `;
}

function markFileSelected(inputId) {
  const inp = document.getElementById(inputId);
  const lbl = document.getElementById(`${inputId}_name`);
  if (inp?.files?.length && lbl) {
    lbl.textContent = currentLang === "en"
      ? `✓ Selected: ${inp.files[0].name}`
      : `✓ تم اختيار: ${inp.files[0].name}`;
  }
}

// قواميس الترجمة الشاملة (عربي <-> إنجليزي)
const AR_EN_DEPT_MAP = {
  "مراقبة الأجهزة الدقيقة": "Instruments Dept",
  "مراقبة الكهرباء": "Electrical Dept",
  "مراقبة التخطيط": "Planning Dept",
  "مراقبة الميكانيك": "Mechanical Dept",
  "مراقبة التشغيل": "Operation Dept",
  "مراقبة الخدمات والتدريب": "Services & Training Dept",
  "مراقبة المختبر": "Laboratory Dept",
  "مراقبة الأمن والسلامة": "Security & Safety Dept",
  "الأمن والسلامة": "Security & Safety",
  "الكل": "All",
  "الكل (ALL)": "All (ALL)"
};

const AR_EN_OPTIONS_MAP = {
  "-- اختر المراقبة --": "-- Select Department --",
  "تصريح أفراد فقط": "Personnel Permit Only",
  "تصريح مواد / معدات فقط": "Materials / Equipment Permit Only",
  "تصريح مواد ومعدات فقط": "Materials / Equipment Permit Only",
  "تصريح أفراد ومواد معاً": "Personnel & Materials Permit",
  "شركة / مقاول": "Company / Contractor",
  "وزارة الكهرباء والماء": "Ministry of Electricity & Water",
  "وزارة الكهرباء والماء والطاقة": "Ministry of Electricity & Water & Energy",
  "وزارة الكهرباء والماء والطاقة المتجددة": "Ministry of Electricity & Water & Renewable Energy",
  "مواد خاصة بالشركة": "Company-owned Materials",
  "مواد خاصة بالوزارة": "Ministry-owned Materials",
  "دخول - IN": "Entry - IN",
  "خروج - OUT": "Exit - OUT",
  "الكل": "All",
  "الحالة: الكل": "Status: All",
  "جميع الحالات": "All Statuses",
  "قيد المراجعة": "Under Review",
  "بانتظار اعتماد الأمن": "Pending Safety Approval",
  "معتمد من المراقبة": "Dept Approved",
  "معتمد من الأمن والسلامة": "Safety Approved",
  "معتمد": "Approved",
  "مرفوض": "Rejected",
  "مطلوب استكمال": "Needs Completion",
  "قيد الانتظار": "Pending",
  "حضر": "Present",
  "لم يحضر": "Absent"
};

function translateDeptName(arName, isEn) {
  if (!isEn) return arName;
  return AR_EN_DEPT_MAP[arName] || arName;
}

function translateStatusText(statusStr, isEn) {
  if (!isEn || !statusStr) return statusStr || "";
  const s = String(statusStr);
  if (s === "معتمد من الأمن والسلامة") return "Safety Approved";
  if (s === "معتمد من المراقبة") return "Dept Approved";
  if (s === "قيد المراجعة") return "Under Review";
  if (s.startsWith("مرفوض:")) return "Rejected: " + s.replace("مرفوض:", "").trim();
  if (s === "مرفوض") return "Rejected";
  if (s.startsWith("مطلوب استكمال:")) return "Needs Completion: " + s.replace("مطلوب استكمال:", "").trim();
  if (s === "مطلوب استكمال") return "Needs Completion";
  return s;
}


// ===== الترجمة الآلية (Google Translate) فقط لـ: اسم طالب التصريح، الجهة، وآخر تحديث للطلب =====
const autoTranslateCache = {};

async function autoTranslateText(text, targetLang) {
  if (!text || targetLang !== "en") return text || "";
  const clean = String(text).trim();
  if (!clean || !/[\u0600-\u06FF]/.test(clean)) return clean;
  if (autoTranslateCache[clean]) return autoTranslateCache[clean];
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=ar&tl=en&dt=t&q=${encodeURIComponent(clean)}`;
    const res = await fetch(url);
    if (!res.ok) return clean;
    const data = await res.json();
    const translated = Array.isArray(data?.[0]) ? data[0].map(item => item[0]).join("") : clean;
    if (translated) {
      autoTranslateCache[clean] = translated;
      return translated;
    }
  } catch (e) {
    // في حال تعذر الاتصال، يبقى النص الأصلي
  }
  return clean;
}

function escapeHtmlAttr(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

async function translateDynamicFieldsInDOM() {
  const isEn = currentLang === "en";
  const els = document.querySelectorAll("[data-auto-translate='1']");
  for (const el of els) {
    const arText = el.dataset.ar || "";
    if (!isEn) {
      el.textContent = arText;
      continue;
    }
    if (autoTranslateCache[arText]) {
      el.textContent = autoTranslateCache[arText];
      continue;
    }
    const translated = await autoTranslateText(arText, "en");
    if (currentLang === "en" && el.isConnected) {
      el.textContent = translated;
    }
  }
}

// ترجمة شاملة لكل نصوص الصفحة، القوائم المنسدلة، أزرار المراقبات، البطاقات الإحصائية، نموذج الطلب، والجداول
function toggleLanguage() {
  currentLang = currentLang === "ar" ? "en" : "ar";
  document.documentElement.lang = currentLang;
  document.documentElement.dir = "rtl";
  const isEn = currentLang === "en";

  const setTxt = (id, en, ar) => { const el = document.getElementById(id); if (el) el.textContent = isEn ? en : ar; };
  const setPh = (id, en, ar) => { const el = document.getElementById(id); if (el) el.placeholder = isEn ? en : ar; };

  setTxt("navHomeBtn", "Home", "الرئيسية");
  setTxt("navLogoutBtn", "Logout 🚪", "تسجيل الخروج 🚪");
  const loginBtn = document.getElementById("navLoginBtn");
  if (loginBtn) loginBtn.innerHTML = isEn ? `<span>🔒</span><span>Admin & Departments</span>` : `<span>🔒</span><span>دخول الإدارة والمراقبات</span>`;
  const userBadge = document.getElementById("navUserBadge");
  if (userBadge && currentUser) {
    userBadge.textContent = isEn
      ? `👤 User: ${translateDeptName(currentUser.department, true)}`
      : `👤 مستخدم: ${currentUser.department}`;
  }

  const banner = document.getElementById("subBannerText");
  if (banner) {
    banner.style.textAlign = "center";
    banner.style.display = "block";
    banner.style.width = "100%";
    banner.style.lineHeight = "1.5";
    banner.classList.add("text-center", "leading-relaxed", "px-2");
    if (currentUser?.role === "SAFETY" && !document.getElementById("safetyDashboardSection")?.classList.contains("hidden")) {
      banner.textContent = isEn
        ? "Approval Dashboard - Security & Safety | Gate Pass System"
        : "لوحة اعتماد الطلبات - الأمن والسلامة | نظام تصاريح دخول الأفراد والمواد";
    } else if (currentUser && !document.getElementById("deptDashboardSection")?.classList.contains("hidden")) {
      banner.textContent = isEn
        ? `Approval Dashboard - ${translateDeptName(currentUser.department, true)} | Gate Pass System`
        : `لوحة اعتماد الطلبات - ${currentUser.department} | نظام تصاريح دخول الأفراد والمواد`;
    } else {
      banner.textContent = isEn
        ? "Personnel & Materials Gate Pass System - Shuwaikh Power Generation & Water Desalination Station"
        : "نظام تصاريح دخول الأفراد والمواد - محطة الشويخ لتوليد القوى الكهربائية وتقطير المياه";
    }
  }

  const homeH2 = document.querySelectorAll("#homeSection h2");
  if (homeH2.length >= 2) {
    homeH2[0].textContent = isEn ? "New Gate Pass Request" : "طلب تصريح دخول جديد";
    homeH2[1].textContent = isEn ? "Check Permit Status" : "الاستعلام عن تصريح";
  }
  const homeP = document.querySelectorAll("#homeSection p");
  if (homeP.length >= 2) {
    homeP[0].textContent = isEn
      ? "Submit a personnel or materials gate pass request for companies, contractors, or ministry departments with electronic attachments."
      : "تقديم طلب تصريح دخول أفراد أو مواد للشركات والمقاولين أو إدارات الوزارة مع إرفاق المستندات المطلوبة إلكترونياً";
    homeP[1].textContent = isEn
      ? "Track your request status and view your smart gate pass card once approved by the department and safety section."
      : "متابعة حالة طلبك وعرض بطاقة التصريح الذكية فور اعتماده من المراقبة والأمن والسلامة";
  }
  const homeBtns = document.querySelectorAll("#homeSection button");
  if (homeBtns.length >= 2) {
    homeBtns[0].textContent = isEn ? "Submit New Request ←" : "تقديم طلب تصريح جديد ←";
    homeBtns[1].textContent = isEn ? "🔍 Search Permit" : "🔍 بحث واستعلام";
  }
  setPh("homeQuickQueryInput", "Enter Civil ID (12 digits) or Passport No...", "أدخل الرقم المدني (12 رقم) أو رقم الجواز...");

  const reqH2 = document.querySelector("#requestSection h2");
  if (reqH2) reqH2.textContent = isEn ? "Submit Gate Pass / Materials Request" : "تقديم طلب تصريح دخول / مواد";
  setTxt("submitPermitBtn", "Submit Request for Approval", "إرسال الطلب للمراجعة والاعتماد");
  setPh("ministryEntity", "e.g. Networks", "مثال: الشبكات");

  // ترجمة عناوين الأقسام (h3) وأزرار الإضافة وتبويبات المراقبات
  const sectionTextDict = {
    "بيانات الأفراد الزائرين": "Visitors Information",
    "قائمة المواد والمعدات": "Materials & Equipment List",
    "+ إضافة شخص آخر": "+ Add Another Person",
    "+ إضافة مادة / معدة": "+ Add Material / Equipment",
    "عودة للرئيسية": "Back to Home",
    "📥 تصدير Excel": "📥 Export Excel",
    "تصدير Excel": "Export Excel",
    "✕ حذف": "✕ Delete",
    "Choose File": "Choose File",
    "اختيار الملف": "Choose File",
    "🆕 جديد": "🆕 New"
  };
  document.querySelectorAll("#requestSection h3, #requestSection button, #querySection button, #deptDashboardSection button, #safetyDashboardSection button").forEach(el => {
    const raw = el.dataset.ar || el.textContent.trim();
    if (!el.dataset.ar && (sectionTextDict[raw] || AR_EN_DEPT_MAP[raw])) el.dataset.ar = raw;
    const arText = el.dataset.ar;
    if (arText && sectionTextDict[arText]) el.textContent = isEn ? sectionTextDict[arText] : arText;
    else if (arText && AR_EN_DEPT_MAP[arText]) el.textContent = isEn ? AR_EN_DEPT_MAP[arText] : arText;
  });

  // ترجمة عناوين البطاقات الإحصائية في لوحة المراقبات ولوحة الأمن والسلامة (أشمل لكل العناصر)
  const statLabelDict = {
    "إجمالي الطلبات": "Total Requests",
    "تم اعتمادها من المراقبة": "Approved by Dept",
    "قيد المراجعة والاعتماد": "Pending Review",
    "الطلبات المرفوضة": "Rejected Requests",
    "تم اعتمادها وإصدار الباركود": "Approved & QR Issued",
    "بانتظار اعتماد الأمن": "Pending Safety Approval",
    "حضور البوابة اليوم": "Gate Attendance Today"
  };
  document.querySelectorAll("#deptDashboardSection *, #safetyDashboardSection *").forEach(el => {
    if (el.children.length > 0) return;
    const raw = (el.dataset.ar || el.textContent || "").replace(/\s+/g, " ").trim();
    if (!el.dataset.ar && statLabelDict[raw]) el.dataset.ar = raw;
    const arText = el.dataset.ar;
    if (arText && statLabelDict[arText]) el.textContent = isEn ? statLabelDict[arText] : arText;
  });

  // ترجمة كل خيارات القوائم المنسدلة <option>
  document.querySelectorAll("select option").forEach(opt => {
    const raw = opt.dataset.ar || opt.textContent.trim();
    if (!opt.dataset.ar && (AR_EN_OPTIONS_MAP[raw] || AR_EN_DEPT_MAP[raw])) opt.dataset.ar = raw;
    const arText = opt.dataset.ar;
    if (arText && AR_EN_OPTIONS_MAP[arText]) opt.textContent = isEn ? AR_EN_OPTIONS_MAP[arText] : arText;
    else if (arText && AR_EN_DEPT_MAP[arText]) opt.textContent = isEn ? AR_EN_DEPT_MAP[arText] : arText;
  });

  // ترجمة عناوين الحقول (labels) في نموذج الطلب
  const labelDict = {
    "نوع التصريح *": "Permit Type *",
    "الجهة التابع لها *": "Entity Type *",
    "المراقبة / القسم المختص *": "Department / Section *",
    "اسم الشركة *": "Company Name *",
    "اسم ورقم العقد *": "Contract Name & No *",
    "تاريخ انتهاء العقد *": "Contract End Date *",
    "اسم الإدارة التابعة بالوزارة *": "Ministry Department Name *",
    "مهندس الموقع / المسؤول *": "Site Engineer / Contact *",
    "رقم التواصل (8 أرقام) *": "Phone Number (8 digits) *",
    "التصريح من تاريخ *": "Permit From Date *",
    "إلى تاريخ *": "To Date *",
    "سبب الزيارة / الغرض *": "Purpose of Visit *",
    "الاسم الكامل *": "Full Name *",
    "الرقم المدني (12 رقم)": "Civil ID (12 digits)",
    "رقم الجواز (للزوار الأجانب)": "Passport No (Foreigners)",
    "المسمى الوظيفي *": "Job Title *",
    "الجنسية *": "Nationality *",
    "رقم السيارة": "Car Plate No",
    "اسم المادة / المعدة *": "Material / Equipment Name *",
    "الرقم التسلسلي *": "Serial Number *",
    "الكمية *": "Quantity *",
    "صفة المواد": "Material Ownership",
    "الحركة": "Movement",
    "اسم المرافق *": "Escort Name *",
    "الرقم المدني للمرافق *": "Escort Civil ID *",
    "رقم سيارة المرافق": "Escort Car Plate",
    "صورة البطاقة المدنية (أو لقطة شاشة من هويتي) *": "Civil ID Photo (or Kuwait Mobile ID) *",
    "صورة الجواز *": "Passport Photo *",
    "صورة الفيزا / سمة الدخول": "Visa Photo",
    "دفتر السيارة *": "Vehicle Registration *",
    "رخصة القيادة *": "Driving License *",
    "صورة المواد / المعدات *": "Materials / Equipment Photo *"
  };
  document.querySelectorAll("#requestSection label").forEach(lbl => {
    const raw = lbl.dataset.ar || lbl.textContent.trim();
    if (!lbl.dataset.ar && labelDict[raw]) lbl.dataset.ar = raw;
    const arText = lbl.dataset.ar;
    if (arText && labelDict[arText]) {
      lbl.textContent = isEn ? labelDict[arText] : arText;
    }
  });

  // ترجمة أزرار الإرفاق (اختيار الملف / Choose File)
  document.querySelectorAll(".attach-btn span").forEach(sp => {
    const txt = sp.textContent.trim();
    if (txt === "اختيار الملف" || txt === "Choose File") {
      sp.textContent = isEn ? "Choose File" : "اختيار الملف";
    }
  });

  // ترجمة شارات (جديد / تجديد) وأزرار الحذف (✕ حذف) داخل بطاقات الأفراد والمواد
  document.querySelectorAll("[id^='visitBadge_']").forEach(sp => {
    const txt = sp.textContent.trim();
    if (txt === "🆕 جديد" || txt === "🆕 New") sp.textContent = isEn ? "🆕 New" : "🆕 جديد";
    const m = txt.match(/تجديد \(زيارة سابقة: (\d+)\)|Renewal \(Previous visits: (\d+)\)/);
    if (m) {
      const cnt = m[1] || m[2];
      sp.textContent = isEn ? `🔄 Renewal (Previous visits: ${cnt})` : `🔄 تجديد (زيارة سابقة: ${cnt})`;
    }
  });
  document.querySelectorAll("[id^='visitorCard_'] button, [id^='materialCard_'] button").forEach(btn => {
    const txt = btn.textContent.trim();
    if (txt === "✕ حذف" || txt === "✕ Delete") {
      btn.textContent = isEn ? "✕ Delete" : "✕ حذف";
    }
  });

  // ترجمة عناوين بطاقات الأفراد والمواد (فرد #1 / مادة #1)
  document.querySelectorAll("[id^='visitorCard_'] span").forEach(sp => {
    const m = sp.textContent.trim().match(/^(?:فرد|Visitor) #(\d+)$/);
    if (m) sp.textContent = isEn ? `Visitor #${m[1]}` : `فرد #${m[1]}`;
  });
  document.querySelectorAll("[id^='materialCard_'] span").forEach(sp => {
    const m = sp.textContent.trim().match(/^(?:مادة \/ معدة|Material) #(\d+)$/);
    if (m) sp.textContent = isEn ? `Material #${m[1]}` : `مادة / معدة #${m[1]}`;
  });

  const qH2 = document.querySelector("#querySection h2");
  if (qH2) qH2.textContent = isEn ? "Check Permit Status" : "الاستعلام عن حالة التصريح";
  setPh("querySearchInput", "Enter Civil ID or Passport No...", "أدخل الرقم المدني أو رقم الجواز...");
  const qBtn = document.querySelector("#querySection .btn-teal");
  if (qBtn) qBtn.textContent = isEn ? "Search" : "بحث";

  const loginH2 = document.querySelector("#loginSection h2");
  if (loginH2) loginH2.textContent = isEn ? "Admin & Departments Login" : "دخول الإدارة والمراقبات";
  setTxt("loginSubmitBtn", "Sign In", "تسجيل الدخول");

  // تعديل (4): مزامنة كامل أعمدة جدول المراقبات (10 أعمدة) حتى يظهر الشريط العلوي كاملاً
  syncDeptTableHeaders();

  const safetyThs = document.querySelectorAll("#safetyDashboardSection th");
  const safetyEn = ["Permit No", "Name / Escort", "Visit Type", "Entity & Dept", "Validity", "Safety Approval", "Smart QR", "Gate Attendance", "Actions"];
  const safetyAr = ["رقم التصريح", "اسم الفرد / المرافق", "الحالة", "الجهة والمراقبة التابعة", "مدة التصريح", "اعتماد الأمن والسلامة", "الباركود الذكي (QR)", "حضور البوابة", "الإجراءات"];
  safetyThs.forEach((th, i) => { if (safetyEn[i]) th.textContent = isEn ? safetyEn[i] : safetyAr[i]; });

  setPh("deptSearchInput", "🔍 Search by name, Civil ID, company, or permit no...", "🔍 ابحث بالاسم، الرقم المدني، الشركة، أو رقم التصريح...");
  setPh("safetySearchInput", "🔍 Search by permit no, Civil ID, name, or company...", "🔍 ابحث برقم التصريح، الرقم المدني، الاسم، أو الشركة...");

  if (currentUser && cachedRequests.length) {
    filterDashboardTable();
  }
}

function showSection(sectionId) {
  ["homeSection", "categorySection", "hawiyatiSection", "requestSection", "querySection", "loginSection", "deptDashboardSection", "safetyDashboardSection"]
    .forEach(id => document.getElementById(id)?.classList.add("hidden"));
  document.getElementById(sectionId)?.classList.remove("hidden");

  const banner = document.getElementById("subBannerText");
  if (banner) {
    banner.style.textAlign = "center";
    banner.style.display = "block";
    banner.style.width = "100%";
  }
  if (sectionId === "safetyDashboardSection" && currentUser) {
    banner.textContent = currentLang === "en"
      ? "Approval Dashboard - Security & Safety | Gate Pass System"
      : "لوحة اعتماد الطلبات - الأمن والسلامة | نظام تصاريح دخول الأفراد والمواد";
  } else if (sectionId === "deptDashboardSection" && currentUser) {
    banner.textContent = currentLang === "en"
      ? `Approval Dashboard - ${translateDeptName(currentUser.department, true)} | Gate Pass System`
      : `لوحة اعتماد الطلبات - ${currentUser.department} | نظام تصاريح دخول الأفراد والمواد`;
  } else if (banner) {
    banner.textContent = currentLang === "en"
      ? "Personnel & Materials Gate Pass System - Shuwaikh Power Generation & Water Desalination Station"
      : "نظام تصاريح دخول الأفراد والمواد - محطة الشويخ لتوليد القوى الكهربائية وتقطير المياه";
  }

  if (sectionId === "requestSection") {
    setupDateConstraints();
    togglePermitTypeFields();
    if (document.getElementById("visitorsContainer").children.length === 0) addVisitorCard();
    if (document.getElementById("materialsContainer").children.length === 0) addMaterialCard();
  }
}

function toggleEntityFields() {
  const isCompany = document.getElementById("entityTypeSelect").value === "company";
  document.getElementById("companyFieldsGroup").classList.toggle("hidden", !isCompany);
  document.getElementById("ministryFieldsGroup").classList.toggle("hidden", isCompany);
  const compEl = document.getElementById("companyName");
  const contNoEl = document.getElementById("contractNo");
  const contEndEl = document.getElementById("contractEnd");
  const minEl = document.getElementById("ministryEntity");
  const engEl = document.getElementById("engineerName");
  if (compEl) compEl.required = isCompany;
  if (contNoEl) contNoEl.required = false; // غير إلزامي
  if (contEndEl) contEndEl.required = false; // غير إلزامي
  if (minEl) minEl.required = !isCompany;
  if (engEl) engEl.required = false; // غير إلزامي
}

function togglePermitTypeFields() {
  const permitType = document.getElementById("permitTypeSelect").value;
  const hideVisitors = permitType === "مواد";
  const hideMaterials = permitType === "أفراد";
  document.getElementById("visitorsSectionWrapper").classList.toggle("hidden", hideVisitors);
  document.getElementById("materialsSectionWrapper").classList.toggle("hidden", hideMaterials);
}

function addVisitorCard() {
  visitorCounter++;
  const idx = visitorCounter;
  const isFirst = idx === 1;
  const isResidentFirst = isFirst && selectedVisitorCategory === "resident";
  const isForeignFirst = isFirst && selectedVisitorCategory === "foreign";
  const lockedCivil = isResidentFirst ? hawiyatiVerifiedCivilId : "";

  const html = `
    <div id="visitorCard_${idx}" class="border border-[#c5dedd] rounded-2xl p-5 bg-white space-y-4">
      <div class="flex items-center justify-between border-b border-slate-100 pb-2">
        <div class="flex items-center gap-3">
          <span class="font-extrabold text-[#424f88] text-sm">${isResidentFirst ? `فرد #${idx} (مقدم الطلب - موثق بهويتي)` : (isForeignFirst ? `زائر أجنبي #${idx}` : `فرد #${idx}`)}</span>
          <span id="visitBadge_${idx}" class="hidden text-xs font-bold px-3 py-1 rounded-full"></span>
        </div>
        ${idx > 1 ? `<button type="button" onclick="document.getElementById('visitorCard_${idx}').remove()" class="text-rose-600 text-xs font-bold">${currentLang === "en" ? "✕ Delete" : "✕ حذف"}</button>` : ""}
      </div>
      <div class="grid md:grid-cols-3 gap-4">
        <div><label class="block text-xs font-bold text-slate-700 mb-1">${currentLang === "en" ? "Full Name *" : "الاسم الكامل *"}</label><input type="text" id="fullName_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
        <div class="${isForeignFirst ? "hidden" : ""}">
          <label class="block text-xs font-bold text-slate-700 mb-1">${isResidentFirst ? "الرقم المدني (12 رقم - ثابت ومقفل) *" : "الرقم المدني (12 رقم)"}</label>
          <input type="text" id="civilId_${idx}" value="${lockedCivil}" ${isResidentFirst ? "readonly" : ""} maxlength="12" oninput="this.value=this.value.replace(/[^0-9]/g,''); toggleSmartAttachments(${idx})" onblur="handleVisitorLookup(${idx},'civil')" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm ${isResidentFirst ? "bg-slate-100 font-black cursor-not-allowed" : ""}" />
        </div>
        <div class="${isResidentFirst ? "hidden" : ""}">
          <label class="block text-xs font-bold text-slate-700 mb-1">${isForeignFirst ? "رقم الجواز (للزائر الأجنبي) *" : "رقم الجواز (للزوار الأجانب)"}</label>
          <input type="text" id="passportNo_${idx}" oninput="toggleSmartAttachments(${idx})" onblur="handleVisitorLookup(${idx},'passport')" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
        </div>
      </div>
      <div class="grid md:grid-cols-3 gap-4">
        <div><label class="block text-xs font-bold text-slate-700 mb-1">${currentLang === "en" ? "Job Title *" : "المسمى الوظيفي *"}</label><input type="text" id="jobTitle_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
        <div><label class="block text-xs font-bold text-slate-700 mb-1">${currentLang === "en" ? "Nationality *" : "الجنسية *"}</label><input type="text" id="nationality_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
        <div><label class="block text-xs font-bold text-slate-700 mb-1">${currentLang === "en" ? "Car Plate No" : "رقم السيارة"}</label><input type="text" id="carPlate_${idx}" oninput="toggleSmartAttachments(${idx})" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
      </div>

      <!-- الصورة الشخصية الرسمية إلزامية لجميع الفئات -->
      <div class="bg-[#f4fafa] p-3 rounded-xl border border-[#4aa3ab]">
        ${createDualAttachHTML(`personalPhotoFile_${idx}`, "الصورة الشخصية الرسمية (لإظهارها داخل دائرة التصريح الذكي) *", "image/*", `markFileSelected('personalPhotoFile_${idx}')`)}
      </div>

      <div id="civilAttachBox_${idx}" class="${isResidentFirst ? "" : "hidden"} bg-[#f4fafa] p-3 rounded-xl border border-[#4aa3ab] flex items-center justify-between gap-4">
        <div class="flex-grow">
          ${createDualAttachHTML(`idCardFile_${idx}`, "صورة البطاقة المدنية (أو لقطة شاشة من هويتي) *", "image/*", `handleIdCardUpload(event, ${idx})`)}
          <div id="aiStatus_${idx}" class="text-[11px] font-bold text-teal-700 mt-1"></div>
        </div>
        <img id="aiPhotoPreview_${idx}" class="hidden w-14 h-16 object-contain rounded-lg border-2 border-[#4aa3ab] bg-white" alt="صورة البطاقة" />
      </div>
      <div id="passportAttachBox_${idx}" class="${isForeignFirst ? "" : "hidden"} grid md:grid-cols-2 gap-4 bg-amber-50/70 p-3 rounded-xl border border-amber-200">
        ${createDualAttachHTML(`passportFile_${idx}`, "صورة الجواز *", "image/*,.pdf", `markFileSelected('passportFile_${idx}')`)}
        ${createDualAttachHTML(`visaFile_${idx}`, "صورة الفيزا / سمة الدخول *", "image/*,.pdf", `markFileSelected('visaFile_${idx}')`)}
      </div>
      <div id="carAttachBox_${idx}" class="hidden grid md:grid-cols-2 gap-4 bg-indigo-50/60 p-3 rounded-xl border border-indigo-200">
        ${createDualAttachHTML(`carRegFile_${idx}`, "دفتر السيارة (منفصل) *", "image/*,.pdf", `markFileSelected('carRegFile_${idx}')`)}
        ${createDualAttachHTML(`licenseFile_${idx}`, "رخصة القيادة (منفصل) *", "image/*,.pdf", `markFileSelected('licenseFile_${idx}')`)}
      </div>
      <input type="hidden" id="idCardBase64_${idx}" /><input type="hidden" id="aiPhotoBase64_${idx}" /><input type="hidden" id="isRenewal_${idx}" value="false" />
    </div>
  `;
  document.getElementById("visitorsContainer").insertAdjacentHTML("beforeend", html);
  toggleSmartAttachments(idx);
}

function addMaterialCard() {
  materialCounter++;
  const idx = materialCounter;
  const html = `
    <div id="materialCard_${idx}" class="border border-[#c5dedd] rounded-2xl p-5 bg-white space-y-4">
      <div class="flex items-center justify-between border-b border-slate-100 pb-2">
        <span class="font-extrabold text-[#094e52] text-sm">${currentLang === "en" ? `Material #${idx}` : `مادة / معدة #${idx}`}</span>
        ${idx > 1 ? `<button type="button" onclick="document.getElementById('materialCard_${idx}').remove()" class="text-rose-600 text-xs font-bold">${currentLang === "en" ? "✕ Delete" : "✕ حذف"}</button>` : ""}
      </div>
      <div class="grid md:grid-cols-3 gap-4">
        <div><label class="block text-xs font-bold text-slate-700 mb-1">${currentLang === "en" ? "Material / Equipment Name *" : "اسم المادة / المعدة *"}</label><input type="text" id="matName_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
        <div><label class="block text-xs font-bold text-slate-700 mb-1">${currentLang === "en" ? "Serial Number *" : "الرقم التسلسلي *"}</label><input type="text" id="matSerial_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
        <div><label class="block text-xs font-bold text-slate-700 mb-1">${currentLang === "en" ? "Quantity *" : "الكمية *"}</label><input type="number" id="matQty_${idx}" min="1" value="1" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
      </div>
      <div class="grid md:grid-cols-3 gap-4">
        <div><label class="block text-xs font-bold text-slate-700 mb-1">${currentLang === "en" ? "Material Ownership" : "صفة المواد"}</label><select id="matOwner_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"><option value="مواد خاصة بالشركة">مواد خاصة بالشركة</option><option value="مواد خاصة بالوزارة">مواد خاصة بالوزارة</option></select></div>
        <div><label class="block text-xs font-bold text-slate-700 mb-1">${currentLang === "en" ? "Movement" : "الحركة"}</label><select id="matMove_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"><option value="دخول - IN">دخول - IN</option><option value="خروج - OUT">خروج - OUT</option></select></div>
        <div><label class="block text-xs font-bold text-slate-700 mb-1">${currentLang === "en" ? "Escort Name *" : "اسم المرافق *"}</label><input type="text" id="matEscortName_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
      </div>
      <div class="grid md:grid-cols-2 gap-4">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">${currentLang === "en" ? "Escort Civil ID *" : "الرقم المدني للمرافق *"}</label>
          <input type="text" id="matEscortId_${idx}" maxlength="12" oninput="this.value=this.value.replace(/[^0-9]/g,'')" onblur="checkMaterialEscortPermit(${idx})" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
          <div id="escortStatus_${idx}" class="text-xs font-bold mt-1"></div>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">${currentLang === "en" ? "Escort Car Plate" : "رقم سيارة المرافق"}</label>
          <input type="text" id="matEscortCar_${idx}" oninput="toggleMaterialCarAttach(${idx})" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
        </div>
      </div>
      <div id="matCarAttachBox_${idx}" class="hidden grid md:grid-cols-2 gap-4 bg-indigo-50/60 p-3 rounded-xl border border-indigo-200">
        ${createDualAttachHTML(`matCarRegFile_${idx}`, "دفتر السيارة *", "image/*,.pdf", `markFileSelected('matCarRegFile_${idx}')`)}
        ${createDualAttachHTML(`matLicenseFile_${idx}`, "رخصة القيادة *", "image/*,.pdf", `markFileSelected('matLicenseFile_${idx}')`)}
      </div>
      <div class="bg-[#f4fafa] p-3 rounded-xl border border-[#18b4ba]">
        ${createDualAttachHTML(`matPhotoFile_${idx}`, "صورة المواد / المعدات *", "image/*", `markFileSelected('matPhotoFile_${idx}')`)}
      </div>
    </div>
  `;
  document.getElementById("materialsContainer").insertAdjacentHTML("beforeend", html);
}

function toggleSmartAttachments(idx) {
  const hasCivil = document.getElementById(`civilId_${idx}`)?.value.trim().length > 0;
  const hasPassport = document.getElementById(`passportNo_${idx}`)?.value.trim().length > 0;
  const hasCar = document.getElementById(`carPlate_${idx}`)?.value.trim().length > 0;

  document.getElementById(`civilAttachBox_${idx}`)?.classList.toggle("hidden", !hasCivil);
  document.getElementById(`passportAttachBox_${idx}`)?.classList.toggle("hidden", !hasPassport);
  document.getElementById(`carAttachBox_${idx}`)?.classList.toggle("hidden", !hasCar);
}

function toggleMaterialCarAttach(idx) {
  const hasCar = document.getElementById(`matEscortCar_${idx}`)?.value.trim().length > 0;
  document.getElementById(`matCarAttachBox_${idx}`)?.classList.toggle("hidden", !hasCar);
}

async function checkMaterialEscortPermit(idx) {
  const permitType = document.getElementById("permitTypeSelect").value;
  if (permitType !== "مواد") return;

  const idVal = document.getElementById(`matEscortId_${idx}`).value.trim();
  const statusEl = document.getElementById(`escortStatus_${idx}`);
  if (!idVal) { statusEl.innerHTML = ""; return; }

  statusEl.className = "text-xs font-bold mt-1 text-slate-500";
  statusEl.textContent = "⏳ جاري التحقق من سريان تصريح الدخول...";

  try {
    const res = await GatePassAPI.queryPermit(idVal);
    const today = getTodayISO();
    const validPermit = (res.permits || []).find(p =>
      p.status === "معتمد من الأمن والسلامة" &&
      formatCleanDate(p.dateTo) >= today
    );

    if (validPermit) {
      escortValidityMap[idx] = true;
      statusEl.className = "text-xs font-bold mt-1 text-emerald-700";
      statusEl.textContent = `✓ لديه تصريح دخول ساري (رقم: ${validPermit.gatePassNo || "-"} حتى ${formatCleanDate(validPermit.dateTo)})`;
    } else {
      escortValidityMap[idx] = false;
      statusEl.className = "text-xs font-bold mt-1 text-rose-700";
      statusEl.textContent = "⚠️ لا يوجد تصريح دخول ساري لهذا الرقم. يرجى اختيار (تصريح أفراد ومواد معاً).";
    }
  } catch (e) {
    escortValidityMap[idx] = false;
    statusEl.className = "text-xs font-bold mt-1 text-amber-700";
    statusEl.textContent = "تعذر التحقق حالياً.";
  }
}

function handleIdCardUpload(event, idx) {
  const file = event.target?.files?.[0] || document.getElementById(`idCardFile_${idx}`)?.files?.[0];
  if (!file) return;
  markFileSelected(`idCardFile_${idx}`);
  const previewEl = document.getElementById(`aiPhotoPreview_${idx}`);
  const statusEl = document.getElementById(`aiStatus_${idx}`);
  const reader = new FileReader();
  reader.onload = function (e) {
    const rawBase64 = e.target.result;
    document.getElementById(`idCardBase64_${idx}`).value = rawBase64;
    document.getElementById(`aiPhotoBase64_${idx}`).value = rawBase64;
    if (previewEl) { previewEl.src = rawBase64; previewEl.classList.remove("hidden"); }
    if (statusEl) statusEl.textContent = "✅ تم إرفاق الصورة بوضوحها الكامل";
  };
  reader.readAsDataURL(file);
}

async function handleVisitorLookup(idx, source) {
  const idVal = source === "civil" ? document.getElementById(`civilId_${idx}`).value.trim() : document.getElementById(`passportNo_${idx}`).value.trim();
  if (!idVal) return;
  const badge = document.getElementById(`visitBadge_${idx}`);
  badge.classList.remove("hidden");
  badge.className = "text-xs font-bold px-3 py-1 rounded-full bg-slate-100 text-slate-600";
  badge.textContent = "جاري الفحص...";
  try {
    const res = await GatePassAPI.checkVisitor(idVal);
    if (res.status === "found" && res.visitor) {
      const v = res.visitor;
      document.getElementById(`isRenewal_${idx}`).value = "true";
      if (v.civilId) document.getElementById(`civilId_${idx}`).value = v.civilId;
      if (v.passportNo) document.getElementById(`passportNo_${idx}`).value = v.passportNo;
      document.getElementById(`fullName_${idx}`).value = v.fullName || "";
      document.getElementById(`nationality_${idx}`).value = v.nationality || "";
      document.getElementById(`jobTitle_${idx}`).value = v.jobTitle || "";
      if (v.carPlate) document.getElementById(`carPlate_${idx}`).value = v.carPlate;
      badge.className = "text-xs font-bold px-3 py-1 rounded-full bg-sky-100 text-sky-800";
      badge.textContent = `🔄 تجديد (زيارة سابقة: ${v.totalVisits})`;
    } else {
      document.getElementById(`isRenewal_${idx}`).value = "false";
      badge.className = "text-xs font-bold px-3 py-1 rounded-full bg-emerald-100 text-emerald-800";
      badge.textContent = "🆕 جديد";
    }
    toggleSmartAttachments(idx);
  } catch (e) { badge.classList.add("hidden"); }
}

function fileToBase64(input) {
  return new Promise(resolve => {
    const file = input?.files?.[0];
    if (!file) return resolve("");
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(file);
  });
}

function showSuccessModal(msg) {
  const modal = document.getElementById("successModal");
  const msgEl = document.getElementById("successModalMsg");
  if (modal && msgEl) {
    msgEl.textContent = msg;
    modal.classList.remove("hidden");
  } else {
    alert("✅ " + msg);
    showSection("homeSection");
  }
}
function closeSuccessModal() {
  document.getElementById("successModal")?.classList.add("hidden");
  showSection("homeSection");
}

async function handlePermitSubmit(event) {
  event.preventDefault();
  const firstVisitorPhone = document.querySelector("[id^='phone_']")?.value?.trim() || "";
  const mainPhoneEl = document.getElementById("phone");
  const phoneVal = firstVisitorPhone || (mainPhoneEl ? mainPhoneEl.value.trim() : "");
  if (phoneVal && !/^[0-9]{8}$/.test(phoneVal)) return alert(currentLang === "en" ? "⚠️ Phone number must be 8 digits only." : "⚠️ رقم الهاتف يجب أن يكون 8 أرقام فقط.");

  const today = getTodayISO();
  const dateFromVal = document.getElementById("dateFrom").value;
  const dateToVal = document.getElementById("dateTo").value;
  if (!dateFromVal || !dateToVal) return alert("⚠️ يرجى تحديد تاريخ بداية ونهاية التصريح.");
  if (dateFromVal < today) return alert("⚠️ لا يمكن إنشاء تصريح بتاريخ قديم قبل اليوم.");
  if (dateToVal < dateFromVal) return alert("⚠️ تاريخ (إلى) يجب أن يكون بعد أو مساوياً لتاريخ (من).");

  const permitType = document.getElementById("permitTypeSelect").value;
  const entityType = document.getElementById("entityTypeSelect").value;
  const ministryEntityVal = document.getElementById("ministryEntity").value.trim();
  const companyNameVal = document.getElementById("companyName").value.trim();
  const visitors = [], materialsList = [];

  if (permitType !== "أفراد") {
    for (const mc of document.querySelectorAll("[id^='materialCard_']")) {
      const idx = mc.id.split("_")[1];
      const name = document.getElementById(`matName_${idx}`).value.trim();
      const matFile = document.getElementById(`matPhotoFile_${idx}`);
      const escortCar = document.getElementById(`matEscortCar_${idx}`).value.trim();
      if (!name) continue;

      if (permitType === "مواد" && escortValidityMap[idx] === false) {
        return alert("⚠️ المرافق ليس لديه تصريح دخول ساري. يرجى تحويل نوع التصريح إلى (تصريح أفراد ومواد معاً).");
      }
      if (!matFile?.files?.length) return alert(`⚠️ يرجى إرفاق أو تصوير صورة المادة (${name}) أولاً.`);
      if (escortCar) {
        const regF = document.getElementById(`matCarRegFile_${idx}`);
        const licF = document.getElementById(`matLicenseFile_${idx}`);
        if (!regF?.files?.length || !licF?.files?.length) {
          return alert(`⚠️ عند إدخال رقم سيارة المرافق، يجب إرفاق دفتر السيارة ورخصة القيادة.`);
        }
      }

      materialsList.push({
        name, serial: document.getElementById(`matSerial_${idx}`).value.trim(),
        qty: document.getElementById(`matQty_${idx}`).value, owner: document.getElementById(`matOwner_${idx}`).value,
        move: document.getElementById(`matMove_${idx}`).value, escortName: document.getElementById(`matEscortName_${idx}`).value.trim(),
        escortId: document.getElementById(`matEscortId_${idx}`).value.trim(), escortCar,
        imageBase64: await fileToBase64(matFile),
        carRegBase64: escortCar ? await fileToBase64(document.getElementById(`matCarRegFile_${idx}`)) : "",
        licenseBase64: escortCar ? await fileToBase64(document.getElementById(`matLicenseFile_${idx}`)) : ""
      });
    }
  }

  const btn = document.getElementById("submitPermitBtn");
  btn.disabled = true; btn.textContent = "⏳ جاري الإرسال...";
  try {
    if (permitType !== "مواد") {
      const visitorCards = Array.from(document.querySelectorAll("[id^='visitorCard_']"));
      if (!visitorCards.length) {
        btn.disabled = false; btn.textContent = currentLang === "en" ? "Submit Request for Approval" : "إرسال الطلب للمراجعة والاعتماد";
        return alert(currentLang === "en" ? "⚠️ Please add at least one visitor." : "⚠️ يرجى إضافة فرد واحد على الأقل.");
      }
      for (const card of visitorCards) {
        const idx = card.id.split("_")[1];
        const civilId = document.getElementById(`civilId_${idx}`).value.trim();
        const passportNo = document.getElementById(`passportNo_${idx}`).value.trim();
        const idCardB64 = document.getElementById(`idCardBase64_${idx}`).value;
        const passportFileEl = document.getElementById(`passportFile_${idx}`);

        if (!civilId && !passportNo) {
          btn.disabled = false; btn.textContent = currentLang === "en" ? "Submit Request for Approval" : "إرسال الطلب للمراجعة والاعتماد";
          return alert(currentLang === "en"
            ? `⚠️ Visitor #${idx}: Please enter either Civil ID or Passport No.`
            : `⚠️ فرد #${idx}: يجب إدخال الرقم المدني أو رقم الجواز على الأقل.`);
        }
        if (civilId && !idCardB64) {
          btn.disabled = false; btn.textContent = currentLang === "en" ? "Submit Request for Approval" : "إرسال الطلب للمراجعة والاعتماد";
          return alert(currentLang === "en"
            ? `⚠️ Visitor #${idx}: Please upload the Civil ID photo.`
            : `⚠️ فرد #${idx}: يرجى إرفاق صورة البطاقة المدنية.`);
        }
        if (passportNo && !passportFileEl?.files?.length) {
          btn.disabled = false; btn.textContent = currentLang === "en" ? "Submit Request for Approval" : "إرسال الطلب للمراجعة والاعتماد";
          return alert(currentLang === "en"
            ? `⚠️ Visitor #${idx}: Please upload the Passport photo.`
            : `⚠️ فرد #${idx}: يرجى إرفاق صورة الجواز.`);
        }
        visitors.push({
          civilId, passportNo,
          fullName: document.getElementById(`fullName_${idx}`).value.trim(),
          nationality: document.getElementById(`nationality_${idx}`).value.trim(),
          jobTitle: document.getElementById(`jobTitle_${idx}`).value.trim(),
          carPlate: document.getElementById(`carPlate_${idx}`).value.trim(),
          phone: document.getElementById(`phone_${idx}`)?.value?.trim() || phoneVal,
          idCardBase64: document.getElementById(`idCardBase64_${idx}`).value,
          photoBase64: document.getElementById(`aiPhotoBase64_${idx}`).value,
          passportBase64: await fileToBase64(document.getElementById(`passportFile_${idx}`)),
          visaBase64: await fileToBase64(document.getElementById(`visaFile_${idx}`)),
          carRegBase64: await fileToBase64(document.getElementById(`carRegFile_${idx}`)),
          licenseBase64: await fileToBase64(document.getElementById(`licenseFile_${idx}`))
        });
      }
    }

    if (permitType === "مواد" && visitors.length === 0 && materialsList.length > 0) {
      visitors.push({
        civilId: materialsList[0].escortId, fullName: materialsList[0].escortName,
        jobTitle: "مرافق مواد", nationality: "-", carPlate: materialsList[0].escortCar,
        idCardBase64: materialsList[0].imageBase64 || "",
        carRegBase64: materialsList[0].carRegBase64 || "",
        licenseBase64: materialsList[0].licenseBase64 || ""
      });
    }

    const matsForSheet = materialsList.map(({ imageBase64, carRegBase64, licenseBase64, ...rest }) => rest);
    const isForeign = selectedVisitorCategory === "foreign";
    const sponsorCivilIdVal = isForeign
  ? (document.getElementById("sponsorCivilId")?.value?.trim() || hawiyatiVerifiedCivilId)
  : (hawiyatiVerifiedCivilId || visitors[0]?.civilId || "");

const sponsorObj = isForeign ? {
  civilId: sponsorCivilIdVal,
  fullName: document.getElementById("sponsorName")?.value?.trim() || "",
  jobTitle: document.getElementById("sponsorJobTitle")?.value?.trim() || "",
  phone: document.getElementById("sponsorPhone")?.value?.trim() || "",
  idCardBase64: await fileToBase64(document.getElementById("sponsorIdCardFile"))
} : { civilId: sponsorCivilIdVal };
    
    const res = await GatePassAPI.submitRequest({visitorCategory: selectedVisitorCategory,
  sponsorCivilId: sponsorCivilIdVal,
  sponsor: sponsorObj,
      entityType, permitType, department: document.getElementById("departmentSelect").value,
      companyName: entityType === "company" ? companyNameVal : ministryEntityVal,
      contractNo: document.getElementById("contractNo").value.trim(),
      contractEnd: document.getElementById("contractEnd").value,
      ministryEntity: ministryEntityVal, engineerName: document.getElementById("engineerName").value.trim(),
      phone: phoneVal, dateFrom: dateFromVal, dateTo: dateToVal,
      purpose: document.getElementById("purpose").value.trim(),
      materialsDesc: JSON.stringify(matsForSheet), visitors
    });

    if (res.status === "success") {
      document.getElementById("permitForm").reset();
      document.getElementById("visitorsContainer").innerHTML = "";
      document.getElementById("materialsContainer").innerHTML = "";
      visitorCounter = 0; materialCounter = 0; escortValidityMap = {};
      showSuccessModal("تم إرسال طلب التصريح بنجاح، وسوف يقوم القسم المختص بالمراجعة والاعتماد.");
    } else alert("حدث خطأ: " + res.message);
  } catch (err) {
    alert("تعذر الاتصال بقاعدة البيانات: " + err.message);
  } finally {
    btn.disabled = false; btn.textContent = currentLang === "en" ? "Submit Request for Approval" : "إرسال الطلب للمراجعة والاعتماد";
  }
}

function formatCleanDate(dateStr) { return dateStr ? String(dateStr).split("T")[0] : "-"; }
function getDirectDriveImage(url) {
  if (!url) return "";
  const m = String(url).match(/id=([^&]+)/);
  return m && m[1] ? `https://drive.google.com/thumbnail?id=${m[1]}&sz=w1000` : url;
}
function getQrImageUrl(textData, size = 110) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(textData)}`;
}
function sharePermitLink(id) {
  const url = `${window.location.href.split("?")[0]}?query=${encodeURIComponent(id)}`;
  navigator.clipboard.writeText(url).then(() => alert(currentLang === "en" ? "✅ Smart permit link copied!" : "✅ تم نسخ رابط التصريح الذكي!"));
}

function quickQueryFromHome() {
  const val = document.getElementById("homeQuickQueryInput").value.trim();
  if (!val) return alert("يرجى إدخال الرقم المدني (12 رقم).");
  startHawiyatiAuth("query", val);
}

// تعديل (2): تصميم رسمي للبطاقة الذكية مطابق للشكل المرجعي مع أيقونات SVG رسمية وألوان هادئة
let cachedQueryPermits = [];

async function executePermitQuery() {
  const id = document.getElementById("querySearchInput").value.trim();
  if (!id) return alert(currentLang === "en" ? "Please enter Civil ID or Passport No." : "يرجى إدخال الرقم المدني أو رقم الجواز.");
  const container = document.getElementById("queryResultsContainer");
  const isEn = currentLang === "en";
  container.innerHTML = `<div class="soft-card p-6 text-center font-bold text-slate-500">${isEn ? "⏳ Checking permit status..." : "⏳ جاري التحقق من حالة التصريح..."}</div>`;

  try {
    const res = await GatePassAPI.queryPermit(id);
    if (res.status !== "success" || !res.permits?.length) {
      container.innerHTML = `<div class="soft-card p-6 text-center font-bold text-rose-700">${isEn ? "❌ No permits found for this ID." : "❌ لا توجد تصاريح مسجلة لهذا الرقم."}</div>`;
      return;
    }

    cachedQueryPermits = res.permits;

    // إذا كان المستعلم هو الكفيل/مقدم الطلب وعنده أكثر من تصريح -> عرض القائمة المرتبة
    if (res.isSponsorView && res.permits.length > 1) {
      renderSponsorPermitList(res.permits);
    } else {
      // إذا زائر فردي أو تصريح واحد فقط -> عرض البطاقة الذكية مباشرة
      renderSinglePermitCard(0, false);
    }
  } catch (err) {
    container.innerHTML = `<div class="soft-card p-6 text-center font-bold text-rose-600">⚠️ تعذر الاتصال بقاعدة البيانات: ${err.message}</div>`;
  }
}

// عرض قائمة التصاريح عند الكفيل (صورة + اسم + رقم الجواز/المدني)
function renderSponsorPermitList(permits) {
  const container = document.getElementById("queryResultsContainer");
  const isEn = currentLang === "en";
  const today = getTodayISO();

  const itemsHtml = permits.map((p, idx) => {
    const v = p.visitor || {};
    const vKey = p.visitorKey || v.civilId || v.passportNo || "-";
    const dTo = formatCleanDate(p.dateTo);
    const isExpired = dTo !== "-" && dTo < today;
    const statusStr = String(p.status || "");
    const isSafetyApproved = statusStr === "معتمد من الأمن والسلامة";
    const isRejected = statusStr.includes("مرفوض");

    let statusBadge = `<span class="bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold">${isEn ? "Pending" : "قيد المراجعة"}</span>`;
    if (isSafetyApproved && !isExpired) {
      statusBadge = `<span class="bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold">${isEn ? "Valid" : "✓ ساري ومعتمد"}</span>`;
    } else if (isRejected || isExpired) {
      statusBadge = `<span class="bg-rose-100 text-rose-800 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold">${isEn ? "Invalid" : "✕ غير ساري"}</span>`;
    }

    const photoSrc = getDirectDriveImage(v.personalPhotoUrl);
    const avatarHtml = photoSrc
      ? `<img src="${photoSrc}" class="w-14 h-14 rounded-full object-cover border-2 border-[#4aa3ab] shrink-0 bg-white" alt="photo" />`
      : `<div class="w-14 h-14 rounded-full bg-[#eaf6f7] border-2 border-[#b8dadb] flex items-center justify-center text-xl shrink-0">👤</div>`;

    return `
      <div onclick="renderSinglePermitCard(${idx}, true)"
        class="soft-card p-4 flex items-center justify-between gap-4 cursor-pointer hover:border-[#4aa3ab] hover:shadow-md transition">
        <div class="flex items-center gap-3.5 text-right">
          ${avatarHtml}
          <div class="space-y-1">
            <div class="text-sm sm:text-base font-black text-slate-900">${v.fullName || vKey}</div>
            <div class="text-xs font-extrabold text-[#424f88]" dir="ltr">${v.civilId ? (isEn ? "Civil ID: " : "المدني: ") + v.civilId : (isEn ? "Passport: " : "الجواز: ") + (v.passportNo || vKey)}</div>
            <div class="flex items-center gap-2">
              ${statusBadge}
              <span class="text-[10px] font-bold text-slate-400">${p.gatePassNo || ""}</span>
            </div>
          </div>
        </div>
        <div class="btn-teal px-3.5 py-1.5 rounded-full text-[11px] shrink-0">
          ${isEn ? "View Card ←" : "عرض البطاقة ←"}
        </div>
      </div>
    `;
  }).join("");

  container.innerHTML = `
    <div class="max-w-lg mx-auto space-y-3">
      <div class="bg-[#eef7f7] border border-[#c5dedd] rounded-2xl px-4 py-2.5 text-center text-xs font-extrabold text-[#424f88]">
        ${isEn ? `Sponsor View: ${permits.length} Permits Found (Tap any person to view & share)` : `قائمة تصاريح الكفيل / مقدم الطلب (${permits.length}) — اضغط على أي شخص لعرض بطاقته ومشاركتها`}
      </div>
      ${itemsHtml}
    </div>
  `;
}

// عرض البطاقة الذكية الكاملة لشخص محدد فقط مع زر مشاركة خاص به
function renderSinglePermitCard(index, showBackBtn) {
  const p = cachedQueryPermits[index];
  if (!p) return;
  const container = document.getElementById("queryResultsContainer");
  const isEn = currentLang === "en";
  const today = getTodayISO();
  const baseUrl = window.location.href.split("?")[0];
  const v = p.visitor || {};
  const targetShareId = p.visitorKey || v.civilId || v.passportNo;

  const dFrom = formatCleanDate(p.dateFrom), dTo = formatCleanDate(p.dateTo);
  const isExpired = dTo !== "-" && dTo < today;
  const statusStr = String(p.status || "");
  const isRejected = statusStr.includes("مرفوض");
  const isSafetyApproved = statusStr === "معتمد من الأمن والسلامة";
  const isActiveValid = isSafetyApproved && !isExpired;

  let bannerBg = "bg-gradient-to-l from-[#b47800] to-[#eab308]";
  let bannerTitle = isEn ? `⏳ ${translateStatusText(statusStr, true)}` : `⏳ ${statusStr}`;
  let bannerSub = isEn ? "Request is under review and pending final approval" : "الطلب قيد المراجعة وبانتظار الاعتماد النهائي";

  if (isActiveValid) {
    bannerBg = "bg-gradient-to-l from-[#0d9488] to-[#34d399]";
    bannerTitle = isEn ? "✓ Valid & Safety Approved Permit" : "✓ تصريح ساري ومعتمد من الأمن والسلامة";
    bannerSub = isEn ? `Valid until: ${dTo}` : `فعال لغاية تاريخ: ${dTo}`;
  } else if (isRejected || isExpired) {
    bannerBg = "bg-gradient-to-l from-[#7f1d1d] to-[#b91c1c]";
    bannerTitle = isRejected
      ? (isEn ? `✕ ${translateStatusText(statusStr, true)}` : `✕ ${statusStr}`)
      : (isEn ? "✕ This Permit is Not Valid" : "✕ هذا التصريح غير ساري");
    bannerSub = isRejected
      ? (isEn ? "Please contact the concerned department" : "يرجى مراجعة المراقبة المختصة")
      : (isEn ? `Permit expired on: ${dTo}` : `انتهت صلاحية التصريح بتاريخ: ${dTo}`);
  }

  const pType = String(p.permitType || "");
  let typeLabel = isEn ? "Personnel Permit" : "تصريح أفراد";
  if (pType === "مواد") typeLabel = isEn ? "Materials Permit" : "تصريح مواد";
  else if (pType.includes("مواد") && pType.includes("أفراد")) typeLabel = isEn ? "Personnel & Materials" : "أفراد ومواد";

  const photoSrc = getDirectDriveImage(v.personalPhotoUrl);
  const avatarInCard = photoSrc
    ? `<img src="${photoSrc}" class="w-24 h-24 mx-auto rounded-full object-cover border-2 border-[#4aa3ab] bg-white shadow-sm" alt="photo" />`
    : `<div class="w-24 h-24 mx-auto rounded-full bg-[#f0f9f9] border-2 border-[#b8dadb] flex flex-col items-center justify-center text-3xl">👤</div>`;

  let mats = [];
  try { if (p.materialsDesc?.startsWith("[")) mats = JSON.parse(p.materialsDesc); } catch (e) {}

  const qrSrc = getQrImageUrl(`${baseUrl}?query=${encodeURIComponent(targetShareId)}`, 110);
  const entityText = p.entityType === "وزارة"
    ? `${isEn ? "MEW" : "وزارة الكهرباء والماء"} (${p.companyName || p.entityDetail})`
    : (p.companyName || p.entityDetail);
  const deptText = translateDeptName(p.department, isEn);

  container.innerHTML = `
    <div class="max-w-md mx-auto space-y-4">
      ${showBackBtn ? `
        <button type="button" onclick="renderSponsorPermitList(cachedQueryPermits)"
          class="bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-extrabold px-4 py-2 rounded-full text-xs">
          ${isEn ? "← Back to Permits List" : "→ العودة لقائمة تصاريح الكفيل"}
        </button>` : ""}

      <div class="flex items-center justify-center gap-3 py-3 px-2">
        <img src="logo2.jpeg" onerror="tryNextLogoExt(this)" class="h-14 w-auto object-contain mix-blend-multiply" alt="شعار الوزارة" />
        <div class="text-right">
          <div class="text-base font-black text-[#094e52] leading-tight">وزارة الكهرباء والماء والطاقة المتجددة</div>
          <div class="text-[11px] font-bold text-[#0f6b70] leading-tight">Ministry of Electricity &amp; Water &amp; Renewable Energy</div>
          <div class="text-[10px] font-semibold text-slate-600 leading-tight mt-0.5">دولة الكويت | State of Kuwait</div>
        </div>
      </div>

      <div class="space-y-4">
        <div class="${bannerBg} text-white rounded-2xl text-center py-4 px-4 shadow-sm space-y-1">
          <div class="text-xs font-extrabold tracking-wide opacity-95" dir="ltr">${isEn ? "Gate Pass:" : "رقم التصريح:"} ${p.gatePassNo || (isEn ? "Pending" : "قيد الاعتماد")}</div>
          <div class="text-base font-black">${bannerTitle}</div>
          <div class="text-[11px] font-semibold opacity-95">${bannerSub}</div>
        </div>

        <div class="border border-slate-200 rounded-2xl p-4 bg-slate-50/70 space-y-2 text-xs">
          <div class="flex justify-between gap-2"><span class="text-slate-500 font-bold">${isEn ? "Company / Entity:" : "الشركة / الجهة:"}</span><span class="font-extrabold text-slate-900 text-left">${entityText}</span></div>
          <div class="flex justify-between gap-2"><span class="text-slate-500 font-bold">${isEn ? "Department:" : "القسم المختص:"}</span><span class="font-extrabold text-slate-900 text-left">${deptText}</span></div>
          <div class="flex justify-between gap-2"><span class="text-slate-500 font-bold">${isEn ? "Validity Period:" : "فترة الصلاحية:"}</span><span class="font-extrabold text-slate-900 text-left" dir="ltr">${dFrom} → ${dTo}</span></div>
          <div class="flex justify-between gap-2"><span class="text-slate-500 font-bold">${isEn ? "Purpose:" : "الغرض:"}</span><span class="font-extrabold text-slate-900 text-left">${p.purpose || "-"}</span></div>
        </div>

        <div class="border border-slate-200 rounded-2xl p-5 bg-white text-center space-y-2.5 shadow-sm">
          ${avatarInCard}
          <div class="inline-block bg-[#f0f9f9] text-[#094e52] text-[10px] font-extrabold px-3 py-0.5 rounded-full border border-[#c5dedd]">${typeLabel}</div>
          <div class="text-lg font-black text-slate-900">${v.fullName || targetShareId}</div>
          <div class="text-xs font-extrabold text-[#0d8a92]">${v.civilId ? (isEn ? "Civil ID: " : "الرقم المدني: ") + v.civilId : (isEn ? "Passport No: " : "رقم الجواز: ") + (v.passportNo || targetShareId)}</div>
          <div class="text-[11px] font-bold text-slate-500">${isEn ? "Job:" : "الوظيفة:"} ${v.jobTitle || "-"} | ${isEn ? "Nationality:" : "الجنسية:"} ${v.nationality || "-"}</div>
          <div class="text-[11px] font-bold text-slate-500">${isEn ? "Car Plate:" : "رقم السيارة:"} ${v.carPlate || (isEn ? "No Vehicle" : "بدون سيارة")}</div>
          ${isSafetyApproved ? `<div class="pt-2"><img src="${qrSrc}" class="w-24 h-24 mx-auto p-1 border border-slate-200 rounded-xl bg-white" alt="QR" /></div>` : ""}
        </div>

        <div class="grid ${isSafetyApproved ? "grid-cols-2" : "grid-cols-1"} gap-2 pt-1">
          ${isSafetyApproved ? `<button onclick="sharePermitLink('${targetShareId}')" class="bg-[#0d8a92] hover:bg-[#094e52] text-white font-extrabold py-2.5 rounded-2xl text-xs transition">${isEn ? "🔗 Share This Card" : "🔗 مشاركة هذه البطاقة فقط"}</button>` : ""}
          <button onclick='printOfficialPermitWindow(${JSON.stringify(p).replace(/'/g, "&#39;")})' class="bg-[#d7f0ee] hover:bg-[#bce5e2] text-[#094e52] font-extrabold py-2.5 rounded-2xl text-xs transition">${isEn ? "📄 View Official Form (A4)" : "📄 عرض الاستمارة الرسمية (A4)"}</button>
        </div>
      </div>
    </div>
  `;
}
// تعديل (9): نافذة عرض جميع التصاريح السابقة تُبين إذا حضر الزائر أم لا
async function openVisitorHistoryModal(visitorId, visitorName) {
  const titleEl = document.getElementById("historyModalTitle");
  const content = document.getElementById("historyModalContent");
  const modal = document.getElementById("historyModal");
  const isEn = currentLang === "en";
  if (!modal || !content) return;
  if (titleEl) titleEl.textContent = isEn ? `Previous Permits: ${visitorName || visitorId}` : `التصاريح السابقة: ${visitorName || visitorId}`;
  content.innerHTML = `<div class="p-4 text-center text-slate-500 font-bold">${isEn ? "⏳ Loading previous permits..." : "⏳ جاري جلب التصاريح السابقة..."}</div>`;
  modal.classList.remove("hidden");

  try {
    const res = await GatePassAPI.queryPermit(visitorId);
    const list = res.permits || [];
    if (!list.length) {
      content.innerHTML = `<div class="p-4 text-center text-slate-400 font-bold">${isEn ? "No previous permits found." : "لا توجد تصاريح سابقة مسجلة."}</div>`;
      return;
    }
    content.innerHTML = list.map(p => {
      const att = p.attendance || "قيد الانتظار";
      let attBadge = `<span class="bg-slate-200 text-slate-700 px-2.5 py-0.5 rounded-full text-[11px] font-bold">${isEn ? "⏳ Attendance: Pending" : "⏳ الحضور: قيد الانتظار"}</span>`;
      if (att === "حضر") {
        attBadge = `<span class="bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold">${isEn ? "✅ Attended" : "✅ حضر"}</span>`;
      } else if (att === "لم يحضر") {
        attBadge = `<span class="bg-rose-100 text-rose-800 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold">${isEn ? "❌ Did Not Attend" : "❌ لم يحضر"}</span>`;
      }

      return `
        <div class="border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
          <div class="space-y-1">
            <div class="font-black text-[#094e52]">${p.gatePassNo || (isEn ? "No Number" : "بدون رقم")} — ${p.permitType}</div>
            <div class="text-xs font-bold text-slate-600">${translateDeptName(p.department, isEn)} | ${isEn ? "From" : "من"} ${formatCleanDate(p.dateFrom)} ${isEn ? "to" : "إلى"} ${formatCleanDate(p.dateTo)}</div>
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-[11px] font-bold text-slate-500">${isEn ? "Status:" : "الحالة:"} ${translateStatusText(p.status, isEn)}</span>
              ${attBadge}
            </div>
          </div>
          <button onclick='printOfficialPermitWindow(${JSON.stringify(p).replace(/'/g, "&#39;")})' class="btn-teal px-3 py-1 rounded-full text-xs">${isEn ? "Print A4" : "طباعة A4"}</button>
        </div>
      `;
    }).join("");
  } catch (e) {
    content.innerHTML = `<div class="p-4 text-center text-rose-600 font-bold">${isEn ? "Failed to load history." : "تعذر جلب السجل."}</div>`;
  }
}
function closeHistoryModal() { document.getElementById("historyModal")?.classList.add("hidden"); }

async function handleAdminLogin(event) {
  event.preventDefault();
  const btn = document.getElementById("loginSubmitBtn");
  const errBox = document.getElementById("loginErrorBox");
  errBox.classList.add("hidden");
  btn.disabled = true; btn.textContent = "⏳ جاري التحقق...";
  try {
    if (typeof GatePassAPI === "undefined") {
      throw new Error("ملف api.js غير محمّل أو غير مربوط بشكل صحيح");
    }
    const res = await GatePassAPI.login(
      document.getElementById("loginUsername").value.trim(),
      document.getElementById("loginPassword").value.trim()
    );
    if (res?.status === "success") {
      currentUser = res.user;
      document.getElementById("navLoginBtn")?.classList.add("hidden");
      document.getElementById("navLogoutBtn")?.classList.remove("hidden");
      const badge = document.getElementById("navUserBadge");
      if (badge) {
        badge.classList.remove("hidden");
        badge.textContent = currentLang === "en"
          ? `👤 User: ${translateDeptName(currentUser.department, true)}`
          : `👤 مستخدم: ${currentUser.department}`;
      }
      showSection(currentUser.role === "SAFETY" ? "safetyDashboardSection" : "deptDashboardSection");
      loadDashboardRequests();
    } else {
      errBox.textContent = "❌ " + (res?.message || "بيانات الدخول غير صحيحة");
      errBox.classList.remove("hidden");
    }
  } catch (e) {
    errBox.textContent = "⚠️ تعذر الاتصال: " + e.message;
    errBox.classList.remove("hidden");
  } finally {
    btn.disabled = false; btn.textContent = currentLang === "en" ? "Sign In" : "تسجيل الدخول";
  }
}

function logoutUser() {
  currentUser = null; cachedRequests = [];
  document.getElementById("navLoginBtn")?.classList.remove("hidden");
  document.getElementById("navLogoutBtn")?.classList.add("hidden");
  document.getElementById("navUserBadge")?.classList.add("hidden");
  if (document.getElementById("homeSection")) {
    showSection("homeSection");
  } else {
    showSection("loginSection");
  }
}

function selectSafetyDeptTab(btn, dept) {
  selectedSafetyDept = dept;
  document.querySelectorAll("#safetyDeptTabs .dept-tab").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  filterDashboardTable();
}

async function loadDashboardRequests() {
  if (!currentUser) return;
  const isSafety = currentUser.role === "SAFETY";
  const tbody = document.getElementById(isSafety ? "safetyTableBody" : "deptTableBody");
  tbody.innerHTML = `<tr><td colspan="9" class="p-6 text-center font-bold text-slate-500">⏳ جاري التحميل...</td></tr>`;
  try {
    const res = await GatePassAPI.getRequests(currentUser.role, currentUser.department);
    cachedRequests = res.requests || [];
    updateDashboardStats();
    filterDashboardTable();
  } catch (e) {
    tbody.innerHTML = `<tr><td colspan="9" class="p-6 text-center font-bold text-rose-600">⚠️ تعذر جلب البيانات: ${e.message}</td></tr>`;
  }
}

// حساب (حضور البوابة اليوم) فعلياً فقط حسب تاريخ اليوم
function updateDashboardStats() {
  const isSafety = currentUser.role === "SAFETY";
  if (!isSafety) {
    document.getElementById("deptStatTotal").textContent = cachedRequests.length;
    document.getElementById("deptStatApproved").textContent = cachedRequests.filter(r => r.status.includes("معتمد")).length;
    document.getElementById("deptStatPending").textContent = cachedRequests.filter(r => r.status === "قيد المراجعة").length;
    document.getElementById("deptStatRejected").textContent = cachedRequests.filter(r => r.status.includes("مرفوض")).length;
  } else {
    const today = getTodayISO();
    const approvedAll = cachedRequests.filter(r => r.status === "معتمد من الأمن والسلامة");
    const validToday = approvedAll.filter(r =>
      formatCleanDate(r.dateFrom) <= today &&
      formatCleanDate(r.dateTo) >= today
    );
    const attendedToday = validToday.filter(r => r.attendance === "حضر").length;

    document.getElementById("safetyStatTotal").textContent = cachedRequests.length;
    document.getElementById("safetyStatApproved").textContent = approvedAll.length;
    document.getElementById("safetyStatPending").textContent = cachedRequests.filter(r => r.status !== "معتمد من الأمن والسلامة").length;
    document.getElementById("safetyStatAttended").textContent = `${attendedToday} / ${validToday.length}`;
  }
}

function filterDashboardTable() {
  const isSafety = currentUser.role === "SAFETY";
  const query = document.getElementById(isSafety ? "safetySearchInput" : "deptSearchInput").value.trim().toLowerCase();
  const statusFilter = document.getElementById(isSafety ? "safetyStatusFilter" : "deptStatusFilter").value;

  const filtered = cachedRequests.filter(r => {
    if (isSafety && selectedSafetyDept !== "ALL" && r.department !== selectedSafetyDept) return false;
    const textMatch = !query ||
      String(r.visitor?.fullName || "").toLowerCase().includes(query) ||
      String(r.visitorKey || "").toLowerCase().includes(query) ||
      String(r.gatePassNo || "").toLowerCase().includes(query) ||
      String(r.companyName || "").toLowerCase().includes(query);
    let statusMatch = true;
    if (statusFilter !== "ALL") {
      if (isSafety && statusFilter === "PENDING") statusMatch = r.status !== "معتمد من الأمن والسلامة";
      else if (statusFilter === "معتمد") statusMatch = r.status.includes("معتمد");
      else if (statusFilter === "مرفوض") statusMatch = r.status.includes("مرفوض");
      else statusMatch = r.status === statusFilter;
    }
    return textMatch && statusMatch;
  });
  renderDashboardRows(filtered);
}


function syncDeptTableHeaders() {
  const isEn = currentLang === "en";
  const tr = document.querySelector("#deptDashboardSection thead tr");
  if (!tr) return;
  const deptEn = ["Permit No", "Name", "Status", "Phone No", "Entity / Company", "Permit Type", "Validity", "Latest Update", "Dept Stamp", "Actions"];
  const deptAr = ["رقم التصريح", "الاسم", "الحالة", "رقم التواصل", "الجهة أو الشركة", "نوع التصريح", "مدة التصريح", "آخر تحديث", "اعتماد وتوقيع المراقبة", "الإجراءات"];
  const labels = isEn ? deptEn : deptAr;
  tr.innerHTML = labels.map(txt => `<th class="p-2.5 text-xs font-extrabold whitespace-nowrap">${txt}</th>`).join("");
}

function renderDashboardRows(list) {
  if (currentUser && currentUser.role !== 'SAFETY') syncDeptTableHeaders();
  const isSafety = currentUser.role === "SAFETY";
  const isEn = currentLang === "en";
  const tbody = document.getElementById(isSafety ? "safetyTableBody" : "deptTableBody");
  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="9" class="p-6 text-center font-bold text-slate-400">${isEn ? "No matching requests" : "لا توجد طلبات مطابقة"}</td></tr>`;
    return;
  }
  tbody.innerHTML = "";
  const baseUrl = window.location.href.split("?")[0];

  list.forEach(r => {
    const idx = cachedRequests.indexOf(r);
    const v = r.visitor || {};
    const passDisplay = r.gatePassNo || (isEn ? "Pending" : "قيد الاعتماد");
    const isDeptApproved = r.status === "معتمد من المراقبة" || r.status === "معتمد من الأمن والسلامة";
    const isSafetyApproved = r.status === "معتمد من الأمن والسلامة";

    const visitCount = v.totalVisits || 2;
    const visitBadge = r.visitType === "تجديد"
      ? `<button onclick="openVisitorHistoryModal('${r.visitorKey}', '${String(v.fullName || "").replace(/'/g, "")}')" class="inline-flex flex-col items-center justify-center bg-sky-100 hover:bg-sky-200 text-sky-900 px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer leading-tight whitespace-nowrap">
           <span>${isEn ? "🔄 Renewal" : "🔄 تجديد"}</span>
           <span class="font-black text-sm text-center mt-0.5">${visitCount}</span>
         </button>`
      : `<span class="inline-flex items-center justify-center gap-1 bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap">${isEn ? "🆕 New" : "🆕 جديد"}</span>`;

    const entityPrefix = isEn ? "MEW" : "وزارة الكهرباء والماء";
    const entityText = r.entityType === "وزارة" ? `${entityPrefix} (${r.companyName || r.entityDetail})` : (r.companyName || r.entityDetail);
    const deptDisplay = translateDeptName(r.department, isEn);
    const deptSigBase = SIGNATURE_BASES[r.department] || "sign_electrical";
    const safetySigBase = SIGNATURE_BASES["مراقبة الأمن والسلامة"];

    if (!isSafety) {
      const sigCell = isDeptApproved
        ? `<img src="${deptSigBase}.png" class="h-8 mx-auto object-contain mix-blend-multiply" onerror="tryNextImgInline(this,'${deptSigBase}',1)" alt="Stamp" />`
        : `<button onclick="openPreviewModal(${idx})" class="btn-teal px-2.5 py-1 rounded-full text-[10px] whitespace-nowrap">${isEn ? "Dept Approval" : "اعتماد المراقب"}</button>`;
      const statusText = translateStatusText(r.status, isEn);
      const statusColor = isSafetyApproved
        ? "bg-[#dfe2f2] text-[#353b6e]"
        : (isDeptApproved
          ? "bg-emerald-100 text-emerald-800"
          : (String(r.status).includes("مرفوض") ? "bg-rose-100 text-rose-800" : "bg-amber-100 text-amber-800"));
      const applicantRaw = v.fullName || "-";
      const applicantDisplay = isEn && autoTranslateCache[applicantRaw] ? autoTranslateCache[applicantRaw] : applicantRaw;
      const entityDisplayVal = isEn && autoTranslateCache[entityText] ? autoTranslateCache[entityText] : entityText;
      const statusDisplayVal = isEn && autoTranslateCache[statusText] ? autoTranslateCache[statusText] : statusText;
      const statusBadge = `<span class="inline-block max-w-[160px] ${statusColor} px-3 py-1.5 rounded-xl text-xs font-extrabold leading-snug text-center whitespace-normal" data-auto-translate="1" data-ar="${escapeHtmlAttr(statusText)}">${statusDisplayVal}</span>`;

      const permitTypeLabel = isEn
        ? (r.permitType === "مواد" ? "Materials" : (r.permitType === "أفراد" ? "Personnel" : "Personnel & Materials"))
        : (r.permitType || "-");
      const visitorPhone = v.phone || r.phone || "-";
      tbody.insertAdjacentHTML("beforeend", `
        <tr class="hover:bg-slate-50 text-xs">
          <td class="p-2 font-black whitespace-nowrap">${passDisplay}</td>
          <td class="p-2 font-extrabold" data-auto-translate="1" data-ar="${escapeHtmlAttr(applicantRaw)}">${applicantDisplay}</td>
          <td class="p-2">${visitBadge}</td>
          <td class="p-2 text-[11px] font-bold whitespace-nowrap" dir="ltr">${visitorPhone}</td>
          <td class="p-2 text-[11px] font-bold" data-auto-translate="1" data-ar="${escapeHtmlAttr(entityText)}">${entityDisplayVal}</td>
          <td class="p-2 text-[11px] font-bold whitespace-nowrap">${permitTypeLabel}</td>
          <td class="p-2 text-[11px] font-bold whitespace-nowrap">${isEn ? "From" : "من"} ${formatCleanDate(r.dateFrom)}<br>${isEn ? "to" : "إلى"} ${formatCleanDate(r.dateTo)}</td>
          <td class="p-2">${statusBadge}</td>
          <td class="p-2">${sigCell}</td>
          <td class="p-2 whitespace-nowrap">
            <div class="flex flex-col gap-1 items-center">
              <button onclick="openPreviewModal(${idx})" class="btn-teal px-2.5 py-0.5 rounded-full text-[10px]">${isEn ? "View" : "معاينة"}</button>
              <button onclick='printOfficialPermitWindow(${JSON.stringify(r).replace(/'/g, "&#39;")})' class="bg-slate-100 hover:bg-slate-200 border border-slate-300 px-2.5 py-0.5 rounded-full text-[10px] font-bold">PDF</button>
            </div>
          </td>
        </tr>
      `);
    } else {
      const safetySigCell = isSafetyApproved
        ? `<img src="${safetySigBase}.png" class="h-11 mx-auto object-contain mix-blend-multiply" onerror="tryNextImgInline(this,'${safetySigBase}',1)" alt="Safety Stamp" />`
        : `<button onclick="openPreviewModal(${idx})" class="btn-teal px-3 py-1.5 rounded-full text-[11px]">${isEn ? "Safety Approval" : "تم اعتماده من الأمن والسلامة"}</button>`;
      const qrCell = isSafetyApproved
        ? `<div class="flex flex-col items-center gap-1"><img src="${getQrImageUrl(`${baseUrl}?query=${encodeURIComponent(r.visitorKey)}`, 56)}" class="w-11 h-11 border rounded" /><button onclick="sharePermitLink('${r.visitorKey}')" class="bg-emerald-50 border border-emerald-200 text-emerald-800 px-2 py-0.5 rounded-full text-[10px] font-bold">${isEn ? "🔗 Share" : "🔗 مشاركة"}</button></div>`
        : `<span class="text-[10px] font-bold text-slate-400">${isEn ? "After approval" : "يصدر بعد الاعتماد"}</span>`;

      const applicantRawS = v.fullName || "-";
      const applicantDisplayS = isEn && autoTranslateCache[applicantRawS] ? autoTranslateCache[applicantRawS] : applicantRawS;
      const entityDisplayS = isEn && autoTranslateCache[entityText] ? autoTranslateCache[entityText] : entityText;
      tbody.insertAdjacentHTML("beforeend", `
        <tr class="hover:bg-slate-50">
          <td class="p-3 font-black">${passDisplay}</td>
          <td class="p-3 font-extrabold"><span data-auto-translate="1" data-ar="${escapeHtmlAttr(applicantRawS)}">${applicantDisplayS}</span><br><span class="text-[11px] text-slate-500">${r.visitorKey}</span></td>
          <td class="p-3">${visitBadge}</td>
          <td class="p-3 text-xs font-bold"><span data-auto-translate="1" data-ar="${escapeHtmlAttr(entityText)}">${entityDisplayS}</span><br><span class="text-slate-500">${deptDisplay}</span></td>
          <td class="p-3 text-xs font-bold">${isEn ? "From" : "من"} ${formatCleanDate(r.dateFrom)} ${isEn ? "to" : "إلى"} ${formatCleanDate(r.dateTo)}</td>
          <td class="p-3">${safetySigCell}</td>
          <td class="p-3">${qrCell}</td>
          <td class="p-3">
            <select onchange="changeVisitorAttendance('${r.sheetName}', ${r.rowIndex}, this.value)" class="border border-slate-300 rounded-full px-2 py-1 text-[11px] font-bold bg-white">
              <option value="قيد الانتظار" ${r.attendance === "قيد الانتظار" ? "selected" : ""}>${isEn ? "Pending" : "قيد الانتظار"}</option>
              <option value="حضر" ${r.attendance === "حضر" ? "selected" : ""}>${isEn ? "✅ Present" : "✅ حضر"}</option>
              <option value="لم يحضر" ${r.attendance === "لم يحضر" ? "selected" : ""}>${isEn ? "❌ Absent" : "❌ لم يحضر"}</option>
            </select>
          </td>
          <td class="p-3 space-x-1 space-x-reverse">
            <button onclick="openPreviewModal(${idx})" class="bg-white hover:bg-slate-100 border border-slate-300 px-2.5 py-1 rounded-full text-xs font-bold">${isEn ? "View" : "معاينة"}</button>
            <button onclick='printOfficialPermitWindow(${JSON.stringify(r).replace(/'/g, "&#39;")})' class="bg-white hover:bg-slate-100 border border-slate-300 px-2.5 py-1 rounded-full text-xs font-bold">${isEn ? "Print A4" : "طباعة A4"}</button>
          </td>
        </tr>
      `);
    }
  });
  if (isEn) {
    translateDynamicFieldsInDOM();
  }
}

function openPreviewModal(idx) {
  const r = cachedRequests[idx];
  const v = r.visitor || {};
  const entityDisplay = r.entityType === "وزارة" ? `وزارة الكهرباء والماء (${r.companyName || r.entityDetail})` : (r.companyName || r.entityDetail);
  document.getElementById("previewModalContent").innerHTML = `
    <div class="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
      <div><span class="text-slate-500 font-bold">رقم التصريح:</span> <div class="font-black text-[#094e52]">${r.gatePassNo || "قيد الاعتماد"}</div></div>
      <div><span class="text-slate-500 font-bold">حالة الزائر:</span> <div class="font-black">${r.visitType}</div></div>
      <div><span class="text-slate-500 font-bold">الاسم:</span> <div class="font-black">${v.fullName || "-"}</div></div>
      <div><span class="text-slate-500 font-bold">الرقم المدني / الجواز:</span> <div class="font-black">${r.visitorKey}</div></div>
      <div><span class="text-slate-500 font-bold">المراقبة:</span> <div class="font-bold">${r.department}</div></div>
      <div><span class="text-slate-500 font-bold">الجهة التابعة:</span> <div class="font-bold">${entityDisplay}</div></div>
      <div class="col-span-2"><span class="text-slate-500 font-bold">المدة:</span> <span class="font-bold">من ${formatCleanDate(r.dateFrom)} إلى ${formatCleanDate(r.dateTo)}</span></div>
      <div class="col-span-2"><span class="text-slate-500 font-bold">سبب الزيارة:</span> <span class="font-bold">${r.purpose || "-"}</span></div>
    </div>
    <div class="flex flex-wrap gap-2">
      ${v.idCardUrl ? `<a href="${v.idCardUrl}" target="_blank" class="bg-teal-50 border border-teal-200 text-teal-800 px-3 py-1.5 rounded-xl text-xs font-bold">📎 عرض البطاقة المدنية / المرفق</a>` : ""}
      ${v.passportUrl ? `<a href="${v.passportUrl}" target="_blank" class="bg-amber-50 border border-amber-200 text-amber-800 px-3 py-1.5 rounded-xl text-xs font-bold">📎 عرض الجواز</a>` : ""}
      ${v.carRegUrl ? `<a href="${v.carRegUrl}" target="_blank" class="bg-indigo-50 border border-indigo-200 text-indigo-800 px-3 py-1.5 rounded-xl text-xs font-bold">📎 دفتر السيارة</a>` : ""}
      ${v.driverLicenseUrl ? `<a href="${v.driverLicenseUrl}" target="_blank" class="bg-indigo-50 border border-indigo-200 text-indigo-800 px-3 py-1.5 rounded-xl text-xs font-bold">📎 رخصة القيادة</a>` : ""}
    </div>
    <div>
      <label class="block text-xs font-extrabold text-slate-700 mb-1">تعليق الإدارة / سبب الرفض أو الاستكمال:</label>
      <textarea id="adminDecisionReason" rows="2" class="w-full border border-slate-300 rounded-xl p-3 text-sm" placeholder="اكتب السبب (إلزامي عند الرفض أو الاستكمال)..."></textarea>
    </div>
  `;
  const isSafety = currentUser.role === "SAFETY";
  document.getElementById("previewModalFooter").innerHTML = `
    <button onclick="submitDecision('${r.sheetName}', ${r.rowIndex}, '${isSafety ? "معتمد من الأمن والسلامة" : "معتمد من المراقبة"}', false)" class="btn-teal px-4 py-2 rounded-full text-xs">✓ ${isSafety ? "تم اعتماده من الأمن والسلامة (تفعيل الباركود)" : "اعتماد المراقب وإصدار الرقم"}</button>
    <button onclick="submitDecision('${r.sheetName}', ${r.rowIndex}, 'مطلوب استكمال', true)" class="bg-sky-600 text-white px-4 py-2 rounded-full text-xs font-bold">↩ طلب استكمال</button>
    <button onclick="submitDecision('${r.sheetName}', ${r.rowIndex}, 'مرفوض', true)" class="bg-rose-600 text-white px-4 py-2 rounded-full text-xs font-bold">✕ رفض الطلب</button>
    <button onclick='printOfficialPermitWindow(${JSON.stringify(r).replace(/'/g, "&#39;")})' class="bg-slate-200 text-slate-800 px-4 py-2 rounded-full text-xs font-bold">🖨️ طباعة A4</button>
  `;
  document.getElementById("previewModal").classList.remove("hidden");
}

function closePreviewModal() { document.getElementById("previewModal").classList.add("hidden"); }

async function submitDecision(sheetName, rowIndex, newStatus, requireReason) {
  const reason = (document.getElementById("adminDecisionReason")?.value || "").trim();
  if (requireReason && !reason) return alert("⚠️ يرجى كتابة سبب الرفض أو الاستكمال أولاً.");
  const res = await GatePassAPI.updateStatus(sheetName, rowIndex, reason && requireReason ? `${newStatus}: ${reason}` : newStatus);
  if (res.status === "success") { closePreviewModal(); await loadDashboardRequests(); }
}

async function changeVisitorAttendance(sheetName, rowIndex, attendance) {
  await GatePassAPI.updateAttendance(sheetName, rowIndex, attendance);
  await loadDashboardRequests();
}

function exportRequestsToExcel() {
  if (!cachedRequests.length) return alert("لا توجد بيانات للتصدير");
  const headers = ["رقم التصريح", "نوع التصريح", "الاسم", "الرقم المدني / الجواز", "جديد/تجديد", "الجهة التابعة", "المراقبة", "رقم التواصل", "من تاريخ", "إلى تاريخ", "الحالة", "حضور البوابة"];
  const rows = cachedRequests.map(r => [
    r.gatePassNo || "قيد الاعتماد", r.permitType, r.visitor?.fullName || "", r.visitorKey,
    r.visitType, r.entityType === "وزارة" ? `وزارة الكهرباء والماء (${r.companyName || r.entityDetail})` : (r.companyName || r.entityDetail),
    r.department, r.phone, formatCleanDate(r.dateFrom), formatCleanDate(r.dateTo), r.status, r.attendance || "قيد الانتظار"
  ]);
  const csv = "\uFEFF" + [headers, ...rows].map(e => e.map(c => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
  a.download = `Shuwaikh_Permits_${getTodayISO()}.csv`;
  a.click();
}

function printOfficialPermitWindow(p) {
  const v = p.visitor || {};
  const dFrom = formatCleanDate(p.dateFrom), dTo = formatCleanDate(p.dateTo);
  const cEnd = formatCleanDate(p.contractEnd);
  const createdDate = formatCleanDate(p.createdAt) || getTodayISO();
  const passNoText = p.gatePassNo || "قيد الاعتماد";
  const isDeptApproved = p.status === "معتمد من المراقبة" || p.status === "معتمد من الأمن والسلامة";
  const isSafetyApproved = p.status === "معتمد من الأمن والسلامة";
  const deptSigBase = SIGNATURE_BASES[p.department] || "sign_electrical";
  const safetySigBase = SIGNATURE_BASES["مراقبة الأمن والسلامة"];

  const isMinistry = p.entityType === "وزارة";
  const entityLabel = isMinistry ? "الجهة التابعة (اسم الإدارة):" : "اسم الشركة / الجهة :";
  const entityVal = isMinistry
    ? `وزارة الكهرباء والماء (${p.companyName || p.entityDetail || "-"})`
    : (p.companyName || p.entityDetail || "-");

  // تعديل (6): الحالة في جدول الطباعة تعبر عن (جديد / تجديد) فقط بدون العدد
  const visitStatusPrint = p.visitType === "تجديد" ? "تجديد" : "جديد";

  let mats = [];
  try { if (p.materialsDesc?.startsWith("[")) mats = JSON.parse(p.materialsDesc); } catch (e) {}

  const sigFooter = `
    <div class="footer">
      <div class="sig-block">
        <div class="sig-title-underline">مراقب القسم المختص</div>
        <div class="sig-dept-name">${p.department || ""}</div>
        <div class="sig-holder">${isDeptApproved ? `<img src="${deptSigBase}.png" class="sig-img" onerror="tryNextImg(this,'${deptSigBase}',1)" />` : ""}</div>
      </div>
      <div class="sig-block">
        <div class="sig-title-underline">رئيس قسم الأمن والسلامة</div>
        <div class="sig-holder" style="margin-top: 10px;">${isSafetyApproved ? `<img src="${safetySigBase}.png" class="sig-img" onerror="tryNextImg(this,'${safetySigBase}',1)" />` : ""}</div>
      </div>
    </div>`;

  let pagesHtml = "";
  const showPersonnel = p.permitType !== "مواد";
  const showMaterials = mats.length > 0 || p.permitType === "مواد" || p.permitType === "مواد وأفراد";

  if (showPersonnel) {
    pagesHtml += `
      <div class="a4-page">
        <div>
          <div class="header">
            <h2>محطة الشويخ لتوليد القوى الكهربائية وتقطير المياه</h2>
            <p class="en">SHUWAIKH POWER GENERATION & WATER DESALINATION STATION</p>
            <p class="sec">قسم الأمن والسلامة</p>
            <p class="en">SECURITY & SAFETY SECTION</p>
            <p class="title-ar">طلب تصريح أفراد</p>
            <p class="title-en">PERSONNEL GATEPASS REQUEST</p>
          </div>
          <table class="info-table">
            <tr><td class="lbl-ar">رقم التصريح</td><td class="val">${passNoText}</td><td class="lbl-en">Gate Pass. NO:</td></tr>
            <tr><td class="lbl-ar">${entityLabel}</td><td class="val">${entityVal}</td><td class="lbl-en">Department / Company:</td></tr>
            <tr><td class="lbl-ar">اسم ورقم العقد:</td><td class="val">${p.contractNo || "----"}</td><td class="lbl-en">Cont. NO:</td></tr>
            <tr><td class="lbl-ar">تاريخ انتهاء العقد:</td><td class="val">${cEnd !== "-" ? cEnd : "----"}</td><td class="lbl-en">Cont. start & End:</td></tr>
            <tr><td class="lbl-ar">المراقبة / القسم :</td><td class="val">${p.department || "-"}</td><td class="lbl-en">Superintendent:</td></tr>
            <tr><td class="lbl-ar">التاريخ :</td><td class="val">${createdDate}</td><td class="lbl-en">Date:</td></tr>
            <tr><td class="lbl-ar">توقيع مهندس الموقع للشركة :</td><td class="val">${p.engineerName || "-"}</td><td class="lbl-en">Site engineer signature:</td></tr>
            <tr><td class="lbl-ar">مدة التصريح :</td><td class="val">من ${dFrom} إلى ${dTo}</td><td class="lbl-en">Gate Pass Validity:</td></tr>
            <tr><td class="lbl-ar">سبب الزيارة:</td><td class="val">${p.purpose || "-"}</td><td class="lbl-en">Reason for the visit:</td></tr>
          </table>
          <div class="sub-title">أسماء الأفراد<br>PERSONNEL NAMES</div>
          <table class="data-table">
            <thead>
              <tr><th>ت</th><th>الاسم</th><th>المسمى الوظيفي</th><th>الرقم المدني</th><th>الجنسية</th><th>رقم السيارة</th><th>الحالة</th><th>تاريخ الانتهاء التصريح</th></tr>
            </thead>
            <tbody>
              <tr>
                <td>1</td><td>${v.fullName || "-"}</td><td>${v.jobTitle || "-"}</td><td>${v.civilId || v.passportNo || "-"}</td><td>${v.nationality || "-"}</td><td>${v.carPlate || "-"}</td><td>${visitStatusPrint}</td><td dir="ltr">${dTo}</td>
              </tr>
            </tbody>
          </table>
        </div>
        ${sigFooter}
      </div>`;
  }

  if (showMaterials) {
    const hasIn = mats.some(m => String(m.move).includes("IN"));
    const hasOut = mats.some(m => String(m.move).includes("OUT"));
    const natureText = mats[0]?.owner || "مواد خاصة بالوزارة";
    pagesHtml += `
      <div class="a4-page ${showPersonnel ? 'page-break' : ''}">
        <div>
          <div class="header">
            <h2>محطة الشويخ لتوليد القوى الكهربائية وتقطير المياه</h2>
            <p class="en">SHUWAIKH POWER GENERATION & WATER DESALINATION STATION</p>
            <p class="sec">قسم الأمن والسلامة</p>
            <p class="en">SECURITY & SAFETY SECTION</p>
            <p class="title-ar">طلب تصريح مواد</p>
            <p class="title-en">MATERIALS GATEPASS REQUEST</p>
          </div>
          <table class="info-table">
            <tr><td class="lbl-ar">رقم التصريح</td><td class="val">${passNoText}</td><td class="lbl-en">Gate Pass. NO:</td></tr>
            <tr><td class="lbl-ar">${entityLabel}</td><td class="val">${entityVal}</td><td class="lbl-en">Department / Company:</td></tr>
            <tr><td class="lbl-ar">اسم ورقم العقد:</td><td class="val">${p.contractNo || "----"}</td><td class="lbl-en">Cont. NO:</td></tr>
            <tr><td class="lbl-ar">تاريخ انتهاء العقد:</td><td class="val">${cEnd !== "-" ? cEnd : "----"}</td><td class="lbl-en">Cont. start & End:</td></tr>
            <tr><td class="lbl-ar">المراقبة / القسم :</td><td class="val">${p.department || "-"}</td><td class="lbl-en">Superintendent:</td></tr>
            <tr><td class="lbl-ar">التاريخ :</td><td class="val">${createdDate}</td><td class="lbl-en">Date:</td></tr>
            <tr><td class="lbl-ar">توقيع مهندس الموقع للشركة :</td><td class="val">${p.engineerName || "-"}</td><td class="lbl-en">Site engineer signature:</td></tr>
            <tr><td class="lbl-ar">مدة التصريح :</td><td class="val">من ${dFrom} إلى ${dTo}</td><td class="lbl-en">Gate Pass Validity:</td></tr>
            <tr><td class="lbl-ar">الغرض من الدخول:</td><td class="val">${p.purpose || "-"}</td><td class="lbl-en">Purpose of entry:</td></tr>
          </table>
          <div class="sub-title">قائمة المواد<br>MATERIALS LIST</div>
          <table class="data-table" style="margin-bottom:6px;">
            <tr><td style="width:55%; font-weight:bold;">صفة المواد (${natureText})</td><td style="width:20%; font-weight:bold;">${hasIn ? "✓" : ""}</td><td style="width:25%; font-weight:bold;">دخول - IN</td></tr>
            <tr><td></td><td style="font-weight:bold;">${hasOut ? "✓" : ""}</td><td style="font-weight:bold;">خروج - OUT</td></tr>
          </table>
          <table class="data-table">
            <thead>
              <tr><th rowspan="2">رقم</th><th rowspan="2">اسم المادة</th><th rowspan="2">الكمية</th><th colspan="3">بيانات المرافقين</th></tr>
              <tr><th>الاسم</th><th>الرقم المدني</th><th>رقم السيارة</th></tr>
            </thead>
            <tbody>
              ${mats.length ? mats.map((m, i) => `<tr><td>${i + 1}</td><td>${m.name || "-"} ${m.serial ? `(S/N: ${m.serial})` : ""}</td><td>${m.qty || 1}</td><td>${m.escortName || "-"}</td><td>${m.escortId || "-"}</td><td>${m.escortCar || "-"}</td></tr>`).join("") : `<tr><td colspan="6">لا توجد مواد مسجلة</td></tr>`}
            </tbody>
          </table>
        </div>
        ${sigFooter}
      </div>`;
  }

  const attachSrc = getDirectDriveImage(v.idCardUrl || v.passportUrl);
  if (attachSrc) {
    pagesHtml += `<div class="a4-page page-break image-only-page"><img src="${attachSrc}" alt="المرفقات" /></div>`;
  }

  const w = window.open("", "_blank", "width=950,height=950");
  w.document.write(`<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>تصريح ${passNoText}</title>
    <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet">
    <style>
      @page { size: A4 portrait; margin: 10mm; }
      * { box-sizing: border-box; }
      body { font-family: 'Cairo', sans-serif; margin: 0; padding: 15px 0; color: #000; background: #f1f5f9; }
      .a4-page { width: 190mm; min-height: 274mm; margin: 0 auto 12mm auto; border: 2px solid #000; padding: 12mm; display: flex; flex-direction: column; justify-content: space-between; background: #fff; }
      .header { text-align: center; margin-bottom: 10px; }
      .header h2 { margin: 0; font-size: 16px; font-weight: 800; }
      .header p { margin: 1px 0; font-weight: 700; }
      .header .en { font-size: 10px; letter-spacing: 0.3px; }
      .header .sec { font-size: 11.5px; margin-top: 3px; }
      .header .title-ar { font-size: 13px; font-weight: 800; margin-top: 5px; }
      .header .title-en { font-size: 11px; font-weight: 800; }
      table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
      .info-table td { border: 1px solid #000; padding: 4px 6px; font-size: 11px; }
      .lbl-ar { font-weight: 800; text-align: right; width: 28%; }
      .val { font-weight: 700; text-align: center; width: 44%; }
      .lbl-en { font-weight: 800; text-align: left; width: 28%; direction: ltr; }
      .sub-title { text-align: center; font-weight: 800; font-size: 12px; margin: 10px 0 6px; line-height: 1.4; }
      .data-table td, .data-table th { border: 1px solid #000; padding: 5px; font-size: 11px; text-align: center; }
      .data-table th { background: #f1f5f9; font-weight: 800; }
      .footer { display: flex; justify-content: space-between; align-items: flex-start; gap: 40px; margin-top: auto; padding: 20px 25px 5px; }
      .sig-block { text-align: center; width: 45%; }
      .sig-title-underline { font-weight: 800; font-size: 12.5px; border-bottom: 1.5px solid #000; padding-bottom: 2px; display: inline-block; }
      .sig-dept-name { font-weight: 800; font-size: 12px; margin: 6px 0 4px; color: #0f172a; }
      .sig-holder { min-height: 60px; display: flex; align-items: flex-start; justify-content: center; margin-top: 2px; }
      .sig-img { max-height: 70px; max-width: 170px; object-fit: contain; mix-blend-mode: multiply; }
      .image-only-page { justify-content: center; align-items: center; }
      .image-only-page img { max-width: 100%; max-height: 245mm; object-fit: contain; display: block; margin: 0 auto; }
      .page-break { page-break-before: always; }
      .no-print { text-align: center; margin-bottom: 12px; }
      @media print { body { margin: 0; padding: 0; background: #fff; } .a4-page { margin: 0 auto; page-break-inside: avoid; } .no-print { display: none; } }
    </style></head><body>
    <div class="no-print"><button onclick="window.print()" style="background:linear-gradient(135deg,#18b4ba,#094e52);color:#fff;border:none;padding:10px 26px;border-radius:999px;font-family:'Cairo';font-weight:bold;cursor:pointer;">🖨️ طباعة / حفظ PDF</button></div>
    ${pagesHtml}
    <script>const exts=["png","jpg","jpeg","webp"];function tryNextImg(el,base,idx){if(idx>=exts.length){el.style.display="none";return;}el.onerror=function(){tryNextImg(el,base,idx+1);};el.src=base+"."+exts[idx];}window.onload=function(){setTimeout(function(){window.print();},900);};<\/script>
    </body></html>`);
  w.document.close();
}

window.addEventListener("DOMContentLoaded", () => {
  setupDateConstraints();
  if (document.getElementById("engineerName")) document.getElementById("engineerName").required = false;
  if (document.getElementById("contractNo")) document.getElementById("contractNo").required = false;
  if (document.getElementById("contractEnd")) document.getElementById("contractEnd").required = false;
  const q = new URLSearchParams(window.location.search).get("query");
  if (q) { document.getElementById("querySearchInput").value = q; showSection("querySection"); executePermitQuery(); }
});


// ===== قائمة الثلاث خطوط (Hamburger Dropdown Menu) =====
function toggleNavMenu(event) {
  if (event) event.stopPropagation();
  const menu = document.getElementById("navDropdownMenu");
  if (menu) menu.classList.toggle("hidden");
}
function closeNavMenu() {
  const menu = document.getElementById("navDropdownMenu");
  if (menu) menu.classList.add("hidden");
}
function navTo(sectionId) {
  closeNavMenu();
  showSection(sectionId);
}
document.addEventListener("click", (e) => {
  const menu = document.getElementById("navDropdownMenu");
  const btn = document.getElementById("navMenuBtn");
  if (menu && !menu.classList.contains("hidden") && !menu.contains(e.target) && e.target !== btn) {
    menu.classList.add("hidden");
  }
});

// ===== نظام المصادقة عبر تطبيق هويتي (صفحة واحدة بجميع الحالات) =====

let selectedVisitorCategory = "resident"; // "resident" | "foreign"

function tryNextHawiyatiExt(imgEl) {
  const exts = ["jpg", "jpeg", "png", "webp", "JPG", "JPEG", "PNG"];
  const idx = parseInt(imgEl.dataset.extIdx || "0", 10) + 1;
  imgEl.dataset.extIdx = idx;
  if (idx >= exts.length) {
    imgEl.style.display = "none";
    document.getElementById("hawiyatiFallbackIcon")?.classList.remove("hidden");
    return;
  }
  imgEl.src = `hawiyati.${exts[idx]}`;
}

function openCategorySelection() {
  closeNavMenu();
  showSection("categorySection");
}

function selectVisitorCategory(cat) {
  selectedVisitorCategory = cat; // "resident" or "foreign"
  startHawiyatiAuth("request");
}

let hawiyatiTarget = "request";
let hawiyatiVerifiedCivilId = "";
let hawiyatiTimerInterval = null;
let hawiyatiSimTimeout = null;

function resetHawiyatiUI() {
  clearInterval(hawiyatiTimerInterval);
  clearTimeout(hawiyatiSimTimeout);
  const sendBtn = document.getElementById("hawiyatiSendBtn");
  const waitBox = document.getElementById("hawiyatiWaitingBox");
  const errBox = document.getElementById("hawiyatiErrorBox");
  const okBox = document.getElementById("hawiyatiSuccessBox");
  const idInput = document.getElementById("hawiyatiCivilId");
  if (sendBtn) sendBtn.classList.remove("hidden");
  if (waitBox) waitBox.classList.add("hidden");
  if (errBox) errBox.classList.add("hidden");
  if (okBox) okBox.classList.add("hidden");
  if (idInput) idInput.disabled = false;
}

function startHawiyatiAuth(target, prefillId = "") {
  hawiyatiTarget = target || "request";
  closeNavMenu();
  resetHawiyatiUI();
  const idInput = document.getElementById("hawiyatiCivilId");
  if (idInput) idInput.value = prefillId || "";
  const sub = document.getElementById("hawiyatiSubtitle");
  const lbl = document.getElementById("hawiyatiIdLabel");
  if (sub && lbl) {
    if (target === "query") {
      sub.textContent = "يرجى إدخال الرقم المدني وإتمام المصادقة عبر تطبيق هويتي للاستعلام عن التصاريح";
      lbl.textContent = "الرقم المدني (12 رقم) *";
    } else if (selectedVisitorCategory === "foreign") {
      sub.textContent = "فئة زوار أجانب: يرجى المصادقة بالرقم المدني للكفيل أو صاحب الشركة عبر تطبيق هويتي";
      lbl.textContent = "الرقم المدني للكفيل / صاحب الشركة (12 رقم) *";
    } else {
      sub.textContent = "فئة مواطنين ومقيمين: يرجى المصادقة بالرقم المدني لمقدم الطلب عبر تطبيق هويتي";
      lbl.textContent = "الرقم المدني لمقدم الطلب (12 رقم) *";
    }
  }
  showSection("hawiyatiSection");
}

function sendHawiyatiRequest() {
  const idInput = document.getElementById("hawiyatiCivilId");
  const civilId = (idInput?.value || "").trim();
  if (!/^[0-9]{12}$/.test(civilId)) {
    alert(currentLang === "en" ? "⚠️ Please enter a valid 12-digit Civil ID." : "⚠️ يرجى إدخال رقم مدني صحيح مكون من 12 رقماً.");
    return;
  }
  hawiyatiVerifiedCivilId = civilId;
  idInput.disabled = true;
  document.getElementById("hawiyatiSendBtn")?.classList.add("hidden");
  document.getElementById("hawiyatiErrorBox")?.classList.add("hidden");
  document.getElementById("hawiyatiSuccessBox")?.classList.add("hidden");
  document.getElementById("hawiyatiWaitingBox")?.classList.remove("hidden");

  // عداد تنازلي دقيقتين (02:00)
  let remaining = 120;
  const timerEl = document.getElementById("hawiyatiTimer");
  const updateTimer = () => {
    const mins = String(Math.floor(remaining / 60)).padStart(2, "0");
    const secs = String(remaining % 60).padStart(2, "0");
    if (timerEl) timerEl.textContent = `${mins}:${secs}`;
  };
  updateTimer();

  clearInterval(hawiyatiTimerInterval);
  hawiyatiTimerInterval = setInterval(() => {
    remaining--;
    updateTimer();
    if (remaining <= 0) {
      clearInterval(hawiyatiTimerInterval);
      showHawiyatiFailure();
    }
  }, 1000);

  // محاكاة الموافقة (تُستبدل لاحقاً بربط API الرسمي لهويتي PACI)
  clearTimeout(hawiyatiSimTimeout);
  hawiyatiSimTimeout = setTimeout(() => {
    clearInterval(hawiyatiTimerInterval);
    showHawiyatiSuccess();
  }, 3000);
}

function showHawiyatiSuccess() {
  document.getElementById("hawiyatiWaitingBox")?.classList.add("hidden");
  document.getElementById("hawiyatiErrorBox")?.classList.add("hidden");
  document.getElementById("hawiyatiSuccessBox")?.classList.remove("hidden");
}

function showHawiyatiFailure() {
  document.getElementById("hawiyatiWaitingBox")?.classList.add("hidden");
  document.getElementById("hawiyatiSuccessBox")?.classList.add("hidden");
  document.getElementById("hawiyatiErrorBox")?.classList.remove("hidden");
}

function cancelHawiyatiRequest() {
  resetHawiyatiUI();
}

function retryHawiyatiRequest() {
  resetHawiyatiUI();
  sendHawiyatiRequest();
}

function continueAfterHawiyati() {
  if (hawiyatiTarget === "query") {
    const qInput = document.getElementById("querySearchInput");
    if (qInput) qInput.value = hawiyatiVerifiedCivilId;
    showSection("querySection");
    executePermitQuery();
  } else {
    // reset visitor cards so card #1 reflects the selected category cleanly
    const vc = document.getElementById("visitorsContainer");
    if (vc) vc.innerHTML = "";
    visitorCounter = 0;
    const isForeign = selectedVisitorCategory === "foreign";
    const spWrap = document.getElementById("sponsorSectionWrapper");
    if (spWrap) spWrap.classList.toggle("hidden", !isForeign);
    const spId = document.getElementById("sponsorCivilId");
    if (spId) spId.value = isForeign ? hawiyatiVerifiedCivilId : "";
    showSection("requestSection");
  }
}
