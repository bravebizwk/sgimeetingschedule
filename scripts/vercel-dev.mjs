import { spawn } from "node:child_process";

const port = process.env.PORT || "5173";

console.log(`Starting Vite on port ${port}`);

const child = spawn(
    process.execPath,
    [
        "node_modules/vite/bin/vite.js",
        "--host",
        "127.0.0.1",
        "--port",
        port,
        "--strictPort"
    ],
    {
        stdio: "inherit",
        env: process.env
    }
);

child.on("exit", (code) => {
    process.exit(code ?? 0);
});