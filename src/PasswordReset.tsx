import { Auth } from "./components/auth/auth";
import "./Login.scss";

type PasswordResetProps = {
  onBack: () => void;
};

export default function PasswordReset({
  onBack,
}: PasswordResetProps) {
  return (
    <div className="sgi-login">
      <div className="sgi-login-card">
        <header className="sgi-login-header">
          <h1>SGI Meeting Schedule</h1>
          <p>パスワード再設定</p>
        </header>

        <div className="sgi-login-form">
          <Auth view="forgotPassword" />

          <button
            type="button"
            className="sgi-reset-back"
            onClick={onBack}
          >
            ログイン画面に戻る
          </button>
        </div>

        <footer className="sgi-login-footer">
          SGI Meeting Schedule
        </footer>
      </div>
    </div>
  );
}