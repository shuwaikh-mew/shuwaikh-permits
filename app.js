// =========================================================================
// ملف التشغيل الرئيسي (app.js) - نظام تصاريح دخول محطة الشويخ
// =========================================================================

let currentLang = "ar";
let currentUser = null;
let visitorCounter = 0;

// 1. قاموس الترجمة الفورية (عربي / إنجليزي)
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
    queryCardDesc: "متابعة حالة طلبك باستخدام الرقم المدني أو رقم الجواز وعرض بطاقة الباركود الذكية فور الاعتماد",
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
    phoneLabel: "رقم الهاتف *",
    dateFromLabel: "من تاريخ *",
    dateToLabel: "إلى تاريخ *",
    purposeLabel: "الغرض من الدخول / طبيعة العمل *",
    visitorsSectionTitle: "2. بيانات الزوار والمرفقات الذكية",
    addAnotherVisitorBtn: "+ إضافة زائر آخر",
    sendRequestBtn: "إرسال طلب التصريح للمراقبة المختصة",
    queryPageTitle: "الاستعلام عن حالة التصريح",
    loginSubTitle: "خاص بمراقبات المحطة وقسم الأمن والسلامة",
    usernameLabel: "اسم المستخدم للمراقبة",
    passwordLabel: "كلمة المرور",
    loginBtn: "دخول للوحة التحكم",
    deptPanelBadge: "لوحة اعتمادات المراقبة",
    safetyPanelBadge: "لوحة الأمن والسلامة ومراقبة البوابات",
    safetyDashboardTitle: "الاعتماد الأمني ومتابعة الحضور",
    refreshBtn: "تحديث",
    printReportBtn: "🖨️ طباعة الكشف",
    thReqId: "رقم الطلب",
    thPassNo: "رقم التصريح",
    thVisitor: "الزائر / الهوية",
    thDept: "المراقبة",
    thVisitHistory: "سجل الزيارات",
    thEntity: "الجهة",
    thDates: "الفترة",
    thAttachments: "المرفقات",
    thStatus: "الحالة",
    thActions: "الإجراء",
    thAttendance: "حضور البوابة"
  },
  en: {
    systemTitle: "Shuwaikh Station Gate Pass System",
    ministryName: "Ministry of Electricity, Water & Renewable Energy - Shuwaikh Power & Water Distillation Station",
    adminLogin: "Admin Login",
    logout: "Logout",
    newPermitCardTitle: "New Gate Pass Request",
    newPermitCardDesc: "Submit entry permit requests for individuals or vehicles for contractors or ministry departments with smart attachments",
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
    phoneLabel: "Phone Number *",
    dateFromLabel: "From Date *",
    dateToLabel: "To Date *",
    purposeLabel: "Purpose of Entry / Scope of Work *",
    visitorsSectionTitle: "2. Visitors Details & Smart Attachments",
    addAnotherVisitorBtn: "+ Add Another Visitor",
    sendRequestBtn: "Submit Request to Target Department",
    queryPageTitle: "Gate Pass Status Inquiry",
    loginSubTitle: "Authorized Station Departments & Safety/Security Personnel Only",
    usernameLabel: "Department Username",
    passwordLabel: "Password",
    loginBtn: "Sign In to Dashboard",
    deptPanelBadge: "Department Approvals Panel",
    safetyPanelBadge: "Safety & Security Gate Control Panel",
    safetyDashboardTitle: "Security Approval & Gate Attendance",
    refreshBtn: "Refresh",
    printReportBtn: "🖨️ Print Report",
    thReqId: "Request ID",
    thPassNo: "Permit No.",
    thVisitor: "Visitor / ID",
    thDept: "Department",
    thVisitHistory: "Visit History",
    thEntity: "Entity",
    thDates: "Validity",
    thAttachments: "Attachments",
    thStatus: "Status",
    thActions: "Action",
    thAttendance: "Gate Attendance"
  }
};

// تبديل اللغة واتجاه الصفحة (AR / EN)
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

// التنقل بين الشاشات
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

