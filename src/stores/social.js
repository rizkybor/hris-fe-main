import { defineStore } from "pinia";
import { axiosInstance } from "@/plugins/axios";
import { toRequestBody } from "@/helpers/formDataHelper";

let listReq = 0; // latest fetchPosts call

// Konten Sosial: posts for the Facebook Page + Instagram (Meta Graph API).
export const useSocialStore = defineStore("social", {
  state: () => ({
    posts: { items: [], meta: { current_page: 1, per_page: 20, total: 0, last_page: 1 }, counts: {} },
    settings: null,
    loading: false,
  }),

  actions: {
    async fetchPosts(params = {}) {
      this.loading = true;
      const req = ++listReq;
      try {
        const response = await axiosInstance.get("/social/posts", {
          params: { row_per_page: params.per_page || 20, page: params.page || 1, status: params.status || undefined, format: params.format || undefined, search: params.search || undefined },
        });
        if (req !== listReq) return this.posts;
        const data = response.data.data;
        this.posts = { items: data.data, meta: data.meta, counts: data.counts || {} };
        return this.posts;
      } finally {
        if (req === listReq) this.loading = false;
      }
    },

    // Multipart when an image is attached; updates go as POST + _method=PUT
    // because PHP doesn't parse files on a real PUT.
    async savePost(id, payload) {
      const body = toRequestBody(id ? { ...payload, _method: "PUT" } : payload);
      const config = { timeout: 600000 }; // large video uploads
      const response = id ? await axiosInstance.post(`/social/posts/${id}`, body, config) : await axiosInstance.post("/social/posts", body, config);
      return response.data;
    },

    async publishPost(id) {
      const response = await axiosInstance.post(`/social/posts/${id}/publish`);
      return response.data.data;
    },

    async markPost(id, payload) {
      const response = await axiosInstance.post(`/social/posts/${id}/mark`, payload);
      return response.data.data;
    },

    // Images/videos of a shared Google Drive folder (natural name order).
    async fetchDriveFolder(url) {
      const response = await axiosInstance.post("/social/drive/folder", { url });
      return response.data.data;
    },

    async previewImport(url) {
      const response = await axiosInstance.post("/social/import/preview", { url });
      return response.data.data;
    },

    async importSheet(url, keys = null) {
      const response = await axiosInstance.post("/social/import", keys ? { url, keys } : { url }, { timeout: 300000 });
      return response.data;
    },

    async saveGoogleKey(google_api_key) {
      const response = await axiosInstance.put("/social/settings/google", { google_api_key });
      this.settings = response.data.data;
      return this.settings;
    },

    async clearGoogleKey() {
      const response = await axiosInstance.delete("/social/settings/google");
      this.settings = response.data.data;
      return this.settings;
    },

    async fetchPost(id) {
      const response = await axiosInstance.get(`/social/posts/${id}`);
      return response.data.data;
    },

    async deletePost(id) {
      await axiosInstance.delete(`/social/posts/${id}`);
    },

    async fetchSettings() {
      const response = await axiosInstance.get("/social/settings");
      this.settings = response.data.data;
      return this.settings;
    },

    async connect(payload) {
      const response = await axiosInstance.post("/social/settings/connect", payload);
      this.settings = response.data.data;
      return this.settings;
    },

    async testConnection() {
      const response = await axiosInstance.post("/social/settings/test");
      return response.data.data;
    },

    async disconnect() {
      const response = await axiosInstance.delete("/social/settings");
      this.settings = response.data.data;
      return this.settings;
    },
  },
});
