// =========================================================================
// ملف التشغيل الرئيسي (app.js) - نظام تصاريح دخول محطة الشويخ
// =========================================================================

let currentLang = "ar";
let currentUser = null;
let visitorCounter = 0;
let cachedRequests = []; // لتخزين الطلبات للبحث الفوري والمعاينة والطباعة

const i18n = {
  ar: {
    systemTitle: "نظام تصاريح دخول محطة الشويخ",
    ministryName: "وزارة الكهرباء والماء والطاقة المتجددة - محطة الشويخ لتوليد القوى الكهربائية وتقطير المياه",
    adminLogin: "تسجيل دخول الإدارة",
    logout: "تسجيل خروج",
    newPermitCardTitle: "طلب تصريح دخول جديد",
    newPermitCardDesc: "تقديم طلب تصريح دخول أفراد أو مركبات للشركات والمقاولين أو إدارات الوزارة مع إرفاق المستندات المطلوبة إلكترونياً",
    submitPermitBtn: "تقديم طلب تصريح",
    queryCardTitle: "الاستعلام عن تصريح",
    queryCardDesc: "متابعة حالة طلبك باستخدام الرقم المدني أو رقم الجواز وعرض بطاقة التصريح والباركود الذكي فور الاعتماد",
    idPlaceholder: "أدخل الرقم المدني أو رقم الجواز...",
    searchBtn: "بحث",
    requestFormHeader: "تقديم طلب تصريح دخول",
    backHome: "عودة للرئيسية",
    entityTypeLabel: "1. الجهة التابع لها مقدم الطلب:",
    entityCompany: "شركة / مقاول",
    entityMinistry: "وزارة",
    departmentLabel: "المراقبة المختصة *",
    selectDeptOption: "-- اختر المراقبة --",
    companyNameLabel: "اسم الشركة *",
    contractNoLabel: "رقم العقد *",
    contractEndLabel: "تاريخ انتهاء العقد *",
    ministryEntityLabel: "الإدارة / القطاع التابع بالوزارة *",
    engineerNameLabel: "اسم المهندس / المسؤول *",
    phoneLabel: "رقم الهاتف (8 أرقام) *",
    dateFromLabel: "من تاريخ *",
    dateToLabel: "إلى تاريخ *",
    purposeLabel: "الغرض من الدخول / طبيعة العمل *",
    visitorsSectionTitle: "2. بيانات الزوار والمرفقات المطلوبة",
    addAnotherVisitorBtn: "+ إضافة زائر آخر",
    sendRequestBtn: "إرسال طلب التصريح للمراقبة المختصة",
    queryPageTitle: "الاستعلام عن حالة التصريح",
    loginSubTitle: "خاص بمراقبات المحطة وقسم الأمن والسلامة",
    usernameLabel: "اسم المستخدم للمراقبة",
    passwordLabel: "كلمة المرور",
    loginBtn: "دخول للوحة التحكم",
    deptPanelBadge: "لوحة اعتمادات المراقبة"
  },
  en: {
    systemTitle: "Shuwaikh Station Gate Pass System",
    ministryName: "Ministry of Electricity, Water & Renewable Energy - Shuwaikh Power & Water Distillation Station",
    adminLogin: "Admin Login",
    logout: "Logout",
    newPermitCardTitle: "New Gate Pass Request",
    newPermitCardDesc: "Submit entry permit requests for individuals or vehicles for contractors or ministry departments with required attachments",
    submitPermitBtn: "Apply for Gate Pass",
    queryCardTitle: "Gate Pass Inquiry",
    queryCardDesc: "Track your request status using Civil ID or Passport Number and view your smart QR pass once approved",
    idPlaceholder: "Enter Civil ID or Passport Number...",
    searchBtn: "Search",
    requestFormHeader: "Submit Entry Gate Pass Request",
    backHome: "Back to Home",
    entityTypeLabel: "1. Applicant Entity Type:",
    entityCompany: "Company / Contractor",
    entityMinistry: "Ministry",
    departmentLabel: "Target Department *",
    selectDeptOption: "-- Select Department --",
    companyNameLabel: "Company Name *",
    contractNoLabel: "Contract No. *",
    contractEndLabel: "Contract Expiry Date *",
    ministryEntityLabel: "Ministry Sector / Department *",
    engineerNameLabel: "Supervising Engineer Name *",
    phoneLabel: "Phone Number (8 digits) *",
    dateFromLabel: "From Date *",
    dateToLabel: "To Date *",
    purposeLabel: "Purpose of Entry / Scope of Work *",
    visitorsSectionTitle: "2. Visitors Details & Required Attachments",
    addAnotherVisitorBtn: "+ Add Another Visitor",
    sendRequestBtn: "Submit Request to Target Department",
    queryPageTitle: "Gate Pass Status Inquiry",
    loginSubTitle: "Authorized Station Departments & Safety/Security Personnel Only",
    usernameLabel: "Department Username",
    passwordLabel: "Password",
    loginBtn: "Sign In to Dashboard",
    deptPanelBadge: "Department Approvals Panel"
  }
};

