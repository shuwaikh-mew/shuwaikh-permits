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

// === إضافات الأمان وتجربة المستخدم ===
const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024; // 5MB كحد أقصى للمرفقات

function showToast(message, type = "info") {
  let container = document.getElementById("toastContainer");
  if (!container) {
    container = document.createElement("div");
    container.id = "toastContainer";
    container.className = "fixed top-4 left-1/2 -translate-x-1/2 z-[9999] flex flex-col gap-2 w-[92%] max-w-md pointer-events-none";
    document.body.appendChild(container);
  }
  const colorMap = {
    success: "bg-emerald-700 text-white border-emerald-500",
    error: "bg-rose-700 text-white border-rose-500",
    warning: "bg-amber-600 text-white border-amber-400",
    info: "bg-[#094e52] text-white border-[#18b4ba]"
  };
  const toast = document.createElement("div");
  toast.className = `${colorMap[type] || colorMap.info} border px-4 py-3 rounded-2xl shadow-lg text-xs font-extrabold text-center transition-all duration-300 pointer-events-auto`;
  toast.textContent = String(message || "");
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateY(-8px)";
    setTimeout(() => toast.remove(), 300);
  }, 3800);
}

function validateFileSize(file) {
  if (!file) return true;
  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    showToast(
      currentLang === "en"
        ? `⚠️ File "${file.name}" exceeds 5MB limit.`
        : `⚠️ حجم الملف "${file.name}" يتجاوز الحد المسموح (5MB).`,
      "warning"
    );
    return false;
  }
  return true;
}

