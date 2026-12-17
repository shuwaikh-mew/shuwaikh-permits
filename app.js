// =========================================================================
// ملف التشغيل الرئيسي (app.js) - نظام تصاريح دخول محطة الشويخ
// =========================================================================

let currentLang = "ar";
let currentUser = null;
let visitorCounter = 0;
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

  const titleEl = document.getElementById("headerMainTitle");
  if (sectionId === "deptDashboardSection" || sectionId === "safetyDashboardSection") {
    titleEl.textContent = "لوحة الإدارة والموافقات - نظام تصاريح الدخول والمواد";
  } else {
    titleEl.textContent = "نظام تصاريح دخول محطة الشويخ";
  }

  if (sectionId === "requestSection" && document.getElementById("visitorsContainer").children.length === 0) {
    addVisitorCard();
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
  const hasMaterials = permitType === "مواد" || permitType === "مواد وأفراد";
  document.getElementById("materialsBox").classList.toggle("hidden", !hasMaterials);
  document.getElementById("materialsDesc").required = hasMaterials;
}

// =========================================================================
// 1. بطاقات الزوار والمرفقات الذكية
// =========================================================================
function addVisitorCard() {
  visitorCounter++;
  const idx = visitorCounter;
  const container = document.getElementById("visitorsContainer");

  const cardHtml = `
    <div id="visitorCard_${idx}" class="border border-slate-200 rounded-2xl p-5 bg-white space-y-4 relative shadow-sm">
      <div class="flex items-center justify-between border-b border-slate-100 pb-3">
        <div class="flex items-center gap-3">
          <span class="font-extrabold text-teal-800 text-sm">فرد / سائق #${idx}</span>
          <span id="visitBadge_${idx}" class="hidden text-xs font-bold px-3 py-1 rounded-full"></span>
        </div>
        ${idx > 1 ? `<button type="button" onclick="document.getElementById('visitorCard_${idx}').remove()" class="text-rose-500 text-xs font-bold hover:underline">حذف</button>` : ""}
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
// 2. إرسال طلب التصريح الجديد
// =========================================================================
async function handlePermitSubmit(event) {
  event.preventDefault();

  const phoneVal = document.getElementById("phone").value.trim();
  if (!/^[0-9]{8}$/.test(phoneVal)) {
    alert("⚠️ يرجى إدخال رقم تواصل صحيح مكون من 8 أرقام فقط.");
    document.getElementById("phone").focus();
    return;
  }

  const btn = document.getElementById("submitPermitBtn");
  btn.disabled = true;
  btn.textContent = "⏳ جاري رفع المرفقات وإرسال الطلب...";

  try {
    const entityType = document.getElementById("entityTypeSelect").value;
    const permitType = document.getElementById("permitTypeSelect").value;
    const cards = document.querySelectorAll("[id^='visitorCard_']");
    const visitors = [];

    for (const card of cards) {
      const idx = card.id.split("_")[1];
      const civilId = document.getElementById(`civilId_${idx}`).value.trim();
      const passportNo = document.getElementById(`passportNo_${idx}`).value.trim();

      if (!civilId && !passportNo) {
        alert("يرجى إدخال الرقم المدني أو رقم الجواز لكل فرد.");
        btn.disabled = false;
        btn.textContent = "إرسال طلب التصريح للمراقبة المختصة";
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
      permitType,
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
      materialsDesc: document.getElementById("materialsDesc").value.trim(),
      visitors
    };

    const res = await GatePassAPI.submitRequest(payload);
    if (res.status === "success") {
      alert("✅ تم إرسال طلب التصريح بنجاح إلى المراقبة المختصة.");
      document.getElementById("permitForm").reset();
      document.getElementById("materialsBox").classList.add("hidden");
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
    btn.textContent = "إرسال طلب التصريح للمراقبة المختصة";
  }
}

// =========================================================================
// 3. دوال مساعدة (التواريخ، الصور، الباركود، مشاركة الرابط، والطباعة)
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

function getQrImageUrl(textData, size = 100) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(textData)}`;
}