function toggleLanguage() {
  currentLang = currentLang === "ar" ? "en" : "ar";
  document.documentElement.lang = currentLang;
  document.documentElement.dir = currentLang === "ar" ? "rtl" : "ltr";

  document.querySelectorAll("[data-i18n]").forEach(el => {
    const key = el.getAttribute("data-i18n");
    if (i18n[currentLang][key]) el.textContent = i18n[currentLang][key];
  });

  document.querySelectorAll("[data-i18n-placeholder]").forEach(el => {
    const key = el.getAttribute("data-i18n-placeholder");
    if (i18n[currentLang][key]) el.placeholder = i18n[currentLang][key];
  });
}

function showSection(sectionId) {
  const sections = [
    "homeSection",
    "requestSection",
    "querySection",
    "loginSection",
    "deptDashboardSection",
    "safetyDashboardSection"
  ];
  sections.forEach(id => document.getElementById(id).classList.add("hidden"));
  document.getElementById(sectionId).classList.remove("hidden");

  if (sectionId === "requestSection" && document.getElementById("visitorsContainer").children.length === 0) {
    addVisitorCard();
  }
}

function toggleEntityFields() {
  const isCompany = document.querySelector('input[name="entityType"]:checked').value === "company";
  document.getElementById("companyFieldsGroup").classList.toggle("hidden", !isCompany);
  document.getElementById("ministryFieldsGroup").classList.toggle("hidden", isCompany);

  document.getElementById("companyName").required = isCompany;
  document.getElementById("contractNo").required = isCompany;
  document.getElementById("contractEnd").required = isCompany;
  document.getElementById("ministryEntity").required = !isCompany;
}

// =========================================================================
// 2. بطاقات الزوار والمرفقات
// =========================================================================
function addVisitorCard() {
  visitorCounter++;
  const idx = visitorCounter;
  const container = document.getElementById("visitorsContainer");

  const cardHtml = `
    <div id="visitorCard_${idx}" class="border border-slate-200 rounded-2xl p-5 bg-white space-y-4 relative shadow-sm">
      <div class="flex items-center justify-between border-b border-slate-100 pb-3">
        <div class="flex items-center gap-3">
          <span class="font-extrabold text-teal-800 text-sm">زائر #${idx}</span>
          <span id="visitBadge_${idx}" class="hidden text-xs font-bold px-3 py-1 rounded-full"></span>
        </div>
        ${idx > 1 ? `<button type="button" onclick="document.getElementById('visitorCard_${idx}').remove()" class="text-rose-500 text-xs font-bold hover:underline">حذف الزائر</button>` : ""}
      </div>

      <div class="grid md:grid-cols-3 gap-4">
        <div>
          <label class="block text-xs font-bold text-slate-600 mb-1">الرقم المدني (12 رقم)</label>
          <input type="text" id="civilId_${idx}" maxlength="12" oninput="this.value = this.value.replace(/[^0-9]/g, ''); toggleSmartAttachments(${idx})" onblur="handleVisitorLookup(${idx}, 'civil')" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" placeholder="290123456789" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-600 mb-1">رقم الجواز (للزوار الأجانب / أو إضافي)</label>
          <input type="text" id="passportNo_${idx}" onblur="handleVisitorLookup(${idx}, 'passport')" oninput="toggleSmartAttachments(${idx})" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" placeholder="A12345678" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-600 mb-1">الاسم الكامل *</label>
          <input type="text" id="fullName_${idx}" required class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
        </div>
      </div>

      <div class="grid md:grid-cols-3 gap-4">
        <div>
          <label class="block text-xs font-bold text-slate-600 mb-1">الجنسية *</label>
          <input type="text" id="nationality_${idx}" required class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-600 mb-1">المسمى الوظيفي *</label>
          <input type="text" id="jobTitle_${idx}" required class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-600 mb-1">رقم لوحة السيارة (اختياري)</label>
          <input type="text" id="carPlate_${idx}" oninput="toggleSmartAttachments(${idx})" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" placeholder="مثال: 5 - 99824" />
        </div>
      </div>

      <div class="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
        <p class="text-xs font-extrabold text-slate-700">المرفقات المطلوبة:</p>
        
        <div id="civilAttachBox_${idx}" class="hidden grid md:grid-cols-2 gap-4 items-center bg-white p-3 rounded-xl border border-teal-200">
          <div>
            <label class="block text-xs font-bold text-teal-800 mb-1">صورة البطاقة المدنية *</label>
            <input type="file" id="idCardFile_${idx}" accept="image/*" onchange="extractVisitorPhoto(event, ${idx})" class="text-xs w-full" />
          </div>
          <div class="flex items-center gap-3">
            <img id="aiPhotoPreview_${idx}" class="hidden w-12 h-14 object-cover rounded-lg border border-slate-300" alt="Photo" />
          </div>
        </div>

        <div id="passportAttachBox_${idx}" class="hidden grid md:grid-cols-2 gap-4 bg-white p-3 rounded-xl border border-amber-200">
          <div>
            <label class="block text-xs font-bold text-amber-800 mb-1">صورة الجواز *</label>
            <input type="file" id="passportFile_${idx}" accept="image/*,.pdf" class="text-xs w-full" />
          </div>
          <div>
            <label class="block text-xs font-bold text-amber-800 mb-1">صورة الفيزا / سمة الدخول *</label>
            <input type="file" id="visaFile_${idx}" accept="image/*,.pdf" class="text-xs w-full" />
          </div>
        </div>

        <div id="carAttachBox_${idx}" class="hidden grid md:grid-cols-2 gap-4 bg-white p-3 rounded-xl border border-indigo-200">
          <div>
            <label class="block text-xs font-bold text-indigo-800 mb-1">صورة دفتر السيارة *</label>
            <input type="file" id="carRegFile_${idx}" accept="image/*,.pdf" class="text-xs w-full" />
          </div>
          <div>
            <label class="block text-xs font-bold text-indigo-800 mb-1">صورة رخصة القيادة *</label>
            <input type="file" id="licenseFile_${idx}" accept="image/*,.pdf" class="text-xs w-full" />
          </div>
        </div>
      </div>

      <input type="hidden" id="idCardBase64_${idx}" />
      <input type="hidden" id="aiPhotoBase64_${idx}" />
      <input type="hidden" id="isRenewal_${idx}" value="false" />
    </div>
  `;

  container.insertAdjacentHTML("beforeend", cardHtml);
}

