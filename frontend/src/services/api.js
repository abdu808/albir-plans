import axios from 'axios'

const api = axios.create({ baseURL: '/api' })

api.interceptors.request.use(cfg => {
  const token = localStorage.getItem('token')
  if (token) cfg.headers.Authorization = `Bearer ${token}`
  return cfg
})

api.interceptors.response.use(
  r => r.data,
  err => Promise.reject(err.response?.data?.error || 'خطأ في الخادم')
)

export const auth = {
  login: (phone, password) => api.post('/auth/login', { phone, password }),
  me: () => api.get('/auth/me'),
  changePassword: (data) => api.post('/auth/change-password', data),
}

export const tasks = {
  my: () => api.get('/tasks/my'),
  get: (id) => api.get(`/tasks/${id}`),
  updateStatus: (id, data) => api.patch(`/tasks/${id}/status`, data),
  create: (data) => api.post('/tasks', data),
  update: (id, data) => api.put(`/tasks/${id}`, data),
  addToWeeklyPlan: (data) => api.post('/tasks/weekly-plan', data),
}

export const axes = {
  all: () => api.get('/axes'),
  tasks: (axisId, iniId) => api.get(`/axes/${axisId}/initiatives/${iniId}/tasks`),
  createAxis: (data) => api.post('/axes', data),
  createInitiative: (axisId, data) => api.post(`/axes/${axisId}/initiatives`, data),
  addKpi: (axisId, iniId, data) => api.post(`/axes/${axisId}/initiatives/${iniId}/kpi`, data),
}

export const dashboard = {
  planning: () => api.get('/dashboard/planning'),
  execution: () => api.get('/dashboard/execution'),
  weeklyReport: () => api.get('/dashboard/weekly-report'),
}

export const strategy = {
  getPlans: () => api.get('/strategy/plans'),
  createPlan: (data) => api.post('/strategy/plans', data),
  getGoals: (planId) => api.get(`/strategy/plans/${planId}/goals`),
}

export const users = {
  all: () => api.get('/users'),
  create: (data) => api.post('/users', data),
  update: (id, data) => api.put(`/users/${id}`, data),
  resetPassword: (id, data) => api.post(`/users/${id}/reset-password`, data),
}

export default api