function sanitizeCsvCell(val) {
  let s = String(val ?? "").replace(/"/g, '""');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s}"`;
}

// توليد QR Code محلياً داخل المتصفح (بدون إرسال الرقم المدني لموقع خارجي)
function renderLocalQR(containerEl, textData, size = 96) {
  if (!containerEl) return;
  containerEl.innerHTML = "";
  if (typeof QRCode !== "undefined") {
    new QRCode(containerEl, {
      text: String(textData || ""),
      width: size,
      height: size,
      colorDark: "#094e52",
      colorLight: "#ffffff",
      correctLevel: QRCode.CorrectLevel.M
    });
  } else {
    containerEl.innerHTML = `<div class="text-[10px] font-bold text-slate-500 p-2">QR Local</div>`;
  }
}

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
      showToast(currentLang === "en" ? "⚠️ Cannot select a past date before today." : "⚠️ لا يمكن اختيار تاريخ قديم قبل تاريخ اليوم.", "warning");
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
      showToast(currentLang === "en" ? "⚠️ End date must be on or after start date." : "⚠️ تاريخ (إلى) يجب أن يكون بعد أو مساوياً لتاريخ (من).", "warning");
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
    if (!validateFileSize(inp.files[0])) {
      inp.value = "";
      lbl.textContent = "";
      return;
    }
    lbl.textContent = currentLang === "en"
      ? `✓ Selected: ${inp.files[0].name}`
      : `✓ تم اختيار: ${inp.files[0].name}`;
  }
}

function handlePersonalPhotoUpload(event, idx) {
  const file = event.target?.files?.[0] || document.getElementById(`personalPhotoFile_${idx}`)?.files?.[0];
  if (!file) return;
  if (!validateFileSize(file)) {
    if (event.target) event.target.value = "";
    return;
  }
  markFileSelected(`personalPhotoFile_${idx}`);
  const previewEl = document.getElementById(`personalPhotoPreview_${idx}`);
  const reader = new FileReader();
  reader.onload = function (e) {
    const rawBase64 = e.target.result;
    document.getElementById(`personalPhotoBase64_${idx}`).value = rawBase64;
    if (previewEl) {
      previewEl.src = rawBase64;
      previewEl.classList.remove("hidden");
    }
  };
  reader.readAsDataURL(file);
}

// قواميس الترجمة الشاملة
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
  } catch (e) {}
  return clean;
}

function escapeHtmlAttr(str) {
  return String(str ?? "")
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

  const sectionTextDict = {
    "بيانات الأفراد الزائرين": "Visitors Information",
    "قائمة المواد والمعدات": "Materials & Equipment List",
    "+ إضافة شخص آخر": "+ Add Another Person",
    "+ إضافة مادة / معدة": "+ Add Material / Equipment",
    "عودة للرئيسية": "Back to Home",
    "📥 تصدير Excel": "📥 Export Excel",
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

  document.querySelectorAll("select option").forEach(opt => {
    const raw = opt.dataset.ar || opt.textContent.trim();
    if (!opt.dataset.ar && (AR_EN_OPTIONS_MAP[raw] || AR_EN_DEPT_MAP[raw])) opt.dataset.ar = raw;
    const arText = opt.dataset.ar;
    if (arText && AR_EN_OPTIONS_MAP[arText]) opt.textContent = isEn ? AR_EN_OPTIONS_MAP[arText] : arText;
    else if (arText && AR_EN_DEPT_MAP[arText]) opt.textContent = isEn ? AR_EN_DEPT_MAP[arText] : arText;
  });

  const labelDict = {
    "نوع التصريح *": "Permit Type *",
    "الجهة التابع لها *": "Entity Type *",
    "المراقبة / القسم المختص *": "Department / Section *",
    "اسم الشركة *": "Company Name *",
    "اسم ورقم العقد": "Contract Name & No",
    "تاريخ انتهاء العقد": "Contract End Date",
    "اسم الإدارة التابعة بالوزارة *": "Ministry Department Name *",
    "مهندس الموقع / المسؤول": "Site Engineer / Contact",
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
    "الصورة الشخصية (إلزامية) *": "Personal Photo (Required) *",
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
    if (arText && labelDict[arText]) lbl.textContent = isEn ? labelDict[arText] : arText;
  });

  document.querySelectorAll(".attach-btn span").forEach(sp => {
    const txt = sp.textContent.trim();
    if (txt === "اختيار الملف" || txt === "Choose File") sp.textContent = isEn ? "Choose File" : "اختيار الملف";
  });

  syncDeptTableHeaders();
  if (currentUser && cachedRequests.length) filterDashboardTable();
}

function showSection(sectionId) {
  ["homeSection", "requestSection", "querySection", "loginSection", "deptDashboardSection", "safetyDashboardSection"]
    .forEach(id => document.getElementById(id)?.classList.add("hidden"));
  document.getElementById(sectionId)?.classList.remove("hidden");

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
  const minEl = document.getElementById("ministryEntity");
  if (compEl) compEl.required = isCompany;
  if (minEl) minEl.required = !isCompany;
}

function togglePermitTypeFields() {
  const permitType = document.getElementById("permitTypeSelect").value;
  document.getElementById("visitorsSectionWrapper").classList.toggle("hidden", permitType === "مواد");
  document.getElementById("materialsSectionWrapper").classList.toggle("hidden", permitType === "أفراد");
}

function addVisitorCard() {
  visitorCounter++;
  const idx = visitorCounter;
  const photoNote = currentLang === "en"
    ? "⚠️ Important: Upload a clear, official personal headshot photo (NOT a photo of your Civil ID card)."
    : "⚠️ تنويه هام: الصورة الشخصية تختلف عن صورة البطاقة المدنية، ويجب أن تكون صورة وجه شخصية واضحة ورسمية.";
  const html = `
    <div id="visitorCard_${idx}" class="border border-[#c5dedd] rounded-2xl p-5 bg-white space-y-4">
      <div class="flex items-center justify-between border-b border-slate-100 pb-2">
        <div class="flex items-center gap-3">
          <span class="font-extrabold text-[#094e52] text-sm">${currentLang === "en" ? `Visitor #${idx}` : `فرد #${idx}`}</span>
          <span id="visitBadge_${idx}" class="hidden text-xs font-bold px-3 py-1 rounded-full"></span>
        </div>
        ${idx > 1 ? `<button type="button" onclick="document.getElementById('visitorCard_${idx}').remove()" class="text-rose-600 text-xs font-bold">${currentLang === "en" ? "✕ Delete" : "✕ حذف"}</button>` : ""}
      </div>
      <div class="grid md:grid-cols-3 gap-4">
        <div><label class="block text-xs font-bold text-slate-700 mb-1">${currentLang === "en" ? "Full Name *" : "الاسم الكامل *"}</label><input type="text" id="fullName_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
        <div><label class="block text-xs font-bold text-slate-700 mb-1">${currentLang === "en" ? "Civil ID (12 digits)" : "الرقم المدني (12 رقم)"}</label><input type="text" id="civilId_${idx}" maxlength="12" oninput="this.value=this.value.replace(/[^0-9]/g,''); toggleSmartAttachments(${idx})" onblur="handleVisitorLookup(${idx},'civil')" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
        <div><label class="block text-xs font-bold text-slate-700 mb-1">${currentLang === "en" ? "Passport No (Foreigners)" : "رقم الجواز (للزوار الأجانب)"}</label><input type="text" id="passportNo_${idx}" oninput="toggleSmartAttachments(${idx})" onblur="handleVisitorLookup(${idx},'passport')" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
      </div>
      <div class="grid md:grid-cols-3 gap-4">
        <div><label class="block text-xs font-bold text-slate-700 mb-1">${currentLang === "en" ? "Job Title *" : "المسمى الوظيفي *"}</label><input type="text" id="jobTitle_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
        <div><label class="block text-xs font-bold text-slate-700 mb-1">${currentLang === "en" ? "Nationality *" : "الجنسية *"}</label><input type="text" id="nationality_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
        <div><label class="block text-xs font-bold text-slate-700 mb-1">${currentLang === "en" ? "Car Plate No" : "رقم السيارة"}</label><input type="text" id="carPlate_${idx}" oninput="toggleSmartAttachments(${idx})" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
      </div>

      <!-- حقل الصورة الشخصية الإلزامي مع التنبيه الرسمي -->
      <div class="bg-sky-50/80 p-3.5 rounded-xl border-2 border-sky-200 flex flex-wrap items-center justify-between gap-4">
        <div class="flex-grow space-y-1">
          ${createDualAttachHTML(`personalPhotoFile_${idx}`, "الصورة الشخصية (إلزامية) *", "image/*", `handlePersonalPhotoUpload(event, ${idx})`)}
          <p class="text-[11px] font-bold text-sky-900 leading-relaxed">${photoNote}</p>
        </div>
        <img id="personalPhotoPreview_${idx}" class="hidden w-16 h-20 object-cover rounded-xl border-2 border-[#0d8a92] bg-white shadow-sm" alt="الصورة الشخصية" />
      </div>

      <div id="civilAttachBox_${idx}" class="hidden bg-[#f4fafa] p-3 rounded-xl border border-[#18b4ba] flex items-center justify-between gap-4">
        <div class="flex-grow">
          ${createDualAttachHTML(`idCardFile_${idx}`, "صورة البطاقة المدنية (أو لقطة شاشة من هويتي) *", "image/*", `handleIdCardUpload(event, ${idx})`)}
          <div id="aiStatus_${idx}" class="text-[11px] font-bold text-teal-700 mt-1"></div>
        </div>
        <img id="aiPhotoPreview_${idx}" class="hidden w-14 h-16 object-contain rounded-lg border-2 border-[#0d8a92] bg-white" alt="صورة البطاقة" />
      </div>
      <div id="passportAttachBox_${idx}" class="hidden grid md:grid-cols-2 gap-4 bg-amber-50/70 p-3 rounded-xl border border-amber-200">
        ${createDualAttachHTML(`passportFile_${idx}`, "صورة الجواز *", "image/*,.pdf", `markFileSelected('passportFile_${idx}')`)}
        ${createDualAttachHTML(`visaFile_${idx}`, "صورة الفيزا / سمة الدخول", "image/*,.pdf", `markFileSelected('visaFile_${idx}')`)}
      </div>
      <div id="carAttachBox_${idx}" class="hidden grid md:grid-cols-2 gap-4 bg-indigo-50/60 p-3 rounded-xl border border-indigo-200">
        ${createDualAttachHTML(`carRegFile_${idx}`, "دفتر السيارة *", "image/*,.pdf", `markFileSelected('carRegFile_${idx}')`)}
        ${createDualAttachHTML(`licenseFile_${idx}`, "رخصة القيادة *", "image/*,.pdf", `markFileSelected('licenseFile_${idx}')`)}
      </div>
      <input type="hidden" id="idCardBase64_${idx}" /><input type="hidden" id="personalPhotoBase64_${idx}" /><input type="hidden" id="isRenewal_${idx}" value="false" />
    </div>
  `;
  document.getElementById("visitorsContainer").insertAdjacentHTML("beforeend", html);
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
    const validPermit = (res.permits || []).find(p => p.status === "معتمد من الأمن والسلامة" && formatCleanDate(p.dateTo) >= today);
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
  if (!validateFileSize(file)) { if (event.target) event.target.value = ""; return; }
  markFileSelected(`idCardFile_${idx}`);
  const previewEl = document.getElementById(`aiPhotoPreview_${idx}`);
  const statusEl = document.getElementById(`aiStatus_${idx}`);
  const reader = new FileReader();
  reader.onload = function (e) {
    const rawBase64 = e.target.result;
    document.getElementById(`idCardBase64_${idx}`).value = rawBase64;
    if (previewEl) { previewEl.src = rawBase64; previewEl.classList.remove("hidden"); }
    if (statusEl) statusEl.textContent = "✅ تم إرفاق صورة البطاقة المدنية بنجاح";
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
  if (modal && msgEl) { msgEl.textContent = msg; modal.classList.remove("hidden"); }
  else { showToast("✅ " + msg, "success"); showSection("homeSection"); }
}
function closeSuccessModal() {
  document.getElementById("successModal")?.classList.add("hidden");
  showSection("homeSection");
}

async function handlePermitSubmit(event) {
  event.preventDefault();
  const phoneVal = document.getElementById("phone")?.value.trim() || "";
  if (phoneVal && !/^[0-9]{8}$/.test(phoneVal)) return showToast(currentLang === "en" ? "⚠️ Phone number must be 8 digits only." : "⚠️ رقم الهاتف يجب أن يكون 8 أرقام فقط.", "warning");

  const today = getTodayISO();
  const dateFromVal = document.getElementById("dateFrom").value;
  const dateToVal = document.getElementById("dateTo").value;
  if (!dateFromVal || !dateToVal) return showToast("⚠️ يرجى تحديد تاريخ بداية ونهاية التصريح.", "warning");
  if (dateFromVal < today) return showToast("⚠️ لا يمكن إنشاء تصريح بتاريخ قديم قبل اليوم.", "warning");
  if (dateToVal < dateFromVal) return showToast("⚠️ تاريخ (إلى) يجب أن يكون بعد أو مساوياً لتاريخ (من).", "warning");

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
        return showToast("⚠️ المرافق ليس لديه تصريح دخول ساري. يرجى تحويل نوع التصريح إلى (تصريح أفراد ومواد معاً).", "warning");
      }
      if (!matFile?.files?.length) return showToast(`⚠️ يرجى إرفاق صورة المادة (${name}) أولاً.`, "warning");
      if (escortCar) {
        const regF = document.getElementById(`matCarRegFile_${idx}`);
        const licF = document.getElementById(`matLicenseFile_${idx}`);
        if (!regF?.files?.length || !licF?.files?.length) return showToast("⚠️ عند إدخال رقم سيارة المرافق، يجب إرفاق دفتر السيارة ورخصة القيادة.", "warning");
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
        return showToast("⚠️ يرجى إضافة فرد واحد على الأقل.", "warning");
      }
      for (const card of visitorCards) {
        const idx = card.id.split("_")[1];
        const civilId = document.getElementById(`civilId_${idx}`).value.trim();
        const passportNo = document.getElementById(`passportNo_${idx}`).value.trim();
        const idCardB64 = document.getElementById(`idCardBase64_${idx}`).value;
        const personalPhotoB64 = document.getElementById(`personalPhotoBase64_${idx}`).value;
        const passportFileEl = document.getElementById(`passportFile_${idx}`);

        if (!civilId && !passportNo) {
          btn.disabled = false; btn.textContent = currentLang === "en" ? "Submit Request for Approval" : "إرسال الطلب للمراجعة والاعتماد";
          return showToast(`⚠️ فرد #${idx}: يجب إدخال الرقم المدني أو رقم الجواز على الأقل.`, "warning");
        }
        if (!personalPhotoB64) {
          btn.disabled = false; btn.textContent = currentLang === "en" ? "Submit Request for Approval" : "إرسال الطلب للمراجعة والاعتماد";
          return showToast(
            currentLang === "en"
              ? `⚠️ Visitor #${idx}: Please upload a clear, official personal photo (NOT the Civil ID).`
              : `⚠️ فرد #${idx}: الصورة الشخصية إلزامية! يرجى إرفاق صورة شخصية واضحة ورسمية (وليست صورة البطاقة المدنية).`,
            "warning"
          );
        }
        if (civilId && !idCardB64) {
          btn.disabled = false; btn.textContent = currentLang === "en" ? "Submit Request for Approval" : "إرسال الطلب للمراجعة والاعتماد";
          return showToast(`⚠️ فرد #${idx}: يرجى إرفاق صورة البطاقة المدنية.`, "warning");
        }
        if (passportNo && !passportFileEl?.files?.length) {
          btn.disabled = false; btn.textContent = currentLang === "en" ? "Submit Request for Approval" : "إرسال الطلب للمراجعة والاعتماد";
          return showToast(`⚠️ فرد #${idx}: يرجى إرفاق صورة الجواز.`, "warning");
        }
        visitors.push({
          civilId, passportNo,
          fullName: document.getElementById(`fullName_${idx}`).value.trim(),
          nationality: document.getElementById(`nationality_${idx}`).value.trim(),
          jobTitle: document.getElementById(`jobTitle_${idx}`).value.trim(),
          carPlate: document.getElementById(`carPlate_${idx}`).value.trim(),
          phone: phoneVal,
          idCardBase64: idCardB64,
          photoBase64: personalPhotoB64,
          passportBase64: await fileToBase64(passportFileEl),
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
    const res = await GatePassAPI.submitRequest({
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
    } else showToast("حدث خطأ: " + res.message, "error");
  } catch (err) {
    showToast("تعذر الاتصال بقاعدة البيانات: " + err.message, "error");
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

function sharePermitLink(id) {
  const url = `${window.location.href.split("?")[0]}?query=${encodeURIComponent(id)}`;
  navigator.clipboard.writeText(url).then(() => showToast(currentLang === "en" ? "✅ Smart permit link copied!" : "✅ تم نسخ رابط التصريح الذكي!", "success"));
}

function quickQueryFromHome() {
  const val = document.getElementById("homeQuickQueryInput").value.trim();
  if (!val) return showToast("يرجى إدخال الرقم المدني أو رقم الجواز.", "warning");
  document.getElementById("querySearchInput").value = val;
  showSection("querySection");
  executePermitQuery();
}

async function executePermitQuery() {
  const id = document.getElementById("querySearchInput").value.trim();
  if (!id) return showToast(currentLang === "en" ? "Please enter Civil ID or Passport No." : "يرجى إدخال الرقم المدني أو رقم الجواز.", "warning");
  const container = document.getElementById("queryResultsContainer");
  const isEn = currentLang === "en";
  container.innerHTML = `<div class="soft-card p-6 text-center font-bold text-slate-500">${isEn ? "⏳ Checking permit status..." : "⏳ جاري التحقق من حالة التصريح..."}</div>`;

  try {
    const res = await GatePassAPI.queryPermit(id);
    if (res.status !== "success" || !res.permits?.length) {
      container.innerHTML = `<div class="soft-card p-6 text-center font-bold text-rose-700">${isEn ? "❌ No permits found for this ID." : "❌ لا توجد تصاريح مسجلة لهذا الرقم."}</div>`;
      return;
    }

    const today = getTodayISO();
    const activePermits = res.permits.filter(p => formatCleanDate(p.dateTo) >= today);
    const p = activePermits.length > 0 ? activePermits[0] : res.permits[0];
    window._lastQueriedPermit = p;

    container.innerHTML = "";
    const baseUrl = window.location.href.split("?")[0];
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

    let mats = [];
    try { if (p.materialsDesc?.startsWith("[")) mats = JSON.parse(p.materialsDesc); } catch (e) {}

    const rawVisitorId = p.visitor?.civilId || p.visitor?.passportNo || id;
    const photoUrl = getDirectDriveImage(p.visitor?.photoUrl);
    const avatarHtml = photoUrl
      ? `<img src="${escapeHtmlAttr(photoUrl)}" class="w-24 h-24 mx-auto rounded-full object-cover border-2 border-[#0d8a92] shadow-sm" alt="Photo" />`
      : `<div class="w-24 h-24 mx-auto rounded-full bg-[#f0f9f9] border-2 border-[#b8dadb] flex items-center justify-center"><svg class="w-12 h-12 text-[#094e52]" fill="none" stroke="currentColor" stroke-width="1.6" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z"/></svg></div>`;

    const entityText = p.entityType === "وزارة"
      ? `${isEn ? "MEW" : "وزارة الكهرباء والماء"} (${p.companyName || p.entityDetail})`
      : (p.companyName || p.entityDetail);
    const deptText = translateDeptName(p.department, isEn);

    container.insertAdjacentHTML("beforeend", `
      <div class="max-w-md mx-auto space-y-4">
        <div class="flex items-center justify-center gap-3 py-3 px-2">
          <img src="logo2.jpeg" onerror="tryNextLogoExt(this)" class="h-14 w-auto object-contain" alt="شعار الوزارة" />
          <div class="text-right">
            <div class="text-base font-black text-[#094e52] leading-tight">وزارة الكهرباء والماء والطاقة المتجددة</div>
            <div class="text-[11px] font-bold text-[#0f6b70] leading-tight">Ministry of Electricity & Water & Renewable Energy</div>
            <div class="text-[10px] font-semibold text-slate-600 leading-tight mt-0.5">دولة الكويت | State of Kuwait</div>
          </div>
        </div>
        <div class="space-y-4">
          <div class="${bannerBg} text-white rounded-2xl text-center py-4 px-4 shadow-sm space-y-1">
            <div class="text-xs font-extrabold tracking-wide opacity-95" dir="ltr">${isEn ? "Gate Pass:" : "رقم التصريح:"} ${escapeHtmlAttr(p.gatePassNo || (isEn ? "Pending" : "قيد الاعتماد"))}</div>
            <div class="text-base font-black">${escapeHtmlAttr(bannerTitle)}</div>
            <div class="text-[11px] font-semibold opacity-95">${escapeHtmlAttr(bannerSub)}</div>
          </div>
          <div class="border border-slate-200 rounded-2xl p-4 bg-slate-50/70 space-y-2 text-xs">
            <div class="flex justify-between gap-2"><span class="text-slate-500 font-bold">${isEn ? "Company / Entity:" : "الشركة / الجهة:"}</span><span class="font-extrabold text-slate-900 text-left">${escapeHtmlAttr(entityText)}</span></div>
            <div class="flex justify-between gap-2"><span class="text-slate-500 font-bold">${isEn ? "Department:" : "القسم المختص:"}</span><span class="font-extrabold text-slate-900 text-left">${escapeHtmlAttr(deptText)}</span></div>
            <div class="flex justify-between gap-2"><span class="text-slate-500 font-bold">${isEn ? "Validity Period:" : "فترة الصلاحية:"}</span><span class="font-extrabold text-slate-900 text-left" dir="ltr">${dFrom} → ${dTo}</span></div>
            <div class="flex justify-between gap-2"><span class="text-slate-500 font-bold">${isEn ? "Purpose:" : "الغرض:"}</span><span class="font-extrabold text-slate-900 text-left">${escapeHtmlAttr(p.purpose || "-")}</span></div>
          </div>
          <div class="border border-slate-200 rounded-2xl p-5 bg-white text-center space-y-2.5 shadow-sm">
            ${avatarHtml}
            <div class="text-lg font-black text-slate-900">${escapeHtmlAttr(p.visitor?.fullName || id)}</div>
            <div class="text-xs font-extrabold text-[#0d8a92]">${isEn ? "Civil ID / Passport:" : "الرقم المدني:"} ${escapeHtmlAttr(rawVisitorId)}</div>
            <div class="text-[11px] font-bold text-slate-500">${isEn ? "Job:" : "الوظيفة:"} ${escapeHtmlAttr(p.visitor?.jobTitle || "-")} | ${isEn ? "Nationality:" : "الجنسية:"} ${escapeHtmlAttr(p.visitor?.nationality || "-")}</div>
            <div class="text-[11px] font-bold text-slate-500">${isEn ? "Car Plate:" : "رقم السيارة:"} ${escapeHtmlAttr(p.visitor?.carPlate || (isEn ? "No Vehicle" : "بدون سيارة"))}</div>
            ${isSafetyApproved ? `<div class="pt-2"><div id="queryLocalQr" class="qr-local-box inline-block p-2 border border-slate-200 rounded-xl bg-white"></div></div>` : ""}
          </div>
          <div class="grid ${isSafetyApproved ? "grid-cols-2" : "grid-cols-1"} gap-2 pt-1">
            ${isSafetyApproved ? `<button onclick="sharePermitLink('${escapeHtmlAttr(id)}')" class="bg-[#0d8a92] hover:bg-[#094e52] text-white font-extrabold py-2.5 rounded-2xl text-xs transition">${isEn ? "🔗 Share Pass" : "🔗 مشاركة التصريح"}</button>` : ""}
            <button onclick="printOfficialPermitWindow(window._lastQueriedPermit)" class="bg-[#d7f0ee] hover:bg-[#bce5e2] text-[#094e52] font-extrabold py-2.5 rounded-2xl text-xs transition">${isEn ? "📄 View Official Form (A4)" : "📄 عرض الاستمارة الرسمية (A4)"}</button>
          </div>
        </div>
      </div>
    `);

    if (isSafetyApproved) {
      renderLocalQR(document.getElementById("queryLocalQr"), `${baseUrl}?query=${encodeURIComponent(id)}`, 100);
    }
  } catch (err) {
    container.innerHTML = `<div class="soft-card p-6 text-center font-bold text-rose-600">⚠️ تعذر الاتصال بقاعدة البيانات: ${escapeHtmlAttr(err.message)}</div>`;
  }
}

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
    window._historyPermitsCache = list;
    if (!list.length) {
      content.innerHTML = `<div class="p-4 text-center text-slate-400 font-bold">${isEn ? "No previous permits found." : "لا توجد تصاريح سابقة مسجلة."}</div>`;
      return;
    }
    content.innerHTML = list.map((p, i) => `
      <div class="border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
        <div class="space-y-1">
          <div class="font-black text-[#094e52]">${escapeHtmlAttr(p.gatePassNo || (isEn ? "No Number" : "بدون رقم"))} — ${escapeHtmlAttr(p.permitType)}</div>
          <div class="text-xs font-bold text-slate-600">${escapeHtmlAttr(translateDeptName(p.department, isEn))} | ${isEn ? "From" : "من"} ${formatCleanDate(p.dateFrom)} ${isEn ? "to" : "إلى"} ${formatCleanDate(p.dateTo)}</div>
          <span class="text-[11px] font-bold text-slate-500">${isEn ? "Status:" : "الحالة:"} ${escapeHtmlAttr(translateStatusText(p.status, isEn))}</span>
        </div>
        <button onclick="printOfficialPermitWindow(window._historyPermitsCache[${i}])" class="btn-teal px-3 py-1 rounded-full text-xs">${isEn ? "Print A4" : "طباعة A4"}</button>
      </div>
    `).join("");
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
    const res = await GatePassAPI.login(
      document.getElementById("loginUsername").value.trim(),
      document.getElementById("loginPassword").value.trim()
    );
    if (res?.status === "success") {
      currentUser = res.user;
      if (res.token && typeof GatePassAPI.setSessionToken === "function") GatePassAPI.setSessionToken(res.token);
      document.getElementById("navLoginBtn").classList.add("hidden");
      document.getElementById("navLogoutBtn").classList.remove("hidden");
      const badge = document.getElementById("navUserBadge");
      badge.classList.remove("hidden");
      badge.textContent = currentLang === "en" ? `👤 User: ${translateDeptName(currentUser.department, true)}` : `👤 مستخدم: ${currentUser.department}`;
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
  if (typeof GatePassAPI.setSessionToken === "function") GatePassAPI.setSessionToken("");
  document.getElementById("navLoginBtn").classList.remove("hidden");
  document.getElementById("navLogoutBtn").classList.add("hidden");
  document.getElementById("navUserBadge").classList.add("hidden");
  showSection("homeSection");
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
  tbody.innerHTML = `<tr><td colspan="10" class="p-6 text-center font-bold text-slate-500">⏳ جاري التحميل...</td></tr>`;
  try {
    const res = await GatePassAPI.getRequests(currentUser.role, currentUser.department);
    cachedRequests = res.requests || [];
    updateDashboardStats();
    filterDashboardTable();
  } catch (e) {
    tbody.innerHTML = `<tr><td colspan="10" class="p-6 text-center font-bold text-rose-600">⚠️ تعذر جلب البيانات: ${escapeHtmlAttr(e.message)}</td></tr>`;
  }
}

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
    const validToday = approvedAll.filter(r => formatCleanDate(r.dateFrom) <= today && formatCleanDate(r.dateTo) >= today);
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
  const labels = isEn
    ? ["Permit No", "Name", "Status", "Phone No", "Entity / Company", "Permit Type", "Validity", "Latest Update", "Dept Stamp", "Actions"]
    : ["رقم التصريح", "الاسم", "الحالة", "رقم التواصل", "الجهة أو الشركة", "نوع التصريح", "مدة التصريح", "آخر تحديث", "اعتماد وتوقيع المراقبة", "الإجراءات"];
  tr.innerHTML = labels.map(txt => `<th class="p-2.5 text-xs font-extrabold whitespace-nowrap">${txt}</th>`).join("");
}

function renderDashboardRows(list) {
  if (currentUser && currentUser.role !== "SAFETY") syncDeptTableHeaders();
  const isSafety = currentUser.role === "SAFETY";
  const isEn = currentLang === "en";
  const tbody = document.getElementById(isSafety ? "safetyTableBody" : "deptTableBody");
  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="10" class="p-6 text-center font-bold text-slate-400">${isEn ? "No matching requests" : "لا توجد طلبات مطابقة"}</td></tr>`;
    return;
  }
  tbody.innerHTML = "";
  const baseUrl = window.location.href.split("?")[0];

  list.forEach(r => {
    const idx = cachedRequests.indexOf(r);
    const v = r.visitor || {};
    const passDisplay = escapeHtmlAttr(r.gatePassNo || (isEn ? "Pending" : "قيد الاعتماد"));
    const isDeptApproved = r.status === "معتمد من المراقبة" || r.status === "معتمد من الأمن والسلامة";
    const isSafetyApproved = r.status === "معتمد من الأمن والسلامة";
    const entityText = r.entityType === "وزارة" ? `${isEn ? "MEW" : "وزارة الكهرباء والماء"} (${r.companyName || r.entityDetail})` : (r.companyName || r.entityDetail);
    const deptSigBase = SIGNATURE_BASES[r.department] || "sign_electrical";
    const safetySigBase = SIGNATURE_BASES["مراقبة الأمن والسلامة"];

    if (!isSafety) {
      const sigCell = isDeptApproved
        ? `<img src="${deptSigBase}.png" class="h-8 mx-auto object-contain mix-blend-multiply" onerror="tryNextImgInline(this,'${deptSigBase}',1)" alt="Stamp" />`
        : `<button onclick="openPreviewModal(${idx})" class="btn-teal px-2.5 py-1 rounded-full text-[10px]">${isEn ? "Dept Approval" : "اعتماد المراقب"}</button>`;
      tbody.insertAdjacentHTML("beforeend", `
        <tr class="hover:bg-slate-50 text-xs">
          <td class="p-2 font-black whitespace-nowrap">${passDisplay}</td>
          <td class="p-2 font-extrabold">${escapeHtmlAttr(v.fullName || "-")}</td>
          <td class="p-2">${escapeHtmlAttr(r.visitType)}</td>
          <td class="p-2 text-[11px] font-bold" dir="ltr">${escapeHtmlAttr(v.phone || r.phone || "-")}</td>
          <td class="p-2 text-[11px] font-bold">${escapeHtmlAttr(entityText)}</td>
          <td class="p-2 text-[11px] font-bold">${escapeHtmlAttr(r.permitType || "-")}</td>
          <td class="p-2 text-[11px] font-bold whitespace-nowrap">${isEn ? "From" : "من"} ${formatCleanDate(r.dateFrom)}<br>${isEn ? "to" : "إلى"} ${formatCleanDate(r.dateTo)}</td>
          <td class="p-2 font-bold">${escapeHtmlAttr(translateStatusText(r.status, isEn))}</td>
          <td class="p-2">${sigCell}</td>
          <td class="p-2 whitespace-nowrap">
            <div class="flex flex-col gap-1 items-center">
              <button onclick="openPreviewModal(${idx})" class="btn-teal px-2.5 py-0.5 rounded-full text-[10px]">${isEn ? "View" : "معاينة"}</button>
              <button onclick="printOfficialPermitWindow(cachedRequests[${idx}])" class="bg-slate-100 hover:bg-slate-200 border border-slate-300 px-2.5 py-0.5 rounded-full text-[10px] font-bold">PDF</button>
            </div>
          </td>
        </tr>
      `);
    } else {
      const safetySigCell = isSafetyApproved
        ? `<img src="${safetySigBase}.png" class="h-11 mx-auto object-contain mix-blend-multiply" onerror="tryNextImgInline(this,'${safetySigBase}',1)" alt="Safety Stamp" />`
        : `<button onclick="openPreviewModal(${idx})" class="btn-teal px-3 py-1.5 rounded-full text-[11px]">${isEn ? "Safety Approval" : "اعتماد الأمن"}</button>`;
      const qrId = `rowQr_${idx}`;
      const qrCell = isSafetyApproved
        ? `<div class="flex flex-col items-center gap-1"><div id="${qrId}" class="qr-local-box"></div><button onclick="sharePermitLink('${escapeHtmlAttr(r.visitorKey)}')" class="bg-emerald-50 border border-emerald-200 text-emerald-800 px-2 py-0.5 rounded-full text-[10px] font-bold">🔗 مشاركة</button></div>`
        : `<span class="text-[10px] font-bold text-slate-400">يصدر بعد الاعتماد</span>`;
      tbody.insertAdjacentHTML("beforeend", `
        <tr class="hover:bg-slate-50">
          <td class="p-3 font-black">${passDisplay}</td>
          <td class="p-3 font-extrabold">${escapeHtmlAttr(v.fullName || "-")}<br><span class="text-[11px] text-slate-500">${escapeHtmlAttr(r.visitorKey)}</span></td>
          <td class="p-3">${escapeHtmlAttr(r.visitType)}</td>
          <td class="p-3 text-xs font-bold">${escapeHtmlAttr(entityText)}<br><span class="text-slate-500">${escapeHtmlAttr(translateDeptName(r.department, isEn))}</span></td>
          <td class="p-3 text-xs font-bold">${formatCleanDate(r.dateFrom)} → ${formatCleanDate(r.dateTo)}</td>
          <td class="p-3">${safetySigCell}</td>
          <td class="p-3">${qrCell}</td>
          <td class="p-3">
            <select onchange="changeVisitorAttendance('${escapeHtmlAttr(r.sheetName)}', ${r.rowIndex}, this.value)" class="border border-slate-300 rounded-full px-2 py-1 text-[11px] font-bold bg-white">
              <option value="قيد الانتظار" ${r.attendance === "قيد الانتظار" ? "selected" : ""}>قيد الانتظار</option>
              <option value="حضر" ${r.attendance === "حضر" ? "selected" : ""}>✅ حضر</option>
              <option value="لم يحضر" ${r.attendance === "لم يحضر" ? "selected" : ""}>❌ لم يحضر</option>
            </select>
          </td>
          <td class="p-3 space-x-1 space-x-reverse">
            <button onclick="openPreviewModal(${idx})" class="bg-white hover:bg-slate-100 border border-slate-300 px-2.5 py-1 rounded-full text-xs font-bold">معاينة</button>
            <button onclick="printOfficialPermitWindow(cachedRequests[${idx}])" class="bg-white hover:bg-slate-100 border border-slate-300 px-2.5 py-1 rounded-full text-xs font-bold">طباعة A4</button>
          </td>
        </tr>
      `);
      if (isSafetyApproved) {
        renderLocalQR(document.getElementById(qrId), `${baseUrl}?query=${encodeURIComponent(r.visitorKey)}`, 52);
      }
    }
  });
}

function openPreviewModal(idx) {
  const r = cachedRequests[idx];
  const v = r.visitor || {};
  const entityDisplay = r.entityType === "وزارة" ? `وزارة الكهرباء والماء (${r.companyName || r.entityDetail})` : (r.companyName || r.entityDetail);
  const photoPreview = v.photoUrl ? `<img src="${escapeHtmlAttr(getDirectDriveImage(v.photoUrl))}" class="w-20 h-24 object-cover rounded-xl border-2 border-[#0d8a92]" alt="الصورة الشخصية" />` : "";
  document.getElementById("previewModalContent").innerHTML = `
    <div class="flex items-start gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-200">
      ${photoPreview}
      <div class="grid grid-cols-2 gap-3 flex-grow">
        <div><span class="text-slate-500 font-bold">رقم التصريح:</span> <div class="font-black text-[#094e52]">${escapeHtmlAttr(r.gatePassNo || "قيد الاعتماد")}</div></div>
        <div><span class="text-slate-500 font-bold">حالة الزائر:</span> <div class="font-black">${escapeHtmlAttr(r.visitType)}</div></div>
        <div><span class="text-slate-500 font-bold">الاسم:</span> <div class="font-black">${escapeHtmlAttr(v.fullName || "-")}</div></div>
        <div><span class="text-slate-500 font-bold">الرقم المدني / الجواز:</span> <div class="font-black">${escapeHtmlAttr(r.visitorKey)}</div></div>
        <div><span class="text-slate-500 font-bold">المراقبة:</span> <div class="font-bold">${escapeHtmlAttr(r.department)}</div></div>
        <div><span class="text-slate-500 font-bold">الجهة التابعة:</span> <div class="font-bold">${escapeHtmlAttr(entityDisplay)}</div></div>
      </div>
    </div>
    <div class="flex flex-wrap gap-2">
      ${v.photoUrl ? `<a href="${escapeHtmlAttr(v.photoUrl)}" target="_blank" class="bg-sky-50 border border-sky-200 text-sky-800 px-3 py-1.5 rounded-xl text-xs font-bold">👤 عرض الصورة الشخصية</a>` : ""}
      ${v.idCardUrl ? `<a href="${escapeHtmlAttr(v.idCardUrl)}" target="_blank" class="bg-teal-50 border border-teal-200 text-teal-800 px-3 py-1.5 rounded-xl text-xs font-bold">📎 عرض البطاقة المدنية</a>` : ""}
      ${v.passportUrl ? `<a href="${escapeHtmlAttr(v.passportUrl)}" target="_blank" class="bg-amber-50 border border-amber-200 text-amber-800 px-3 py-1.5 rounded-xl text-xs font-bold">📎 عرض الجواز</a>` : ""}
      ${v.carRegUrl ? `<a href="${escapeHtmlAttr(v.carRegUrl)}" target="_blank" class="bg-indigo-50 border border-indigo-200 text-indigo-800 px-3 py-1.5 rounded-xl text-xs font-bold">📎 دفتر السيارة</a>` : ""}
      ${v.driverLicenseUrl ? `<a href="${escapeHtmlAttr(v.driverLicenseUrl)}" target="_blank" class="bg-indigo-50 border border-indigo-200 text-indigo-800 px-3 py-1.5 rounded-xl text-xs font-bold">📎 رخصة القيادة</a>` : ""}
    </div>
    <div>
      <label class="block text-xs font-extrabold text-slate-700 mb-1">تعليق الإدارة / سبب الرفض أو الاستكمال:</label>
      <textarea id="adminDecisionReason" rows="2" class="w-full border border-slate-300 rounded-xl p-3 text-sm" placeholder="اكتب السبب (إلزامي عند الرفض أو الاستكمال)..."></textarea>
    </div>
  `;
  const isSafety = currentUser.role === "SAFETY";
  document.getElementById("previewModalFooter").innerHTML = `
    <button onclick="submitDecision('${escapeHtmlAttr(r.sheetName)}', ${r.rowIndex}, '${isSafety ? "معتمد من الأمن والسلامة" : "معتمد من المراقبة"}', false)" class="btn-teal px-4 py-2 rounded-full text-xs">✓ ${isSafety ? "اعتماد الأمن والسلامة" : "اعتماد المراقب"}</button>
    <button onclick="submitDecision('${escapeHtmlAttr(r.sheetName)}', ${r.rowIndex}, 'مطلوب استكمال', true)" class="bg-sky-600 text-white px-4 py-2 rounded-full text-xs font-bold">↩ طلب استكمال</button>
    <button onclick="submitDecision('${escapeHtmlAttr(r.sheetName)}', ${r.rowIndex}, 'مرفوض', true)" class="bg-rose-600 text-white px-4 py-2 rounded-full text-xs font-bold">✕ رفض الطلب</button>
    <button onclick="printOfficialPermitWindow(cachedRequests[${idx}])" class="bg-slate-200 text-slate-800 px-4 py-2 rounded-full text-xs font-bold">🖨️ طباعة A4</button>
  `;
  document.getElementById("previewModal").classList.remove("hidden");
}
function closePreviewModal() { document.getElementById("previewModal").classList.add("hidden"); }

async function submitDecision(sheetName, rowIndex, newStatus, requireReason) {
  const reason = (document.getElementById("adminDecisionReason")?.value || "").trim();
  if (requireReason && !reason) return showToast("⚠️ يرجى كتابة سبب الرفض أو الاستكمال أولاً.", "warning");
  const res = await GatePassAPI.updateStatus(sheetName, rowIndex, reason && requireReason ? `${newStatus}: ${reason}` : newStatus);
  if (res.status === "success") { closePreviewModal(); await loadDashboardRequests(); showToast("✅ تم تحديث حالة الطلب بنجاح", "success"); }
}

async function changeVisitorAttendance(sheetName, rowIndex, attendance) {
  await GatePassAPI.updateAttendance(sheetName, rowIndex, attendance);
  await loadDashboardRequests();
}

function exportRequestsToExcel() {
  if (!cachedRequests.length) return showToast("لا توجد بيانات للتصدير", "warning");
  const headers = ["رقم التصريح", "نوع التصريح", "الاسم", "الرقم المدني / الجواز", "جديد/تجديد", "الجهة التابعة", "المراقبة", "رقم التواصل", "من تاريخ", "إلى تاريخ", "الحالة", "حضور البوابة"];
  const rows = cachedRequests.map(r => [
    r.gatePassNo || "قيد الاعتماد", r.permitType, r.visitor?.fullName || "", r.visitorKey,
    r.visitType, r.entityType === "وزارة" ? `وزارة الكهرباء والماء (${r.companyName || r.entityDetail})` : (r.companyName || r.entityDetail),
    r.department, r.phone, formatCleanDate(r.dateFrom), formatCleanDate(r.dateTo), r.status, r.attendance || "قيد الانتظار"
  ]);
  const csv = "\uFEFF" + [headers, ...rows].map(e => e.map(c => sanitizeCsvCell(c)).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
  a.download = `Shuwaikh_Permits_${getTodayISO()}.csv`;
  a.click();
  showToast("✅ تم تصدير ملف Excel بأمان", "success");
}

function printOfficialPermitWindow(p) {
  if (!p) return;
  const v = p.visitor || {};
  const dFrom = formatCleanDate(p.dateFrom), dTo = formatCleanDate(p.dateTo);
  const cEnd = formatCleanDate(p.contractEnd);
  const createdDate = formatCleanDate(p.createdAt) || getTodayISO();
  const passNoText = escapeHtmlAttr(p.gatePassNo || "قيد الاعتماد");
  const isDeptApproved = p.status === "معتمد من المراقبة" || p.status === "معتمد من الأمن والسلامة";
  const isSafetyApproved = p.status === "معتمد من الأمن والسلامة";
  const deptSigBase = SIGNATURE_BASES[p.department] || "sign_electrical";
  const safetySigBase = SIGNATURE_BASES["مراقبة الأمن والسلامة"];
  const isMinistry = p.entityType === "وزارة";
  const entityLabel = isMinistry ? "الجهة التابعة (اسم الإدارة):" : "اسم الشركة / الجهة :";
  const entityVal = escapeHtmlAttr(isMinistry ? `وزارة الكهرباء والماء (${p.companyName || p.entityDetail || "-"})` : (p.companyName || p.entityDetail || "-"));
  const visitStatusPrint = p.visitType === "تجديد" ? "تجديد" : "جديد";

  const w = window.open("", "_blank", "width=950,height=950");
  w.document.write(`<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>تصريح ${passNoText}</title>
    <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;800&display=swap" rel="stylesheet">
    <style>
      @page { size: A4 portrait; margin: 10mm; }
      body { font-family: 'Cairo', sans-serif; margin: 0; padding: 15px 0; color: #000; background: #f1f5f9; }
      .a4-page { width: 190mm; min-height: 274mm; margin: 0 auto; border: 2px solid #000; padding: 12mm; display: flex; flex-direction: column; justify-content: space-between; background: #fff; box-sizing: border-box; }
      .header { text-align: center; margin-bottom: 10px; }
      table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
      td, th { border: 1px solid #000; padding: 5px; font-size: 11px; text-align: center; }
      .lbl-ar { font-weight: 800; text-align: right; width: 28%; }
      .lbl-en { font-weight: 800; text-align: left; width: 28%; direction: ltr; }
      .footer { display: flex; justify-content: space-between; padding: 20px 25px 5px; margin-top: auto; }
      .sig-block { text-align: center; width: 45%; }
      .sig-img { max-height: 70px; mix-blend-mode: multiply; }
      @media print { body { background: #fff; padding: 0; } .no-print { display: none; } }
    </style></head><body>
    <div class="no-print" style="text-align:center;margin-bottom:10px;"><button onclick="window.print()" style="padding:10px 24px;border-radius:999px;background:#094e52;color:#fff;border:none;font-family:'Cairo';cursor:pointer;">🖨️ طباعة / حفظ PDF</button></div>
    <div class="a4-page">
      <div>
        <div class="header">
          <h2>محطة الشويخ لتوليد القوى الكهربائية وتقطير المياه</h2>
          <p>قسم الأمن والسلامة - طلب تصريح أفراد</p>
        </div>
        <table>
          <tr><td class="lbl-ar">رقم التصريح</td><td>${passNoText}</td><td class="lbl-en">Gate Pass NO:</td></tr>
          <tr><td class="lbl-ar">${entityLabel}</td><td>${entityVal}</td><td class="lbl-en">Department / Company:</td></tr>
          <tr><td class="lbl-ar">اسم ورقم العقد:</td><td>${escapeHtmlAttr(p.contractNo || "----")}</td><td class="lbl-en">Cont. NO:</td></tr>
          <tr><td class="lbl-ar">تاريخ انتهاء العقد:</td><td>${cEnd !== "-" ? cEnd : "----"}</td><td class="lbl-en">Cont. End:</td></tr>
          <tr><td class="lbl-ar">المراقبة / القسم :</td><td>${escapeHtmlAttr(p.department || "-")}</td><td class="lbl-en">Superintendent:</td></tr>
          <tr><td class="lbl-ar">مدة التصريح :</td><td>من ${dFrom} إلى ${dTo}</td><td class="lbl-en">Validity:</td></tr>
          <tr><td class="lbl-ar">سبب الزيارة:</td><td>${escapeHtmlAttr(p.purpose || "-")}</td><td class="lbl-en">Reason:</td></tr>
        </table>
        <table>
          <thead><tr><th>ت</th><th>الاسم</th><th>المسمى الوظيفي</th><th>الرقم المدني</th><th>الجنسية</th><th>رقم السيارة</th><th>الحالة</th><th>الانتهاء</th></tr></thead>
          <tbody><tr><td>1</td><td>${escapeHtmlAttr(v.fullName || "-")}</td><td>${escapeHtmlAttr(v.jobTitle || "-")}</td><td>${escapeHtmlAttr(v.civilId || v.passportNo || "-")}</td><td>${escapeHtmlAttr(v.nationality || "-")}</td><td>${escapeHtmlAttr(v.carPlate || "-")}</td><td>${visitStatusPrint}</td><td dir="ltr">${dTo}</td></tr></tbody>
        </table>
      </div>
      <div class="footer">
        <div class="sig-block"><div><b>مراقب القسم المختص</b></div><div>${escapeHtmlAttr(p.department || "")}</div>${isDeptApproved ? `<img src="${deptSigBase}.png" class="sig-img" onerror="this.style.display='none'" />` : ""}</div>
        <div class="sig-block"><div><b>رئيس قسم الأمن والسلامة</b></div>${isSafetyApproved ? `<img src="${safetySigBase}.png" class="sig-img" onerror="this.style.display='none'" />` : ""}</div>
      </div>
    </div>
    <script>window.onload=function(){setTimeout(function(){window.print();},700);};<\/script>
    </body></html>`);
  w.document.close();
}

window.addEventListener("DOMContentLoaded", () => {
  setupDateConstraints();
  const q = new URLSearchParams(window.location.search).get("query");
  if (q) { document.getElementById("querySearchInput").value = q; showSection("querySection"); executePermitQuery(); }
});
