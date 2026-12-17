// =========================================================================
// ملف التشغيل الرئيسي (app.js) - نظام تصاريح دخول محطة الشويخ
// =========================================================================

const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "webp"];
const SIGNATURE_BASES = {
  "مراقبة الأجهزة الدقيقة": "sign_instruments",
  "مراقبة الكهرباء": "sign_electrical",
  "مراقبة التخطيط": "sign_planning",
  "مراقبة الميكانيك": "sign_mechanical",
  "مراقبة التشغيل": "sign_operation",
  "مراقبة الخدمات والتشغيل": "sign_services",
  "مراقبة الأمن والسلامة": "sign_safety",
  "مراقبة المختبر": "sign_lab"
};

function tryNextLogoExt(imgEl) {
  const current = parseInt(imgEl.dataset.extIdx || "0", 10) + 1;
  imgEl.dataset.extIdx = current;
  if (current >= IMAGE_EXTENSIONS.length) {
    imgEl.style.display = "none";
    return;
  }
  imgEl.src = `logo.${IMAGE_EXTENSIONS[current]}`;
}

let currentLang = "ar";
let currentUser = null;
let visitorCounter = 0;
let materialCounter = 0;
let cachedRequests = [];

function toggleLanguage() {
  currentLang = currentLang === "ar" ? "en" : "ar";
  document.documentElement.lang = currentLang;
  document.documentElement.dir = currentLang === "ar" ? "rtl" : "ltr";
}

