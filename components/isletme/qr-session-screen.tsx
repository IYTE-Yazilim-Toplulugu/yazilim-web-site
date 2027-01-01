"use client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2, TriangleAlert } from "lucide-react";
import QRCode from "react-qr-code";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { QrSession } from "@/types/types_qr";
import { createQrSession } from "@/utils/isletme_client_util";
import { formatSeconds, remainingSeconds } from "@/utils/qr_countdown_util";

// İndirim seçme ekranı henüz yok; sözleşmedeki örnek değer.
const DISCOUNT_ID = 12;

export default function QrSessionScreen() {
    const t = useTranslations("isletme");
    const wakeLock = useWakeLock();
    // null: oturum yok (ilk açılış ya da süresi doldu), yenisi isteniyor.
    const [session, setSession] = useState<QrSession | null>(null);
    const [totalSeconds, setTotalSeconds] = useState(0);
    const [secondsLeft, setSecondsLeft] = useState(0);

    // 1) Oturum yoksa yeni oturum al.
    useEffect(() => {
        if (session) return;

        // Yanıt gelmeden sayfadan çıkılırsa eski yanıtı yok say.
        let ignore = false;
        createQrSession(DISCOUNT_ID).then((newSession) => {
            if (ignore) return;
            const total = remainingSeconds(newSession.expires_at, Date.now());
            setSession(newSession);
            setTotalSeconds(total);
            setSecondsLeft(total);
        });
        return () => {
            ignore = true;
        };
    }, [session]);

    // 2) Oturum varsa geri say; süre bitince oturumu sil, 1. adım yenisini alır.
    useEffect(() => {
        if (!session) return;

        const tick = () => {
            const left = remainingSeconds(session.expires_at, Date.now());
            setSecondsLeft(left);
            if (left === 0) setSession(null);
        };
        const interval = setInterval(tick, 1000);
        // Arka plandaki sekmede sayaç yavaşlar; geri dönünce beklemeden güncelle.
        document.addEventListener("visibilitychange", tick);
        return () => {
            clearInterval(interval);
            document.removeEventListener("visibilitychange", tick);
        };
    }, [session]);

    return (
        <div className="mx-auto flex w-full max-w-md flex-col gap-4">
            {(wakeLock === "unsupported" || wakeLock === "blocked") && (
                <Alert className="border-bite-tongue">
                    <TriangleAlert className="h-4 w-4" />
                    <AlertTitle>{t("wake_lock.title")}</AlertTitle>
                    <AlertDescription>{t(`wake_lock.${wakeLock}`)}</AlertDescription>
                </Alert>
            )}

            <Card className="w-full">
                <CardContent className="flex flex-col items-center gap-4 p-6">
                    {/* Koyu temada da okunabilsin diye arka plan hep beyaz. */}
                    <div className="flex aspect-square w-full max-w-80 items-center justify-center rounded-lg bg-white p-4">
                        {session ? (
                            <QRCode
                                value={session.qr_url}
                                level="M"
                                className="h-full w-full"
                                role="img"
                                aria-label={t("qr_label")}
                            />
                        ) : (
                            <Loader2 className="h-8 w-8 animate-spin text-bite-tongue" aria-label={t("loading")} />
                        )}
                    </div>

                    <div className="text-center">
                        <p className="text-sm text-muted-foreground">{t("code")}</p>
                        <p className="text-4xl font-bold tracking-widest text-bite-tongue">
                            {session?.session_code ?? "----"}
                        </p>
                    </div>

                    <div className="flex w-full items-center gap-3">
                        <Progress
                            value={totalSeconds ? (secondsLeft / totalSeconds) * 100 : 0}
                            className="h-2"
                            indicatorClassName="bg-bite-tongue"
                            aria-hidden
                        />
                        <span role="timer" aria-label={t("time_left")} className="font-semibold tabular-nums">
                            {formatSeconds(secondsLeft)}
                        </span>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
