import { createApp } from 'vue';
import App from './App.vue';
import { loadSite } from './store.js';
import '../styles/style.css';

createApp(App).mount('#app');
loadSite();
