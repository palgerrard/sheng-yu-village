import { createRouter, createWebHistory } from 'vue-router';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'village',
      component: () => import('@/views/VillageView.vue'),
    },
    {
      path: '/agent/:id',
      name: 'agent-detail',
      component: () => import('@/views/AgentDetail.vue'),
      props: true,
    },
    {
      path: '/compare',
      name: 'agent-compare',
      component: () => import('@/views/AgentCompare.vue'),
    },
  ],
});

export default router;