function toggleSmartAttachments(idx) {
  const hasCivil = document.getElementById(`civilId_${idx}`).value.trim().length > 0;
  const hasPassport = document.getElementById(`passportNo_${idx}`).value.trim().length > 0;
  const hasCar = document.getElementById(`carPlate_${idx}`).value.trim().length > 0;
  const isRenewal = document.getElementById(`isRenewal_${idx}`).value === "true";

  document.getElementById(`civilAttachBox_${idx}`).classList.toggle("hidden", !hasCivil);
  document.getElementById(`passportAttachBox_${idx}`).classList.toggle("hidden", !hasPassport);
  document.getElementById(`carAttachBox_${idx}`).classList.toggle("hidden", !hasCar);

  document.getElementById(`idCardFile_${idx}`).required = hasCivil && !isRenewal;
  document.getElementById(`passportFile_${idx}`).required = hasPassport && !isRenewal;
  document.getElementById(`visaFile_${idx}`).required = hasPassport && !isRenewal;
  document.getElementById(`carRegFile_${idx}`).required = hasCar && !isRenewal;
  document.getElementById(`licenseFile_${idx}`).required = hasCar && !isRenewal;
}

async function handleVisitorLookup(idx, source) {
  const idVal = source === "civil"
    ? document.getElementById(`civilId_${idx}`).value.trim()
    : document.getElementById(`passportNo_${idx}`).value.trim();

  if (!idVal) return;

  const badge = document.getElementById(`visitBadge_${idx}`);
  badge.classList.remove("hidden");
  badge.className = "text-xs font-bold px-3 py-1 rounded-full bg-slate-100 text-slate-600";
  badge.textContent = "جاري التحقق...";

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
      badge.textContent = `🔄 تجديد (سبق له الدخول: ${v.totalVisits} مرات)`;
    } else {
      document.getElementById(`isRenewal_${idx}`).value = "false";
      badge.className = "text-xs font-bold px-3 py-1 rounded-full bg-emerald-100 text-emerald-800";
      badge.textContent = "🆕 جديد";
    }
    toggleSmartAttachments(idx);
  } catch (e) {
    badge.classList.add("hidden");
  }
}

async function extractVisitorPhoto(event, idx) {
  const file = event.target.files[0];
  if (!file) return;

  const previewEl = document.getElementById(`aiPhotoPreview_${idx}`);
  const reader = new FileReader();
  reader.onload = async function (e) {
    const fullBase64 = e.target.result;
    document.getElementById(`idCardBase64_${idx}`).value = fullBase64;

    const img = new Image();
    img.onload = async function () {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");

      let cropX = img.width * 0.05;
      let cropY = img.height * 0.22;
      let cropW = img.width * 0.28;
      let cropH = img.height * 0.55;

      if ("FaceDetector" in window) {
        try {
          const detector = new FaceDetector({ fastMode: true });
          const faces = await detector.detect(img);
          if (faces.length > 0) {
            const box = faces[0].boundingBox;
            const padX = box.width * 0.25;
            const padY = box.height * 0.3;
            cropX = Math.max(0, box.x - padX);
            cropY = Math.max(0, box.y - padY);
            cropW = Math.min(img.width - cropX, box.width + padX * 2);
            cropH = Math.min(img.height - cropY, box.height + padY * 2);
          }
        } catch (err) {}
      }

      canvas.width = 240;
      canvas.height = 300;
      ctx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, 240, 300);

      const faceBase64 = canvas.toDataURL("image/jpeg", 0.9);
      document.getElementById(`aiPhotoBase64_${idx}`).value = faceBase64;
      previewEl.src = faceBase64;
      previewEl.classList.remove("hidden");
    };
    img.src = fullBase64;
  };
  reader.readAsDataURL(file);
}

