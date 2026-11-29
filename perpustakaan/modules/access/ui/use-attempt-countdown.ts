import { useEffect, useState } from "react";
import type { AttemptStatus } from "../lib/auth-attempts";

export function useAttemptCountdown(attempt: AttemptStatus | undefined) {
  const [countdown, setCountdown] = useState<{
    attempt: AttemptStatus;
    seconds: number;
  }>();

  useEffect(() => {
    if (!attempt?.retryAfterSeconds) return;

    const deadline = Date.now() + attempt.retryAfterSeconds * 1000;
    const timer = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setCountdown({ attempt, seconds });
      if (seconds === 0) window.clearInterval(timer);
    }, 1000);

    return () => window.clearInterval(timer);
  }, [attempt]);

  const seconds = countdown && countdown.attempt === attempt
    ? countdown.seconds
    : attempt?.retryAfterSeconds ?? 0;

  const message = seconds > 0
    ? `Coba lagi dalam ${seconds} detik.`
    : attempt?.remaining
      ? `Sisa ${attempt.remaining} percobaan.`
      : attempt
        ? "Kamu bisa mencoba lagi."
        : "";

  return { blocked: seconds > 0, message };
}
