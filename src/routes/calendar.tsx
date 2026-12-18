import { createFileRoute } from "@tanstack/react-router";
import { Navigate } from "@/lib/router-compat";
import { useAuthed } from "@/lib/session";
import CalendarPage from "@/pages/CalendarPage";

function RouteComponent() {
  const authed = useAuthed();
  return authed ? <CalendarPage /> : <Navigate to="/login" replace />;
}

export const Route = createFileRoute("/calendar")({
  component: RouteComponent,
});
