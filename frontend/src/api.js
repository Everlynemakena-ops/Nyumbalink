import axios from "axios";

const RAW_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  import.meta.env.VITE_API_URL ||
  "http://127.0.0.1:8000/api";

function normalizeApiBaseUrl(rawUrl) {
  const cleaned = String(rawUrl || "")
    .trim()
    .replace(/^\[.*?\]\((.*?)\)$/, "$1")
    .replace(/[()]/g, "")
    .replace(/\/+$/, "");

  if (!cleaned) {
    return "http://127.0.0.1:8000/api";
  }

  return cleaned.endsWith("/api") ? cleaned : `${cleaned}/api`;
}

const API_BASE_URL = normalizeApiBaseUrl(RAW_BASE_URL);

const TOKEN_KEY = "nyumbalink_token";

export function getAuthToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.request.use(
  (config) => {
    const token = getAuthToken();

    if (token) {
      config.headers.Authorization = `Token ${token}`;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      setAuthToken(null);
    }

    return Promise.reject(error);
  }
);

export function extractErrorMessage(
  error,
  fallback = "Something went wrong."
) {
  const data = error?.response?.data;

  if (!data) {
    return error?.message || fallback;
  }

  if (typeof data === "string") {
    const trimmed = data.trim();
    if (trimmed.startsWith("<!doctype") || trimmed.startsWith("<html")) {
      const status = error?.response?.status;
      return status
        ? `Request failed with status ${status}.`
        : fallback;
    }
    return trimmed || fallback;
  }

  if (data.detail) {
    return data.detail;
  }

  if (data.non_field_errors) {
    return Array.isArray(data.non_field_errors)
      ? data.non_field_errors.join(" ")
      : String(data.non_field_errors);
  }

  if (typeof data === "object") {
    const messages = [];

    for (const [field, val] of Object.entries(data)) {
      const text = Array.isArray(val)
        ? val.join(" ")
        : String(val);

      messages.push(`${field}: ${text}`);
    }

    if (messages.length > 0) {
      return messages.join(" | ");
    }
  }

  return fallback;
}

export default apiClient;