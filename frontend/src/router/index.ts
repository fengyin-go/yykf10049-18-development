import { createRouter, createWebHistory } from 'vue-router'

import Overview from '@/views/Overview.vue'
import SubmissionView from '@/views/SubmissionView.vue'
import WorkbenchView from '@/views/WorkbenchView.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'overview', component: Overview },
    { path: '/submission', name: 'submission', component: SubmissionView },
    { path: '/:moduleKey', name: 'module', component: WorkbenchView, props: true },
  ],
})

export default router
