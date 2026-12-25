import { createApp } from 'vue';
import App from './App.vue';
import { loadSite } from './store.js';
import '../styles/style.css';

// v-reveal : le bloc apparaît en douceur quand il arrive à l'écran.
const observer =
  'IntersectionObserver' in window
    ? new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (e.isIntersecting) {
              e.target.classList.add('in');
              observer.unobserve(e.target);
            }
          }
        },
        { rootMargin: '0px 0px -10% 0px' }
      )
    : null;

const app = createApp(App);
app.directive('reveal', {
  mounted(el) {
    if (!observer) return;
    el.classList.add('reveal');
    observer.observe(el);
  },
  unmounted(el) {
    observer?.unobserve(el);
  },
});
app.mount('#app');
loadSite();
