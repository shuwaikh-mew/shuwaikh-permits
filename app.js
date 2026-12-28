// ============================================================================
// نظام تصاريح دخول محطة الشويخ - ملف التشغيل المشترك (index.html + admin.html)
// يحتوي على منطق: مسار المواطنين والمقيمين، مسار الزوار الأجانب عن طريق الكفيل،
// محاكاة مصادقة «هويتي»، لوحة الإدارة والمراقبات والأمن والسلامة، والطباعة A4.
// ============================================================================

let visitorCounter = 0;
let materialCounter = 0;
let currentUser = null;
let currentLang = "ar";
let selectedSafetyDept = "ALL";
let cachedRequests = [];
let escortValidityMap = {};

// متغيرات خاصة بمحاكاة مصادقة «هويتي» (تُستخدم مؤقتاً للعرض قبل الربط الفعلي)
let hawyatiPurpose = "";        // "resident" | "foreigner" | "query"
let verifiedApplicantTrack = ""; // "resident" أو "foreigner"
let verifiedSponsorCivilId = ""; // الرقم المدني للشخص الذي صادق بهويتي

const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024; // الحد الأقصى لحجم أي مرفق: 5 ميجابايت
const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg"];

const SIGNATURE_BASES = {
  "مراقبة الكهرباء": "sign_electrical",
  "مراقبة الأجهزة الدقيقة": "sign_instruments",
  "مراقبة التخطيط": "sign_planning",
  "مراقبة الميكانيك": "sign_mechanical",
  "مراقبة التشغيل": "sign_operation",
  "مراقبة الأمن والسلامة": "sign_safety",
  "مراقبة الخدمات والتدريب": "sign_services",
  "مراقبة المختبر": "sign_lab"
};

// إشعارات أنيقة أعلى الشاشة بدلاً من alert() التقليدي المزعج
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

// نتأكد إن الملف المرفوع ما يتجاوز 5MB عشان ما يثقل على السيرفر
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

