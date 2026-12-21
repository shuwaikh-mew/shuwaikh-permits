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
let selfieSegmenter = null;

function initSelfieSegmenter() {
  if (typeof SelfieSegmentation === "undefined" || selfieSegmenter) return;
  selfieSegmenter = new SelfieSegmentation({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/${file}`
  });
  selfieSegmenter.setOptions({ modelSelection: 1 });
}

// 1. ضبط قيود التواريخ (لا يقبل تاريخاً قديماً ولا تاريخ "إلى" قبل "من")
function getTodayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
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
      alert("⚠️ لا يمكن اختيار تاريخ قديم قبل تاريخ اليوم.");
      dateFrom.value = t;
    }
    const minEnd = dateFrom.value && dateFrom.value >= t ? dateFrom.value : t;
    dateTo.setAttribute("min", minEnd);
    if (dateTo.value && dateTo.value < minEnd) {
      dateTo.value = minEnd;
    }
  };

  const validateTo = () => {
    const t = getTodayISO();
    const minAllowed = dateFrom.value && dateFrom.value >= t ? dateFrom.value : t;
    if (dateTo.value && dateTo.value < minAllowed) {
      alert("⚠️ تاريخ (إلى) يجب أن يكون بعد أو مساوياً لتاريخ (من).");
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

// تغيير النص فقط مع تثبيت اتجاه ومكان الشريط العلوي والشعار
function toggleLanguage() {
  currentLang = currentLang === "ar" ? "en" : "ar";
  document.documentElement.lang = currentLang;
  document.documentElement.dir = "rtl";
  const headerEl = document.querySelector("header");
  if (headerEl) headerEl.dir = "rtl";

  const isEn = currentLang === "en";

  const mainTitle = document.getElementById("headerMainTitle");
  if (mainTitle) mainTitle.textContent = isEn
    ? "Ministry of Electricity & Water & Renewable Energy"
    : "وزارة الكهرباء والماء والطاقة المتجددة";

  const loginBtn = document.getElementById("navLoginBtn");
  if (loginBtn) loginBtn.innerHTML = isEn
    ? `<span>🔒</span><span>Admin & Departments</span>`
    : `<span>🔒</span><span>دخول الإدارة والمراقبات</span>`;

  const logoutBtn = document.getElementById("navLogoutBtn");
  if (logoutBtn) logoutBtn.textContent = isEn ? "Logout 🚪" : "تسجيل الخروج 🚪";

  const subBanner = document.querySelector(".sub-banner p");
  if (subBanner) subBanner.textContent = isEn
    ? "Gate Pass Management System - Shuwaikh Power Generation & Water Desalination Station"
    : "نظام تصاريح دخول الأفراد والمواد - محطة الشويخ لتوليد القوى الكهربائية وتقطير المياه";

  const homeH2 = document.querySelectorAll("#homeSection h2");
  if (homeH2.length >= 2) {
    homeH2[0].textContent = isEn ? "New Gate Pass Request" : "طلب تصريح دخول جديد";
    homeH2[1].textContent = isEn ? "Check Permit Status" : "الاستعلام عن تصريح";
  }

  const homeBtns = document.querySelectorAll("#homeSection button");
  if (homeBtns.length >= 2) {
    homeBtns[0].textContent = isEn ? "Submit New Request ←" : "تقديم طلب تصريح جديد ←";
    homeBtns[1].textContent = isEn ? "🔍 Search Permit" : "🔍 بحث واستعلام";
  }

  const homeInput = document.getElementById("homeQuickQueryInput");
  if (homeInput) homeInput.placeholder = isEn
    ? "Enter Civil ID (12 digits) or Passport No..."
    : "أدخل الرقم المدني (12 رقم) أو رقم الجواز...";

  const qInput = document.getElementById("querySearchInput");
  if (qInput) qInput.placeholder = isEn
    ? "Enter Civil ID or Passport No..."
    : "أدخل الرقم المدني أو رقم الجواز...";

  const loginH2 = document.querySelector("#loginSection h2");
  if (loginH2) loginH2.textContent = isEn ? "Admin & Departments Login" : "دخول الإدارة والمراقبات";

  const loginSubmit = document.getElementById("loginSubmitBtn");
  if (loginSubmit) loginSubmit.textContent = isEn ? "Sign In" : "تسجيل الدخول";

  const submitPermitBtn = document.getElementById("submitPermitBtn");
  if (submitPermitBtn) submitPermitBtn.textContent = isEn ? "Submit Request for Approval" : "إرسال الطلب للمراجعة والاعتماد";
}

function showSection(sectionId) {
  ["homeSection", "requestSection", "querySection", "loginSection", "deptDashboardSection", "safetyDashboardSection"]
    .forEach(id => document.getElementById(id)?.classList.add("hidden"));
  document.getElementById(sectionId)?.classList.remove("hidden");

  if (sectionId === "requestSection") {
    initSelfieSegmenter();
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
  document.getElementById("companyName").required = isCompany;
  document.getElementById("contractNo").required = isCompany;
  document.getElementById("contractEnd").required = isCompany;
  document.getElementById("ministryEntity").required = !isCompany;
}

function togglePermitTypeFields() {
  const permitType = document.getElementById("permitTypeSelect").value;
  const hideVisitors = permitType === "مواد";
  const hideMaterials = permitType === "أفراد";

  document.getElementById("visitorsSectionWrapper").classList.toggle("hidden", hideVisitors);
  document.getElementById("materialsSectionWrapper").classList.toggle("hidden", hideMaterials);

  document.querySelectorAll("[id^='matPhotoFile_']").forEach(el => {
    el.required = !hideMaterials;
  });
}

function addVisitorCard() {
  visitorCounter++;
  const idx = visitorCounter;
  const html = `
    <div id="visitorCard_${idx}" class="border border-[#c5dedd] rounded-2xl p-5 bg-white space-y-4">
      <div class="flex items-center justify-between border-b border-slate-100 pb-2">
        <div class="flex items-center gap-3">
          <span class="font-extrabold text-[#2a6b68] text-sm">فرد #${idx}</span>
          <span id="visitBadge_${idx}" class="hidden text-xs font-bold px-3 py-1 rounded-full"></span>
        </div>
        ${idx > 1 ? `<button type="button" onclick="document.getElementById('visitorCard_${idx}').remove()" class="text-rose-600 text-xs font-bold">✕ حذف</button>` : ""}
      </div>
      <div class="grid md:grid-cols-3 gap-4">
        <div><label class="block text-xs font-bold text-slate-700 mb-1">الاسم الكامل *</label><input type="text" id="fullName_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
        <div><label class="block text-xs font-bold text-slate-700 mb-1">الرقم المدني (12 رقم)</label><input type="text" id="civilId_${idx}" maxlength="12" oninput="this.value=this.value.replace(/[^0-9]/g,''); toggleSmartAttachments(${idx})" onblur="handleVisitorLookup(${idx},'civil')" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
        <div><label class="block text-xs font-bold text-slate-700 mb-1">رقم الجواز (للزوار الأجانب)</label><input type="text" id="passportNo_${idx}" oninput="toggleSmartAttachments(${idx})" onblur="handleVisitorLookup(${idx},'passport')" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
      </div>
      <div class="grid md:grid-cols-3 gap-4">
        <div><label class="block text-xs font-bold text-slate-700 mb-1">المسمى الوظيفي *</label><input type="text" id="jobTitle_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
        <div><label class="block text-xs font-bold text-slate-700 mb-1">الجنسية *</label><input type="text" id="nationality_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
        <div><label class="block text-xs font-bold text-slate-700 mb-1">رقم السيارة</label><input type="text" id="carPlate_${idx}" oninput="toggleSmartAttachments(${idx})" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
      </div>
      <div id="civilAttachBox_${idx}" class="hidden bg-[#f4fafa] p-3 rounded-xl border border-[#96d7d3] flex items-center justify-between gap-4">
        <div class="flex-grow">
          <label class="block text-xs font-bold text-[#2a6b68] mb-1">صورة البطاقة المدنية (أو لقطة شاشة من هويتي) *</label>
          <input type="file" id="idCardFile_${idx}" accept="image/*" onchange="extractCleanPersonPhoto(event, ${idx})" class="text-xs w-full" />
          <div id="aiStatus_${idx}" class="text-[11px] font-bold text-teal-700 mt-1"></div>
        </div>
        <img id="aiPhotoPreview_${idx}" class="hidden w-14 h-16 object-contain rounded-lg border-2 border-[#5aa8a3] bg-white" alt="صورة مقصوصة" />
      </div>
      <div id="passportAttachBox_${idx}" class="hidden grid md:grid-cols-2 gap-4 bg-amber-50/70 p-3 rounded-xl border border-amber-200">
        <div><label class="block text-xs font-bold text-amber-800 mb-1">صورة الجواز *</label><input type="file" id="passportFile_${idx}" accept="image/*,.pdf" class="text-xs w-full" /></div>
        <div><label class="block text-xs font-bold text-amber-800 mb-1">صورة الفيزا / سمة الدخول</label><input type="file" id="visaFile_${idx}" accept="image/*,.pdf" class="text-xs w-full" /></div>
      </div>
      <div id="carAttachBox_${idx}" class="hidden grid md:grid-cols-2 gap-4 bg-indigo-50/60 p-3 rounded-xl border border-indigo-200">
        <div><label class="block text-xs font-bold text-indigo-800 mb-1">دفتر السيارة</label><input type="file" id="carRegFile_${idx}" accept="image/*,.pdf" class="text-xs w-full" /></div>
        <div><label class="block text-xs font-bold text-indigo-800 mb-1">رخصة القيادة</label><input type="file" id="licenseFile_${idx}" accept="image/*,.pdf" class="text-xs w-full" /></div>
      </div>
      <input type="hidden" id="idCardBase64_${idx}" /><input type="hidden" id="aiPhotoBase64_${idx}" /><input type="hidden" id="isRenewal_${idx}" value="false" />
    </div>
  `;
  document.getElementById("visitorsContainer").insertAdjacentHTML("beforeend", html);
}

function addMaterialCard() {
  materialCounter++;
  const idx = materialCounter;
  const permitType = document.getElementById("permitTypeSelect").value;
  const isReq = permitType !== "أفراد" ? "required" : "";
  const html = `
    <div id="materialCard_${idx}" class="border border-[#c5dedd] rounded-2xl p-5 bg-white space-y-4">
      <div class="flex items-center justify-between border-b border-slate-100 pb-2">
        <span class="font-extrabold text-[#2a6b68] text-sm">مادة / معدة #${idx}</span>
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
      <div class="grid md:grid-cols-3 gap-4">
        <div><label class="block text-xs font-bold text-slate-700 mb-1">الرقم المدني للمرافق *</label><input type="text" id="matEscortId_${idx}" maxlength="12" oninput="this.value=this.value.replace(/[^0-9]/g,'')" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
        <div><label class="block text-xs font-bold text-slate-700 mb-1">رقم سيارة المرافق</label><input type="text" id="matEscortCar_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" /></div>
        <div>
          <label class="block text-xs font-bold text-rose-700 mb-1">صورة المواد (رفع أو تصوير) *</label>
          <input type="file" id="matPhotoFile_${idx}" accept="image/*" capture="environment" ${isReq} class="text-xs w-full" />
        </div>
      </div>
    </div>
  `;
  document.getElementById("materialsContainer").insertAdjacentHTML("beforeend", html);
}

function toggleSmartAttachments(idx) {
  const hasCivil = document.getElementById(`civilId_${idx}`)?.value.trim().length > 0;
  const hasPassport = document.getElementById(`passportNo_${idx}`)?.value.trim().length > 0;
  const hasCar = document.getElementById(`carPlate_${idx}`)?.value.trim().length > 0;
  const isRenewal = document.getElementById(`isRenewal_${idx}`)?.value === "true";

  document.getElementById(`civilAttachBox_${idx}`)?.classList.toggle("hidden", !hasCivil);
  document.getElementById(`passportAttachBox_${idx}`)?.classList.toggle("hidden", !hasPassport);
  document.getElementById(`carAttachBox_${idx}`)?.classList.toggle("hidden", !hasCar);
  if (document.getElementById(`idCardFile_${idx}`)) document.getElementById(`idCardFile_${idx}`).required = hasCivil && !isRenewal;
  if (document.getElementById(`passportFile_${idx}`)) document.getElementById(`passportFile_${idx}`).required = hasPassport && !isRenewal;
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

// 2. استخراج الوجه والجسد بدقة عالية مع عزل الخلفية إلى أبيض نقي (#FFFFFF)
async function extractCleanPersonPhoto(event, idx) {
  const file = event.target.files[0];
  if (!file) return;
  const previewEl = document.getElementById(`aiPhotoPreview_${idx}`);
  const statusEl = document.getElementById(`aiStatus_${idx}`);
  if (statusEl) statusEl.textContent = "⏳ جاري تحليل الصورة واستخراج الوجه والجسد بخلفية بيضاء...";

  const reader = new FileReader();
  reader.onload = async function (e) {
    const rawBase64 = e.target.result;
    document.getElementById(`idCardBase64_${idx}`).value = rawBase64;

    const img = new Image();
    img.onload = async function () {
      const maxDim = 1024;
      let workW = img.width;
      let workH = img.height;
      if (workW > maxDim || workH > maxDim) {
        const scale = Math.min(maxDim / workW, maxDim / workH);
        workW = Math.round(workW * scale);
        workH = Math.round(workH * scale);
      }

      const workCanvas = document.createElement("canvas");
      workCanvas.width = workW;
      workCanvas.height = workH;
      workCanvas.getContext("2d").drawImage(img, 0, 0, workW, workH);

      let isPortraitScreenshot = workH > workW * 1.2;
      let cropX = isPortraitScreenshot ? workW * 0.04 : workW * 0.04;
      let cropY = isPortraitScreenshot ? workH * 0.14 : workH * 0.18;
      let cropW = isPortraitScreenshot ? workW * 0.34 : workW * 0.30;
      let cropH = isPortraitScreenshot ? workH * 0.36 : workH * 0.58;

      if ("FaceDetector" in window) {
        try {
          const detector = new FaceDetector({ fastMode: false, maxDetectedFaces: 3 });
          const faces = await detector.detect(workCanvas);
          if (faces.length > 0) {
            faces.sort((a, b) => (b.boundingBox.width * b.boundingBox.height) - (a.boundingBox.width * a.boundingBox.height));
            const box = faces[0].boundingBox;
            const cx = box.x + box.width / 2;
            const cy = box.y + box.height / 2;
            const targetW = box.width * 2.2;
            const targetH = targetW * 1.25;
            cropX = Math.max(0, cx - targetW / 2);
            cropY = Math.max(0, cy - targetH * 0.40);
            cropW = Math.min(workW - cropX, targetW);
            cropH = Math.min(workH - cropY, targetH);
          }
        } catch (err) {}
      }

      const cropCanvas = document.createElement("canvas");
      cropCanvas.width = 300;
      cropCanvas.height = 375;
      const cropCtx = cropCanvas.getContext("2d");
      cropCtx.fillStyle = "#ffffff";
      cropCtx.fillRect(0, 0, 300, 375);
      cropCtx.drawImage(workCanvas, cropX, cropY, cropW, cropH, 0, 0, 300, 375);

      if (selfieSegmenter) {
        try {
          await new Promise((resolve) => {
            selfieSegmenter.onResults((results) => {
              const fgCanvas = document.createElement("canvas");
              fgCanvas.width = 300;
              fgCanvas.height = 375;
              const fgCtx = fgCanvas.getContext("2d");
              fgCtx.clearRect(0, 0, 300, 375);
              fgCtx.drawImage(results.segmentationMask, 0, 0, 300, 375);
              fgCtx.globalCompositeOperation = "source-in";
              fgCtx.drawImage(results.image, 0, 0, 300, 375);

              const outCanvas = document.createElement("canvas");
              outCanvas.width = 300;
              outCanvas.height = 375;
              const outCtx = outCanvas.getContext("2d");
              outCtx.fillStyle = "#ffffff";
              outCtx.fillRect(0, 0, 300, 375);
              outCtx.drawImage(fgCanvas, 0, 0);

              const cleanJpg = outCanvas.toDataURL("image/jpeg", 0.95);
              document.getElementById(`aiPhotoBase64_${idx}`).value = cleanJpg;
              previewEl.src = cleanJpg;
              previewEl.classList.remove("hidden");
              if (statusEl) statusEl.textContent = "✅ تم استخراج الوجه والجسد بخلفية بيضاء نقية";
              resolve();
            });
            selfieSegmenter.send({ image: cropCanvas });
          });
          return;
        } catch (err) {}
      }

      const fallbackJpg = cropCanvas.toDataURL("image/jpeg", 0.95);
      document.getElementById(`aiPhotoBase64_${idx}`).value = fallbackJpg;
      previewEl.src = fallbackJpg;
      previewEl.classList.remove("hidden");
      if (statusEl) statusEl.textContent = "✅ تم استخراج الصورة الشخصية";
    };
    img.src = rawBase64;
  };
  reader.readAsDataURL(file);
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

async function handlePermitSubmit(event) {
  event.preventDefault();
  const phoneVal = document.getElementById("phone").value.trim();
  if (!/^[0-9]{8}$/.test(phoneVal)) return alert("⚠️ رقم الهاتف يجب أن يكون 8 أرقام فقط.");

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
      if (!name) continue;
      if (!matFile?.files?.length) {
        return alert(`⚠️ يرجى إرفاق أو تصوير صورة المادة (${name}) أولاً.`);
      }
      materialsList.push({
        name,
        serial: document.getElementById(`matSerial_${idx}`).value.trim(),
        qty: document.getElementById(`matQty_${idx}`).value,
        owner: document.getElementById(`matOwner_${idx}`).value,
        move: document.getElementById(`matMove_${idx}`).value,
        escortName: document.getElementById(`matEscortName_${idx}`).value.trim(),
        escortId: document.getElementById(`matEscortId_${idx}`).value.trim(),
        escortCar: document.getElementById(`matEscortCar_${idx}`).value.trim(),
        imageBase64: await fileToBase64(matFile)
      });
    }
  }

  const btn = document.getElementById("submitPermitBtn");
  btn.disabled = true; btn.textContent = "⏳ جاري الإرسال...";
  try {
    if (permitType !== "مواد") {
      for (const card of document.querySelectorAll("[id^='visitorCard_']")) {
        const idx = card.id.split("_")[1];
        const civilId = document.getElementById(`civilId_${idx}`).value.trim();
        const passportNo = document.getElementById(`passportNo_${idx}`).value.trim();
        if (!civilId && !passportNo) continue;
        visitors.push({
          civilId, passportNo,
          fullName: document.getElementById(`fullName_${idx}`).value.trim(),
          nationality: document.getElementById(`nationality_${idx}`).value.trim(),
          jobTitle: document.getElementById(`jobTitle_${idx}`).value.trim(),
          carPlate: document.getElementById(`carPlate_${idx}`).value.trim(),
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
        civilId: materialsList[0].escortId,
        fullName: materialsList[0].escortName,
        jobTitle: "مرافق مواد",
        nationality: "-",
        carPlate: materialsList[0].escortCar,
        idCardBase64: materialsList[0].imageBase64 || ""
      });
    }

    const matsForSheet = materialsList.map(({ imageBase64, ...rest }) => rest);

    const res = await GatePassAPI.submitRequest({
      entityType,
      permitType,
      department: document.getElementById("departmentSelect").value,
      companyName: entityType === "company" ? companyNameVal : ministryEntityVal,
      contractNo: document.getElementById("contractNo").value.trim(),
      contractEnd: document.getElementById("contractEnd").value,
      ministryEntity: ministryEntityVal,
      engineerName: document.getElementById("engineerName").value.trim(),
      phone: phoneVal,
      dateFrom: dateFromVal,
      dateTo: dateToVal,
      purpose: document.getElementById("purpose").value.trim(),
      materialsDesc: JSON.stringify(matsForSheet),
      visitors
    });

    if (res.status === "success") {
      alert("✅ تم إرسال الطلب بنجاح للمراجعة والاعتماد.");
      document.getElementById("permitForm").reset();
      document.getElementById("visitorsContainer").innerHTML = "";
      document.getElementById("materialsContainer").innerHTML = "";
      visitorCounter = 0; materialCounter = 0;
      showSection("homeSection");
    } else alert("حدث خطأ: " + res.message);
  } catch (err) {
    alert("تعذر الاتصال بقاعدة البيانات: " + err.message);
  } finally {
    btn.disabled = false; btn.textContent = "إرسال الطلب للمراجعة والاعتماد";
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
  navigator.clipboard.writeText(url).then(() => alert("✅ تم نسخ رابط التصريح الذكي!"));
}

function quickQueryFromHome() {
  const val = document.getElementById("homeQuickQueryInput").value.trim();
  if (!val) return alert("يرجى إدخال الرقم المدني أو رقم الجواز.");
  document.getElementById("querySearchInput").value = val;
  showSection("querySection");
  executePermitQuery();
}

async function executePermitQuery() {
  const id = document.getElementById("querySearchInput").value.trim();
  if (!id) return alert("يرجى إدخال الرقم المدني أو رقم الجواز.");
  const container = document.getElementById("queryResultsContainer");
  container.innerHTML = `<div class="soft-card p-6 text-center font-bold text-slate-500">⏳ جاري التحقق من حالة التصريح...</div>`;

  try {
    if (typeof API_URL === "undefined" || API_URL.includes("YOUR_NEW_WEB_APP_URL")) {
      throw new Error("لم يتم وضع رابط Google Apps Script في ملف api.js");
    }
    const res = await GatePassAPI.queryPermit(id);
    if (res.status !== "success" || !res.permits?.length) {
      container.innerHTML = `<div class="soft-card p-6 text-center font-bold text-rose-600">❌ لا توجد تصاريح مسجلة لهذا الرقم.</div>`;
      return;
    }

    container.innerHTML = "";
    const baseUrl = window.location.href.split("?")[0];
    res.permits.forEach(p => {
      const dFrom = formatCleanDate(p.dateFrom), dTo = formatCleanDate(p.dateTo);
      const isExpired = dTo !== "-" && dTo < getTodayISO();
      const isSafetyApproved = p.status === "معتمد من الأمن والسلامة";
      const isActiveValid = isSafetyApproved && !isExpired;
      const bannerBg = isActiveValid ? "bg-[#2f8f8b]" : "bg-rose-600";
      const bannerTitle = isActiveValid
        ? "✓ تصريح ساري ومعتمد من الأمن والسلامة"
        : (isExpired ? "✕ هذا التصريح غير ساري - منتهي الصلاحية" : `الحالة: ${p.status}`);
      const photoSrc = getDirectDriveImage(p.visitor?.photoUrl || p.visitor?.idCardUrl);
      const qrSrc = getQrImageUrl(`${baseUrl}?query=${encodeURIComponent(id)}`, 120);

      container.insertAdjacentHTML("beforeend", `
        <div class="max-w-md mx-auto soft-card overflow-hidden border-2 ${isActiveValid ? "border-[#2f8f8b]" : "border-rose-600"}">
          <div class="${bannerBg} text-white text-center py-4 px-5">
            <div class="text-base font-black">${bannerTitle}</div>
            <div class="text-xs font-bold mt-1">رقم التصريح: ${p.gatePassNo || "قيد الاعتماد"}</div>
          </div>
          <div class="p-6 space-y-4 bg-white text-center">
            ${photoSrc ? `<img src="${photoSrc}" class="w-32 h-36 object-contain mx-auto rounded-2xl bg-slate-50 border border-slate-200 p-1" alt="صورة الزائر" />` : ""}
            <div class="space-y-1">
              <div class="text-xl font-black text-slate-900">${p.visitor?.fullName || id}</div>
              <div class="text-sm font-bold text-slate-600">${p.visitor?.civilId || p.visitor?.passportNo || id}</div>
              <div class="text-xs font-bold text-slate-500">${p.visitor?.jobTitle || ""} — ${p.companyName || p.entityDetail}</div>
              ${p.visitor?.carPlate ? `<div class="text-xs font-bold text-indigo-700">سيارة: ${p.visitor.carPlate}</div>` : ""}
              <div class="text-xs font-extrabold ${isActiveValid ? "text-[#2f8f8b]" : "text-rose-700"} pt-1">📅 من ${dFrom} إلى ${dTo}</div>
            </div>
            ${isSafetyApproved
              ? `<img src="${qrSrc}" class="w-28 h-28 mx-auto p-1 border border-slate-200 rounded-xl bg-white" alt="QR" />`
              : `<div class="text-xs font-bold text-slate-400 p-3 border border-dashed rounded-xl">الباركود يصدر بعد اعتماد الأمن والسلامة فقط</div>`}
            <div class="grid ${isSafetyApproved ? "grid-cols-2" : "grid-cols-1"} gap-2 pt-2">
              ${isSafetyApproved ? `<button onclick="sharePermitLink('${id}')" class="btn-mint py-2.5 rounded-full text-xs">🔗 مشاركة</button>` : ""}
              <button onclick='printOfficialPermitWindow(${JSON.stringify(p).replace(/'/g, "&#39;")})' class="bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold py-2.5 rounded-full text-xs">عرض الاستمارة الرسمية (A4)</button>
            </div>
          </div>
        </div>
      `);
    });
  } catch (err) {
    container.innerHTML = `<div class="soft-card p-6 text-center font-bold text-rose-600">⚠️ تعذر الاتصال بقاعدة البيانات: ${err.message}</div>`;
  }
}

async function handleAdminLogin(event) {
  event.preventDefault();
  const btn = document.getElementById("loginSubmitBtn");
  const errBox = document.getElementById("loginErrorBox");
  errBox.classList.add("hidden");
  btn.disabled = true; btn.textContent = "⏳ جاري التحقق...";
  try {
    if (typeof API_URL === "undefined" || API_URL.includes("YOUR_NEW_WEB_APP_URL")) {
      throw new Error("يرجى وضع رابط Google Apps Script (/exec) داخل ملف api.js.");
    }
    const res = await GatePassAPI.login(
      document.getElementById("loginUsername").value.trim(),
      document.getElementById("loginPassword").value.trim()
    );
    if (res?.status === "success") {
      currentUser = res.user;
      document.getElementById("navLoginBtn").classList.add("hidden");
      document.getElementById("navLogoutBtn").classList.remove("hidden");
      if (currentUser.role === "SAFETY") {
        document.getElementById("safetyCurrentUsername").textContent = currentUser.username;
        showSection("safetyDashboardSection");
      } else {
        document.getElementById("deptDashboardTitle").textContent = currentUser.department;
        document.getElementById("deptCurrentUsername").textContent = currentUser.username;
        showSection("deptDashboardSection");
      }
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
  document.getElementById("navLoginBtn").classList.remove("hidden");
  document.getElementById("navLogoutBtn").classList.add("hidden");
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
  tbody.innerHTML = `<tr><td colspan="8" class="p-6 text-center font-bold text-slate-500">⏳ جاري التحميل...</td></tr>`;
  try {
    const res = await GatePassAPI.getRequests(currentUser.role, currentUser.department);
    cachedRequests = res.requests || [];
    updateDashboardStats();
    filterDashboardTable();
  } catch (e) {
    tbody.innerHTML = `<tr><td colspan="8" class="p-6 text-center font-bold text-rose-600">⚠️ تعذر جلب البيانات: ${e.message}</td></tr>`;
  }
}

function updateDashboardStats() {
  const isSafety = currentUser.role === "SAFETY";
  if (!isSafety) {
    document.getElementById("deptStatTotal").textContent = cachedRequests.length;
    document.getElementById("deptStatPending").textContent = cachedRequests.filter(r => r.status === "قيد المراجعة").length;
    document.getElementById("deptStatApproved").textContent = cachedRequests.filter(r => r.status.includes("معتمد")).length;
    document.getElementById("deptStatRejected").textContent = cachedRequests.filter(r => r.status.includes("مرفوض")).length;
  } else {
    document.getElementById("safetyStatTotal").textContent = cachedRequests.length;
    document.getElementById("safetyStatPending").textContent = cachedRequests.filter(r => r.status !== "معتمد من الأمن والسلامة").length;
    document.getElementById("safetyStatApproved").textContent = cachedRequests.filter(r => r.status === "معتمد من الأمن والسلامة").length;
    document.getElementById("safetyStatAttended").textContent = cachedRequests.filter(r => r.attendance === "حضر").length;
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

function renderDashboardRows(list) {
  const isSafety = currentUser.role === "SAFETY";
  const tbody = document.getElementById(isSafety ? "safetyTableBody" : "deptTableBody");
  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="p-6 text-center font-bold text-slate-400">لا توجد طلبات مطابقة</td></tr>`;
    return;
  }
  tbody.innerHTML = "";
  const baseUrl = window.location.href.split("?")[0];

  list.forEach(r => {
    const idx = cachedRequests.indexOf(r);
    const v = r.visitor || {};
    const passDisplay = r.gatePassNo || "قيد الاعتماد";
    const isDeptApproved = r.status === "معتمد من المراقبة" || r.status === "معتمد من الأمن والسلامة";
    const isSafetyApproved = r.status === "معتمد من الأمن والسلامة";
    const visitBadge = r.visitType === "تجديد"
      ? `<span class="bg-sky-100 text-sky-800 px-2.5 py-0.5 rounded-full text-xs font-bold">🔄 تجديد (${v.totalVisits || 2})</span>`
      : `<span class="bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full text-xs font-bold">🆕 جديد</span>`;

    const deptSigBase = SIGNATURE_BASES[r.department] || "sign_electrical";
    const safetySigBase = SIGNATURE_BASES["مراقبة الأمن والسلامة"];

    if (!isSafety) {
      const sigCell = isDeptApproved
        ? `<img src="${deptSigBase}.png" class="h-10 mx-auto object-contain mix-blend-multiply" onerror="tryNextImgInline(this,'${deptSigBase}',1)" />`
        : `<button onclick="openPreviewModal(${idx})" class="btn-mint px-3 py-1 rounded-full text-[11px]">اعتماد وإصدار الرقم</button>`;
      const statusBadge = isDeptApproved
        ? `<span class="bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-full text-xs font-extrabold">معتمد</span>`
        : `<span class="bg-amber-100 text-amber-800 px-2.5 py-1 rounded-full text-xs font-extrabold">${r.status}</span>`;
      tbody.insertAdjacentHTML("beforeend", `
        <tr class="hover:bg-slate-50">
          <td class="p-3 font-black">${passDisplay}</td>
          <td class="p-3 font-extrabold">${v.fullName || "-"}</td>
          <td class="p-3">${visitBadge}</td>
          <td class="p-3 text-xs font-bold">${r.companyName || r.entityDetail}</td>
          <td class="p-3 text-xs font-bold">من ${formatCleanDate(r.dateFrom)} إلى ${formatCleanDate(r.dateTo)}</td>
          <td class="p-3">${statusBadge}</td>
          <td class="p-3">${sigCell}</td>
          <td class="p-3 space-x-1 space-x-reverse">
            <button onclick="openPreviewModal(${idx})" class="btn-mint px-3 py-1 rounded-full text-xs">معاينة</button>
            <button onclick='printOfficialPermitWindow(${JSON.stringify(r).replace(/'/g, "&#39;")})' class="bg-slate-200 px-3 py-1 rounded-full text-xs font-bold">PDF</button>
          </td>
        </tr>
      `);
    } else {
      const safetySigCell = isSafetyApproved
        ? `<img src="${safetySigBase}.png" class="h-10 mx-auto object-contain mix-blend-multiply" onerror="tryNextImgInline(this,'${safetySigBase}',1)" />`
        : `<button onclick="openPreviewModal(${idx})" class="btn-mint px-3 py-1 rounded-full text-[11px]">تم اعتماده من الأمن</button>`;
      const qrCell = isSafetyApproved
        ? `<div class="flex flex-col items-center gap-1"><img src="${getQrImageUrl(`${baseUrl}?query=${encodeURIComponent(r.visitorKey)}`, 56)}" class="w-11 h-11 border rounded" /><button onclick="sharePermitLink('${r.visitorKey}')" class="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full text-[10px] font-bold">🔗 مشاركة</button></div>`
        : `<span class="text-[10px] font-bold text-slate-400">يصدر بعد اعتماد الأمن</span>`;
      tbody.insertAdjacentHTML("beforeend", `
        <tr class="hover:bg-slate-50">
          <td class="p-3 font-black">${passDisplay}</td>
          <td class="p-3 font-extrabold">${v.fullName || "-"}<br><span class="text-[11px] text-slate-500">${r.visitorKey}</span></td>
          <td class="p-3">${visitBadge}</td>
          <td class="p-3 text-xs font-bold">${r.department}<br><span class="text-slate-500">${r.companyName || r.entityDetail}</span></td>
          <td class="p-3 text-xs font-bold">من ${formatCleanDate(r.dateFrom)} إلى ${formatCleanDate(r.dateTo)}</td>
          <td class="p-3">${safetySigCell}</td>
          <td class="p-3">${qrCell}</td>
          <td class="p-3 space-y-1">
            <div class="flex justify-center gap-1">
              <button onclick="openPreviewModal(${idx})" class="btn-mint px-2.5 py-1 rounded-full text-xs">معاينة</button>
              <button onclick='printOfficialPermitWindow(${JSON.stringify(r).replace(/'/g, "&#39;")})' class="bg-slate-200 px-2.5 py-1 rounded-full text-xs font-bold">A4</button>
            </div>
            <select onchange="changeVisitorAttendance('${r.sheetName}', ${r.rowIndex}, this.value)" class="border border-slate-300 rounded-full px-2 py-0.5 text-[11px] font-bold bg-white">
              <option value="قيد الانتظار" ${r.attendance === "قيد الانتظار" ? "selected" : ""}>قيد الانتظار</option>
              <option value="حضر" ${r.attendance === "حضر" ? "selected" : ""}>✅ حضر</option>
              <option value="لم يحضر" ${r.attendance === "لم يحضر" ? "selected" : ""}>❌ لم يحضر</option>
            </select>
          </td>
        </tr>
      `);
    }
  });
}

