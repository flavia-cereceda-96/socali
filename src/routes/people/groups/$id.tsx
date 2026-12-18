import { createFileRoute } from "@tanstack/react-router";
import { Navigate } from "@/lib/router-compat";
import { useAuthed } from "@/lib/session";
import GroupDetailPage from "@/pages/GroupDetailPage";

function RouteComponent() {
  const authed = useAuthed();
  return authed ? <GroupDetailPage /> : <Navigate to="/login" replace />;
}

export const Route = createFileRoute("/people/groups/$id")({
  component: RouteComponent,
});
