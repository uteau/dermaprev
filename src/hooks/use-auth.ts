import { queryOptions, useQuery } from "@tanstack/react-query";
import { api, type User } from "@/lib/api";

export const meQuery = queryOptions({
  queryKey: ["me"],
  queryFn: () => api.me(),
  staleTime: 60_000,
});

export function useAuthUser(): { user: User | null; name: string } {
  const { data } = useQuery(meQuery);
  const user = data ?? null;
  return { user, name: user?.name || user?.email.split("@")[0] || "" };
}