function openPreviewModal(idx) {
  const r = cachedRequests[idx];
  const v = r.visitor || {};
  document.getElementById("previewModalContent").innerHTML = `
    <div class="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
      <div><span class="text-slate-500 font-bold">رقم التصريح:</span> <div class="font-black text-[#2a6b68]">${r.gatePassNo || "قيد الاعتماد"}</div></div>
      <div><span class="text-slate-500 font-bold">حالة الزائر:</span> <div class="font-black">${r.visitType}</div></div>
      <div><span class="text-slate-500 font-bold">الاسم:</span> <div class="font-black">${v.fullName || "-"}</div></div>
      <div><span class="text-slate-500 font-bold">الرقم المدني / الجواز:</span> <div class="font-black">${r.visitorKey}</div></div>
      <div><span class="text-slate-500 font-bold">المراقبة:</span> <div class="font-bold">${r.department}</div></div>
      <div><span class="text-slate-500 font-bold">الجهة التابعة (اسم الإدارة / الشركة):</span> <div class="font-bold">${r.companyName || r.entityDetail}</div></div>
      <div class="col-span-2"><span class="text-slate-500 font-bold">المدة:</span> <span class="font-bold">من ${formatCleanDate(r.dateFrom)} إلى ${formatCleanDate(r.dateTo)}</span></div>
      <div class="col-span-2"><span class="text-slate-500 font-bold">سبب الزيارة:</span> <span class="font-bold">${r.purpose || "-"}</span></div>
    </div>
    <div class="flex flex-wrap gap-2">
      ${v.idCardUrl ? `<a href="${v.idCardUrl}" target="_blank" class="bg-teal-50 border border-teal-200 text-teal-800 px-3 py-1.5 rounded-xl text-xs font-bold">📎 عرض البطاقة المدنية / المرفق</a>` : ""}
      ${v.photoUrl ? `<a href="${v.photoUrl}" target="_blank" class="bg-sky-50 border border-sky-200 text-sky-800 px-3 py-1.5 rounded-xl text-xs font-bold">🖼️ الصورة الشخصية (AI)</a>` : ""}
      ${v.passportUrl ? `<a href="${v.passportUrl}" target="_blank" class="bg-amber-50 border border-amber-200 text-amber-800 px-3 py-1.5 rounded-xl text-xs font-bold">📎 عرض الجواز</a>` : ""}
    </div>
    <div>
      <label class="block text-xs font-extrabold text-slate-700 mb-1">تعليق الإدارة / سبب الرفض أو الاستكمال:</label>
      <textarea id="adminDecisionReason" rows="2" class="w-full border border-slate-300 rounded-xl p-3 text-sm" placeholder="اكتب السبب (إلزامي عند الرفض أو الاستكمال)..."></textarea>
    </div>
  `;
  const isSafety = currentUser.role === "SAFETY";
  document.getElementById("previewModalFooter").innerHTML = `
    <button onclick="submitDecision('${r.sheetName}', ${r.rowIndex}, '${isSafety ? "معتمد من الأمن والسلامة" : "معتمد من المراقبة"}', false)" class="bg-emerald-600 text-white px-4 py-2 rounded-full text-xs font-bold">✓ ${isSafety ? "تم اعتماده من الأمن والسلامة (تفعيل الباركود)" : "اعتماد المراقبة وإصدار الرقم"}</button>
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
  const headers = ["رقم التصريح", "نوع التصريح", "الاسم", "الرقم المدني / الجواز", "جديد/تجديد", "الجهة التابعة", "المراقبة", "رقم التواصل", "من تاريخ", "إلى تاريخ", "الحالة"];
  const rows = cachedRequests.map(r => [r.gatePassNo || "قيد الاعتماد", r.permitType, r.visitor?.fullName || "", r.visitorKey, r.visitType, r.companyName || r.entityDetail, r.department, r.phone, formatCleanDate(r.dateFrom), formatCleanDate(r.dateTo), r.status]);
  const csv = "\uFEFF" + [headers, ...rows].map(e => e.map(c => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
  a.download = `Shuwaikh_Permits_${getTodayISO()}.csv`;
  a.click();
}

// 3. الفورما الرسمية A4 مع ترتيب التوقيع الجديد (العنوان ثم اسم المراقبة ثم صورة التوقيع والختم)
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
  const entityLabel = p.entityType === "وزارة" ? "الجهة التابعة (اسم الإدارة):" : "اسم الشركة / الجهة :";
  const entityVal = p.companyName || p.entityDetail || "-";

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
        <div class="sig-dept-name">مراقبة الأمن والسلامة</div>
        <div class="sig-holder">${isSafetyApproved ? `<img src="${safetySigBase}.png" class="sig-img" onerror="tryNextImg(this,'${safetySigBase}',1)" />` : ""}</div>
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
                <td>1</td><td>${v.fullName || "-"}</td><td>${v.jobTitle || "-"}</td><td>${v.civilId || v.passportNo || "-"}</td><td>${v.nationality || "-"}</td><td>${v.carPlate || "-"}</td><td>${isSafetyApproved ? "معتمد" : (isDeptApproved ? "معتمد من القسم" : "قيد المراجعة")}</td><td dir="ltr">${dTo}</td>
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
            <tr>
              <td style="width:55%; font-weight:bold;">صفة المواد (${natureText})</td>
              <td style="width:20%; font-weight:bold;">${hasIn ? "✓" : ""}</td>
              <td style="width:25%; font-weight:bold;">دخول - IN</td>
            </tr>
            <tr>
              <td></td>
              <td style="font-weight:bold;">${hasOut ? "✓" : ""}</td>
              <td style="font-weight:bold;">خروج - OUT</td>
            </tr>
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
    pagesHtml += `
      <div class="a4-page page-break image-only-page">
        <img src="${attachSrc}" alt="المرفقات" />
      </div>`;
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
    <div class="no-print"><button onclick="window.print()" style="background:#5aa8a3;color:#fff;border:none;padding:10px 26px;border-radius:999px;font-family:'Cairo';font-weight:bold;cursor:pointer;">🖨️ طباعة / حفظ PDF</button></div>
    ${pagesHtml}
    <script>const exts=["png","jpg","jpeg","webp"];function tryNextImg(el,base,idx){if(idx>=exts.length){el.style.display="none";return;}el.onerror=function(){tryNextImg(el,base,idx+1);};el.src=base+"."+exts[idx];}window.onload=function(){setTimeout(function(){window.print();},900);};<\/script>
    </body></html>`);
  w.document.close();
}

window.addEventListener("DOMContentLoaded", () => {
  setupDateConstraints();
  const q = new URLSearchParams(window.location.search).get("query");
  if (q) { document.getElementById("querySearchInput").value = q; showSection("querySection"); executePermitQuery(); }
});