function sharePermitLink(visitorId) {
  const baseUrl = window.location.href.split("?")[0];
  const shareUrl = `${baseUrl}?query=${encodeURIComponent(visitorId)}`;
  navigator.clipboard.writeText(shareUrl).then(() => {
    alert("✅ تم نسخ رابط التصريح الذكي! يمكنك إرساله الآن عبر الواتساب أو الإيميل.");
  });
}

// فتح نافذة طباعة PDF للفورما الرسمية (الباركود يظهر فقط بعد اعتماد الأمن والسلامة)
function printOfficialPermitWindow(p) {
  const v = p.visitor || {};
  const dFrom = formatCleanDate(p.dateFrom);
  const dTo = formatCleanDate(p.dateTo);
  const cEnd = formatCleanDate(p.contractEnd);
  const createdDate = formatCleanDate(p.createdAt) || new Date().toISOString().split("T")[0];
  const passNoText = p.gatePassNo ? p.gatePassNo : "قيد الاعتماد";
  const photoSrc = getDirectDriveImage(v.photoUrl || v.idCardUrl);
  const baseUrl = window.location.href.split("?")[0];
  const scanUrl = `${baseUrl}?query=${encodeURIComponent(v.civilId || v.passportNo)}`;
  const qrSrc = getQrImageUrl(scanUrl, 100);

  let formTitleAr = "طلب تصريح أفراد";
  let formTitleEn = "PERSONNEL GATEPASS REQUEST";
  if (p.permitType === "مواد") {
    formTitleAr = "طلب تصريح مواد";
    formTitleEn = "MATERIALS GATEPASS REQUEST";
  } else if (p.permitType === "مواد وأفراد") {
    formTitleAr = "طلب تصريح مواد وأفراد";
    formTitleEn = "MATERIALS & PERSONNEL GATEPASS REQUEST";
  }

  const isDeptApproved = p.status === "معتمد من المراقبة" || p.status === "معتمد من الأمن والسلامة";
  const isSafetyApproved = p.status === "معتمد من الأمن والسلامة";
  const statusTextEn = isSafetyApproved ? "Approved" : (isDeptApproved ? "Dept Approved" : "Pending");

  const printWin = window.open("", "_blank", "width=900,height=950");
  printWin.document.write(`
    <!DOCTYPE html>
    <html lang="ar" dir="rtl">
    <head>
      <meta charset="UTF-8">
      <title>تصريح دخول - ${passNoText}</title>
      <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet">
      <style>
        body { font-family: 'Cairo', sans-serif; padding: 20px; color: #0f172a; margin: 0; }
        .frame { border: 2px solid #334155; padding: 20px; max-width: 800px; margin: auto; }
        .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #334155; padding-bottom: 12px; margin-bottom: 15px; }
        .header-center { text-align: center; flex: 1; }
        .header-center h2 { margin: 4px 0; font-size: 18px; font-weight: 900; }
        .header-center p { margin: 2px 0; font-size: 11px; font-weight: 700; }
        .form-title { display: inline-block; border-bottom: 2px solid #000; font-size: 14px; font-weight: 900; margin-top: 6px; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 15px; font-size: 12.5px; }
        th, td { border: 1.5px solid #334155; padding: 6px 10px; text-align: center; }
        .ar-lbl { background: #e2e8f0; font-weight: 800; text-align: right; width: 26%; }
        .en-lbl { background: #e2e8f0; font-weight: 700; text-align: left; direction: ltr; width: 26%; }
        .val-td { font-weight: 700; width: 48%; }
        .sec-title { text-align: center; font-weight: 900; font-size: 13px; margin: 12px 0 6px; }
        .sigs { display: flex; justify-content: space-between; margin-top: 30px; text-align: center; }
        .sig-box { width: 46%; }
        .stamp { display: inline-block; border: 2px solid #0f766e; color: #0f766e; background: #f0fdfa; padding: 4px 12px; border-radius: 8px; font-size: 11px; font-weight: 900; transform: rotate(-2deg); margin-bottom: 4px; }
        .stamp-safety { border-color: #15803d; color: #15803d; background: #f0fdf4; }
        @media print {
          body { padding: 0; }
          .no-print { display: none; }
        }
      </style>
    </head>
    <body>
      <div class="no-print" style="text-align:center; margin-bottom:15px;">
        <button onclick="window.print()" style="background:#6bc7cc; border:none; padding:10px 25px; border-radius:10px; font-family:'Cairo'; font-weight:800; cursor:pointer;">🖨️ اضغط هنا للطباعة أو الحفظ كـ PDF</button>
      </div>
      <div class="frame">
        <div class="header">
          <div style="width:90px; text-align:center;">
            ${photoSrc ? `<img src="${photoSrc}" style="width:75px; height:90px; object-fit:cover; border:1px solid #64748b; border-radius:4px;" />` : ""}
          </div>
          <div class="header-center">
            <p>دولة الكويت - وزارة الكهرباء والماء والطاقة المتجددة</p>
            <h2>محطة الشويخ لتوليد القوى الكهربائية وتقطير المياه</h2>
            <p>SHUWAIKH POWER GENERATION & WATER DESALINATION STATION</p>
            <p>قسم الأمن والسلامة - SECURITY & SAFETY SECTION</p>
            <div class="form-title">${formTitleAr} / ${formTitleEn}</div>
          </div>
          <div style="width:90px; text-align:center;">
            ${isSafetyApproved
              ? `<img src="${qrSrc}" style="width:78px; height:78px; border:1px solid #cbd5e1;" />`
              : `<div style="width:78px; height:78px; border:1px dashed #cbd5e1; display:flex; align-items:center; justify-content:center; font-size:9px; color:#64748b; margin:auto;">يصدر بعد اعتماد الأمن</div>`
            }
            <div style="font-size:10px; font-weight:900;">${passNoText}</div>
          </div>
        </div>

        <table>
          <tr>
            <td class="ar-lbl">رقم التصريح :</td>
            <td class="val-td" style="font-size:15px; font-weight:900;">${passNoText}</td>
            <td class="en-lbl">Gate Pass. NO :</td>
          </tr>
          <tr>
            <td class="ar-lbl">اسم الشركة / الجهة :</td>
            <td class="val-td">${p.companyName || p.entityDetail || "-"}</td>
            <td class="en-lbl">Company's name :</td>
          </tr>
          <tr>
            <td class="ar-lbl">اسم ورقم العقد :</td>
            <td class="val-td">${p.contractNo || "-"}</td>
            <td class="en-lbl">Cont. NO :</td>
          </tr>
          <tr>
            <td class="ar-lbl">تاريخ انتهاء العقد :</td>
            <td class="val-td">${cEnd}</td>
            <td class="en-lbl">Cont. start & End :</td>
          </tr>
          <tr>
            <td class="ar-lbl">المراقبة / القسم :</td>
            <td class="val-td">${p.department}</td>
            <td class="en-lbl">Superintendent :</td>
          </tr>
          <tr>
            <td class="ar-lbl">التاريخ :</td>
            <td class="val-td">${createdDate}</td>
            <td class="en-lbl">Date :</td>
          </tr>
          <tr>
            <td class="ar-lbl">توقيع مهندس الموقع للشركة :</td>
            <td class="val-td">${p.engineerName || "-"}</td>
            <td class="en-lbl">Site engineer signature :</td>
          </tr>
          <tr>
            <td class="ar-lbl">مدة التصريح :</td>
            <td class="val-td">من ${dFrom} إلى ${dTo}</td>
            <td class="en-lbl">Gate Pass Validity :</td>
          </tr>
          <tr>
            <td class="ar-lbl">سبب الزيارة :</td>
            <td class="val-td">${p.purpose || "-"}</td>
            <td class="en-lbl">Reason for the visit :</td>
          </tr>
          ${p.materialsDesc ? `
          <tr>
            <td class="ar-lbl">بيان المواد :</td>
            <td class="val-td">${p.materialsDesc}</td>
            <td class="en-lbl">Materials Description :</td>
          </tr>` : ""}
        </table>

        <div class="sec-title">أسماء الأفراد / PERSONNEL NAMES</div>
        <table>
          <thead>
            <tr style="background:#e2e8f0; font-weight:800;">
              <th>ت</th>
              <th>الاسم</th>
              <th>المسمى الوظيفي</th>
              <th>الرقم المدني / الجواز</th>
              <th>الجنسية</th>
              <th>رقم السيارة</th>
              <th>الحالة</th>
              <th>تاريخ انتهاء التصريح</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>1</td>
              <td>${v.fullName || "-"}</td>
              <td>${v.jobTitle || "-"}</td>
              <td>${v.civilId || v.passportNo || "-"}</td>
              <td>${v.nationality || "-"}</td>
              <td>${v.carPlate || "-"}</td>
              <td style="font-weight:900;">${statusTextEn}</td>
              <td>${dTo}</td>
            </tr>
          </tbody>
        </table>

        <div class="sigs">
          <div class="sig-box">
            <div style="font-weight:900; font-size:13px;">مراقب القسم المختص</div>
            <div style="font-weight:700; font-size:12px; margin-bottom:12px;">${p.department}</div>
            <div style="min-height:36px;">
              ${isDeptApproved ? `<div class="stamp">✓ معتمد إلكترونياً — ${p.department}</div>` : ""}
            </div>
            <div style="font-size:12px; font-weight:700;">التوقيع والختم : ........................................</div>
          </div>

          <div class="sig-box">
            <div style="font-weight:900; font-size:13px;">رئيس قسم الأمن والسلامة</div>
            <div style="font-weight:700; font-size:12px; margin-bottom:12px;">قسم الأمن والسلامة</div>
            <div style="min-height:36px;">
              ${isSafetyApproved ? `<div class="stamp stamp-safety">✓ معتمد إلكترونياً — رئيس قسم الأمن والسلامة</div>` : ""}
            </div>
            <div style="font-size:12px; font-weight:700;">التوقيع والختم : ........................................</div>
          </div>
        </div>
      </div>
      <script>
        window.onload = function() { setTimeout(function() { window.print(); }, 600); };
      </script>
    </body>
    </html>
  `);
  printWin.document.close();
}

