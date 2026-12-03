import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import { rpc, useConversations } from "./chat";

// project -> chat room for every project chat I belong to (the database keeps rooms in step with the assignments).
export function useProjectRooms(enabled = true) {
  const q = useQuery({
    queryKey: ["chat-project-rooms"],
    enabled,
    staleTime: 30 * 1000,
    retry: false,
    queryFn: () => rpc("chat_my_project_rooms"),
  });
  const byProject = useMemo(() => Object.fromEntries((q.data || []).map((r) => [r.project_id, r.conversation_id])), [q.data]);
  return { ...q, byProject };
}

// Unread count per project (and in total) from the normal conversation list - no extra query.
export function useProjectChatUnread(enabled = true) {
  const rooms = useProjectRooms(enabled);
  const convs = useConversations(enabled);
  return useMemo(() => {
    const byConv = Object.fromEntries((convs.data || []).map((c) => [c.id, c]));
    const perProject = {};
    let total = 0;
    Object.entries(rooms.byProject).forEach(([pid, cid]) => {
      const c = byConv[cid];
      const n = c && !c.is_muted ? c.unread : 0;
      perProject[pid] = n;
      total += n;
    });
    return { perProject, total };
  }, [rooms.byProject, convs.data]);
}
