"use client";
import { useEffect, useReducer } from "react";
import { useTranslations } from "next-intl";
import { TriangleAlert } from "lucide-react";
import { ConfirmedView, ErrorView, QrView, ScannedView } from "@/components/isletme/session-views";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { confirmQrSession, createQrSession, errorCode } from "@/utils/isletme_client_util";
import { pollSession } from "@/utils/isletme_poll_util";
import { initialState, isTransient, nextState } from "@/utils/isletme_state_util";

// İndirim seçme ekranı henüz yok; sözleşmedeki örnek değer.
const DISCOUNT_ID = 12;
const RESULT_MS = 5000;
const RETRY_MS = 10_000;

export default function QrSessionScreen() {
    const t = useTranslations("isletme");
    const wakeLock = useWakeLock();
    // Hangi durumdan hangisine geçileceği isletme_state_util'de; burada yalnızca olanlar bildirilir.
    const [state, dispatch] = useReducer(nextState, initialState);

    // 1) Oturum yoksa yeni oturum al.
    useEffect(() => {
        if (state.name !== "loading") return;

        // Yanıt gelmeden sayfadan çıkılırsa eski yanıtı yok say.
        let ignore = false;
        createQrSession(DISCOUNT_ID).then(
            (session) => {
                if (!ignore) dispatch({ type: "created", session, now: Date.now() });
            },
            (error) => {
                if (!ignore) dispatch({ type: "createFailed", code: errorCode(error) });
            }
        );
        return () => {
            ignore = true;
        };
    }, [state.name]);

    // 2) QR ya da müşteri ekrandayken oturumun durumunu sunucuya sor.
    const polledId = state.name === "waiting" || state.name === "scanned" ? state.session.session_id : null;
    const endsAt = state.name === "waiting" ? state.endsAt : null;
    useEffect(() => {
        if (!polledId) return;
        return pollSession(
            polledId,
            endsAt,
            (status) => dispatch({ type: "status", sessionId: polledId, status, now: Date.now() }),
            (error) => dispatch({ type: "pollFailed", sessionId: polledId, code: errorCode(error), now: Date.now() })
        );
    }, [polledId, endsAt]);

    // 3) Sonucu biraz göster, sonra yeni QR'a dön.
    useEffect(() => {
        if (state.name !== "confirmed") return;
        const timer = setTimeout(() => dispatch({ type: "restart" }), RESULT_MS);
        return () => clearTimeout(timer);
    }, [state.name]);

    // 4) Geçici hatada başında kimse olmasa da ekran kendini toparlasın.
    const canRetry = state.name === "error" && isTransient(state.code);
    useEffect(() => {
        if (!canRetry) return;
        const timer = setTimeout(() => dispatch({ type: "restart" }), RETRY_MS);
        return () => clearTimeout(timer);
    }, [canRetry]);

    const confirm = async (sessionId: string) => {
        const status = await confirmQrSession(sessionId);
        dispatch({ type: "status", sessionId, status, now: Date.now() });
    };

    return (
        <div className="mx-auto flex w-full max-w-md flex-col gap-4">
            {(wakeLock === "unsupported" || wakeLock === "blocked") && (
                <Alert className="border-bite-tongue">
                    <TriangleAlert className="h-4 w-4" />
                    <AlertTitle>{t("wake_lock.title")}</AlertTitle>
                    <AlertDescription>{t(`wake_lock.${wakeLock}`)}</AlertDescription>
                </Alert>
            )}

            {/* Ekran okuyucu, ekran değişince bunu sesli söyler. */}
            <p role="status" className="sr-only">
                {(state.name === "scanned" || state.name === "confirmed") && t(`${state.name}.title`)}
            </p>

            <Card className="w-full">
                <CardContent className="flex flex-col items-center gap-4 p-6">
                    {(state.name === "loading" || state.name === "waiting") && <QrView state={state} />}
                    {state.name === "scanned" && (
                        <ScannedView
                            state={state}
                            onConfirm={() => confirm(state.session.session_id)}
                            onCancel={() => dispatch({ type: "restart" })}
                        />
                    )}
                    {state.name === "confirmed" && <ConfirmedView />}
                    {state.name === "error" && (
                        <ErrorView
                            code={state.code}
                            autoRetry={canRetry}
                            onRetry={() => dispatch({ type: "restart" })}
                        />
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