// =========================================================================
// 4. الاستعلام عن التصريح + البطاقة الذكية (خضراء فقط بعد اعتماد الأمن والسلامة)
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
  container.innerHTML = `<div class="soft-card p-6 text-center font-bold text-slate-500">⏳ جاري التحقق من حالة التصريح...</div>`;

  const res = await GatePassAPI.queryPermit(id);
  if (res.status !== "success" || !res.permits || res.permits.length === 0) {
    container.innerHTML = `<div class="soft-card p-6 text-center font-bold text-rose-600">❌ لا توجد تصاريح مسجلة لهذا الرقم.</div>`;
    return;
  }

  container.innerHTML = "";
  res.permits.forEach((p) => {
    const dFrom = formatCleanDate(p.dateFrom);
    const dTo = formatCleanDate(p.dateTo);
    const today = new Date().toISOString().split("T")[0];
    const isExpired = dTo !== "-" && dTo < today;
    const isSafetyApproved = p.status === "معتمد من الأمن والسلامة";
    const isDeptApproved = p.status === "معتمد من المراقبة";
    const isRejected = p.status === "مرفوض";

    // البطاقة خضراء وفعّالة فقط عند اعتماد الأمن والسلامة وعدم انتهاء الصلاحية
    const isActiveValid = isSafetyApproved && !isExpired && !isRejected;

    const bannerBg = isActiveValid ? "bg-teal-600" : "bg-rose-600";
    const bannerTitle = isActiveValid
      ? "التصريح ساري ومعتمد من الأمن والسلامة"
      : (isExpired
          ? "التصريح منتهي الصلاحية — غير فعال"
          : (isRejected
              ? "التصريح مرفوض — غير فعال"
              : (isDeptApproved ? "معتمد من المراقبة — بانتظار اعتماد الأمن والسلامة" : "التصريح قيد المراجعة — غير فعال بعد")));

    const sealClass = isActiveValid ? "seal-valid" : "seal-invalid";
    const sealText = isActiveValid
      ? "معتمد من الأمن والسلامة"
      : (isExpired ? "تصريح منتهي الصلاحية" : (isDeptApproved ? "بانتظار الأمن والسلامة" : "غير معتمد / غير فعال"));

    const photoSrc = getDirectDriveImage(p.visitor.photoUrl || p.visitor.idCardUrl);
    const baseUrl = window.location.href.split("?")[0];
    const scanUrl = `${baseUrl}?query=${encodeURIComponent(id)}`;
    const qrSrc = getQrImageUrl(scanUrl, 120);

    const card = `
      <div class="max-w-lg mx-auto soft-card overflow-hidden border-2 ${isActiveValid ? "border-teal-600" : "border-rose-600"}">
        <div class="${bannerBg} text-white text-center py-4 px-5">
          <div class="text-lg font-black">${bannerTitle}</div>
          <div class="text-xs font-bold opacity-95 mt-1">
            رقم التصريح: <span class="underline">${p.gatePassNo || "قيد الاعتماد"}</span> | ينتهي بتاريخ: ${dTo}
          </div>
        </div>

        <div class="p-6 space-y-5 bg-white">
          <div class="flex items-center justify-between gap-4">
            <div class="space-y-1.5 text-right flex-grow">
              <div class="text-xl font-black text-slate-900">${p.visitor.fullName || id}</div>
              <div class="text-sm font-bold text-slate-600">الرقم المدني / الجواز: <span class="text-slate-900 font-extrabold">${p.visitor.civilId || p.visitor.passportNo || id}</span></div>
              <div class="text-sm font-bold text-slate-600">الوظيفة: <span class="text-slate-800">${p.visitor.jobTitle || "-"}</span></div>
              <div class="text-sm font-bold text-slate-600">الجهة / المراقبة: <span class="text-slate-800">${p.companyName || p.entityDetail} (${p.department})</span></div>
              ${p.visitor.carPlate ? `<div class="text-sm font-bold text-slate-600">رقم السيارة: <span class="text-indigo-700 font-extrabold">${p.visitor.carPlate}</span></div>` : ""}
              <div class="text-xs font-extrabold ${isActiveValid ? "text-teal-700" : "text-rose-700"} pt-1">
                📅 الصلاحية: من ${dFrom} إلى ${dTo}
              </div>
            </div>

            <div class="flex-shrink-0">
              ${photoSrc
                ? `<img src="${photoSrc}" class="w-24 h-28 object-cover rounded-2xl border-2 ${isActiveValid ? "border-teal-500" : "border-rose-400"} shadow-sm" alt="Visitor" />`
                : `<div class="w-24 h-28 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center text-xs text-slate-400 text-center p-2">الصورة الشخصية</div>`}
            </div>
          </div>

          <div class="flex items-center justify-around pt-3 border-t border-slate-100">
            <div class="text-center">
              ${isSafetyApproved
                ? `<img src="${qrSrc}" class="w-24 h-24 p-1 border border-slate-200 rounded-xl bg-white mx-auto" alt="QR Code" />`
                : `<div class="w-24 h-24 border border-dashed border-slate-300 rounded-xl bg-slate-50 flex items-center justify-center text-[10px] font-bold text-slate-400 p-2 mx-auto">الباركود يصدر بعد اعتماد الأمن والسلامة</div>`
              }
            </div>

            <div class="official-seal ${sealClass}">
              <span>محطة الشويخ</span>
              <span class="my-0.5">${sealText}</span>
              <span>وزارة الكهرباء والماء</span>
            </div>
          </div>

          <div class="grid ${isSafetyApproved ? "grid-cols-2" : "grid-cols-1"} gap-3 pt-2">
            ${isSafetyApproved ? `
              <button onclick="sharePermitLink('${id}')" class="${isActiveValid ? "bg-teal-600 hover:bg-teal-700" : "bg-rose-600 hover:bg-rose-700"} text-white font-extrabold py-2.5 rounded-full text-xs shadow-sm transition">
                🔗 مشاركة التصريح
              </button>
            ` : ""}
            <button onclick='printOfficialPermitWindow(${JSON.stringify(p).replace(/'/g, "&#39;")})' class="bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold py-2.5 rounded-full text-xs transition">
              🖨️ طباعة الفورما PDF
            </button>
          </div>
        </div>
      </div>
    `;
    container.insertAdjacentHTML("beforeend", card);
  });
}