function showSection(sectionId) {
  const sections = [
    "homeSection", "requestSection", "querySection",
    "loginSection", "deptDashboardSection", "safetyDashboardSection"
  ];
  sections.forEach(id => document.getElementById(id).classList.add("hidden"));
  document.getElementById(sectionId).classList.remove("hidden");

  if (sectionId === "requestSection") {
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
  const visitorsSec = document.getElementById("visitorsSectionWrapper");
  const materialsSec = document.getElementById("materialsSectionWrapper");

  if (permitType === "أفراد") {
    visitorsSec.classList.remove("hidden");
    materialsSec.classList.add("hidden");
  } else if (permitType === "مواد") {
    visitorsSec.classList.add("hidden");
    materialsSec.classList.remove("hidden");
  } else {
    visitorsSec.classList.remove("hidden");
    materialsSec.classList.remove("hidden");
  }
}

// 1. بطاقات الأفراد الزائرين (فصل إرفاق البطاقة المدنية عن الجواز)
function addVisitorCard() {
  visitorCounter++;
  const idx = visitorCounter;
  const container = document.getElementById("visitorsContainer");

  const cardHtml = `
    <div id="visitorCard_${idx}" class="border border-[#c5dedd] rounded-2xl p-5 bg-white/90 space-y-4 relative">
      <div class="flex items-center justify-between border-b border-slate-100 pb-2">
        <div class="flex items-center gap-3">
          <span class="font-extrabold text-[#2a6b68] text-sm">فرد #${idx}</span>
          <span id="visitBadge_${idx}" class="hidden text-xs font-bold px-3 py-1 rounded-full"></span>
        </div>
        ${idx > 1 ? `<button type="button" onclick="document.getElementById('visitorCard_${idx}').remove()" class="text-rose-600 text-xs font-bold hover:underline">✕ حذف</button>` : ""}
      </div>

      <div class="grid md:grid-cols-3 gap-4">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">الاسم الكامل (كما في البطاقة) *</label>
          <input type="text" id="fullName_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">الرقم المدني (12 رقم)</label>
          <input type="text" id="civilId_${idx}" maxlength="12" oninput="this.value = this.value.replace(/[^0-9]/g, ''); toggleSmartAttachments(${idx})" onblur="handleVisitorLookup(${idx}, 'civil')" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" placeholder="290123456789" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">رقم الجواز (للزوار الأجانب)</label>
          <input type="text" id="passportNo_${idx}" oninput="toggleSmartAttachments(${idx})" onblur="handleVisitorLookup(${idx}, 'passport')" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" placeholder="A12345678" />
        </div>
      </div>

      <div class="grid md:grid-cols-3 gap-4">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">المسمى الوظيفي *</label>
          <input type="text" id="jobTitle_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">الجنسية *</label>
          <input type="text" id="nationality_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">رقم السيارة (اختياري)</label>
          <input type="text" id="carPlate_${idx}" oninput="toggleSmartAttachments(${idx})" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
        </div>
      </div>

      <!-- مرفق البطاقة المدنية (يظهر فقط عند كتابة الرقم المدني) -->
      <div id="civilAttachBox_${idx}" class="hidden bg-[#f4fafa] p-3 rounded-xl border border-[#96d7d3] flex items-center justify-between gap-4">
        <div class="flex-grow">
          <label class="block text-xs font-bold text-[#2a6b68] mb-1">صورة البطاقة المدنية *</label>
          <input type="file" id="idCardFile_${idx}" accept="image/*" onchange="extractVisitorPhoto(event, ${idx})" class="text-xs w-full" />
        </div>
        <img id="aiPhotoPreview_${idx}" class="hidden w-12 h-14 object-cover rounded-lg border-2 border-[#5aa8a3] bg-white" alt="Photo" />
      </div>

      <!-- مرفق الجواز والفيزا (يظهر فقط عند كتابة رقم الجواز) -->
      <div id="passportAttachBox_${idx}" class="hidden grid md:grid-cols-2 gap-4 bg-amber-50/70 p-3 rounded-xl border border-amber-200">
        <div>
          <label class="block text-xs font-bold text-amber-800 mb-1">صورة الجواز *</label>
          <input type="file" id="passportFile_${idx}" accept="image/*,.pdf" class="text-xs w-full" />
        </div>
        <div>
          <label class="block text-xs font-bold text-amber-800 mb-1">صورة الفيزا / سمة الدخول</label>
          <input type="file" id="visaFile_${idx}" accept="image/*,.pdf" class="text-xs w-full" />
        </div>
      </div>

      <!-- مرفق المركبة (يظهر فقط عند كتابة رقم السيارة) -->
      <div id="carAttachBox_${idx}" class="hidden grid md:grid-cols-2 gap-4 bg-indigo-50/60 p-3 rounded-xl border border-indigo-200">
        <div>
          <label class="block text-xs font-bold text-indigo-800 mb-1">دفتر السيارة</label>
          <input type="file" id="carRegFile_${idx}" accept="image/*,.pdf" class="text-xs w-full" />
        </div>
        <div>
          <label class="block text-xs font-bold text-indigo-800 mb-1">رخصة القيادة</label>
          <input type="file" id="licenseFile_${idx}" accept="image/*,.pdf" class="text-xs w-full" />
        </div>
      </div>

      <input type="hidden" id="idCardBase64_${idx}" />
      <input type="hidden" id="aiPhotoBase64_${idx}" />
      <input type="hidden" id="isRenewal_${idx}" value="false" />
    </div>
  `;
  container.insertAdjacentHTML("beforeend", cardHtml);
}

// 2. بطاقات قائمة المواد والمعدات
function addMaterialCard() {
  materialCounter++;
  const idx = materialCounter;
  const container = document.getElementById("materialsContainer");
  if (!container) return;

  const html = `
    <div id="materialCard_${idx}" class="border border-[#c5dedd] rounded-2xl p-5 bg-white/90 space-y-4">
      <div class="flex items-center justify-between border-b border-slate-100 pb-2">
        <span class="font-extrabold text-[#2a6b68] text-sm">مادة / معدة #${idx}</span>
        ${idx > 1 ? `<button type="button" onclick="document.getElementById('materialCard_${idx}').remove()" class="text-rose-600 text-xs font-bold hover:underline">✕ حذف</button>` : ""}
      </div>
      <div class="grid md:grid-cols-3 gap-4">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">اسم المادة / المعدة *</label>
          <input type="text" id="matName_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">الرقم التسلسلي (Serial No) *</label>
          <input type="text" id="matSerial_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" placeholder="أدخل الرقم التسلسلي" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">الكمية *</label>
          <input type="number" id="matQty_${idx}" min="1" value="1" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
        </div>
      </div>
      <div class="grid md:grid-cols-3 gap-4">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">صفة المواد *</label>
          <select id="matOwner_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white">
            <option value="مواد خاصة بالشركة">مواد خاصة بالشركة</option>
            <option value="مواد خاصة بالوزارة">مواد خاصة بالوزارة</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">الحركة *</label>
          <select id="matMove_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white">
            <option value="دخول - IN">دخول - IN</option>
            <option value="خروج - OUT">خروج - OUT</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">اسم المرافق *</label>
          <input type="text" id="matEscortName_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" placeholder="الاسم الكامل للمرافق" />
        </div>
      </div>
      <div class="grid md:grid-cols-3 gap-4">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">الرقم المدني للمرافق (12 رقم) *</label>
          <input type="text" id="matEscortId_${idx}" maxlength="12" oninput="this.value=this.value.replace(/[^0-9]/g,'')" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">رقم سيارة المرافق</label>
          <input type="text" id="matEscortCar_${idx}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">صورة المواد / المعدات</label>
          <input type="file" id="matPhotoFile_${idx}" accept="image/*" class="text-xs w-full" />
        </div>
      </div>
    </div>
  `;
  container.insertAdjacentHTML("beforeend", html);
}

function toggleSmartAttachments(idx) {
  const hasCivil = document.getElementById(`civilId_${idx}`)?.value.trim().length > 0;
  const hasPassport = document.getElementById(`passportNo_${idx}`)?.value.trim().length > 0;
  const hasCar = document.getElementById(`carPlate_${idx}`)?.value.trim().length > 0;
  const isRenewal = document.getElementById(`isRenewal_${idx}`)?.value === "true";

  document.getElementById(`civilAttachBox_${idx}`)?.classList.toggle("hidden", !hasCivil);
  document.getElementById(`passportAttachBox_${idx}`)?.classList.toggle("hidden", !hasPassport);
  document.getElementById(`carAttachBox_${idx}`)?.classList.toggle("hidden", !hasCar);

  const idFile = document.getElementById(`idCardFile_${idx}`);
  const passFile = document.getElementById(`passportFile_${idx}`);
  if (idFile) idFile.required = hasCivil && !isRenewal;
  if (passFile) passFile.required = hasPassport && !isRenewal;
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

      let cropX = img.width * 0.06;
      let cropY = img.height * 0.20;
      let cropW = img.width * 0.27;
      let cropH = img.height * 0.54;

      if ("FaceDetector" in window) {
        try {
          const detector = new FaceDetector({ fastMode: false, maxDetectedFaces: 1 });
          const faces = await detector.detect(img);
          if (faces.length > 0) {
            const box = faces[0].boundingBox;
            const centerX = box.x + box.width / 2;
            const centerY = box.y + box.height / 2;
            const targetW = box.width * 1.9;
            const targetH = targetW * 1.25;
            cropX = Math.max(0, centerX - targetW / 2);
            cropY = Math.max(0, centerY - targetH * 0.48);
            cropW = Math.min(img.width - cropX, targetW);
            cropH = Math.min(img.height - cropY, targetH);
          }
        } catch (err) {}
      }

      canvas.width = 300;
      canvas.height = 375;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, 300, 375);

      const faceBase64 = canvas.toDataURL("image/jpeg", 0.95);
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
    const entityType = document.getElementById("entityTypeSelect").value;
    const permitType = document.getElementById("permitTypeSelect").value;
    const visitors = [];
    const materialsList = [];

    if (permitType === "أفراد" || permitType === "مواد وأفراد") {
      const cards = document.querySelectorAll("[id^='visitorCard_']");
      for (const card of cards) {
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

    if (permitType === "مواد" || permitType === "مواد وأفراد") {
      const matCards = document.querySelectorAll("[id^='materialCard_']");
      for (const mc of matCards) {
        const idx = mc.id.split("_")[1];
        const name = document.getElementById(`matName_${idx}`).value.trim();
        if (!name) continue;
        materialsList.push({
          name,
          serial: document.getElementById(`matSerial_${idx}`).value.trim(),
          qty: document.getElementById(`matQty_${idx}`).value,
          owner: document.getElementById(`matOwner_${idx}`).value,
          move: document.getElementById(`matMove_${idx}`).value,
          escortName: document.getElementById(`matEscortName_${idx}`).value.trim(),
          escortId: document.getElementById(`matEscortId_${idx}`).value.trim(),
          escortCar: document.getElementById(`matEscortCar_${idx}`).value.trim()
        });
      }
    }

    if (permitType === "مواد" && visitors.length === 0 && materialsList.length > 0) {
      visitors.push({
        civilId: materialsList[0].escortId,
        fullName: materialsList[0].escortName,
        jobTitle: "مرافق مواد",
        nationality: "-",
        carPlate: materialsList[0].escortCar
      });
    }

    const payload = {
      entityType, permitType,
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
      materialsDesc: JSON.stringify(materialsList),
      visitors
    };

    const res = await GatePassAPI.submitRequest(payload);
    if (res.status === "success") {
      alert("✅ تم إرسال طلب التصريح بنجاح للمراجعة والاعتماد.");
      document.getElementById("permitForm").reset();
      document.getElementById("visitorsContainer").innerHTML = "";
      document.getElementById("materialsContainer").innerHTML = "";
      visitorCounter = 0; materialCounter = 0;
      showSection("homeSection");
    } else {
      alert("حدث خطأ: " + res.message);
    }
  } catch (err) {
    alert("تعذر الاتصال بقاعدة البيانات، تأكدي من رابط api.js.");
  } finally {
    btn.disabled = false;
    btn.textContent = "إرسال الطلب للمراجعة والاعتماد";
  }
}
// 5. دوال مساعدة والطباعة متعددة الصفحات
function formatCleanDate(dateStr) {
  if (!dateStr) return "-";
  return String(dateStr).split("T")[0];
}

function getDirectDriveImage(url) {
  if (!url) return "";
  const match = String(url).match(/id=([^&]+)/);
  if (match && match[1]) return `https://drive.google.com/thumbnail?id=${match[1]}&sz=w1000`;
  return url;
}

function getQrImageUrl(textData, size = 110) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(textData)}`;
}

function sharePermitLink(visitorId) {
  const baseUrl = window.location.href.split("?")[0];
  const shareUrl = `${baseUrl}?query=${encodeURIComponent(visitorId)}`;
  navigator.clipboard.writeText(shareUrl).then(() => {
    alert("✅ تم نسخ رابط التصريح الذكي!");
  });
}

function printOfficialPermitWindow(p) {
  const v = p.visitor || {};
  const dFrom = formatCleanDate(p.dateFrom);
  const dTo = formatCleanDate(p.dateTo);
  const cEnd = formatCleanDate(p.contractEnd);
  const createdDate = formatCleanDate(p.createdAt) || new Date().toISOString().split("T")[0];
  const passNoText = p.gatePassNo ? p.gatePassNo : "قيد الاعتماد";

  const isDeptApproved = p.status === "معتمد من المراقبة" || p.status === "معتمد من الأمن والسلامة";
  const isSafetyApproved = p.status === "معتمد من الأمن والسلامة";
  const statusTextEn = isSafetyApproved ? "Approved" : (isDeptApproved ? "Dept Approved" : "Pending");

  const deptSigBase = SIGNATURE_BASES[p.department] || "";
  const safetySigBase = SIGNATURE_BASES["مراقبة الأمن والسلامة"] || "";

  let mats = [];
  try {
    if (p.materialsDesc && p.materialsDesc.startsWith("[")) mats = JSON.parse(p.materialsDesc);
  } catch (e) {}

  let formTitleAr = "طلب تصريح أفراد";
  let formTitleEn = "PERSONNEL GATEPASS REQUEST";
  if (p.permitType === "مواد") {
    formTitleAr = "طلب تصريح مواد";
    formTitleEn = "MATERIALS GATEPASS REQUEST";
  } else if (p.permitType === "مواد وأفراد") {
    formTitleAr = "طلب تصريح مواد وأفراد";
    formTitleEn = "MATERIALS & PERSONNEL GATEPASS REQUEST";
  }

  const materialsPageHtml = mats.length > 0 ? `
    <div style="page-break-before: always;"></div>
    <div class="frame">
      <div class="header-clean">
        <p>وزارة الكهرباء والماء والطاقة المتجددة</p>
        <h2>محطة الشويخ لتوليد القوى الكهربائية وتقطير المياه</h2>
        <div class="form-title">قائمة المواد والمعدات / MATERIALS & EQUIPMENT LIST (${passNoText})</div>
      </div>
      <table>
        <thead>
          <tr style="background:#e2e8f0; font-weight:800;">
            <th>ت</th><th>اسم المادة / المعدة</th><th>الرقم التسلسلي</th><th>الكمية</th><th>صفة المواد</th><th>الحركة</th><th>اسم المرافق</th><th>الرقم المدني</th><th>رقم السيارة</th>
          </tr>
        </thead>
        <tbody>
          ${mats.map((m, i) => `
            <tr>
              <td>${i + 1}</td><td>${m.name || "-"}</td><td>${m.serial || "-"}</td><td>${m.qty || 1}</td><td>${m.owner || "-"}</td><td>${m.move || "-"}</td><td>${m.escortName || "-"}</td><td>${m.escortId || "-"}</td><td>${m.escortCar || "-"}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  ` : "";

  const idCardSrc = getDirectDriveImage(v.idCardUrl || v.passportUrl);
  const attachmentsPageHtml = idCardSrc ? `
    <div style="page-break-before: always;"></div>
    <div class="frame" style="text-align:center;">
      <div class="header-clean">
        <h3>مرفقات التصريح رقم: ${passNoText}</h3>
        <p>${v.fullName || ""} — ${v.civilId || v.passportNo || ""}</p>
      </div>
      <img src="${idCardSrc}" style="max-width:95%; max-height:780px; border:1px solid #94a3b8; border-radius:8px; margin-top:15px;" />
    </div>
  ` : "";

  const printWin = window.open("", "_blank", "width=950,height=950");
  printWin.document.write(`
    <!DOCTYPE html>
    <html lang="ar" dir="rtl">
    <head>
      <meta charset="UTF-8">
      <title>تصريح دخول - ${passNoText}</title>
      <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet">
      <style>
        body { font-family: 'Cairo', sans-serif; padding: 18px; color: #0f172a; margin: 0; }
        .frame { border: 2px solid #334155; padding: 20px; max-width: 820px; margin: auto; background:#fff; }
        .header-clean { text-align: center; border-bottom: 2px solid #334155; padding-bottom: 12px; margin-bottom: 15px; }
        .header-clean img.logo { height: 65px; margin-bottom: 4px; mix-blend-mode: multiply; }
        .header-clean h2 { margin: 4px 0; font-size: 18px; font-weight: 900; }
        .header-clean p { margin: 2px 0; font-size: 11px; font-weight: 700; }
        .form-title { display: inline-block; border-bottom: 2px solid #000; font-size: 14px; font-weight: 900; margin-top: 6px; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 15px; font-size: 12px; }
        th, td { border: 1.5px solid #334155; padding: 6px 8px; text-align: center; }
        .ar-lbl { background: #e2e8f0; font-weight: 800; text-align: right; width: 26%; }
        .en-lbl { background: #e2e8f0; font-weight: 700; text-align: left; direction: ltr; width: 26%; }
        .val-td { font-weight: 700; width: 48%; }
        .sec-title { text-align: center; font-weight: 900; font-size: 13px; margin: 12px 0 6px; }
        .sigs { display: flex; justify-content: space-between; margin-top: 40px; text-align: center; }
        .sig-box { width: 46%; position: relative; }
        .sig-img { max-height: 75px; max-width: 170px; margin: 0 auto -12px; display: block; object-fit: contain; mix-blend-mode: multiply; }
        @media print { body { padding: 0; } .no-print { display: none; } }
      </style>
    </head>
    <body>
      <div class="no-print" style="text-align:center; margin-bottom:15px;">
        <button onclick="window.print()" style="background:#5aa8a3; color:#fff; border:none; padding:10px 25px; border-radius:10px; font-family:'Cairo'; font-weight:800; cursor:pointer;">🖨️ طباعة أو حفظ كـ PDF</button>
      </div>
      <div class="frame">
        <div class="header-clean">
          <img src="logo.png" class="logo" onerror="tryNextImg(this,'logo',1)" />
          <p>دولة الكويت - وزارة الكهرباء والماء والطاقة المتجددة</p>
          <h2>محطة الشويخ لتوليد القوى الكهربائية وتقطير المياه</h2>
          <p>SHUWAIKH POWER GENERATION & WATER DESALINATION STATION</p>
          <p>قسم الأمن والسلامة - SECURITY & SAFETY SECTION</p>
          <div class="form-title">${formTitleAr} / ${formTitleEn}</div>
        </div>

        <table>
          <tr><td class="ar-lbl">رقم التصريح :</td><td class="val-td" style="font-size:15px; font-weight:900;">${passNoText}</td><td class="en-lbl">Gate Pass. NO :</td></tr>
          <tr><td class="ar-lbl">اسم الشركة / الجهة :</td><td class="val-td">${p.companyName || p.entityDetail || "-"}</td><td class="en-lbl">Company's name :</td></tr>
          <tr><td class="ar-lbl">اسم ورقم العقد :</td><td class="val-td">${p.contractNo || "-"}</td><td class="en-lbl">Cont. NO :</td></tr>
          <tr><td class="ar-lbl">تاريخ انتهاء العقد :</td><td class="val-td">${cEnd}</td><td class="en-lbl">Cont. start & End :</td></tr>
          <tr><td class="ar-lbl">المراقبة / القسم :</td><td class="val-td">${p.department}</td><td class="en-lbl">Superintendent :</td></tr>
          <tr><td class="ar-lbl">التاريخ :</td><td class="val-td">${createdDate}</td><td class="en-lbl">Date :</td></tr>
          <tr><td class="ar-lbl">توقيع مهندس الموقع :</td><td class="val-td">${p.engineerName || "-"}</td><td class="en-lbl">Site engineer signature :</td></tr>
          <tr><td class="ar-lbl">مدة التصريح :</td><td class="val-td">من ${dFrom} إلى ${dTo}</td><td class="en-lbl">Gate Pass Validity :</td></tr>
          <tr><td class="ar-lbl">سبب الزيارة :</td><td class="val-td">${p.purpose || "-"}</td><td class="en-lbl">Reason for the visit :</td></tr>
        </table>

        <div class="sec-title">أسماء الأفراد / PERSONNEL NAMES</div>
        <table>
          <thead>
            <tr style="background:#e2e8f0; font-weight:800;">
              <th>ت</th><th>الاسم</th><th>المسمى الوظيفي</th><th>الرقم المدني / الجواز</th><th>الجنسية</th><th>رقم السيارة</th><th>الحالة</th><th>تاريخ الانتهاء</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>1</td><td>${v.fullName || "-"}</td><td>${v.jobTitle || "-"}</td><td>${v.civilId || v.passportNo || "-"}</td><td>${v.nationality || "-"}</td><td>${v.carPlate || "-"}</td><td style="font-weight:900;">${statusTextEn}</td><td>${dTo}</td>
            </tr>
          </tbody>
        </table>

        <div class="sigs">
          <div class="sig-box">
            <div style="font-weight:900; font-size:13px;">مراقب القسم المختص</div>
            <div style="font-weight:700; font-size:12px;">${p.department}</div>
            <div style="min-height:60px; display:flex; align-items:flex-end; justify-content:center;">
              ${isDeptApproved && deptSigBase ? `<img src="${deptSigBase}.png" class="sig-img" onerror="tryNextImg(this,'${deptSigBase}',1)" />` : ""}
            </div>
            <div style="font-size:12px; font-weight:700;">التوقيع والختم : ........................................</div>
          </div>

          <div class="sig-box">
            <div style="font-weight:900; font-size:13px;">رئيس قسم الأمن والسلامة</div>
            <div style="font-weight:700; font-size:12px;">قسم الأمن والسلامة</div>
            <div style="min-height:60px; display:flex; align-items:flex-end; justify-content:center;">
              ${isSafetyApproved && safetySigBase ? `<img src="${safetySigBase}.png" class="sig-img" onerror="tryNextImg(this,'${safetySigBase}',1)" />` : ""}
            </div>
            <div style="font-size:12px; font-weight:700;">التوقيع والختم : ........................................</div>
          </div>
        </div>
      </div>
      ${materialsPageHtml}
      ${attachmentsPageHtml}
      <script>
        const exts = ["png","jpg","jpeg","webp"];
        function tryNextImg(el, base, idx) {
          if (idx >= exts.length) { el.style.display = "none"; return; }
          el.onerror = function() { tryNextImg(el, base, idx + 1); };
          el.src = base + "." + exts[idx];
        }
        window.onload = function() { setTimeout(function() { window.print(); }, 800); };
      </script>
    </body>
    </html>
  `);
  printWin.document.close();
}

// 6. الاستعلام والبطاقة الذكية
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
  container.innerHTML = `<div class="soft-card p-6 text-center font-bold text-slate-500">⏳ جاري التحقق من حالة التصريح...</div>`;

  const res = await GatePassAPI.queryPermit(id);
  if (res.status !== "success" || !res.permits || res.permits.length === 0) {
    container.innerHTML = `<div class="soft-card p-6 text-center font-bold text-rose-600">❌ لا توجد تصاريح مسجلة لهذا الرقم.</div>`;
    return;
  }

  container.innerHTML = "";
  const baseUrl = window.location.href.split("?")[0];

  res.permits.forEach((p) => {
    const dFrom = formatCleanDate(p.dateFrom);
    const dTo = formatCleanDate(p.dateTo);
    const today = new Date().toISOString().split("T")[0];
    const isExpired = dTo !== "-" && dTo < today;
    const isSafetyApproved = p.status === "معتمد من الأمن والسلامة";
    const isActiveValid = isSafetyApproved && !isExpired;

    const bannerBg = isActiveValid ? "bg-[#2f8f8b]" : "bg-rose-600";
    const bannerTitle = isActiveValid
      ? "التصريح ساري ومعتمد من الأمن والسلامة"
      : (isExpired ? "التصريح منتهي الصلاحية — غير فعال" : `الحالة: ${p.status}`);

    const sealClass = isActiveValid ? "seal-valid" : "seal-invalid";
    const sealText = isActiveValid ? "معتمد من الأمن والسلامة" : (isExpired ? "تصريح منتهي" : "غير فعال بعد");

    const photoSrc = getDirectDriveImage(p.visitor?.photoUrl || p.visitor?.idCardUrl);
    const qrSrc = getQrImageUrl(`${baseUrl}?query=${encodeURIComponent(id)}`, 120);

    const card = `
      <div class="max-w-lg mx-auto soft-card overflow-hidden border-2 ${isActiveValid ? "border-[#2f8f8b]" : "border-rose-600"}">
        <div class="${bannerBg} text-white text-center py-4 px-5">
          <div class="text-lg font-black">${bannerTitle}</div>
          <div class="text-xs font-bold mt-1">رقم التصريح: ${p.gatePassNo || "قيد الاعتماد"} | ينتهي بتاريخ: ${dTo}</div>
        </div>
        <div class="p-6 space-y-4 bg-white">
          <div class="flex items-center justify-between gap-4">
            <div class="space-y-1 text-right flex-grow">
              <div class="text-xl font-black">${p.visitor?.fullName || id}</div>
              <div class="text-sm font-bold text-slate-600">الرقم المدني / الجواز: ${p.visitor?.civilId || p.visitor?.passportNo || id}</div>
              <div class="text-sm font-bold text-slate-600">الجهة: ${p.companyName || p.entityDetail}</div>
              <div class="text-xs font-extrabold ${isActiveValid ? "text-[#2f8f8b]" : "text-rose-700"}">📅 الصلاحية: من ${dFrom} إلى ${dTo}</div>
            </div>
            ${photoSrc ? `<img src="${photoSrc}" class="w-24 h-28 object-cover rounded-xl border-2 border-[#5aa8a3]" />` : ""}
          </div>
          <div class="flex items-center justify-around pt-3 border-t border-slate-100">
            ${isSafetyApproved
              ? `<img src="${qrSrc}" class="w-24 h-24 p-1 border border-slate-200 rounded-xl bg-white" />`
              : `<div class="text-xs font-bold text-slate-400 p-3 border border-dashed rounded-xl">الباركود يصدر بعد اعتماد الأمن والسلامة فقط</div>`}
            <div class="official-seal ${sealClass}">
              <span>محطة الشويخ</span><span class="my-0.5">${sealText}</span><span>وزارة الكهرباء والماء</span>
            </div>
          </div>
          <div class="grid ${isSafetyApproved ? "grid-cols-2" : "grid-cols-1"} gap-3 pt-2">
            ${isSafetyApproved ? `<button onclick="sharePermitLink('${id}')" class="bg-[#5aa8a3] text-white font-extrabold py-2.5 rounded-full text-xs">🔗 مشاركة التصريح</button>` : ""}
            <button onclick='printOfficialPermitWindow(${JSON.stringify(p).replace(/'/g, "&#39;")})' class="bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold py-2.5 rounded-full text-xs">🖨️ طباعة PDF</button>
          </div>
        </div>
      </div>
    `;
    container.insertAdjacentHTML("beforeend", card);
  });
}

