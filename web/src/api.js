import axios from 'axios';

const BASE = '/api';

// 统一实例，自动带上 Authorization
const http = axios.create({ baseURL: BASE });

http.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

http.interceptors.response.use(
  (res) => res,
  (error) => {
    const status = error.response?.status;
    if (status === 401) {
      // 登录接口本身的 401 不处理（用户名密码错误）
      const url = error.config?.url || '';
      if (!url.includes('/login')) {
        localStorage.removeItem('token');
        // 标记需要重新登录，Admin 页会检测
        sessionStorage.setItem('auth_expired', '1');
        // 若已在后台页，刷新以回到登录框
        if (window.location.pathname.startsWith('/admin')) {
          // 延迟一下让调用方能拿到错误信息展示
          setTimeout(() => {
            if (!localStorage.getItem('token')) {
              window.location.href = '/admin';
            }
          }, 1500);
        }
      }
    }
    return Promise.reject(error);
  }
);

export const login = (username, password) => axios.post(`${BASE}/login`, { username, password });

/** 从 axios 错误中提取可读错误信息 */
export function getErrorMessage(error, fallback = '操作失败') {
  if (!error) return fallback;
  const status = error.response?.status;
  const data = error.response?.data;
  if (status === 401) {
    return data?.error || data?.message || '登录已过期或无效，请退出后重新登录';
  }
  if (data) {
    return data.error || data.message || fallback;
  }
  if (error.message === 'Network Error') return '网络错误，请检查网络连接';
  return error.message || fallback;
}

// 菜单相关API
export const getMenus = () => http.get('/menus');
export const addMenu = (data) => http.post('/menus', data);
export const updateMenu = (id, data) => http.put(`/menus/${id}`, data);
export const deleteMenu = (id) => http.delete(`/menus/${id}`);

// 子菜单相关API
export const getSubMenus = (menuId) => http.get(`/menus/${menuId}/submenus`);
export const addSubMenu = (menuId, data) => http.post(`/menus/${menuId}/submenus`, data);
export const updateSubMenu = (id, data) => http.put(`/menus/submenus/${id}`, data);
export const deleteSubMenu = (id) => http.delete(`/menus/submenus/${id}`);

// 卡片相关API
export const getCards = (menuId, subMenuId = null) => {
  const params = subMenuId ? { subMenuId } : {};
  return http.get(`/cards/${menuId}`, { params });
};
export const addCard = (data) => http.post('/cards', data);
export const updateCard = (id, data) => http.put(`/cards/${id}`, data);
export const deleteCard = (id) => http.delete(`/cards/${id}`);

export const uploadLogo = (file) => {
  const formData = new FormData();
  formData.append('logo', file);
  return http.post('/upload', formData);
};

// 广告API
export const getAds = () => http.get('/ads');
export const addAd = (data) => http.post('/ads', data);
export const updateAd = (id, data) => http.put(`/ads/${id}`, data);
export const deleteAd = (id) => http.delete(`/ads/${id}`);

// 友链API
export const getFriends = () => http.get('/friends');
export const addFriend = (data) => http.post('/friends', data);
export const updateFriend = (id, data) => http.put(`/friends/${id}`, data);
export const deleteFriend = (id) => http.delete(`/friends/${id}`);

// 用户API
export const getUserProfile = () => http.get('/users/profile');
export const changePassword = (oldPassword, newPassword) =>
  http.put('/users/password', { oldPassword, newPassword });
export const getUsers = () => http.get('/users');

/** 为已有卡片拉取图标并缓存到 D1（id 为卡片 id 或 'all'） */
export const refreshFavicons = (id = 'all') => http.post('/cards/refresh-favicon', { id });

/** 导入浏览器收藏夹 */
export const importBookmarks = (data) => http.post('/import/bookmarks', data);

/** 根据访客 IP 获取当地天气 */
export const getWeather = () => http.get('/weather');

/** 恢复出厂设置（需二次确认） */
export const factoryReset = (data) => http.post('/system/reset', data);