// =========================================================================
// 5. تسجيل دخول الإدارة ولوحات المراقبات والأمن والسلامة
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
        document.getElementById("safetyCurrentUsername").textContent = currentUser.username;
        showSection("safetyDashboardSection");
      } else {
        document.getElementById("deptDashboardTitle").textContent = currentUser.department;
        document.getElementById("deptCurrentUsername").textContent = currentUser.username;
        showSection("deptDashboardSection");
      }
      loadDashboardRequests();
    } else {
      alert("❌ " + res.message);
    }
  } catch (e) {
    alert("تعذر تسجيل الدخول، تأكد من رابط api.js وصلاحية Anyone في Apps Script.");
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
  if (res.status !== "success") {
    tbody.innerHTML = `<tr><td colspan="9" class="p-6 text-center font-bold text-rose-500">تعذر تحميل البيانات</td></tr>`;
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
      String(r.phone || "").toLowerCase().includes(query) ||
      String(r.entityDetail || "").toLowerCase().includes(query) ||
      String(r.department || "").toLowerCase().includes(query);

    let statusMatch = true;
    if (statusFilter !== "ALL") {
      if (isSafety && statusFilter === "PENDING") {
        statusMatch = r.status !== "معتمد من الأمن والسلامة";
      } else if (statusFilter === "معتمد") {
        statusMatch = r.status.includes("معتمد");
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
    const scanUrl = `${baseUrl}?query=${encodeURIComponent(r.visitorKey)}`;
    const qrSrc = getQrImageUrl(scanUrl, 64);

    // لا يظهر الباركود في الجدول إلا بعد اعتماد الأمن والسلامة
    const isFinalApproved = r.status === "معتمد من الأمن والسلامة";
    const qrCellHtml = isFinalApproved
      ? `<div class="flex flex-col items-center gap-1">
           <img src="${qrSrc}" class="w-11 h-11 border border-slate-200 rounded bg-white" alt="QR" />
           <button onclick="sharePermitLink('${r.visitorKey}')" class="bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-0.5 rounded-full text-[10px] font-bold">🔗 مشاركة</button>
         </div>`
      : `<span class="text-[11px] font-bold text-slate-400">يصدر بعد اعتماد<br>الأمن والسلامة</span>`;

    const visitHistoryBadge = r.visitType === "تجديد"
      ? `<span class="bg-sky-100 text-sky-800 px-2 py-0.5 rounded-full text-[11px] font-bold">🔄 تجديد (${v.totalVisits || 2})</span>`
      : `<span class="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full text-[11px] font-bold">🆕 جديد</span>`;

    if (!isSafety) {
      const statusPill = r.status === "قيد المراجعة"
        ? `<span class="bg-amber-100 text-amber-800 px-3 py-1 rounded-full text-xs font-extrabold">قيد الانتظار</span>`
        : r.status === "مرفوض"
        ? `<span class="bg-rose-100 text-rose-800 px-3 py-1 rounded-full text-xs font-extrabold">مرفوض</span>`
        : `<span class="bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full text-xs font-extrabold">${r.status}</span>`;

      const rowHtml = `
        <tr class="hover:bg-slate-50">
          <td class="p-3.5 font-black text-slate-800 text-sm">${passDisplay}</td>
          <td class="p-3.5">
            <div class="font-extrabold text-slate-900">${v.fullName || "-"}</div>
            <div class="mt-1">${visitHistoryBadge}</div>
          </td>
          <td class="p-3.5 text-xs font-bold text-slate-700">${r.companyName || r.entityDetail}</td>
          <td class="p-3.5 text-xs font-bold text-slate-700">${r.phone || "-"}</td>
          <td class="p-3.5 text-xs font-extrabold text-slate-800">${r.permitType}</td>
          <td class="p-3.5 text-xs font-bold text-slate-600">من ${dFrom} إلى ${dTo}</td>
          <td class="p-3.5">${statusPill}</td>
          <td class="p-3.5">${qrCellHtml}</td>
          <td class="p-3.5">
            <div class="flex items-center justify-center gap-2">
              <button onclick="openPreviewModal(${realIndex})" class="btn-mint px-3.5 py-1.5 rounded-full text-xs shadow-sm">معاينة واعتماد</button>
              <button onclick='printOfficialPermitWindow(${JSON.stringify(r).replace(/'/g, "&#39;")})' class="bg-slate-200 hover:bg-slate-300 text-slate-800 px-3 py-1.5 rounded-full text-xs font-bold">طباعة PDF</button>
            </div>
          </td>
        </tr>
      `;
      tbody.insertAdjacentHTML("beforeend", rowHtml);
    } else {
      const statusPill = isFinalApproved
        ? `<span class="bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full text-xs font-extrabold">معتمد من الأمن والسلامة</span>`
        : `<span class="bg-amber-100 text-amber-800 px-3 py-1 rounded-full text-xs font-extrabold">بانتظار الأمن</span>`;

      const rowHtml = `
        <tr class="hover:bg-slate-50">
          <td class="p-3.5 font-black text-slate-800 text-sm">${passDisplay}</td>
          <td class="p-3.5">
            <div class="font-extrabold text-slate-900">${v.fullName || "-"}</div>
            <div class="mt-1">${visitHistoryBadge}</div>
          </td>
          <td class="p-3.5 text-xs font-bold text-slate-700">${r.department}<br><span class="text-slate-400">${r.companyName || r.entityDetail}</span></td>
          <td class="p-3.5 text-xs font-bold text-slate-700">${r.phone || "-"}</td>
          <td class="p-3.5 text-xs font-extrabold text-slate-800">${r.permitType}</td>
          <td class="p-3.5 text-xs font-bold text-slate-600">من ${dFrom} إلى ${dTo}</td>
          <td class="p-3.5">${statusPill}</td>
          <td class="p-3.5">${qrCellHtml}</td>
          <td class="p-3.5">
            <div class="flex flex-wrap items-center justify-center gap-1.5">
              <button onclick="openPreviewModal(${realIndex})" class="btn-mint px-3 py-1.5 rounded-full text-xs">معاينة واعتماد</button>
              <button onclick='printOfficialPermitWindow(${JSON.stringify(r).replace(/'/g, "&#39;")})' class="bg-slate-200 hover:bg-slate-300 text-slate-800 px-3 py-1.5 rounded-full text-xs font-bold">طباعة PDF</button>
              <select onchange="changeVisitorAttendance('${r.sheetName}', ${r.rowIndex}, this.value)" class="border border-slate-300 rounded-full px-2.5 py-1 text-xs font-bold bg-white">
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
// 6. تصدير Excel (CSV) + نافذة المعاينة والاعتماد
// =========================================================================
function exportRequestsToExcel() {
  if (!cachedRequests.length) return alert("لا توجد بيانات للتصدير");
  const headers = ["رقم التصريح", "نوع التصريح", "الاسم", "الرقم المدني / الجواز", "نوع الزيارة", "الجهة", "المراقبة", "رقم التواصل", "من تاريخ", "إلى تاريخ", "الحالة", "الحضور"];
  const rows = cachedRequests.map(r => [
    r.gatePassNo || "قيد الاعتماد",
    r.permitType,
    r.visitor?.fullName || "",
    r.visitorKey,
    r.visitType,
    r.companyName || r.entityDetail,
    r.department,
    r.phone,
    formatCleanDate(r.dateFrom),
    formatCleanDate(r.dateTo),
    r.status,
    r.attendance || ""
  ]);

  let csvContent = "\uFEFF" + [headers, ...rows].map(e => e.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `Shuwaikh_Permits_${new Date().toISOString().split("T")[0]}.csv`;
  link.click();
}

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
      <div><span class="text-slate-500 font-bold">رقم التصريح:</span> <div class="font-black text-teal-800 text-base">${r.gatePassNo || "قيد الاعتماد"}</div></div>
      <div><span class="text-slate-500 font-bold">نوع التصريح:</span> <div class="font-black text-indigo-800">${r.permitType}</div></div>
      <div><span class="text-slate-500 font-bold">اسم الزائر:</span> <div class="font-black text-slate-900">${v.fullName || "-"}</div></div>
      <div><span class="text-slate-500 font-bold">الرقم المدني / الجواز:</span> <div class="font-black text-slate-900">${r.visitorKey}</div></div>
      <div><span class="text-slate-500 font-bold">الجنسية:</span> <div class="font-bold">${v.nationality || "-"}</div></div>
      <div><span class="text-slate-500 font-bold">المسمى الوظيفي:</span> <div class="font-bold">${v.jobTitle || "-"}</div></div>
      <div><span class="text-slate-500 font-bold">الجهة / الشركة:</span> <div class="font-bold">${r.companyName || r.entityDetail}</div></div>
      <div><span class="text-slate-500 font-bold">المراقبة:</span> <div class="font-bold">${r.department}</div></div>
      <div><span class="text-slate-500 font-bold">المهندس المسؤول:</span> <div class="font-bold">${r.engineerName || "-"} (${r.phone || "-"})</div></div>
      <div><span class="text-slate-500 font-bold">مدة التصريح:</span> <div class="font-bold">من ${formatCleanDate(r.dateFrom)} إلى ${formatCleanDate(r.dateTo)}</div></div>
      <div class="col-span-2"><span class="text-slate-500 font-bold">سبب الزيارة:</span> <div class="font-bold">${r.purpose || "-"}</div></div>
      ${r.materialsDesc ? `<div class="col-span-2"><span class="text-slate-500 font-bold">بيان المواد:</span> <div class="font-bold text-amber-900">${r.materialsDesc}</div></div>` : ""}
      ${v.carPlate ? `<div class="col-span-2"><span class="text-slate-500 font-bold">رقم لوحة السيارة:</span> <span class="font-black text-indigo-700">${v.carPlate}</span></div>` : ""}
    </div>
    <div>
      <div class="font-extrabold text-slate-700 mb-2">المستندات والمرفقات:</div>
      <div class="flex flex-wrap gap-2">${attachHtml}</div>
    </div>
  `;

  const isSafety = currentUser.role === "SAFETY";
  let actionButtons = `<button onclick="closePreviewModal()" class="bg-slate-100 px-5 py-2 rounded-full text-xs font-bold">إغلاق</button>`;

  if (!isSafety && r.status === "قيد المراجعة") {
    actionButtons += `
      <button onclick="changeRequestStatus('${r.sheetName}', ${r.rowIndex}, 'معتمد من المراقبة')" class="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2 rounded-full text-xs font-bold">✅ اعتماد القسم</button>
      <button onclick="changeRequestStatus('${r.sheetName}', ${r.rowIndex}, 'مرفوض')" class="bg-rose-600 hover:bg-rose-700 text-white px-5 py-2 rounded-full text-xs font-bold">❌ رفض الطلب</button>
    `;
  } else if (isSafety && r.status !== "معتمد من الأمن والسلامة") {
    actionButtons += `
      <button onclick="changeRequestStatus('${r.sheetName}', ${r.rowIndex}, 'معتمد من الأمن والسلامة')" class="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2 rounded-full text-xs font-bold">🛡️ إصدار اعتماد الأمن والسلامة</button>
      <button onclick="changeRequestStatus('${r.sheetName}', ${r.rowIndex}, 'مرفوض')" class="bg-rose-600 hover:bg-rose-700 text-white px-5 py-2 rounded-full text-xs font-bold">❌ رفض الطلب</button>
    `;
  }

  document.getElementById("previewModalFooter").innerHTML = actionButtons;
  document.getElementById("previewModal").classList.remove("hidden");
}

function closePreviewModal() {
  document.getElementById("previewModal").classList.add("hidden");
}

async function changeRequestStatus(sheetName, rowIndex, newStatus) {
  const footer = document.getElementById("previewModalFooter");
  if (footer) footer.innerHTML = `<span class="text-xs font-bold text-teal-700">⏳ جاري الاعتماد وإصدار رقم التصريح...</span>`;

  const res = await GatePassAPI.updateStatus(sheetName, rowIndex, newStatus);
  if (res.status === "success") {
    closePreviewModal();
    await loadDashboardRequests();
  } else {
    alert("حدث خطأ أثناء الاعتماد: " + (res.message || ""));
  }
}

async function changeVisitorAttendance(sheetName, rowIndex, attendance) {
  await GatePassAPI.updateAttendance(sheetName, rowIndex, attendance);
  await loadDashboardRequests();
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
