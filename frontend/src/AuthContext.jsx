import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

import apiClient, {
  extractErrorMessage,
  getAuthToken,
  setAuthToken,
} from "./api";

const AuthContext = createContext(null);

function extractToken(data) {
  if (!data || typeof data !== "object") {
    return null;
  }

  return (
    data.token ||
    data.access ||
    data.access_token ||
    data.key ||
    data.auth_token ||
    data.data?.token ||
    data.data?.access ||
    data.tokens?.access ||
    data.tokens?.token ||
    null
  );
}

function extractUser(data) {
  if (!data || typeof data !== "object") {
    return null;
  }

  return data.user || data.data?.user || null;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => getAuthToken());
  const [loading, setLoading] = useState(() => Boolean(getAuthToken()));

  const fetchCurrentUser = useCallback(async (activeToken) => {
    const tokenToUse = activeToken || getAuthToken();

    if (!tokenToUse) {
      setUser(null);
      setLoading(false);
      return null;
    }

    setLoading(true);

    try {
      const response = await apiClient.get("/auth/me/");
      setUser(response.data);
      return response.data;
    } catch {
      setAuthToken(null);
      setToken(null);
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token) {
      fetchCurrentUser(token);
    } else {
      setLoading(false);
    }
  }, [token, fetchCurrentUser]);

  // LOGIN
  const login = useCallback(
    async (credentials) => {
      try {
        const response = await apiClient.post(
          "/auth/login/",
          credentials
        );

        const receivedToken = extractToken(response.data);
        const receivedUser = extractUser(response.data);

        if (!receivedToken) {
          return {
            ok: false,
            error: "Login failed. No authentication token received.",
          };
        }

        setAuthToken(receivedToken);
        setToken(receivedToken);

        if (receivedUser) {
          setUser(receivedUser);

          return {
            ok: true,
            user: receivedUser,
          };
        }

        const fetched = await fetchCurrentUser(receivedToken);

        if (!fetched) {
          return {
            ok: false,
            error: "Unable to retrieve your account details.",
          };
        }

        return {
          ok: true,
          user: fetched,
        };
      } catch (error) {
        return {
          ok: false,
          error: extractErrorMessage(error, "Login failed."),
        };
      }
    },
    [fetchCurrentUser]
  );

  // REGISTER
  // Registration creates an account only.
  // The user must log in separately.
  const register = useCallback(async (payload) => {
    try {
      const response = await apiClient.post(
        "/auth/register/",
        payload
      );

      // Never automatically authenticate after registration.
      setAuthToken(null);
      setToken(null);
      setUser(null);

      return {
        ok: true,
        data: response.data,
      };
    } catch (error) {
      return {
        ok: false,
        error: extractErrorMessage(
          error,
          "Registration failed."
        ),
      };
    }
  }, []);

  // LOGOUT
  const logout = useCallback(async () => {
    try {
      await apiClient.post("/auth/logout/");
    } catch {
      // Clear local session even if logout endpoint fails.
    } finally {
      setAuthToken(null);
      setToken(null);
      setUser(null);
    }
  }, []);

  const value = {
    user,
    token,
    loading,
    isAuthenticated: Boolean(token && user),
    isLandlord: user?.role === "landlord",
    isHouseHunter: user?.role === "house_hunter",
    login,
    register,
    logout,
    refreshUser: () => fetchCurrentUser(token),
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);

  if (!ctx) {
    throw new Error(
      "useAuth must be used inside an AuthProvider"
    );
  }

  return ctx;
}