// إظهار/إخفاء حقول الشركة أو الوزارة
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
// 2. إدارة بطاقات الزوار الذكية والفحص التلقائي والمرفقات والـ AI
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
          <input type="text" id="civilId_${idx}" maxlength="12" onblur="handleVisitorLookup(${idx}, 'civil')" oninput="toggleSmartAttachments(${idx})" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" placeholder="290123456789" />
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
        <p class="text-xs font-extrabold text-slate-700">المرفقات المطلوبة (تتفعّل تلقائياً حسب البيانات أعلاه):</p>
        
        <div id="civilAttachBox_${idx}" class="hidden grid md:grid-cols-2 gap-4 items-center bg-white p-3 rounded-xl border border-teal-200">
          <div>
            <label class="block text-xs font-bold text-teal-800 mb-1">1. صورة البطاقة المدنية (إلزامي عند إدخال الرقم المدني) *</label>
            <input type="file" id="idCardFile_${idx}" accept="image/*" onchange="processIdCardWithAI(event, ${idx})" class="text-xs w-full" />
            <p class="text-[11px] text-slate-500 mt-1">✨ يقوم الذكاء الاصطناعي (AI) باستخراج الصورة الشخصية تلقائياً لبطاقة الباركود</p>
          </div>
          <div class="flex items-center gap-3">
            <img id="aiPhotoPreview_${idx}" class="hidden w-14 h-16 object-cover rounded-lg border border-teal-400 shadow-sm" alt="AI Face" />
            <span id="aiPhotoStatus_${idx}" class="text-xs font-bold text-teal-700"></span>
          </div>
        </div>

        <div id="passportAttachBox_${idx}" class="hidden grid md:grid-cols-2 gap-4 bg-white p-3 rounded-xl border border-amber-200">
          <div>
            <label class="block text-xs font-bold text-amber-800 mb-1">صورة الجواز (إلزامي عند إدخال رقم الجواز) *</label>
            <input type="file" id="passportFile_${idx}" accept="image/*,.pdf" class="text-xs w-full" />
          </div>
          <div>
            <label class="block text-xs font-bold text-amber-800 mb-1">صورة الفيزا / سمة الدخول *</label>
            <input type="file" id="visaFile_${idx}" accept="image/*,.pdf" class="text-xs w-full" />
          </div>
        </div>

        <div id="carAttachBox_${idx}" class="hidden grid md:grid-cols-2 gap-4 bg-white p-3 rounded-xl border border-indigo-200">
          <div>
            <label class="block text-xs font-bold text-indigo-800 mb-1">صورة دفتر السيارة (إلزامي عند إدخال رقم السيارة) *</label>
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
  badge.textContent = "جاري التحقق من السجل...";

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
      badge.textContent = `🔄 تجديد (سبق له الدخول: ${v.totalVisits} مرات - تم استرجاع بياناته ومرفقاته)`;
    } else {
      document.getElementById(`isRenewal_${idx}`).value = "false";
      badge.className = "text-xs font-bold px-3 py-1 rounded-full bg-emerald-100 text-emerald-800";
      badge.textContent = "🆕 زائر جديد (أول زيارة)";
    }
    toggleSmartAttachments(idx);
  } catch (e) {
    badge.classList.add("hidden");
  }
}

