import { useState } from "react";
import type { FormEvent } from "react";
import { authClient } from "./lib/auth";
import "./Login.scss";

type LoginProps = {
    onLoginSuccess: () => void;
    onForgotPassword: () => void;
};

export default function Login({
    onLoginSuccess,
    onForgotPassword,
}: LoginProps) {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const handleLogin = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setError("");
        setLoading(true);

        try {
            const result = await authClient.signIn.email({
                email,
                password,
            });

            if (result.error) {
                setError(result.error.message || "ログインに失敗しました。");
                return;
            }

            onLoginSuccess();
        } catch (err) {
            console.error(err);
            setError("通信エラーが発生しました。");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="sgi-login">
            <div className="sgi-login-card">
                <header className="sgi-login-header">
                    <h1>SGI Meeting Schedule</h1>
                    <p>会議進行管理システム</p>
                </header>

                <form onSubmit={handleLogin} className="sgi-login-form">
                    <div className="sgi-login-field">
                        <label htmlFor="email">メールアドレス</label>
                        <input
                            id="email"
                            type="email"
                            autoComplete="username"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="メールアドレスを入力"
                            required
                        />
                    </div>

                    <div className="sgi-login-field">
                        <label htmlFor="password">パスワード</label>
                        <input
                            id="password"
                            type="password"
                            autoComplete="current-password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="パスワードを入力"
                            required
                        />
                    </div>

                    {error && (
                        <div className="sgi-login-error" role="alert">
                            {error}
                        </div>
                    )}

                    <button
                        type="submit"
                        className="sgi-login-button"
                        disabled={loading}
                    >
                        {loading ? "認証中..." : "ログイン"}
                    </button>

                    <button
                        type="button"
                        className="sgi-reset-back"
                        onClick={onForgotPassword}
                    >
                        パスワードを設定・再設定する
                    </button>
                </form>

                <footer className="sgi-login-footer">
                    SGI Meeting Schedule
                </footer>
            </div>
        </div>
    );
}