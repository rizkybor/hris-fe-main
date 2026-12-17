const LeadDashboard = () => import("@/views/admin/leads/LeadDashboard.vue");
const LeadReport = () => import("@/views/admin/leads/LeadReport.vue");
const LeadSearch = () => import("@/views/admin/leads/LeadSearch.vue");
const LeadFollowUps = () => import("@/views/admin/leads/LeadFollowUps.vue");

export default [
  { path: "leads", name: "admin.leads.dashboard", component: LeadDashboard, meta: { permission: ["leads-menu", "leads-list"] } },
  { path: "leads/follow-ups", name: "admin.leads.followups", component: LeadFollowUps, meta: { permission: ["leads-menu", "leads-list", "clients-menu", "clients-list"] } },
  { path: "leads/report", name: "admin.leads.report", component: LeadReport, meta: { permission: ["leads-menu", "leads-list"] } },
  { path: "leads/search", name: "admin.leads.search", component: LeadSearch, meta: { permission: ["leads-search", "leads-setting"] } },
];
