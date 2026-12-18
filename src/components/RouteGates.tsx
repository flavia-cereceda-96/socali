import { Navigate } from "@/lib/router-compat";
import Index from "@/pages/Index";
import LoginPage from "@/pages/LoginPage";
import { hasSeenSplash } from "@/pages/SplashPage";

// Route gates: their bodies run at route-match time, so hasSeenSplash() is
// read fresh on every navigation.
export function LoginGate({ authed }: { authed: boolean }) {
  if (authed) return <Navigate to="/" replace />;
  return hasSeenSplash() ? <LoginPage /> : <Navigate to="/welcome" replace />;
}

export function HomeGate({ authed }: { authed: boolean }) {
  return authed ? <Index /> : <Navigate to={hasSeenSplash() ? "/login" : "/welcome"} replace />;
}
