import axios from "axios";

const api = axios.create({
  baseURL: "/api",
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("nestfinder_token");
  if (token) {
    config.headers.Authorization = `Token ${token}`;
  }
  return config;
});

export const registerUser = (payload) =>
  api.post("/auth/register/", payload).then((res) => res.data);

export const loginUser = (payload) =>
  api.post("/auth/login/", payload).then((res) => res.data);

export const fetchMe = () => api.get("/auth/me/").then((res) => res.data);

export const fetchProperties = (params = {}) =>
  api.get("/properties/", { params }).then((res) => res.data);

export const fetchProperty = (id) =>
  api.get(`/properties/${id}/`).then((res) => res.data);

export const fetchMapMarkers = (params = {}) =>
  api.get("/properties/map_markers/", { params }).then((res) => res.data);

export const fetchAmenities = (params = {}) =>
  api.get("/amenities/", { params }).then((res) => res.data);

export const submitReview = (propertyId, review) =>
  api.post(`/properties/${propertyId}/reviews/`, review).then((res) => res.data);

export const fetchPriceWatch = (propertyId) =>
  api.get("/price-watches/", { params: { property: propertyId } }).then((res) => res.data);

export const createPriceWatch = (propertyId, phoneNumber) =>
  api.post("/price-watches/", { property: propertyId, phone_number: phoneNumber }).then((res) => res.data);

export const deletePriceWatch = (id) => api.delete(`/price-watches/${id}/`);

export const fetchMyListings = () => api.get("/properties/my_listings/").then((res) => res.data);

export const createListing = (formData) =>
  api.post("/properties/", formData, { headers: { "Content-Type": "multipart/form-data" } }).then((res) => res.data);

export const updateListing = (id, formData) =>
  api.patch(`/properties/${id}/`, formData, { headers: { "Content-Type": "multipart/form-data" } }).then((res) => res.data);

export const toggleListingActive = (id) => api.post(`/properties/${id}/toggle_active/`).then((res) => res.data);

export const fetchAgentProfile = () => api.get("/agent/profile/").then((res) => res.data);

export const applyAsAgent = (payload) => api.post("/agent/profile/", payload).then((res) => res.data);

export const fetchInquiries = () => api.get("/inquiries/").then((res) => res.data);

export const submitInquiry = (payload) => api.post("/inquiries/", payload).then((res) => res.data);

export const respondToInquiry = (id, agentResponse) =>
  api.post(`/inquiries/${id}/respond/`, { agent_response: agentResponse }).then((res) => res.data);

export const fetchMyInquiries = () => api.get("/inquiries/mine/").then((res) => res.data);

export const updateProfile = (payload) => api.patch("/auth/me/", payload).then((res) => res.data);

export const changePassword = (payload) => api.post("/auth/change-password/", payload).then((res) => res.data);

export const updateReview = (id, payload) => api.patch(`/reviews/${id}/`, payload).then((res) => res.data);

export const deleteReview = (id) => api.delete(`/reviews/${id}/`);

export default api;