function fileToBase64(fileInput) {
  return new Promise((resolve) => {
    const file = fileInput?.files?.[0];
    if (!file) return resolve("");
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(file);
  });
}

// =========================================================================
// 3. إرسال طلب التصريح الجديد
// =========================================================================
async function handlePermitSubmit(event) {
  event.preventDefault();

  const phoneVal = document.getElementById("phone").value.trim();
  if (!/^[0-9]{8}$/.test(phoneVal)) {
    alert("⚠️ يرجى إدخال رقم هاتف صحيح مكون من 8 أرقام فقط.");
    document.getElementById("phone").focus();
    return;
  }

  const btn = document.getElementById("submitPermitBtn");
  btn.disabled = true;
  btn.textContent = "⏳ جاري رفع المرفقات وإرسال الطلب...";

  try {
    const entityType = document.querySelector('input[name="entityType"]:checked').value;
    const cards = document.querySelectorAll("[id^='visitorCard_']");
    const visitors = [];

    for (const card of cards) {
      const idx = card.id.split("_")[1];
      const civilId = document.getElementById(`civilId_${idx}`).value.trim();
      const passportNo = document.getElementById(`passportNo_${idx}`).value.trim();

      if (!civilId && !passportNo) {
        alert("يرجى إدخال الرقم المدني أو رقم الجواز لكل زائر.");
        btn.disabled = false;
        btn.textContent = i18n[currentLang].sendRequestBtn;
        return;
      }

      visitors.push({
        civilId,
        passportNo,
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

    const payload = {
      entityType,
      department: document.getElementById("departmentSelect").value,
      companyName: document.getElementById("companyName").value.trim(),
      contractNo: document.getElementById("contractNo").value.trim(),
      contractEnd: document.getElementById("contractEnd").value,
      ministryEntity: document.getElementById("ministryEntity").value.trim(),
      engineerName: document.getElementById("engineerName").value.trim(),
      phone: phoneVal,
      dateFrom: document.getElementById("dateFrom").value,
      dateTo: document.getElementById("dateTo").value,
      purpose: document.getElementById("purpose").value.trim(),
      visitors
    };

    const res = await GatePassAPI.submitRequest(payload);
    if (res.status === "success") {
      alert("✅ تم إرسال طلب التصريح بنجاح إلى المراقبة المختصة.\nيمكنك متابعة حالة الطلب عبر صفحة الاستعلام باستخدام الرقم المدني أو رقم الجواز.");
      document.getElementById("permitForm").reset();
      document.getElementById("visitorsContainer").innerHTML = "";
      visitorCounter = 0;
      showSection("homeSection");
    } else {
      alert("حدث خطأ: " + res.message);
    }
  } catch (err) {
    alert("تعذر الاتصال بقاعدة البيانات، يرجى المحاولة مرة أخرى.");
  } finally {
    btn.disabled = false;
    btn.textContent = i18n[currentLang].sendRequestBtn;
  }
}

// =========================================================================
// 4. الاستعلام عن التصريح (الصلاحية الواضحة + الصورة + الباركود QR)
// =========================================================================
function formatCleanDate(dateStr) {
  if (!dateStr) return "-";
  return String(dateStr).split("T")[0];
}

function getDirectDriveImage(url) {
  if (!url) return "";
  const match = String(url).match(/id=([^&]+)/);
  if (match && match[1]) {
    return `https://drive.google.com/thumbnail?id=${match[1]}&sz=w400`;
  }
  return url;
}

function quickQueryFromHome() {
  const val = document.getElementById("homeQuickQueryInput").value.trim();
  if (!val) return;
  document.getElementById("querySearchInput").value = val;
  showSection("querySection");
  executePermitQuery();
}

async function executePermitQuery() {
  const id = document.getElementById("querySearchInput").value.trim();
  if (!id) return;

  const container = document.getElementById("queryResultsContainer");
  container.innerHTML = `<div class="soft-card p-6 text-center font-bold text-slate-500">⏳ جاري البحث في سجلات المحطة...</div>`;

  const res = await GatePassAPI.queryPermit(id);
  if (res.status !== "success" || !res.permits || res.permits.length === 0) {
    container.innerHTML = `<div class="soft-card p-6 text-center font-bold text-rose-600">❌ لا توجد تصاريح مسجلة لهذا الرقم.</div>`;
    return;
  }

  container.innerHTML = "";
  res.permits.forEach((p, i) => {
    const isApproved = p.status === "معتمد من الأمن والسلامة" || p.status === "معتمد من المراقبة";
    const dFrom = formatCleanDate(p.dateFrom);
    const dTo = formatCleanDate(p.dateTo);
    const today = new Date().toISOString().split("T")[0];
    const isExpired = dTo !== "-" && dTo < today;

    const validityBadge = isExpired
      ? `<span class="bg-rose-100 text-rose-800 px-3 py-1 rounded-full text-xs font-extrabold">⛔ منتهي الصلاحية</span>`
      : `<span class="bg-teal-100 text-teal-800 px-3 py-1 rounded-full text-xs font-extrabold">🟢 ساري المفعول</span>`;

    const statusBadge = p.status === "معتمد من الأمن والسلامة"
      ? `<span class="bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full text-xs font-extrabold">✅ معتمد من الأمن والسلامة</span>`
      : `<span class="bg-amber-100 text-amber-800 px-3 py-1 rounded-full text-xs font-extrabold">⏳ ${p.status}</span>`;

    const photoSrc = getDirectDriveImage(p.visitor.photoUrl || p.visitor.idCardUrl);

    const card = `
      <div class="soft-card p-6 md:p-8 flex flex-col md:flex-row justify-between items-center gap-6 border-r-8 ${isApproved ? "border-emerald-500" : "border-amber-400"}">
        <div class="space-y-3 flex-grow w-full">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-black text-xl text-slate-900">${p.visitor.fullName || id}</span>
            ${statusBadge}
            ${isApproved ? validityBadge : ""}
          </div>

          <div class="grid sm:grid-cols-2 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200 text-sm">
            <div><span class="text-slate-500 font-bold">رقم التصريح:</span> <span class="font-black text-teal-800 text-base">${p.gatePassNo || "قيد الإصدار"}</span></div>
            <div><span class="text-slate-500 font-bold">المراقبة:</span> <span class="font-bold text-slate-800">${p.department}</span></div>
            <div><span class="text-slate-500 font-bold">الجهة:</span> <span class="font-bold text-slate-800">${p.entityType} (${p.entityDetail})</span></div>
            <div><span class="text-slate-500 font-bold">الوظيفة / الجنسية:</span> <span class="font-bold text-slate-800">${p.visitor.jobTitle || "-"} / ${p.visitor.nationality || "-"}</span></div>
            <div class="sm:col-span-2 bg-white p-2.5 rounded-xl border border-teal-100">
              <span class="text-slate-600 font-extrabold">📅 فترة الصلاحية:</span>
              <span class="font-black text-slate-900 mr-2">من ${dFrom}</span>
              <span class="font-black text-slate-900 mr-3">إلى ${dTo}</span>
            </div>
          </div>

          ${isApproved ? `<button onclick="window.print()" class="btn-mint px-5 py-2.5 rounded-xl text-xs no-print">🖨️ طباعة بطاقة التصريح</button>` : ""}
        </div>

        ${isApproved ? `
          <div class="flex flex-col items-center gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200 min-w-[160px]">
            ${photoSrc ? `<img src="${photoSrc}" class="w-24 h-28 object-cover rounded-xl border-2 border-teal-500 shadow-sm bg-white" alt="صورة الزائر" />` : `<div class="w-24 h-28 rounded-xl bg-slate-200 flex items-center justify-center text-xs text-slate-500">لا توجد صورة</div>`}
            <div id="qrBox_${i}" class="bg-white p-2 rounded-xl border border-slate-200 shadow-sm"></div>
            <span class="text-[11px] font-black text-teal-900">${p.gatePassNo || ""}</span>
          </div>
        ` : ""}
      </div>
    `;
    container.insertAdjacentHTML("beforeend", card);

    if (isApproved) {
      new QRCode(document.getElementById(`qrBox_${i}`), {
        text: `SHUWAIKH-PASS|${p.gatePassNo}|${id}|${p.department}|${dFrom}->${dTo}`,
        width: 110,
        height: 110
      });
    }
  });
}

// =========================================================================
// 5. تسجيل دخول الإدارة ولوحات المراقبات والأمن والسلامة (كاملة)
// =========================================================================
async function handleAdminLogin(event) {
  event.preventDefault();
  const btn = document.getElementById("loginSubmitBtn");
  btn.disabled = true;
  btn.textContent = "⏳ جاري التحقق...";

  const username = document.getElementById("loginUsername").value.trim();
  const password = document.getElementById("loginPassword").value.trim();

  try {
    const res = await GatePassAPI.login(username, password);
    if (res.status === "success") {
      currentUser = res.user;
      document.getElementById("navLoginBtn").classList.add("hidden");
      document.getElementById("navLogoutBtn").classList.remove("hidden");

      if (currentUser.role === "SAFETY") {
        showSection("safetyDashboardSection");
      } else {
        document.getElementById("deptDashboardTitle").textContent = currentUser.department;
        showSection("deptDashboardSection");
      }
      loadDashboardRequests();
    } else {
      alert("❌ " + res.message);
    }
  } catch (e) {
    alert("تعذر تسجيل الدخول، تأكد من الاتصال بالإنترنت.");
  } finally {
    btn.disabled = false;
    btn.textContent = i18n[currentLang].loginBtn;
  }
}

function logoutUser() {
  currentUser = null;
  cachedRequests = [];
  document.getElementById("navLoginBtn").classList.remove("hidden");
  document.getElementById("navLogoutBtn").classList.add("hidden");
  showSection("homeSection");
}

async function loadDashboardRequests() {
  if (!currentUser) return;
  const isSafety = currentUser.role === "SAFETY";
  const tbody = document.getElementById(isSafety ? "safetyTableBody" : "deptTableBody");
  tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center font-bold text-slate-500">⏳ جاري تحميل الطلبات...</td></tr>`;

  const res = await GatePassAPI.getRequests(currentUser.role, currentUser.department);
  if (res.status !== "success") {
    tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center font-bold text-rose-500">تعذر تحميل البيانات</td></tr>`;
    return;
  }

  cachedRequests = res.requests || [];
  updateDashboardStats();
  filterDashboardTable();
}

function updateDashboardStats() {
  const isSafety = currentUser.role === "SAFETY";
  if (!isSafety) {
    document.getElementById("deptStatTotal").textContent = cachedRequests.length;
    document.getElementById("deptStatPending").textContent = cachedRequests.filter(r => r.status === "قيد المراجعة").length;
    document.getElementById("deptStatApproved").textContent = cachedRequests.filter(r => r.status.includes("معتمد")).length;
    document.getElementById("deptStatRejected").textContent = cachedRequests.filter(r => r.status === "مرفوض").length;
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
    const v = r.visitor || {};
    const textMatch = !query ||
      String(v.fullName || "").toLowerCase().includes(query) ||
      String(r.visitorKey || "").toLowerCase().includes(query) ||
      String(r.gatePassNo || "").toLowerCase().includes(query) ||
      String(r.entityDetail || "").toLowerCase().includes(query) ||
      String(r.department || "").toLowerCase().includes(query);

    let statusMatch = true;
    if (statusFilter !== "ALL") {
      if (isSafety && statusFilter === "PENDING") {
        statusMatch = r.status !== "معتمد من الأمن والسلامة";
      } else {
        statusMatch = r.status === statusFilter;
      }
    }
    return textMatch && statusMatch;
  });

  renderDashboardRows(filtered);
}

function renderDashboardRows(list) {
  const isSafety = currentUser.role === "SAFETY";
  const tbody = document.getElementById(isSafety ? "safetyTableBody" : "deptTableBody");

  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center font-bold text-slate-400">لا توجد نتائج مطابقة</td></tr>`;
    return;
  }

  tbody.innerHTML = "";
  list.forEach((r) => {
    const realIndex = cachedRequests.indexOf(r);
    const v = r.visitor || {};
    const dFrom = formatCleanDate(r.dateFrom);
    const dTo = formatCleanDate(r.dateTo);

    const visitHistoryBadge = r.visitType === "تجديد"
      ? `<span class="bg-sky-100 text-sky-800 px-2.5 py-1 rounded-full text-xs font-bold">🔄 تجديد (${v.totalVisits || 2} زيارات)</span>`
      : `<span class="bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-full text-xs font-bold">🆕 جديد</span>`;

    if (!isSafety) {
      const statusPill = r.status === "قيد المراجعة"
        ? `<span class="bg-amber-100 text-amber-800 px-2.5 py-1 rounded-full text-xs font-bold">⏳ قيد المراجعة</span>`
        : r.status === "مرفوض"
        ? `<span class="bg-rose-100 text-rose-800 px-2.5 py-1 rounded-full text-xs font-bold">❌ مرفوض</span>`
        : `<span class="bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-full text-xs font-bold">✅ ${r.status}</span>`;

      const rowHtml = `
        <tr class="hover:bg-slate-50">
          <td class="p-4 font-black text-teal-800">${r.gatePassNo || "---"}</td>
          <td class="p-4">
            <div class="font-extrabold text-slate-900">${v.fullName || "-"}</div>
            <div class="text-xs text-slate-500">${r.visitorKey}</div>
          </td>
          <td class="p-4">${visitHistoryBadge}</td>
          <td class="p-4 text-xs"><span class="font-bold">${r.entityType}</span><br><span class="text-slate-500">${r.entityDetail}</span></td>
          <td class="p-4 text-xs font-bold">${dFrom} ⬅️ ${dTo}</td>
          <td class="p-4">${statusPill}</td>
          <td class="p-4 no-print">
            <div class="flex items-center justify-center gap-1.5">
              <button onclick="openPreviewModal(${realIndex})" title="معاينة التفاصيل والمرفقات" class="bg-slate-100 hover:bg-slate-200 text-slate-800 px-2.5 py-1.5 rounded-lg text-xs font-bold">👁️ معاينة</button>
              ${r.status === "قيد المراجعة" ? `
                <button onclick="changeRequestStatus('${r.sheetName}', ${r.rowIndex}, 'معتمد من المراقبة')" title="اعتماد" class="bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 rounded-lg text-xs font-bold">✅ اعتماد</button>
                <button onclick="changeRequestStatus('${r.sheetName}', ${r.rowIndex}, 'مرفوض')" title="رفض" class="bg-rose-600 hover:bg-rose-700 text-white px-2.5 py-1.5 rounded-lg text-xs font-bold">❌ رفض</button>
              ` : ""}
              ${r.status.includes("معتمد") ? `
                <button onclick="openPrintPassModal(${realIndex})" title="طباعة بطاقة التصريح" class="bg-teal-600 hover:bg-teal-700 text-white px-2.5 py-1.5 rounded-lg text-xs font-bold">🖨️ طباعة</button>
              ` : ""}
            </div>
          </td>
        </tr>
      `;
      tbody.insertAdjacentHTML("beforeend", rowHtml);
    } else {
      const isFinalApproved = r.status === "معتمد من الأمن والسلامة";
      const rowHtml = `
        <tr class="hover:bg-slate-50">
          <td class="p-4 font-black text-teal-800">${r.gatePassNo || "---"}</td>
          <td class="p-4">
            <div class="font-extrabold text-slate-900">${v.fullName || "-"}</div>
            <div class="text-xs text-slate-500">${r.visitorKey}</div>
          </td>
          <td class="p-4 text-xs font-bold">${r.department}</td>
          <td class="p-4">${visitHistoryBadge}</td>
          <td class="p-4 text-xs font-bold">${dFrom} ⬅️ ${dTo}</td>
          <td class="p-4">
            ${isFinalApproved
              ? `<span class="bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full text-xs font-extrabold">✅ معتمد من الأمن والسلامة</span>`
              : `<button onclick="changeRequestStatus('${r.sheetName}', ${r.rowIndex}, 'معتمد من الأمن والسلامة')" class="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold">✅ اعتماد الأمن والسلامة</button>`
            }
          </td>
          <td class="p-4 no-print">
            <div class="flex items-center justify-center gap-1.5">
              <button onclick="openPreviewModal(${realIndex})" class="bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 rounded-lg text-xs font-bold">👁️ معاينة</button>
              ${isFinalApproved ? `<button onclick="openPrintPassModal(${realIndex})" class="bg-teal-600 text-white px-2.5 py-1.5 rounded-lg text-xs font-bold">🖨️ طباعة</button>` : ""}
              <select onchange="changeVisitorAttendance('${r.sheetName}', ${r.rowIndex}, this.value)" class="border border-slate-300 rounded-lg px-2 py-1.5 text-xs font-bold bg-white">
                <option value="قيد الانتظار" ${r.attendance === "قيد الانتظار" ? "selected" : ""}>قيد الانتظار</option>
                <option value="حضر" ${r.attendance === "حضر" ? "selected" : ""}>✅ حضر</option>
                <option value="لم يحضر" ${r.attendance === "لم يحضر" ? "selected" : ""}>❌ لم يحضر</option>
              </select>
            </div>
          </td>
        </tr>
      `;
      tbody.insertAdjacentHTML("beforeend", rowHtml);
    }
  });
}

// =========================================================================
// 6. نافذة المعاينة الكاملة + نافذة طباعة بطاقة التصريح بالباركود
// =========================================================================
function openPreviewModal(idx) {
  const r = cachedRequests[idx];
  if (!r) return;
  const v = r.visitor || {};

  const attachments = [
    { label: "البطاقة المدنية", url: v.idCardUrl },
    { label: "الصورة الشخصية", url: v.photoUrl },
    { label: "جواز السفر", url: v.passportUrl },
    { label: "الفيزا / سمة الدخول", url: v.visaUrl },
    { label: "دفتر السيارة", url: v.carRegUrl },
    { label: "رخصة القيادة", url: v.driverLicenseUrl }
  ].filter(a => a.url);

  const attachHtml = attachments.length
    ? attachments.map(a => `<a href="${a.url}" target="_blank" class="bg-teal-50 border border-teal-200 text-teal-800 px-3 py-2 rounded-xl text-xs font-bold hover:bg-teal-100">📎 عرض ${a.label}</a>`).join("")
    : `<span class="text-xs text-slate-400">لا توجد مرفقات</span>`;

  document.getElementById("previewModalContent").innerHTML = `
    <div class="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
      <div><span class="text-slate-500 font-bold">اسم الزائر:</span> <div class="font-black text-slate-900">${v.fullName || "-"}</div></div>
      <div><span class="text-slate-500 font-bold">الرقم المدني / الجواز:</span> <div class="font-black text-slate-900">${r.visitorKey}</div></div>
      <div><span class="text-slate-500 font-bold">الجنسية:</span> <div class="font-bold">${v.nationality || "-"}</div></div>
      <div><span class="text-slate-500 font-bold">المسمى الوظيفي:</span> <div class="font-bold">${v.jobTitle || "-"}</div></div>
      <div><span class="text-slate-500 font-bold">الجهة:</span> <div class="font-bold">${r.entityType} - ${r.entityDetail}</div></div>
      <div><span class="text-slate-500 font-bold">المراقبة:</span> <div class="font-bold">${r.department}</div></div>
      <div><span class="text-slate-500 font-bold">المهندس المسؤول:</span> <div class="font-bold">${r.engineerName || "-"} (${r.phone || "-"})</div></div>
      <div><span class="text-slate-500 font-bold">فترة الصلاحية:</span> <div class="font-bold">${formatCleanDate(r.dateFrom)} إلى ${formatCleanDate(r.dateTo)}</div></div>
      <div class="col-span-2"><span class="text-slate-500 font-bold">الغرض من الدخول:</span> <div class="font-bold">${r.purpose || "-"}</div></div>
      ${v.carPlate ? `<div class="col-span-2"><span class="text-slate-500 font-bold">رقم لوحة السيارة:</span> <span class="font-black text-indigo-700">${v.carPlate}</span></div>` : ""}
    </div>
    <div>
      <div class="font-extrabold text-slate-700 mb-2">المستندات والمرفقات:</div>
      <div class="flex flex-wrap gap-2">${attachHtml}</div>
    </div>
  `;

  document.getElementById("previewModalFooter").innerHTML = `
    <button onclick="closePreviewModal()" class="bg-slate-100 px-5 py-2 rounded-xl text-xs font-bold">إغلاق</button>
    ${r.status === "قيد المراجعة" && currentUser.role !== "SAFETY" ? `
      <button onclick="changeRequestStatus('${r.sheetName}', ${r.rowIndex}, 'معتمد من المراقبة'); closePreviewModal();" class="bg-emerald-600 text-white px-5 py-2 rounded-xl text-xs font-bold">✅ اعتماد الطلب</button>
      <button onclick="changeRequestStatus('${r.sheetName}', ${r.rowIndex}, 'مرفوض'); closePreviewModal();" class="bg-rose-600 text-white px-5 py-2 rounded-xl text-xs font-bold">❌ رفض الطلب</button>
    ` : ""}
  `;

  document.getElementById("previewModal").classList.remove("hidden");
}

function closePreviewModal() {
  document.getElementById("previewModal").classList.add("hidden");
}

function openPrintPassModal(idx) {
  const r = cachedRequests[idx];
  if (!r) return;
  const v = r.visitor || {};
  const dFrom = formatCleanDate(r.dateFrom);
  const dTo = formatCleanDate(r.dateTo);
  const photoSrc = getDirectDriveImage(v.photoUrl || v.idCardUrl);

  document.getElementById("printPassContent").innerHTML = `
    <div class="flex justify-between items-start gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-200">
      <div class="space-y-2 text-sm">
        <div><span class="text-slate-500 font-bold">رقم التصريح المعتمد:</span> <span class="font-black text-teal-800 text-lg">${r.gatePassNo || "---"}</span></div>
        <div><span class="text-slate-500 font-bold">الاسم:</span> <span class="font-black text-slate-900">${v.fullName || "-"}</span></div>
        <div><span class="text-slate-500 font-bold">الرقم المدني / الجواز:</span> <span class="font-bold">${r.visitorKey}</span></div>
        <div><span class="text-slate-500 font-bold">المراقبة:</span> <span class="font-bold">${r.department}</span></div>
        <div><span class="text-slate-500 font-bold">الجهة:</span> <span class="font-bold">${r.entityDetail}</span></div>
        <div><span class="text-slate-500 font-bold">الصلاحية:</span> <span class="font-black text-emerald-800">من ${dFrom} إلى ${dTo}</span></div>
        <div><span class="text-slate-500 font-bold">حالة الاعتماد:</span> <span class="font-black text-emerald-700">${r.status}</span></div>
      </div>
      <div class="flex flex-col items-center gap-3">
        ${photoSrc ? `<img src="${photoSrc}" class="w-24 h-28 object-cover rounded-xl border-2 border-teal-500 bg-white" alt="Visitor" />` : ""}
        <div id="modalQrCode" class="bg-white p-2 rounded-xl border border-slate-200"></div>
      </div>
    </div>
  `;

  document.getElementById("printPassModal").classList.remove("hidden");
  new QRCode(document.getElementById("modalQrCode"), {
    text: `SHUWAIKH-PASS|${r.gatePassNo}|${r.visitorKey}|${r.department}|${dFrom}->${dTo}`,
    width: 100,
    height: 100
  });
}

function closePrintModal() {
  document.getElementById("printPassModal").classList.add("hidden");
}

async function changeRequestStatus(sheetName, rowIndex, newStatus) {
  const res = await GatePassAPI.updateStatus(sheetName, rowIndex, newStatus);
  if (res.status === "success") {
    loadDashboardRequests();
  }
}

async function changeVisitorAttendance(sheetName, rowIndex, attendance) {
  await GatePassAPI.updateAttendance(sheetName, rowIndex, attendance);
  loadDashboardRequests();
}