async function processIdCardWithAI(event, idx) {
  const file = event.target.files[0];
  if (!file) return;

  const statusEl = document.getElementById(`aiPhotoStatus_${idx}`);
  const previewEl = document.getElementById(`aiPhotoPreview_${idx}`);
  statusEl.textContent = "⏳ جاري تحليل البطاقة واستخراج الصورة بالـ AI...";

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
      statusEl.textContent = "✅ تم استخراج الصورة الشخصية لبطاقة الباركود";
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
  const btn = document.getElementById("submitPermitBtn");
  btn.disabled = true;
  btn.textContent = "⏳ جاري رفع المرفقات وحفظ الطلب...";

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
      phone: document.getElementById("phone").value.trim(),
      dateFrom: document.getElementById("dateFrom").value,
      dateTo: document.getElementById("dateTo").value,
      purpose: document.getElementById("purpose").value.trim(),
      visitors
    };

    const res = await GatePassAPI.submitRequest(payload);
    if (res.status === "success") {
      alert(`✅ تم إرسال الطلب بنجاح!\nرقم الطلب المرجعي: ${res.requestId}`);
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
// 4. الاستعلام عن التصريح وعرض بطاقة الباركود الذكية
// =========================================================================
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
    const isApproved = p.status === "معتمد من الأمن والسلامة";
    const statusBadge = isApproved
      ? `<span class="bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full text-xs font-extrabold">✅ معتمد من الأمن والسلامة</span>`
      : `<span class="bg-amber-100 text-amber-800 px-3 py-1 rounded-full text-xs font-extrabold">⏳ ${p.status}</span>`;

    const card = `
      <div class="soft-card p-6 md:p-8 flex flex-col md:flex-row justify-between items-center gap-6 border-r-8 ${isApproved ? "border-emerald-500" : "border-amber-400"}">
        <div class="space-y-2 flex-grow">
          <div class="flex flex-wrap items-center gap-3">
            <span class="font-extrabold text-lg text-slate-900">${p.visitor.fullName || id}</span>
            ${statusBadge}
            <span class="bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-full text-xs font-bold">${p.visitType}</span>
          </div>
          <p class="text-sm text-slate-600"><strong>المراقبة:</strong> ${p.department} | <strong>الجهة:</strong> ${p.entityType} (${p.entityDetail})</p>
          <p class="text-sm text-slate-600"><strong>رقم التصريح:</strong> <span class="font-extrabold text-teal-700">${p.gatePassNo || "يصدر بعد الاعتماد الأمني"}</span></p>
          <p class="text-sm text-slate-600"><strong>الصلاحية:</strong> من ${p.dateFrom} إلى ${p.dateTo}</p>
          ${isApproved ? `<button onclick="window.print()" class="btn-mint px-4 py-2 rounded-xl text-xs mt-2 no-print">🖨️ طباعة بطاقة التصريح</button>` : ""}
        </div>

        ${isApproved ? `
          <div class="flex items-center gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-200">
            ${p.visitor.photoUrl ? `<img src="${p.visitor.photoUrl}" class="w-20 h-24 object-cover rounded-xl border border-slate-300" alt="Visitor" />` : ""}
            <div id="qrBox_${i}" class="bg-white p-2 rounded-xl border border-slate-200"></div>
          </div>
        ` : ""}
      </div>
    `;
    container.insertAdjacentHTML("beforeend", card);

    if (isApproved) {
      new QRCode(document.getElementById(`qrBox_${i}`), {
        text: `SHUWAIKH-PASS|${p.gatePassNo}|${id}|${p.department}`,
        width: 96,
        height: 96
      });
    }
  });
}

// =========================================================================
// 5. تسجيل دخول الإدارة وفصل لوحة المراقبات عن لوحة الأمن والسلامة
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
  document.getElementById("navLoginBtn").classList.remove("hidden");
  document.getElementById("navLogoutBtn").classList.add("hidden");
  showSection("homeSection");
}