// حماية تصدير Excel: لو أحد كتب معادلة مثل (=cmd...) نمنع Excel من تنفيذها
function sanitizeCsvCell(val) {
  let s = String(val ?? "").replace(/"/g, '""');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s}"`;
}

// تنظيف أي نص جاي من المستخدم قبل ما نعرضه داخل HTML لحمايتنا من ثغرة XSS
function escapeHtmlAttr(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// رسم الباركود (QR) محلياً داخل المتصفح بدون إرسال أي بيانات لمواقع خارجية
function renderLocalQR(containerEl, text, size = 64) {
  if (!containerEl || typeof QRCode === "undefined") return;
  containerEl.innerHTML = "";
  new QRCode(containerEl, {
    text: String(text || ""),
    width: size,
    height: size,
    colorDark: "#094e52",
    colorLight: "#ffffff",
    correctLevel: QRCode.CorrectLevel.M
  });
}

// ============================================================================
// أولاً: مسار اختيار الفئة ومحاكاة مصادقة تطبيق «هويتي»
// ============================================================================

function selectApplicantTrack(track) {
  hawyatiPurpose = track; // "resident" أو "foreigner"
  const titleEl = document.getElementById("hawyatiTitle");
  const descEl = document.getElementById("hawyatiDesc");
  const labelEl = document.getElementById("hawyatiInputLabel");
  const inputEl = document.getElementById("hawyatiCivilIdInput");

  if (inputEl) inputEl.value = "";
  document.getElementById("hawyatiWaitingBox")?.classList.add("hidden");

  if (track === "resident") {
    titleEl.textContent = "مصادقة المواطن / المقيم عبر هويتي";
    descEl.textContent = "أدخل رقمك المدني ليتم إرسال طلب المصادقة إلى تطبيق «هويتي»، وبعد الموافقة تفتح لك استمارة التصريح مباشرة.";
    labelEl.textContent = "الرقم المدني للمتقدم (12 رقم) *";
  } else {
    titleEl.textContent = "مصادقة الكفيل / صاحب الشركة عبر هويتي";
    descEl.textContent = "لإصدار تصريح لزائر أجنبي (بدون رقم مدني)، يجب مصادقة الكفيل أو صاحب الشركة بهويته أولاً، ثم تعبئة بيانات جواز الزائر.";
    labelEl.textContent = "الرقم المدني للكفيل / صاحب الشركة (12 رقم) *";
  }

  showSection("hawyatiAuthSection");
}

function cancelHawyatiAuth() {
  if (hawyatiPurpose === "query") showSection("homeSection");
  else showSection("applicantTypeSection");
}

function confirmHawyatiSimulation() {
  const civilInput = document.getElementById("hawyatiCivilIdInput");
  const civilVal = (civilInput?.value || "").trim();

  if (!/^[0-9]{12}$/.test(civilVal)) {
    return showToast("⚠️ يرجى إدخال رقم مدني صحيح مكوّن من 12 رقماً.", "warning");
  }

  const waitingBox = document.getElementById("hawyatiWaitingBox");
  const btn = document.getElementById("hawyatiSubmitBtn");
  waitingBox?.classList.remove("hidden");
  if (btn) btn.disabled = true;

  // محاكاة سريعة لمدة ثانية واحدة توضح للمُقيّم تجربة المستخدم الحقيقية
  setTimeout(() => {
    if (btn) btn.disabled = false;
    waitingBox?.classList.add("hidden");
    verifiedSponsorCivilId = civilVal;

    if (hawyatiPurpose === "query") {
      document.getElementById("querySearchInput").value = civilVal;
      showSection("querySection");
      executePermitQuery();
      showToast(currentLang === "en" ? "✅ Verified via Kuwait Mobile ID." : "✅ تمت المصادقة عبر هويتي بنجاح.", "success");
      return;
    }

    verifiedApplicantTrack = hawyatiPurpose;
    showSection("requestSection");

    const banner = document.getElementById("verifiedIdentityBanner");
    if (banner) {
      banner.classList.remove("hidden");
      banner.textContent = verifiedApplicantTrack === "resident"
        ? `✓ تم التحقق من هوية المتقدم عبر هويتي: ${civilVal}`
        : `✓ تم التحقق من هوية الكفيل / صاحب الشركة عبر هويتي: ${civilVal} (طلب لزائر أجنبي)`;
    }

    // نعبّي الرقم المدني تلقائياً للمواطن/المقيم، أو نفتح خانة الجواز للأجنبي
    if (verifiedApplicantTrack === "resident" && document.getElementById("civilId_1")) {
      document.getElementById("civilId_1").value = civilVal;
      toggleSmartAttachments(1);
    }
    showToast(currentLang === "en" ? "✅ Verified via Kuwait Mobile ID." : "✅ تمت المصادقة عبر هويتي بنجاح.", "success");
  }, 900);
}

// ============================================================================
// ثانياً: التنقل بين الصفحات وضبط التواريخ والترجمة
// ============================================================================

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
  dateTo.addEventListener("change", validateTo);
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

function showSection(sectionId) {
  [
    "homeSection", "applicantTypeSection", "hawyatiAuthSection",
    "requestSection", "querySection", "loginSection",
    "deptDashboardSection", "safetyDashboardSection"
  ].forEach(id => document.getElementById(id)?.classList.add("hidden"));

  document.getElementById(sectionId)?.classList.remove("hidden");

  if (sectionId === "requestSection") {
    setupDateConstraints();
    togglePermitTypeFields();
    if (document.getElementById("visitorsContainer")?.children.length === 0) addVisitorCard();
    if (document.getElementById("materialsContainer")?.children.length === 0) addMaterialCard();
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
  document.getElementById("visitorsSectionWrapper")?.classList.toggle("hidden", permitType === "مواد");
  document.getElementById("materialsSectionWrapper")?.classList.toggle("hidden", permitType === "أفراد");
}

// ============================================================================
// ثالثاً: بناء بطاقات الزوار والمواد والمرفقات
// ============================================================================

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
    lbl.textContent = currentLang === "en" ? `✓ Selected: ${inp.files[0].name}` : `✓ تم اختيار: ${inp.files[0].name}`;
  }
}

function handlePersonalPhotoUpload(event, idx) {
  const file = event.target?.files?.[0] || document.getElementById(`personalPhotoFile_${idx}`)?.files?.[0];
  if (!file) return;
  if (!validateFileSize(file)) { if (event.target) event.target.value = ""; return; }
  markFileSelected(`personalPhotoFile_${idx}`);
  const previewEl = document.getElementById(`personalPhotoPreview_${idx}`);
  const reader = new FileReader();
  reader.onload = function (e) {
    const rawBase64 = e.target.result;
    document.getElementById(`personalPhotoBase64_${idx}`).value = rawBase64;
    if (previewEl) { previewEl.src = rawBase64; previewEl.classList.remove("hidden"); }
  };
  reader.readAsDataURL(file);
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

function addVisitorCard() {
  visitorCounter++;
  const idx = visitorCounter;
  const isResident = verifiedApplicantTrack === "resident";
  const isForeigner = verifiedApplicantTrack === "foreigner";
  const photoNote = "⚠️ تنويه هام: الصورة الشخصية تختلف عن صورة البطاقة المدنية، ويجب أن تكون صورة وجه شخصية واضحة ورسمية.";

  // للمواطن/المقيم: نشيل الجواز ونبقي الرقم المدني والبيانات الشخصية الكاملة فقط
  const idFieldsHtml = isResident
    ? `
      <div><label class="block text-xs font-bold text-slate-700 mb-1">الاسم الكامل *</label><input type="text" id="fullName_${idx}" required class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
      <div><label class="block text-xs font-bold text-slate-700 mb-1">الرقم المدني (12 رقم) *</label><input type="text" id="civilId_${idx}" maxlength="12" required oninput="this.value=this.value.replace(/[^0-9]/g,''); toggleSmartAttachments(${idx})" onblur="handleVisitorLookup(${idx},'civil')" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-slate-50" /></div>
      <div><label class="block text-xs font-bold text-slate-700 mb-1">رقم الهاتف (8 أرقام) *</label><input type="tel" id="visitorPhone_${idx}" maxlength="8" required oninput="this.value=this.value.replace(/[^0-9]/g,'')" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" placeholder="99999999" /></div>
    `
    : `
      <div><label class="block text-xs font-bold text-slate-700 mb-1">الاسم الكامل للزائر الأجنبي *</label><input type="text" id="fullName_${idx}" required class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
      <div><label class="block text-xs font-bold text-slate-700 mb-1">رقم الجواز (للزائر الأجنبي) *</label><input type="text" id="passportNo_${idx}" required oninput="toggleSmartAttachments(${idx})" onblur="handleVisitorLookup(${idx},'passport')" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
      <div><label class="block text-xs font-bold text-slate-700 mb-1">رقم التواصل (اختياري)</label><input type="tel" id="visitorPhone_${idx}" maxlength="8" oninput="this.value=this.value.replace(/[^0-9]/g,'')" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" placeholder="99999999" /></div>
    `;

  // إذا كان المسار زائر أجنبي: نضيف بطاقة البيانات الشخصية للكفيل أو صاحب الشركة (موثق بـ هويتي)
  const sponsorBoxHtml = isForeigner && idx === 1
    ? `
      <div class="bg-sky-50 border-2 border-[#1a4382]/30 rounded-2xl p-4 space-y-3 mb-2">
        <div class="flex items-center gap-2 text-[#102a54] font-black text-sm">
          <span>🪪</span><span>البيانات الشخصية للكفيل / صاحب الشركة (موثّق عبر هويتي)</span>
        </div>
        <div class="grid md:grid-cols-4 gap-3">
          <div><label class="block text-xs font-bold text-slate-700 mb-1">اسم الكفيل / صاحب الشركة *</label><input type="text" id="sponsorName" required class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white" /></div>
          <div><label class="block text-xs font-bold text-slate-700 mb-1">الرقم المدني للكفيل *</label><input type="text" id="sponsorCivilId" maxlength="12" value="${escapeHtmlAttr(verifiedSponsorCivilId)}" readonly class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-slate-100 font-bold text-[#102a54]" /></div>
          <div><label class="block text-xs font-bold text-slate-700 mb-1">رقم هاتف الكفيل *</label><input type="tel" id="sponsorPhone" maxlength="8" required oninput="this.value=this.value.replace(/[^0-9]/g,'')" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white" placeholder="99999999" /></div>
          <div><label class="block text-xs font-bold text-slate-700 mb-1">الصفة / المسمى *</label><input type="text" id="sponsorRole" required placeholder="مثال: صاحب الشركة / كفيل" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white" /></div>
        </div>
      </div>
    `
    : "";

  // إخفاء خانة الجواز والفيزا عن المواطن والمقيم، وإظهارها إلزامية للزائر الأجنبي
  const passportAttachHtml = isResident
    ? ""
    : `
      <div id="passportAttachBox_${idx}" class="grid md:grid-cols-2 gap-4 bg-amber-50/70 p-3 rounded-xl border border-amber-200">
        ${createDualAttachHTML(`passportFile_${idx}`, "صورة الجواز (إلزامية) *", "image/*,.pdf", `markFileSelected('passportFile_${idx}')`)}
        ${createDualAttachHTML(`visaFile_${idx}`, "صورة الفيزا / سمة الدخول (إلزامية) *", "image/*,.pdf", `markFileSelected('visaFile_${idx}')`)}
      </div>
    `;

  const html = `
    ${sponsorBoxHtml}
    <div id="visitorCard_${idx}" class="border border-[#c5dedd] rounded-2xl p-5 bg-white space-y-4">
      <div class="flex items-center justify-between border-b border-slate-100 pb-2">
        <div class="flex items-center gap-3">
          <span class="font-extrabold text-[#094e52] text-sm">${isResident ? `مواطن / مقيم #${idx}` : `زائر أجنبي #${idx}`}</span>
          <span id="visitBadge_${idx}" class="hidden text-xs font-bold px-3 py-1 rounded-full"></span>
        </div>
        ${idx > 1 ? `<button type="button" onclick="document.getElementById('visitorCard_${idx}').remove()" class="text-rose-600 text-xs font-bold">✕ حذف</button>` : ""}
      </div>
      <div class="grid md:grid-cols-3 gap-4">
        ${idFieldsHtml}
      </div>
      <div class="grid md:grid-cols-3 gap-4">
        <div><label class="block text-xs font-bold text-slate-700 mb-1">المسمى الوظيفي *</label><input type="text" id="jobTitle_${idx}" required class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
        <div><label class="block text-xs font-bold text-slate-700 mb-1">الجنسية *</label><input type="text" id="nationality_${idx}" required class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
        <div><label class="block text-xs font-bold text-slate-700 mb-1">رقم السيارة</label><input type="text" id="carPlate_${idx}" oninput="toggleSmartAttachments(${idx})" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
      </div>

      <!-- الصورة الشخصية الإلزامية مع الملاحظة الواضحة -->
      <div class="bg-sky-50/80 p-3.5 rounded-xl border-2 border-sky-200 flex flex-wrap items-center justify-between gap-4">
        <div class="flex-grow space-y-1">
          ${createDualAttachHTML(`personalPhotoFile_${idx}`, "الصورة الشخصية (إلزامية) *", "image/*", `handlePersonalPhotoUpload(event, ${idx})`)}
          <p class="text-[11px] font-bold text-sky-900 leading-relaxed">${photoNote}</p>
        </div>
        <img id="personalPhotoPreview_${idx}" class="hidden w-16 h-20 object-cover rounded-xl border-2 border-[#0d8a92] bg-white shadow-sm" alt="الصورة الشخصية" />
      </div>

      ${isResident ? `
      <div id="civilAttachBox_${idx}" class="hidden bg-[#f4fafa] p-3 rounded-xl border border-[#18b4ba] flex items-center justify-between gap-4">
        <div class="flex-grow">
          ${createDualAttachHTML(`idCardFile_${idx}`, "صورة البطاقة المدنية (أو لقطة شاشة من هويتي) *", "image/*", `handleIdCardUpload(event, ${idx})`)}
          <div id="aiStatus_${idx}" class="text-[11px] font-bold text-teal-700 mt-1"></div>
        </div>
        <img id="aiPhotoPreview_${idx}" class="hidden w-14 h-16 object-contain rounded-lg border-2 border-[#0d8a92] bg-white" alt="صورة البطاقة" />
      </div>` : ""}

      ${passportAttachHtml}

      <div id="carAttachBox_${idx}" class="hidden grid md:grid-cols-2 gap-4 bg-indigo-50/60 p-3 rounded-xl border border-indigo-200">
        ${createDualAttachHTML(`carRegFile_${idx}`, "دفتر السيارة *", "image/*,.pdf", `markFileSelected('carRegFile_${idx}')`)}
        ${createDualAttachHTML(`licenseFile_${idx}`, "رخصة القيادة *", "image/*,.pdf", `markFileSelected('licenseFile_${idx}')`)}
      </div>
      <input type="hidden" id="civilId_${idx}" value="" />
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
        <span class="font-extrabold text-[#094e52] text-sm">مادة / معدة #${idx}</span>
        ${idx > 1 ? `<button type="button" onclick="document.getElementById('materialCard_${idx}').remove()" class="text-rose-600 text-xs font-bold">✕ حذف</button>` : ""}
      </div>
      <div class="grid md:grid-cols-3 gap-4">
        <div><label class="block text-xs font-bold text-slate-700 mb-1">اسم المادة / المعدة *</label><input type="text" id="matName_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
        <div><label class="block text-xs font-bold text-slate-700 mb-1">الرقم التسلسلي *</label><input type="text" id="matSerial_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
        <div><label class="block text-xs font-bold text-slate-700 mb-1">الكمية *</label><input type="number" id="matQty_${idx}" min="1" value="1" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
      </div>
      <div class="grid md:grid-cols-3 gap-4">
        <div><label class="block text-xs font-bold text-slate-700 mb-1">صفة المواد</label><select id="matOwner_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"><option value="مواد خاصة بالشركة">مواد خاصة بالشركة</option><option value="مواد خاصة بالوزارة">مواد خاصة بالوزارة</option></select></div>
        <div><label class="block text-xs font-bold text-slate-700 mb-1">الحركة</label><select id="matMove_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"><option value="دخول - IN">دخول - IN</option><option value="خروج - OUT">خروج - OUT</option></select></div>
        <div><label class="block text-xs font-bold text-slate-700 mb-1">اسم المرافق *</label><input type="text" id="matEscortName_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
      </div>
      <div class="grid md:grid-cols-2 gap-4">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">الرقم المدني للمرافق *</label>
          <input type="text" id="matEscortId_${idx}" maxlength="12" oninput="this.value=this.value.replace(/[^0-9]/g,'')" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">رقم سيارة المرافق</label>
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

// إرسال الطلب مع التحقق من جميع الحقول الإلزامية قبل الإرسال
async function handlePermitSubmit(event) {
  event.preventDefault();
  const phoneVal = document.getElementById("phone")?.value.trim() || "";
  if (phoneVal && !/^[0-9]{8}$/.test(phoneVal)) return showToast("⚠️ رقم الهاتف يجب أن يكون 8 أرقام فقط.", "warning");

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

  // التحقق الإلزامي من جميع البيانات الشخصية للكفيل / صاحب الشركة في مسار الزوار الأجانب
  let sponsorData = null;
  if (verifiedApplicantTrack === "foreigner") {
    const sponsorName = (document.getElementById("sponsorName")?.value || "").trim();
    const sponsorCivilId = (document.getElementById("sponsorCivilId")?.value || "").trim();
    const sponsorPhone = (document.getElementById("sponsorPhone")?.value || "").trim();
    const sponsorRole = (document.getElementById("sponsorRole")?.value || "").trim();

    if (!sponsorName || !sponsorCivilId || !sponsorPhone || !sponsorRole) {
      return showToast("⚠️ يرجى تعبئة جميع البيانات الشخصية للكفيل / صاحب الشركة (الاسم، الرقم المدني، الهاتف، الصفة).", "warning");
    }
    if (!/^[0-9]{8}$/.test(sponsorPhone)) {
      return showToast("⚠️ رقم هاتف الكفيل / صاحب الشركة يجب أن يكون 8 أرقام فقط.", "warning");
    }
    sponsorData = { sponsorName, sponsorCivilId, sponsorPhone, sponsorRole };
  }

  const btn = document.getElementById("submitPermitBtn");
  btn.disabled = true; btn.textContent = "⏳ جاري الإرسال...";
  try {
    if (permitType !== "مواد") {
      const visitorCards = Array.from(document.querySelectorAll("[id^='visitorCard_']"));
      if (!visitorCards.length) return showToast("⚠️ يرجى إضافة فرد واحد على الأقل.", "warning");
      for (const card of visitorCards) {
        const idx = card.id.split("_")[1];
        const fullName = (document.getElementById(`fullName_${idx}`)?.value || "").trim();
        const jobTitle = (document.getElementById(`jobTitle_${idx}`)?.value || "").trim();
        const nationality = (document.getElementById(`nationality_${idx}`)?.value || "").trim();
        const visitorPhone = (document.getElementById(`visitorPhone_${idx}`)?.value || "").trim();
        const civilId = (document.getElementById(`civilId_${idx}`)?.value || "").trim();
        const passportNo = (document.getElementById(`passportNo_${idx}`)?.value || "").trim();
        const idCardB64 = document.getElementById(`idCardBase64_${idx}`)?.value || "";
        const personalPhotoB64 = document.getElementById(`personalPhotoBase64_${idx}`)?.value || "";
        const passportFileEl = document.getElementById(`passportFile_${idx}`);
        const visaFileEl = document.getElementById(`visaFile_${idx}`);

        if (!fullName || !jobTitle || !nationality) {
          return showToast(`⚠️ فرد #${idx}: يرجى تعبئة جميع البيانات الشخصية (الاسم الكامل، المسمى الوظيفي، الجنسية).`, "warning");
        }
        if (verifiedApplicantTrack === "resident") {
          if (!visitorPhone || !/^[0-9]{8}$/.test(visitorPhone)) {
            return showToast(`⚠️ مواطن/مقيم #${idx}: يرجى إدخال رقم هاتف صحيح مكوّن من 8 أرقام.`, "warning");
          }
          if (!/^[0-9]{12}$/.test(civilId)) return showToast(`⚠️ مواطن/مقيم #${idx}: يرجى إدخال رقم مدني صحيح من 12 رقماً.`, "warning");
          if (!idCardB64) return showToast(`⚠️ مواطن/مقيم #${idx}: يرجى إرفاق صورة البطاقة المدنية.`, "warning");
        } else {
          if (visitorPhone && !/^[0-9]{8}$/.test(visitorPhone)) {
            return showToast(`⚠️ زائر أجنبي #${idx}: رقم الهاتف (إن وُجد) يجب أن يكون 8 أرقام فقط.`, "warning");
          }
          if (!passportNo) return showToast(`⚠️ زائر أجنبي #${idx}: يرجى إدخال رقم الجواز.`, "warning");
          if (!passportFileEl?.files?.length) return showToast(`⚠️ زائر أجنبي #${idx}: يرجى إرفاق صورة الجواز.`, "warning");
          if (!visaFileEl?.files?.length) return showToast(`⚠️ زائر أجنبي #${idx}: يرجى إرفاق صورة الفيزا / سمة الدخول.`, "warning");
        }
        if (!personalPhotoB64) return showToast(`⚠️ فرد #${idx}: الصورة الشخصية إلزامية! (واضحة ورسمية وليست البطاقة المدنية).`, "warning");

        visitors.push({
          civilId, passportNo, fullName, nationality, jobTitle,
          carPlate: (document.getElementById(`carPlate_${idx}`)?.value || "").trim(),
          phone: visitorPhone || phoneVal, idCardBase64: idCardB64, photoBase64: personalPhotoB64,
          passportBase64: await fileToBase64(passportFileEl),
          visaBase64: await fileToBase64(visaFileEl),
          carRegBase64: await fileToBase64(document.getElementById(`carRegFile_${idx}`)),
          licenseBase64: await fileToBase64(document.getElementById(`licenseFile_${idx}`))
        });
      }
    }

    const res = await GatePassAPI.submitRequest({
      entityType, permitType, department: document.getElementById("departmentSelect").value,
      companyName: entityType === "company" ? companyNameVal : ministryEntityVal,
      contractNo: document.getElementById("contractNo").value.trim(),
      contractEnd: document.getElementById("contractEnd").value,
      ministryEntity: ministryEntityVal, engineerName: document.getElementById("engineerName").value.trim(),
      phone: phoneVal, dateFrom: dateFromVal, dateTo: dateToVal,
      purpose: document.getElementById("purpose").value.trim(),
      sponsor: sponsorData,
      materialsDesc: JSON.stringify(materialsList), visitors
    });

    if (res.status === "success") {
      document.getElementById("permitForm").reset();
      document.getElementById("visitorsContainer").innerHTML = "";
      document.getElementById("materialsContainer").innerHTML = "";
      visitorCounter = 0; materialCounter = 0;
      showSuccessModal("تم إرسال طلب التصريح بنجاح، وسوف يقوم القسم المختص بالمراجعة والاعتماد.");
    } else showToast("حدث خطأ: " + res.message, "error");
  } catch (err) {
    showToast("تعذر الاتصال بقاعدة البيانات: " + err.message, "error");
  } finally {
    btn.disabled = false; btn.textContent = "إرسال الطلب للمراجعة والاعتماد";
  }
}

// ============================================================================
// رابعاً: الاستعلام الذكي (يبدأ بمصادقة هويتي في الصفحة الرئيسية)
// ============================================================================

function formatCleanDate(dateStr) { return dateStr ? String(dateStr).split("T")[0] : "-"; }
function getDirectDriveImage(url) {
  if (!url) return "";
  const m = String(url).match(/id=([^&]+)/);
  return m && m[1] ? `https://drive.google.com/thumbnail?id=${m[1]}&sz=w1000` : url;
}

function sharePermitLink(id) {
  const url = `${window.location.href.split("?")[0]}?query=${encodeURIComponent(id)}`;
  navigator.clipboard.writeText(url).then(() => showToast("✅ تم نسخ رابط التصريح الذكي!", "success"));
}

function quickQueryFromHome() {
  const val = document.getElementById("homeQuickQueryInput").value.trim();
  if (!val) return showToast("⚠️ يرجى إدخال الرقم المدني أو رقم الجواز.", "warning");
  // قبل عرض البطاقة الذكية نمرر المستخدم على شاشة مصادقة «هويتي» (محاكاة تجريبية)
  hawyatiPurpose = "query";
  document.getElementById("hawyatiTitle").textContent = "المصادقة عبر هويتي لعرض التصريح";
  document.getElementById("hawyatiDesc").textContent = "لحماية خصوصيتك، يرجى تأكيد هويتك عبر تطبيق «هويتي» قبل عرض بطاقة التصريح الذكية.";
  document.getElementById("hawyatiInputLabel").textContent = "الرقم المدني (12 رقم) *";
  document.getElementById("hawyatiCivilIdInput").value = /^[0-9]{12}$/.test(val) ? val : "";
  showSection("hawyatiAuthSection");
}

async function executePermitQuery() {
  const id = document.getElementById("querySearchInput").value.trim();
  if (!id) return showToast("⚠️ يرجى إدخال الرقم المدني أو رقم الجواز.", "warning");
  const container = document.getElementById("queryResultsContainer");
  container.innerHTML = `<div class="soft-card p-6 text-center font-bold text-slate-500">⏳ جاري التحقق من حالة التصريح...</div>`;

  try {
    const res = await GatePassAPI.queryPermit(id);
    if (res.status !== "success" || !res.permits?.length) {
      container.innerHTML = `<div class="soft-card p-6 text-center font-bold text-rose-700">❌ لا توجد تصاريح مسجلة لهذا الرقم.</div>`;
      return;
    }

    const today = getTodayISO();
    const activePermits = res.permits.filter(p => formatCleanDate(p.dateTo) >= today);
    const p = activePermits.length > 0 ? activePermits[0] : res.permits[0];
    window._lastQueriedPermit = p;

    const dFrom = formatCleanDate(p.dateFrom), dTo = formatCleanDate(p.dateTo);
    const isExpired = dTo !== "-" && dTo < today;
    const isSafetyApproved = String(p.status) === "معتمد من الأمن والسلامة";
    const isActiveValid = isSafetyApproved && !isExpired;
    const bannerBg = isActiveValid ? "bg-gradient-to-l from-[#0d9488] to-[#34d399]" : (isExpired ? "bg-gradient-to-l from-[#7f1d1d] to-[#b91c1c]" : "bg-gradient-to-l from-[#b47800] to-[#eab308]");
    const bannerTitle = isActiveValid ? "✓ تصريح ساري ومعتمد من الأمن والسلامة" : (isExpired ? "✕ هذا التصريح غير ساري" : `⏳ ${p.status}`);

    const rawVisitorId = p.visitor?.civilId || p.visitor?.passportNo || id;
    const photoUrl = getDirectDriveImage(p.visitor?.photoUrl);
    const avatarHtml = photoUrl
      ? `<img src="${escapeHtmlAttr(photoUrl)}" class="w-24 h-24 mx-auto rounded-full object-cover border-2 border-[#0d8a92] shadow-sm" alt="Photo" />`
      : `<div class="w-24 h-24 mx-auto rounded-full bg-[#f0f9f9] border-2 border-[#b8dadb] flex items-center justify-center text-3xl">👤</div>`;

    container.innerHTML = `
      <div class="max-w-md mx-auto space-y-4">
        <div class="${bannerBg} text-white rounded-2xl text-center py-4 px-4 shadow-sm space-y-1">
          <div class="text-xs font-extrabold" dir="ltr">رقم التصريح: ${escapeHtmlAttr(p.gatePassNo || "قيد الاعتماد")}</div>
          <div class="text-base font-black">${escapeHtmlAttr(bannerTitle)}</div>
        </div>
        <div class="border border-slate-200 rounded-2xl p-5 bg-white text-center space-y-2.5 shadow-sm">
          ${avatarHtml}
          <div class="text-lg font-black text-slate-900">${escapeHtmlAttr(p.visitor?.fullName || id)}</div>
          <div class="text-xs font-extrabold text-[#0d8a92]">الرقم المدني / الجواز: ${escapeHtmlAttr(rawVisitorId)}</div>
          <div class="text-[11px] font-bold text-slate-500">الوظيفة: ${escapeHtmlAttr(p.visitor?.jobTitle || "-")} | الجنسية: ${escapeHtmlAttr(p.visitor?.nationality || "-")}</div>
          ${isSafetyApproved ? `<div class="pt-2"><div id="queryLocalQr" class="qr-local-box inline-block p-2 border border-slate-200 rounded-xl bg-white"></div></div>` : ""}
        </div>
        <div class="grid ${isSafetyApproved ? "grid-cols-2" : "grid-cols-1"} gap-2">
          ${isSafetyApproved ? `<button onclick="sharePermitLink('${escapeHtmlAttr(id)}')" class="bg-[#0d8a92] text-white font-extrabold py-2.5 rounded-2xl text-xs">🔗 مشاركة التصريح</button>` : ""}
          <button onclick="printOfficialPermitWindow(window._lastQueriedPermit)" class="bg-[#d7f0ee] text-[#094e52] font-extrabold py-2.5 rounded-2xl text-xs">📄 عرض الاستمارة الرسمية (A4)</button>
        </div>
      </div>
    `;
    if (isSafetyApproved) {
      renderLocalQR(document.getElementById("queryLocalQr"), `${window.location.href.split("?")[0]}?query=${encodeURIComponent(id)}`, 100);
    }
  } catch (err) {
    container.innerHTML = `<div class="soft-card p-6 text-center font-bold text-rose-600">⚠️ تعذر الاتصال بقاعدة البيانات: ${escapeHtmlAttr(err.message)}</div>`;
  }
}

// ============================================================================
// خامساً: لوحة الإدارة والمراقبات والأمن والسلامة (تعمل داخل admin.html)
// ============================================================================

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
      document.getElementById("navLogoutBtn")?.classList.remove("hidden");
      const badge = document.getElementById("navUserBadge");
      if (badge) { badge.classList.remove("hidden"); badge.textContent = `👤 مستخدم: ${currentUser.department}`; }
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
    btn.disabled = false; btn.textContent = "تسجيل الدخول";
  }
}

function logoutUser() {
  currentUser = null; cachedRequests = [];
  if (typeof GatePassAPI.setSessionToken === "function") GatePassAPI.setSessionToken("");
  document.getElementById("navLogoutBtn")?.classList.add("hidden");
  document.getElementById("navUserBadge")?.classList.add("hidden");
  showSection("loginSection");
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
  if (!tbody) return;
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
  if (!currentUser) return;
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

function renderDashboardRows(list) {
  const isSafety = currentUser.role === "SAFETY";
  const tbody = document.getElementById(isSafety ? "safetyTableBody" : "deptTableBody");
  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="10" class="p-6 text-center font-bold text-slate-400">لا توجد طلبات مطابقة</td></tr>`;
    return;
  }
  tbody.innerHTML = "";
  const baseUrl = window.location.href.split("?")[0].replace("admin.html", "index.html");

  list.forEach(r => {
    const idx = cachedRequests.indexOf(r);
    const v = r.visitor || {};
    const passDisplay = escapeHtmlAttr(r.gatePassNo || "قيد الاعتماد");
    const isDeptApproved = r.status === "معتمد من المراقبة" || r.status === "معتمد من الأمن والسلامة";
    const isSafetyApproved = r.status === "معتمد من الأمن والسلامة";
    const isRejected = String(r.status || "").includes("مرفوض");
    const isIncomplete = String(r.status || "").includes("استكمال");
    const entityText = r.entityType === "وزارة" ? `وزارة الكهرباء والماء (${r.companyName || r.entityDetail})` : (r.companyName || r.entityDetail);
    const deptSigBase = SIGNATURE_BASES[r.department] || "sign_electrical";
    const safetySigBase = SIGNATURE_BASES["مراقبة الأمن والسلامة"];
    const phoneDisplay = escapeHtmlAttr(r.phone || v.phone || "-");

    // ألوان حالة الطلب / آخر تحديث مثل النسخة الأصلية
    let statusColorClass = "bg-amber-100 text-amber-800 border-amber-200";
    if (isSafetyApproved) statusColorClass = "bg-emerald-100 text-emerald-800 border-emerald-200";
    else if (isDeptApproved) statusColorClass = "bg-teal-100 text-teal-800 border-teal-200";
    else if (isRejected) statusColorClass = "bg-rose-100 text-rose-800 border-rose-200";
    else if (isIncomplete) statusColorClass = "bg-sky-100 text-sky-800 border-sky-200";

    const statusBadgeHtml = `<span class="inline-block border ${statusColorClass} px-2.5 py-1 rounded-full text-[11px] font-extrabold leading-tight">${escapeHtmlAttr(r.status)}</span>`;

    // شارة جديد / تجديد التفاعلية (الضغط على تجديد يفتح سجل الزيارات السابقة)
    const visitCount = v.totalVisits || 2;
    const visitBadge = r.visitType === "تجديد"
      ? `<button onclick="openVisitorHistoryModal('${escapeHtmlAttr(r.visitorKey)}', '${escapeHtmlAttr(String(v.fullName || ""))}')" class="inline-flex flex-col items-center justify-center bg-sky-100 hover:bg-sky-200 text-sky-900 px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer leading-tight">
           <span>🔄 تجديد</span>
           <span class="font-black text-sm mt-0.5">${visitCount}</span>
         </button>`
      : `<span class="inline-flex items-center justify-center gap-1 bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full text-xs font-bold">🆕 جديد</span>`;

    if (!isSafety) {
      const sigCell = isDeptApproved
        ? `<img src="${deptSigBase}.png" class="h-8 mx-auto object-contain mix-blend-multiply" onerror="tryNextImgInline(this,'${deptSigBase}',1)" alt="Stamp" />`
        : `<button onclick="openPreviewModal(${idx})" class="btn-teal px-2.5 py-1 rounded-full text-[10px]">اعتماد المراقب</button>`;
      tbody.insertAdjacentHTML("beforeend", `
        <tr class="hover:bg-slate-50 text-xs">
          <td class="p-3 font-black whitespace-nowrap">${passDisplay}</td>
          <td class="p-3 font-extrabold">${escapeHtmlAttr(v.fullName || "-")}</td>
          <td class="p-3">${visitBadge}</td>
          <td class="p-3 text-[11px] font-bold">${escapeHtmlAttr(entityText)}</td>
          <td class="p-3 text-[11px] font-extrabold text-[#094e52] whitespace-nowrap" dir="ltr">${phoneDisplay}</td>
          <td class="p-3 text-[11px] font-bold whitespace-nowrap">من ${formatCleanDate(r.dateFrom)}<br>إلى ${formatCleanDate(r.dateTo)}</td>
          <td class="p-3">${statusBadgeHtml}</td>
          <td class="p-3">${sigCell}</td>
          <td class="p-3 whitespace-nowrap space-x-1 space-x-reverse">
            <button onclick="openPreviewModal(${idx})" class="btn-teal px-2.5 py-1 rounded-full text-[10px]">معاينة</button>
            <button onclick="printOfficialPermitWindow(cachedRequests[${idx}])" class="bg-slate-100 hover:bg-slate-200 border border-slate-300 px-2.5 py-1 rounded-full text-[10px] font-bold">PDF</button>
          </td>
        </tr>
      `);
    } else {
      const safetySigCell = isSafetyApproved
        ? `<img src="${safetySigBase}.png" class="h-11 mx-auto object-contain mix-blend-multiply" onerror="tryNextImgInline(this,'${safetySigBase}',1)" alt="Safety Stamp" />`
        : `<button onclick="openPreviewModal(${idx})" class="btn-teal px-3 py-1.5 rounded-full text-[11px]">اعتماد الأمن</button>`;
      const qrId = `rowQr_${idx}`;
      const qrCell = isSafetyApproved
        ? `<div class="flex flex-col items-center gap-1"><div id="${qrId}" class="qr-local-box"></div><button onclick="sharePermitLink('${escapeHtmlAttr(r.visitorKey)}')" class="bg-emerald-50 border border-emerald-200 text-emerald-800 px-2 py-0.5 rounded-full text-[10px] font-bold">🔗 مشاركة</button></div>`
        : `<span class="text-[10px] font-bold text-slate-400">يصدر بعد الاعتماد</span>`;
      tbody.insertAdjacentHTML("beforeend", `
        <tr class="hover:bg-slate-50">
          <td class="p-3 font-black">${passDisplay}</td>
          <td class="p-3 font-extrabold">${escapeHtmlAttr(v.fullName || "-")}<br><span class="text-[11px] text-slate-500">${escapeHtmlAttr(r.visitorKey)}</span></td>
          <td class="p-3 space-y-1">${visitBadge}<div>${statusBadgeHtml}</div></td>
          <td class="p-3 text-xs font-bold">${escapeHtmlAttr(entityText)}<br><span class="text-slate-500">${escapeHtmlAttr(r.department)}</span></td>
          <td class="p-3 text-xs font-extrabold text-[#094e52] whitespace-nowrap" dir="ltr">${phoneDisplay}</td>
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

async function openVisitorHistoryModal(visitorId, visitorName) {
  const titleEl = document.getElementById("historyModalTitle");
  const content = document.getElementById("historyModalContent");
  const modal = document.getElementById("historyModal");
  if (!modal || !content) return;
  if (titleEl) titleEl.textContent = `التصاريح السابقة: ${visitorName || visitorId}`;
  content.innerHTML = `<div class="p-4 text-center text-slate-500 font-bold">⏳ جاري جلب التصاريح السابقة...</div>`;
  modal.classList.remove("hidden");
  try {
    const res = await GatePassAPI.queryPermit(visitorId);
    const list = res.permits || [];
    window._historyPermitsCache = list;
    if (!list.length) {
      content.innerHTML = `<div class="p-4 text-center text-slate-400 font-bold">لا توجد تصاريح سابقة مسجلة.</div>`;
      return;
    }
    content.innerHTML = list.map((p, i) => `
      <div class="border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
        <div class="space-y-1">
          <div class="font-black text-[#094e52]">${escapeHtmlAttr(p.gatePassNo || "بدون رقم")} — ${escapeHtmlAttr(p.permitType)}</div>
          <div class="text-xs font-bold text-slate-600">${escapeHtmlAttr(p.department)} | من ${formatCleanDate(p.dateFrom)} إلى ${formatCleanDate(p.dateTo)}</div>
          <span class="text-[11px] font-bold text-slate-500">الحالة: ${escapeHtmlAttr(p.status)}</span>
        </div>
        <button onclick="printOfficialPermitWindow(window._historyPermitsCache[${i}])" class="btn-teal px-3 py-1 rounded-full text-xs">طباعة A4</button>
      </div>
    `).join("");
  } catch (e) {
    content.innerHTML = `<div class="p-4 text-center text-rose-600 font-bold">تعذر جلب السجل.</div>`;
  }
}
function closeHistoryModal() { document.getElementById("historyModal")?.classList.add("hidden"); }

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
  const passNoText = escapeHtmlAttr(p.gatePassNo || "قيد الاعتماد");
  const isDeptApproved = p.status === "معتمد من المراقبة" || p.status === "معتمد من الأمن والسلامة";
  const isSafetyApproved = p.status === "معتمد من الأمن والسلامة";
  const deptSigBase = SIGNATURE_BASES[p.department] || "sign_electrical";
  const safetySigBase = SIGNATURE_BASES["مراقبة الأمن والسلامة"];
  const isMinistry = p.entityType === "وزارة";
  const entityLabel = isMinistry ? "الجهة التابعة (اسم الإدارة):" : "اسم الشركة / الجهة :";
  const entityVal = escapeHtmlAttr(isMinistry ? `وزارة الكهرباء والماء (${p.companyName || p.entityDetail || "-"})` : (p.companyName || p.entityDetail || "-"));

  const w = window.open("", "_blank", "width=950,height=950");
  w.document.write(`<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>تصريح ${passNoText}</title>
    <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;800&display=swap" rel="stylesheet">
    <style>
      @page { size: A4 portrait; margin: 10mm; }
      body { font-family: 'Cairo', sans-serif; margin: 0; padding: 15px 0; color: #000; background: #f1f5f9; }
      .a4-page { width: 190mm; min-height: 274mm; margin: 0 auto; border: 2px solid #000; padding: 12mm; display: flex; flex-direction: column; justify-content: space-between; background: #fff; box-sizing: border-box; position: relative; }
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
          <tbody><tr><td>1</td><td>${escapeHtmlAttr(v.fullName || "-")}</td><td>${escapeHtmlAttr(v.jobTitle || "-")}</td><td>${escapeHtmlAttr(v.civilId || v.passportNo || "-")}</td><td>${escapeHtmlAttr(v.nationality || "-")}</td><td>${escapeHtmlAttr(v.carPlate || "-")}</td><td>${p.visitType === "تجديد" ? "تجديد" : "جديد"}</td><td dir="ltr">${dTo}</td></tr></tbody>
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

function toggleLanguage() {
  currentLang = currentLang === "ar" ? "en" : "ar";
  const isEn = currentLang === "en";
  document.documentElement.lang = isEn ? "en" : "ar";
  document.documentElement.dir = isEn ? "ltr" : "rtl";

  const subBanner = document.getElementById("subBannerText");
  if (subBanner) {
    subBanner.textContent = isEn
      ? "Gate Pass System for Personnel & Materials - Shuwaikh Power & Water Distillation Station"
      : "نظام تصاريح دخول الأفراد والمواد - محطة الشويخ لتوليد القوى الكهربائية وتقطير المياه";
  }

  const navHomeBtn = document.getElementById("navHomeBtn");
  if (navHomeBtn) navHomeBtn.textContent = isEn ? "Home" : "الرئيسية";

  const navLogoutBtn = document.getElementById("navLogoutBtn");
  if (navLogoutBtn) navLogoutBtn.textContent = isEn ? "Logout 🚪" : "تسجيل الخروج 🚪";

  showToast(isEn ? "Language switched to English" : "تم التبديل إلى اللغة العربية", "info");
}

window.addEventListener("DOMContentLoaded", () => {
  setupDateConstraints();
  const q = new URLSearchParams(window.location.search).get("query");
  if (q && document.getElementById("querySearchInput")) {
    document.getElementById("querySearchInput").value = q;
    showSection("querySection");
    executePermitQuery();
  }
});
