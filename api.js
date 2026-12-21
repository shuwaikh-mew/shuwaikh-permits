const API_URL = "https://script.google.com/macros/s/AKfycbwQYAyX1F-OkHQEZN2cmZ4vR6cQVBPcCaymmjRHFPhFArkEEUcMJuNQbPv4ytT7wM_v/exec"; // <-- الصقي رابط Web App URL (/exec) هنا

const GatePassAPI = {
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
      body: JSON.stringify({ action: "getRequests", role, department })
    });
    return await res.json();
  },

  async updateStatus(sheetName, rowIndex, newStatus) {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "updateStatus", sheetName, rowIndex, newStatus })
    });
    return await res.json();
  },

  async updateAttendance(sheetName, rowIndex, attendance) {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "updateAttendance", sheetName, rowIndex, attendance })
    });
    return await res.json();
  },

  async queryPermit(id) {
    const res = await fetch(`${API_URL}?action=queryPermit&id=${encodeURIComponent(id)}`);
    return await res.json();
  }
};