// 7. تسجيل دخول الإدارة (مع عرض أي خطأ بوضوح)
async function handleAdminLogin(event) {
  event.preventDefault();
  const btn = document.getElementById("loginSubmitBtn");
  const errBox = document.getElementById("loginErrorBox");
  errBox.classList.add("hidden");
  btn.disabled = true;
  btn.textContent = "⏳ جاري التحقق...";

  const username = document.getElementById("loginUsername").value.trim();
  const password = document.getElementById("loginPassword").value.trim();

  try {
    if (typeof API_URL === "undefined" || API_URL.includes("YOUR_NEW_WEB_APP_URL")) {
      throw new Error("لم يتم وضع رابط Google Apps Script (/exec) داخل ملف api.js بعد.");
    }

    const res = await GatePassAPI.login(username, password);
    if (res && res.status === "success") {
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
      errBox.textContent = "❌ " + (res?.message || "اسم المستخدم أو كلمة المرور غير صحيحة");
      errBox.classList.remove("hidden");
    }
  } catch (e) {
    errBox.textContent = "⚠️ تعذر الاتصال بقاعدة البيانات: " + e.message;
    errBox.classList.remove("hidden");
  } finally {
    btn.disabled = false;
    btn.textContent = "تسجيل الدخول";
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
  tbody.innerHTML = `<tr><td colspan="9" class="p-6 text-center font-bold text-slate-500">⏳ جاري تحميل الطلبات...</td></tr>`;

  const res = await GatePassAPI.getRequests(currentUser.role, currentUser.department);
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
    const v = r.visitor || {};
    const textMatch = !query ||
      String(v.fullName || "").toLowerCase().includes(query) ||
      String(r.visitorKey || "").toLowerCase().includes(query) ||
      String(r.gatePassNo || "").toLowerCase().includes(query) ||
      String(r.phone || "").toLowerCase().includes(query) ||
      String(r.entityDetail || "").toLowerCase().includes(query);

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
    tbody.innerHTML = `<tr><td colspan="9" class="p-6 text-center font-bold text-slate-400">لا توجد نتائج مطابقة</td></tr>`;
    return;
  }

  tbody.innerHTML = "";
  const baseUrl = window.location.href.split("?")[0];

  list.forEach((r) => {
    const realIndex = cachedRequests.indexOf(r);
    const v = r.visitor || {};
    const dFrom = formatCleanDate(r.dateFrom);
    const dTo = formatCleanDate(r.dateTo);
    const passDisplay = r.gatePassNo ? r.gatePassNo : "قيد الاعتماد";
    const isFinalApproved = r.status === "معتمد من الأمن والسلامة";

    const qrCellHtml = isFinalApproved
      ? `<img src="${getQrImageUrl(`${baseUrl}?query=${encodeURIComponent(r.visitorKey)}`, 60)}" class="w-11 h-11 mx-auto border rounded" />`
      : `<span class="text-[10px] font-bold text-slate-400">بعد اعتماد الأمن</span>`;

    const visitBadge = r.visitType === "تجديد"
      ? `<span class="bg-sky-100 text-sky-800 px-2 py-0.5 rounded-full text-[10px] font-bold">🔄 تجديد (${v.totalVisits || 2})</span>`
      : `<span class="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full text-[10px] font-bold">🆕 جديد</span>`;

    const statusPill = isFinalApproved
      ? `<span class="bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-full text-[11px] font-extrabold">معتمد من الأمن والسلامة</span>`
      : r.status.includes("مرفوض")
      ? `<span class="bg-rose-100 text-rose-800 px-2.5 py-1 rounded-full text-[11px] font-extrabold">${r.status}</span>`
      : `<span class="bg-amber-100 text-amber-800 px-2.5 py-1 rounded-full text-[11px] font-extrabold">${r.status}</span>`;

    tbody.insertAdjacentHTML("beforeend", `
      <tr class="hover:bg-slate-50">
        <td class="p-3 font-black text-slate-800">${passDisplay}</td>
        <td class="p-3"><div class="font-extrabold">${v.fullName || "-"}</div><div class="mt-1">${visitBadge}</div></td>
        <td class="p-3 text-xs font-bold">${r.department}<br><span class="text-slate-500">${r.companyName || r.entityDetail}</span></td>
        <td class="p-3 text-xs font-bold">${r.phone || "-"}</td>
        <td class="p-3 text-xs font-extrabold">${r.permitType}</td>
        <td class="p-3 text-xs font-bold">من ${dFrom} إلى ${dTo}</td>
        <td class="p-3">${statusPill}</td>
        <td class="p-3">${qrCellHtml}</td>
        <td class="p-3">
          <div class="flex flex-wrap items-center justify-center gap-1.5">
            <button onclick="openPreviewModal(${realIndex})" class="btn-mint px-3 py-1.5 rounded-full text-xs">معاينة واعتماد</button>
            <button onclick='printOfficialPermitWindow(${JSON.stringify(r).replace(/'/g, "&#39;")})' class="bg-slate-200 hover:bg-slate-300 text-slate-800 px-3 py-1.5 rounded-full text-xs font-bold">طباعة PDF</button>
          </div>
        </td>
      </tr>
    `);
  });
}

