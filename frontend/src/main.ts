import { createApp } from 'vue'

import App from './App.vue'
import { installSubmissionBridge } from './api/submission-bridge'
import router from './router'
import './styles/global.css'

installSubmissionBridge()

const app = createApp(App)
app.use(router)
app.mount('#app')
