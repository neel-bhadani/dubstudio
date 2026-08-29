import { API_BASE } from '../constants/api';

const authHeaders = () => ({
  Authorization: `Bearer ${localStorage.getItem('token')}`,
});

async function handleResponse(res) {
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Request failed');
  return data;
}

export const billingService = {
  async getPlans() {
    const res = await fetch(`${API_BASE}/billing/plans`, { headers: authHeaders() });
    return handleResponse(res);
  },

  async getSubscription() {
    const res = await fetch(`${API_BASE}/billing/subscription`, { headers: authHeaders() });
    return handleResponse(res);
  },

  async getInvoices() {
    const res = await fetch(`${API_BASE}/billing/invoices`, { headers: authHeaders() });
    return handleResponse(res);
  },

  async changePlan(planKey) {
    const res = await fetch(`${API_BASE}/billing/change-plan`, {
      method: 'POST',
      headers: { ...authHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ planKey }),
    });
    return handleResponse(res);
  },

  async cancelSubscription() {
    const res = await fetch(`${API_BASE}/billing/cancel`, {
      method: 'POST',
      headers: authHeaders(),
    });
    return handleResponse(res);
  },

  async getInvoice(id) {
    const res = await fetch(`${API_BASE}/billing/invoices/${id}`, { headers: authHeaders() });
    return handleResponse(res);
  },

  async createPortalSession() {
    const res = await fetch(`${API_BASE}/billing/create-portal-session`, {
      method: 'POST',
      headers: authHeaders(),
    });
    return handleResponse(res);
  },
};
