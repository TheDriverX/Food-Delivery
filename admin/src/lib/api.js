import axios from "axios";
const baseURL = import.meta.env.VITE_API_URL || "http://localhost:4000";
const api = axios.create({ baseURL });
api.interceptors.request.use((config) => {
  if (new URL(config.url, baseURL).origin === new URL(baseURL).origin) {
    const token = sessionStorage.getItem("adminToken");
    if (token) config.headers.Authorization = "Bearer " + token;
  }
  return config;
});
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401)
      window.dispatchEvent(new Event("admin-session-expired"));
    return Promise.reject(error);
  },
);
export default api;
