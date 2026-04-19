import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { authApi } from "../services/api";
import { useAuthStore } from "../store/authStore";
import { ws } from "../services/websocket";
import { useNavigate } from "react-router-dom";

export function useAuth() {
  const store = useAuthStore();
  const qc = useQueryClient();
  const navigate = useNavigate();

  const loginMutation = useMutation({
    mutationFn: ({ phone, password }: { phone: string; password: string }) =>
      authApi.login(phone, password),
    onSuccess: async (token) => {
      const user = await authApi.me();
      store.setAuth(user, token.access_token, token.refresh_token);
      ws.connect(user.id, token.access_token);
      const routes: Record<string, string> = {
        passenger: "/passenger",
        driver: "/driver",
        coordinator: "/coordinator",
        admin: "/admin",
      };
      navigate(routes[user.role] || "/");
    },
  });

  const registerMutation = useMutation({
    mutationFn: (data: { phone: string; name: string; password: string; role?: string }) =>
      authApi.register(data),
    onSuccess: async (token) => {
      const user = await authApi.me();
      store.setAuth(user, token.access_token, token.refresh_token);
      ws.connect(user.id, token.access_token);
      const routes: Record<string, string> = {
        passenger: "/passenger",
        driver: "/driver",
        coordinator: "/coordinator",
        admin: "/admin",
      };
      navigate(routes[user.role] || "/");
    },
  });

  const logout = () => {
    const rt = store.refreshToken;
    if (rt) authApi.logout(rt).catch(() => {});
    ws.disconnect();
    store.logout();
    qc.clear();
    navigate("/login");
  };

  // Refresh current user data (credits etc.)
  const { data: freshUser } = useQuery({
    queryKey: ["me"],
    queryFn: authApi.me,
    enabled: store.isAuthenticated,
    refetchInterval: 30_000,
  });

  if (freshUser && store.user && freshUser.credits !== store.user.credits) {
    store.setUser(freshUser);
  }

  return {
    user: store.user,
    isAuthenticated: store.isAuthenticated,
    login: loginMutation,
    register: registerMutation,
    logout,
  };
}
