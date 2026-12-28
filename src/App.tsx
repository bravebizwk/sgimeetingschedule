import { useEffect, useState } from "react";
import MeetingSchedule from "./MeetingSchedule";
import Login from "./Login";
import PasswordReset from "./PasswordReset";
import { Auth } from "./components/auth/auth";
import { authClient } from "./lib/auth";

type AuthScreen = "login" | "reset";

export default function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authScreen, setAuthScreen] =
    useState<AuthScreen>("login");

  const checkSession = async () => {
    try {
      const result = await authClient.getSession();

      setIsLoggedIn(
        Boolean(result.data?.session && result.data?.user)
      );
    } catch (error) {
      console.error("Session check failed:", error);
      setIsLoggedIn(false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void checkSession();
  }, []);

  if (loading) {
    return (
      <div className="sgi-login">
        <p>認証状態を確認しています...</p>
      </div>
    );
  }

  // メール内のリンクから戻ってきた場合
  if (window.location.pathname === "/auth/reset-password") {
    return (
      <div className="sgi-login">
        <div className="sgi-login-card">
          <header className="sgi-login-header">
            <h1>SGI Meeting Schedule</h1>
            <p>新しいパスワードの設定</p>
          </header>

          <Auth view="resetPassword" />
        </div>
      </div>
    );
  }

  // 再設定メール送信画面
  if (!isLoggedIn && authScreen === "reset") {
    return (
      <PasswordReset
        onBack={() => setAuthScreen("login")}
      />
    );
  }

  // ログイン画面
  if (!isLoggedIn) {
    return (
      <Login
        onLoginSuccess={checkSession}
        onForgotPassword={() => setAuthScreen("reset")}
      />
    );
  }

  return <MeetingSchedule />;
}