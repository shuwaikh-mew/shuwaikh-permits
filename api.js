// =========================================================================
// ملف الاتصال بقاعدة البيانات (API Abstraction Layer)
// ملاحظة: عند الانتقال مستقبلاً إلى سيرفر الوزارة (MySQL)، يتم تعديل هذا الملف فقط
// =========================================================================

const API_URL = "https://script.google.com/macros/s/AKfycbzBGSbNni6VNqUyqM1gV0sdzFVdu2KHJ7P22T2r248kkm5RXD4ufS-YHwQe-yXFXVkC/exec"; // <-- الصقي رابط Web App URL الجديد هنا بين علامتي التنصيص

const GatePassAPI = {
  // 1. تسجيل دخول المراقبات أو الأمن والسلامة بـ Username
  async login(username, password) {
    const res = await fetch(API_URL, {
      method: "POST",
      body: JSON.stringify({ action: "login", username, password })
    });
    return await res.json();
  },

  // 2. فحص الرقم المدني أو الجواز لمنع التكرار وتحديد (جديد / تجديد)
  async checkVisitor(id) {
    const res = await fetch(`${API_URL}?action=checkVisitor&id=${encodeURIComponent(id)}`);
    return await res.json();
  },

  // 3. إرسال طلب تصريح جديد (شركة أو وزارة)
  async submitRequest(payload) {
    const res = await fetch(API_URL, {
      method: "POST",
      body: JSON.stringify({ action: "submitRequest", ...payload })
    });
    return await res.json();
  },

  // 4. جلب الطلبات حسب صلاحية المراقبة أو الأمن والسلامة
  async getRequests(role, department) {
    const res = await fetch(API_URL, {
      method: "POST",
      body: JSON.stringify({ action: "getRequests", role, department })
    });
    return await res.json();
  },

  // 5. تحديث حالة الاعتماد (اعتماد مبدئي للمراقبة / اعتماد الأمن والسلامة / رفض)
  async updateStatus(sheetName, rowIndex, newStatus) {
    const res = await fetch(API_URL, {
      method: "POST",
      body: JSON.stringify({ action: "updateStatus", sheetName, rowIndex, newStatus })
    });
    return await res.json();
  },

  // 6. تسجيل حضور الزائر الفعلي (حضر / لم يحضر) في لوحة الأمن والسلامة
  async updateAttendance(sheetName, rowIndex, attendance) {
    const res = await fetch(API_URL, {
      method: "POST",
      body: JSON.stringify({ action: "updateAttendance", sheetName, rowIndex, attendance })
    });
    return await res.json();
  },

  // 7. الاستعلام عن التصريح بالرقم المدني أو الجواز
  async queryPermit(id) {
    const res = await fetch(`${API_URL}?action=queryPermit&id=${encodeURIComponent(id)}`);
    return await res.json();
  }
};