// تحميل الطلبات وعرضها في لوحة المراقبة أو لوحة الأمن والسلامة
async function loadDashboardRequests() {
  if (!currentUser) return;
  const isSafety = currentUser.role === "SAFETY";
  const tbody = document.getElementById(isSafety ? "safetyTableBody" : "deptTableBody");
  tbody.innerHTML = `<tr><td colspan="8" class="p-6 text-center font-bold text-slate-500">⏳ جاري تحميل الطلبات...</td></tr>`;

  const res = await GatePassAPI.getRequests(currentUser.role, currentUser.department);
  if (res.status !== "success" || !res.requests.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="p-6 text-center font-bold text-slate-400">لا توجد طلبات حالياً</td></tr>`;
    return;
  }

  tbody.innerHTML = "";
  res.requests.forEach(r => {
    const v = r.visitor || {};
    const visitHistoryBadge = r.visitType === "تجديد"
      ? `<span class="bg-sky-100 text-sky-800 px-2.5 py-1 rounded-full text-xs font-bold">🔄 تجديد (${v.totalVisits || 2} زيارات)</span>`
      : `<span class="bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-full text-xs font-bold">🆕 جديد (أول زيارة)</span>`;

    const links = [
      v.idCardUrl ? `<a href="${v.idCardUrl}" target="_blank" class="text-teal-700 underline">المدنية</a>` : "",
      v.passportUrl ? `<a href="${v.passportUrl}" target="_blank" class="text-amber-700 underline">الجواز</a>` : "",
      v.visaUrl ? `<a href="${v.visaUrl}" target="_blank" class="text-amber-700 underline">الفيزا</a>` : "",
      v.carRegUrl ? `<a href="${v.carRegUrl}" target="_blank" class="text-indigo-700 underline">الدفتر</a>` : "",
      v.driverLicenseUrl ? `<a href="${v.driverLicenseUrl}" target="_blank" class="text-indigo-700 underline">الرخصة</a>` : ""
    ].filter(Boolean).join(" | ") || "-";

    if (!isSafety) {
      const rowHtml = `
        <tr class="hover:bg-slate-50">
          <td class="p-4 font-bold">${r.requestId}</td>
          <td class="p-4">
            <div class="font-extrabold">${v.fullName || "-"}</div>
            <div class="text-xs text-slate-500">${r.visitorKey}</div>
          </td>
          <td class="p-4">${visitHistoryBadge}</td>
          <td class="p-4 text-xs">${r.entityType}<br><span class="text-slate-500">${r.entityDetail}</span></td>
          <td class="p-4 text-xs">${r.dateFrom}<br>${r.dateTo}</td>
          <td class="p-4 text-xs">${links}</td>
          <td class="p-4 font-bold text-xs">${r.status}</td>
          <td class="p-4 no-print space-x-1 space-x-reverse">
            ${r.status === "قيد المراجعة" ? `
              <button onclick="changeRequestStatus('${r.sheetName}', ${r.rowIndex}, 'معتمد من المراقبة')" class="bg-emerald-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold">اعتماد</button>
              <button onclick="changeRequestStatus('${r.sheetName}', ${r.rowIndex}, 'مرفوض')" class="bg-rose-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold">رفض</button>
            ` : `<span class="text-xs text-slate-400">تم الإجراء</span>`}
          </td>
        </tr>
      `;
      tbody.insertAdjacentHTML("beforeend", rowHtml);
    } else {
      const isFinalApproved = r.status === "معتمد من الأمن والسلامة";
      const rowHtml = `
        <tr class="hover:bg-slate-50">
          <td class="p-4 font-extrabold text-teal-800">${r.gatePassNo || "---"}</td>
          <td class="p-4">
            <div class="font-extrabold">${v.fullName || "-"}</div>
            <div class="text-xs text-slate-500">${r.visitorKey}</div>
          </td>
          <td class="p-4 text-xs font-bold">${r.department}</td>
          <td class="p-4">${visitHistoryBadge}</td>
          <td class="p-4 text-xs">${links}</td>
          <td class="p-4">
            ${isFinalApproved
              ? `<span class="bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full text-xs font-extrabold">✅ معتمد من الأمن والسلامة</span>`
              : `<button onclick="changeRequestStatus('${r.sheetName}', ${r.rowIndex}, 'معتمد من الأمن والسلامة')" class="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold">إصدار اعتماد الأمن والسلامة</button>`
            }
          </td>
          <td class="p-4 no-print">
            <select onchange="changeVisitorAttendance('${r.sheetName}', ${r.rowIndex}, this.value)" class="border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold bg-white">
              <option value="قيد الانتظار" ${r.attendance === "قيد الانتظار" ? "selected" : ""}>قيد الانتظار</option>
              <option value="حضر" ${r.attendance === "حضر" ? "selected" : ""}>✅ حضر</option>
              <option value="لم يحضر" ${r.attendance === "لم يحضر" ? "selected" : ""}>❌ لم يحضر</option>
            </select>
          </td>
        </tr>
      `;
      tbody.insertAdjacentHTML("beforeend", rowHtml);
    }
  });
}

async function changeRequestStatus(sheetName, rowIndex, newStatus) {
  const res = await GatePassAPI.updateStatus(sheetName, rowIndex, newStatus);
  if (res.status === "success") {
    loadDashboardRequests();
  }
}

async function changeVisitorAttendance(sheetName, rowIndex, attendance) {
  await GatePassAPI.updateAttendance(sheetName, rowIndex, attendance);
}