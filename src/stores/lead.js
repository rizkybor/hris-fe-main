import { defineStore } from "pinia";
import { axiosInstance } from "@/plugins/axios";
import { handleError } from "@/helpers/errorHelper";

let listReq = 0; // latest fetchLeadsPaginated call

// Saves a blob response under the server's filename (keeps the Bearer token).
function saveBlob(response, fallback) {
  const disposition = response.headers?.["content-disposition"] || "";
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
  const url = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = match ? decodeURIComponent(match[1]) : fallback;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// Same filter params as the list (empty values left out).
const listParams = (params = {}) => ({
  search: params.search || undefined,
  status: params.status || undefined,
  category: params.category || undefined,
  location: params.location || undefined,
  source: params.source || undefined,
  lost_reason: params.lost_reason || undefined,
  has_website: params.has_website === "" || params.has_website === undefined ? undefined : params.has_website,
  has_email: params.has_email === "" || params.has_email === undefined ? undefined : params.has_email,
  new_days: params.new_days || undefined,
});

// Leads Finder: business prospects from Google Maps (via Apify) that sales
// follow up and can convert into a Client.
export const useLeadStore = defineStore("leads", {
  state: () => ({
    leadsData: {
      items: [],
      meta: { current_page: 1, per_page: 25, total: 0, last_page: 1 },
    },
    filterOptions: { statuses: [], categories: [], locations: [], sources: [], lost_reasons: [] },
    report: null,
    settings: { categories: [], locations: [] },
    searchOverview: null,
    searchRuns: [],
    loading: false,
    error: null,
    success: null,
  }),

  actions: {
    async fetchLeadsPaginated(params) {
      this.loading = true;
      const req = ++listReq;
      try {
        const response = await axiosInstance.get("/leads/all/paginated", {
          params: {
            row_per_page: params.per_page || 25,
            page: params.page || 1,
            search: params.search || undefined,
            status: params.status || undefined,
            category: params.category || undefined,
            location: params.location || undefined,
            has_website: params.has_website === "" ? undefined : params.has_website,
            has_email: params.has_email === "" || params.has_email === undefined ? undefined : params.has_email,
            new_days: params.new_days || undefined,
          },
        });
        if (req !== listReq) return;
        this.leadsData.items = response.data.data.data;
        this.leadsData.meta = response.data.data.meta;
      } catch (error) {
        this.error = handleError(error);
      } finally {
        this.loading = false;
      }
    },

    async fetchFilterOptions() {
      try {
        const response = await axiosInstance.get("/leads/filter-options");
        this.filterOptions = response.data.data;
      } catch (error) {
        this.error = handleError(error);
      }
    },

    // Edits throw (instead of swallowing into this.error) so callers can use
    // optimistic() / show the server message.
    async updateLead(id, data) {
      const response = await axiosInstance.put(`/leads/${id}`, data);
      const lead = response.data.data;
      const i = this.leadsData.items.findIndex((l) => l.id === lead.id);
      if (i !== -1) this.leadsData.items[i] = lead;
      return lead;
    },

    async createLead(data) {
      const response = await axiosInstance.post("/leads", data);
      return response.data.data;
    },

    async fetchLead(id) {
      const response = await axiosInstance.get(`/leads/${id}`);
      return response.data.data;
    },

    async deleteLead(id) {
      await axiosInstance.delete(`/leads/${id}`);
      this.leadsData.items = this.leadsData.items.filter((l) => l.id !== id);
      this.leadsData.meta.total = Math.max(0, this.leadsData.meta.total - 1);
    },

    async bulkUpdate(ids, data) {
      const response = await axiosInstance.post("/leads/bulk-update", { ids, data });
      return response.data.data.updated;
    },

    // Follow-up sequence catch-up for "Sudah dihubungi" leads without one.
    async bulkScheduleFollowUps(ids) {
      const response = await axiosInstance.post("/leads/bulk-follow-ups", { ids });
      return response.data.data;
    },

    async bulkDelete(ids) {
      const response = await axiosInstance.post("/leads/bulk-delete", { ids });
      const removed = new Set(ids);
      this.leadsData.items = this.leadsData.items.filter((l) => !removed.has(l.id));
      this.leadsData.meta.total = Math.max(0, this.leadsData.meta.total - response.data.data.deleted);
      return response.data.data.deleted;
    },

    async findEmails(ids = null) {
      const response = await axiosInstance.post("/leads/find-emails", ids ? { ids } : {});
      return response.data.data.queued;
    },

    async deleteAll() {
      const response = await axiosInstance.post("/leads/delete-all", { confirm: "HAPUS SEMUA" });
      this.leadsData.items = [];
      this.leadsData.meta = { ...this.leadsData.meta, total: 0, current_page: 1, last_page: 1 };
      return response.data.data.deleted;
    },

    // Excel of the leads the list shows (current filters), or only `ids`.
    async exportLeads(params, ids = []) {
      const response = await axiosInstance.get("/leads/export", {
        params: ids.length ? { ids } : listParams(params),
        responseType: "blob",
        timeout: 0,
      });
      saveBlob(response, "leads.xlsx");
    },

    async downloadImportTemplate() {
      const response = await axiosInstance.get("/leads/import-template", { responseType: "blob" });
      saveBlob(response, "template-leads.xlsx");
    },

    async importCsv(file, { replace = false } = {}) {
      const body = new FormData();
      body.append("file", file);
      if (replace) body.append("replace", "1");
      const response = await axiosInstance.post("/leads/import-csv", body, { headers: { "Content-Type": "multipart/form-data" } });
      return response.data.data; // { rows, new, updated, skipped }
    },

    async convertToClient(id, payload) {
      const response = await axiosInstance.post(`/leads/${id}/convert-to-client`, payload);
      const lead = response.data.data;
      const i = this.leadsData.items.findIndex((l) => l.id === lead.id);
      if (i !== -1) this.leadsData.items[i] = lead;
      return lead;
    },

    async fetchReport(days = 7) {
      this.loading = true;
      try {
        const response = await axiosInstance.get("/leads/report", { params: { days } });
        this.report = response.data.data;
      } catch (error) {
        this.error = handleError(error);
      } finally {
        this.loading = false;
      }
    },

    async fetchSettings() {
      const response = await axiosInstance.get("/leads/settings");
      this.settings = response.data.data;
      return this.settings;
    },

    async saveTarget(kind, item) {
      // kind: "categories" | "locations"
      const url = `/leads/settings/${kind}`;
      const response = item.id ? await axiosInstance.put(`${url}/${item.id}`, item) : await axiosInstance.post(url, item);
      return response.data.data;
    },

    // Default WhatsApp/email text (categories without their own).
    async savePriority(rule) {
      const response = await axiosInstance.put("/leads/settings/priority", rule);
      this.settings = { ...this.settings, priority: response.data.data };
      return response.data.data;
    },

    async saveMessageTemplates(data) {
      const response = await axiosInstance.put("/leads/settings/message-templates", data);
      this.settings = { ...this.settings, message_templates: response.data.data };
      return response.data.data;
    },

    async deleteTarget(kind, id) {
      await axiosInstance.delete(`/leads/settings/${kind}/${id}`);
    },

    async fetchApifySettings() {
      const response = await axiosInstance.get("/leads/settings/apify");
      return response.data.data;
    },

    async saveApifySettings(payload) {
      const response = await axiosInstance.put("/leads/settings/apify", payload);
      return response.data.data;
    },

    async clearApifySettings() {
      const response = await axiosInstance.delete("/leads/settings/apify");
      return response.data.data;
    },

    // Serper.dev (Google Search) key for B2B/niche searches; write-only like Apify's.
    async fetchSerperSettings() {
      const response = await axiosInstance.get("/leads/settings/serper");
      return response.data.data;
    },

    async saveSerperSettings(payload) {
      const response = await axiosInstance.put("/leads/settings/serper", payload);
      return response.data.data;
    },

    async clearSerperSettings() {
      const response = await axiosInstance.delete("/leads/settings/serper");
      return response.data.data;
    },

    // Sales rhythm: this week's progress against the weekly targets.
    async fetchWeeklyProgress() {
      const response = await axiosInstance.get("/leads/weekly-progress");
      return response.data.data;
    },

    async saveRhythm(payload) {
      const response = await axiosInstance.put("/leads/settings/rhythm", payload);
      return response.data.data;
    },

    async fetchSearchOverview() {
      const response = await axiosInstance.get("/leads/search-runs/overview");
      this.searchOverview = response.data.data;
      return this.searchOverview;
    },

    async fetchSearchRuns() {
      const response = await axiosInstance.get("/leads/search-runs");
      this.searchRuns = response.data.data;
      return this.searchRuns;
    },

    async startSearch(payload = {}) {
      const response = await axiosInstance.post("/leads/search-runs", payload);
      return response.data.data;
    },

    async cancelSearch(id) {
      const response = await axiosInstance.post(`/leads/search-runs/${id}/cancel`);
      return response.data.data;
    },
  },
});
