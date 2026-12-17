const SocialPosts = () => import("@/views/admin/social/SocialPosts.vue");
const SocialSettings = () => import("@/views/admin/social/SocialSettings.vue");

export default [
  { path: "social", name: "admin.social.posts", component: SocialPosts, meta: { permission: ["social-menu", "social-list"] } },
  { path: "social/settings", name: "admin.social.settings", component: SocialSettings, meta: { permission: ["social-setting"] } },
];
