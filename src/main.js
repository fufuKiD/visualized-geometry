import './assets/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'

const app = createApp(App)

app.use(createPinia())   // ★★★ 必须有！否则 store 完全不能用

app.mount('#app')
