import { createFileRoute } from "@tanstack/react-router";
import { Navigate } from "@/lib/router-compat";
import { useAuthed } from "@/lib/session";
import ForgotPasswordPage from "@/pages/ForgotPasswordPage";

function RouteComponent() {
  const authed = useAuthed();
  return !authed ? <ForgotPasswordPage /> : <Navigate to="/" replace />;
}

export const Route = createFileRoute("/forgot-password")({
  component: RouteComponent,
});