function exportRequestsToExcel() {
  if (!cachedRequests.length) return alert("لا توجد بيانات للتصدير");
  const headers = ["رقم التصريح", "نوع التصريح", "الاسم", "الرقم المدني / الجواز", "نوع الزيارة", "الجهة", "المراقبة", "رقم التواصل", "من تاريخ", "إلى تاريخ", "الحالة"];
  const rows = cachedRequests.map(r => [
    r.gatePassNo || "قيد الاعتماد", r.permitType, r.visitor?.fullName || "", r.visitorKey,
    r.visitType, r.companyName || r.entityDetail, r.department, r.phone,
    formatCleanDate(r.dateFrom), formatCleanDate(r.dateTo), r.status
  ]);
  const csvContent = "\uFEFF" + [headers, ...rows].map(e => e.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csvContent], { type: "text/csv;charset=utf-8;" }));
  link.download = `Shuwaikh_Permits_${new Date().toISOString().split("T")[0]}.csv`;
  link.click();
}

function openPreviewModal(idx) {
  const r = cachedRequests[idx];
  if (!r) return;
  const v = r.visitor || {};

  document.getElementById("previewModalContent").innerHTML = `
    <div class="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
      <div><span class="text-slate-500 font-bold">رقم التصريح:</span> <div class="font-black text-[#2a6b68]">${r.gatePassNo || "قيد الاعتماد"}</div></div>
      <div><span class="text-slate-500 font-bold">نوع الزيارة:</span> <div class="font-black">${r.visitType || "جديد"}</div></div>
      <div><span class="text-slate-500 font-bold">الاسم:</span> <div class="font-black">${v.fullName || "-"}</div></div>
      <div><span class="text-slate-500 font-bold">الرقم المدني / الجواز:</span> <div class="font-black">${r.visitorKey}</div></div>
      <div><span class="text-slate-500 font-bold">المراقبة:</span> <div class="font-bold">${r.department}</div></div>
      <div><span class="text-slate-500 font-bold">الجهة:</span> <div class="font-bold">${r.companyName || r.entityDetail}</div></div>
      <div class="col-span-2"><span class="text-slate-500 font-bold">مدة التصريح:</span> <span class="font-bold">من ${formatCleanDate(r.dateFrom)} إلى ${formatCleanDate(r.dateTo)}</span></div>
      <div class="col-span-2"><span class="text-slate-500 font-bold">سبب الزيارة:</span> <span class="font-bold">${r.purpose || "-"}</span></div>
    </div>
    ${v.idCardUrl ? `<a href="${v.idCardUrl}" target="_blank" class="inline-block bg-teal-50 border border-teal-200 text-teal-800 px-3 py-1.5 rounded-xl text-xs font-bold">📎 عرض البطاقة المدنية</a>` : ""}
    ${v.passportUrl ? `<a href="${v.passportUrl}" target="_blank" class="inline-block bg-amber-50 border border-amber-200 text-amber-800 px-3 py-1.5 rounded-xl text-xs font-bold mr-2">📎 عرض الجواز</a>` : ""}
    <div class="pt-2">
      <label class="block text-xs font-extrabold text-slate-700 mb-1">تعليق الإدارة / سبب الرفض أو الاستكمال (إلزامي عند الرفض):</label>
      <textarea id="adminDecisionReason" rows="2" class="w-full border border-slate-300 rounded-xl p-3 text-sm" placeholder="اكتب سبب الرفض أو الملاحظات هنا..."></textarea>
    </div>
  `;

  const isSafety = currentUser.role === "SAFETY";
  document.getElementById("previewModalFooter").innerHTML = `
    <button onclick="submitDecision('${r.sheetName}', ${r.rowIndex}, '${isSafety ? "معتمد من الأمن والسلامة" : "معتمد من المراقبة"}', false)" class="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-full text-xs font-bold">✓ اعتماد وإصدار التصريح</button>
    <button onclick="submitDecision('${r.sheetName}', ${r.rowIndex}, 'مطلوب استكمال', true)" class="bg-sky-600 hover:bg-sky-700 text-white px-4 py-2 rounded-full text-xs font-bold">↩ طلب استكمال</button>
    <button onclick="submitDecision('${r.sheetName}', ${r.rowIndex}, 'مرفوض', true)" class="bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 rounded-full text-xs font-bold">✕ رفض الطلب</button>
    <button onclick='printOfficialPermitWindow(${JSON.stringify(r).replace(/'/g, "&#39;")})' class="bg-slate-200 text-slate-800 px-4 py-2 rounded-full text-xs font-bold">🖨️ طباعة PDF</button>
  `;

  document.getElementById("previewModal").classList.remove("hidden");
}

function closePreviewModal() {
  document.getElementById("previewModal").classList.add("hidden");
}

async function submitDecision(sheetName, rowIndex, newStatus, requireReason) {
  const reason = (document.getElementById("adminDecisionReason")?.value || "").trim();
  if (requireReason && !reason) {
    alert("⚠️ يرجى كتابة سبب الرفض أو طلب الاستكمال أولاً.");
    document.getElementById("adminDecisionReason").focus();
    return;
  }
  const finalStatus = reason && requireReason ? `${newStatus}: ${reason}` : newStatus;
  const res = await GatePassAPI.updateStatus(sheetName, rowIndex, finalStatus);
  if (res.status === "success") {
    closePreviewModal();
    await loadDashboardRequests();
  }
}

window.addEventListener("DOMContentLoaded", () => {
  const params = new URLSearchParams(window.location.search);
  const q = params.get("query");
  if (q) {
    document.getElementById("querySearchInput").value = q;
    showSection("querySection");
    executePermitQuery();
  }
});
