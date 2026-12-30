// رابط قاعدة البيانات المؤقتة (Google Apps Script) - لم يتم تعديل السيرفر حالياً بناءً على طلبك
const API_URL = "https://script.google.com/macros/s/AKfycbxFtA3BR-WqbhHC56vwf7zoPdorwZrmPNGA-KXzN2NmEP6a65GnCos7DfYhUvdmvNGZ/exec";

// هذا المتغير يحتفظ برمز الجلسة (Session Token) بعد تسجيل دخول الإدارة
// جاهز للعمل مباشرة بمجرد ربط السيرفر الجديد (MySQL) أو تحديث Apps Script
let sessionToken = "";

const GatePassAPI = {
  setSessionToken(token) {
    sessionToken = String(token || "");
  },

  async login(username, password) {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "login", username, password })
    });
    return await res.json();
  },

  async checkVisitor(id) {
    const res = await fetch(`${API_URL}?action=checkVisitor&id=${encodeURIComponent(id)}`);
    return await res.json();
  },

  async submitRequest(payload) {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "submitRequest", ...payload })
    });
    return await res.json();
  },

  async getRequests(role, department) {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "getRequests", role, department, token: sessionToken })
    });
    return await res.json();
  },

  async updateStatus(sheetName, rowIndex, newStatus) {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "updateStatus", sheetName, rowIndex, newStatus, token: sessionToken })
    });
    return await res.json();
  },

  async updateAttendance(sheetName, rowIndex, attendance) {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "updateAttendance", sheetName, rowIndex, attendance, token: sessionToken })
    });
    return await res.json();
  },

  async queryPermit(id) {
    const res = await fetch(`${API_URL}?action=queryPermit&id=${encodeURIComponent(id)}`);
    return await res.json();
  }
};
