import { defineStore } from "pinia";
import { axiosInstance } from "@/plugins/axios";

// CRM stage 1: contact history (call / WhatsApp / email / meeting / note) on a
// lead or a client, each with an optional next follow-up.
export const useCrmStore = defineStore("crm", {
  state: () => ({
    // Open follow-ups for the Follow-up page / dashboard widget / tab badge.
    followUps: { counts: { overdue: 0, today: 0, upcoming: 0 }, items: [] },
    followUpsLoaded: false,
  }),

  getters: {
    // Overdue + due today: what needs doing now.
    dueCount: (s) => (s.followUps.counts.overdue || 0) + (s.followUps.counts.today || 0),
  },

  actions: {
    /** @param {{ lead_id?: number, client_id?: number }} subject */
    async fetchActivities(subject) {
      const response = await axiosInstance.get("/crm/activities", { params: subject });
      return response.data.data;
    },

    async createActivity(payload) {
      const response = await axiosInstance.post("/crm/activities", payload);
      this.followUpsLoaded && this.fetchFollowUps().catch(() => {});
      return response.data.data;
    },

    async updateActivity(id, payload) {
      const response = await axiosInstance.put(`/crm/activities/${id}`, payload);
      this.followUpsLoaded && this.fetchFollowUps().catch(() => {});
      return response.data.data;
    },

    async deleteActivity(id) {
      await axiosInstance.delete(`/crm/activities/${id}`);
      this.followUpsLoaded && this.fetchFollowUps().catch(() => {});
    },

    async setFollowUpDone(id, done = true) {
      const response = await axiosInstance.post(`/crm/activities/${id}/follow-up-done`, { done });
      this.followUpsLoaded && this.fetchFollowUps().catch(() => {});
      return response.data.data;
    },

    async fetchFollowUps() {
      const response = await axiosInstance.get("/crm/follow-ups");
      this.followUps = response.data.data;
      this.followUpsLoaded = true;
      return this.followUps;
    },
  },
});
