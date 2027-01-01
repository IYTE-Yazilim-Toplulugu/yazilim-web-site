import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { CircleCheck, Loader2, TriangleAlert } from "lucide-react";
import QRCode from "react-qr-code";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { errorCode } from "@/utils/isletme_client_util";
import { isTransient, ScreenState } from "@/utils/isletme_state_util";
import { formatSeconds, remainingSeconds } from "@/utils/qr_countdown_util";

type StateOf<Name extends ScreenState["name"]> = Extract<ScreenState, { name: Name }>;

// Sunucunun hata kodunu okunur bir cümleye çevirir; tanımadığı kodda genel mesajı verir.
function useErrorMessage() {
    const t = useTranslations("isletme.errors");
    return (code: string) => t(t.has(code) ? code : "unknown_error");
}

function SessionCode({ code }: { code?: string }) {
    const t = useTranslations("isletme");
    return (
        <div className="text-center">
            <p className="text-sm text-muted-foreground">{t("code")}</p>
            <p className="text-4xl font-bold tracking-widest text-bite-tongue">{code ?? "----"}</p>
        </div>
    );
}

// Yalnızca gösterir; süre bitince ne olacağına isletme_state_util karar verir.
function Countdown({ endsAt, totalSeconds }: { endsAt: number, totalSeconds: number }) {
    const t = useTranslations("isletme");
    const [secondsLeft, setSecondsLeft] = useState(totalSeconds);

    useEffect(() => {
        const tick = () => setSecondsLeft(remainingSeconds(endsAt, Date.now()));
        tick();
        const interval = setInterval(tick, 1000);
        // Arka plandaki sekmede sayaç yavaşlar; geri dönünce beklemeden güncelle.
        document.addEventListener("visibilitychange", tick);
        return () => {
            clearInterval(interval);
            document.removeEventListener("visibilitychange", tick);
        };
    }, [endsAt]);

    return (
        <div className="flex w-full items-center gap-3">
            <Progress
                value={(secondsLeft / totalSeconds) * 100}
                className="h-2"
                indicatorClassName="bg-bite-tongue"
                aria-hidden
            />
            <span role="timer" aria-label={t("time_left")} className="font-semibold tabular-nums">
                {formatSeconds(secondsLeft)}
            </span>
        </div>
    );
}

export function QrView({ state }: { state: StateOf<"loading" | "waiting"> }) {
    const t = useTranslations("isletme");
    const session = state.name === "waiting" ? state.session : null;

    return (
        <>
            <p className="text-center text-muted-foreground">{t("subtitle")}</p>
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
                    <Loader2 className="h-8 w-8 animate-spin text-bite-tongue" role="img" aria-label={t("loading")} />
                )}
            </div>
            <SessionCode code={session?.session_code} />
            {state.name === "waiting" && (
                <Countdown endsAt={state.endsAt} totalSeconds={state.session.expires_in} />
            )}
        </>
    );
}

export function ScannedView({ state, onConfirm, onCancel }: {
    state: StateOf<"scanned">,
    onConfirm: () => Promise<void>,
    onCancel: () => void,
}) {
    const t = useTranslations("isletme.scanned");
    const errorMessage = useErrorMessage();
    const [confirming, setConfirming] = useState(false);
    const [failedCode, setFailedCode] = useState<string | null>(null);
    // Düğme ancak ekran yeniden çizilince kilitlenir; ref, arada gelen ikinci basışı da durdurur.
    const inFlight = useRef(false);

    const confirm = async () => {
        if (inFlight.current) return;
        inFlight.current = true;
        setConfirming(true);
        setFailedCode(null);
        try {
            await onConfirm();
        } catch (error) {
            setFailedCode(errorCode(error));
        } finally {
            inFlight.current = false;
            setConfirming(false);
        }
    };

    const rows = [
        { label: t("customer"), value: state.customer.name },
        { label: t("school_number"), value: state.customer.school_number_masked },
        { label: t("discount"), value: state.discount.title },
    ];

    return (
        <>
            <h2 className="text-center text-2xl font-bold">{t("title")}</h2>
            <dl className="w-full divide-y">
                {rows.map(({ label, value }) => (
                    <div key={label} className="flex justify-between gap-4 py-3">
                        <dt className="shrink-0 text-muted-foreground">{label}</dt>
                        <dd className="min-w-0 break-words text-right font-semibold">{value}</dd>
                    </div>
                ))}
            </dl>
            <SessionCode code={state.session.session_code} />
            <p className="text-center text-sm text-muted-foreground">{t("compare")}</p>
            {failedCode && (
                <p role="alert" className="w-full rounded-md border border-bite-tongue p-3 text-center text-sm">
                    {/* Bağlantı koptuysa onay sunucuya ulaşmış olabilir; "verilemedi" diyemeyiz. */}
                    <strong className="block">{t(isTransient(failedCode) ? "unverified" : "not_confirmed")}</strong>
                    {errorMessage(failedCode)}
                </p>
            )}
            <div className="grid w-full grid-cols-2 gap-3">
                <Button className="h-12 text-base" onClick={confirm} disabled={confirming}>
                    {confirming && <Loader2 className="animate-spin" aria-hidden />}
                    {t("confirm")}
                </Button>
                <Button className="h-12 text-base" variant="outline" onClick={onCancel} disabled={confirming}>
                    {t("cancel")}
                </Button>
            </div>
        </>
    );
}

export function ConfirmedView() {
    const t = useTranslations("isletme.confirmed");
    return (
        <div className="flex flex-col items-center gap-4 py-12 text-center">
            <CircleCheck className="h-24 w-24 text-bite-tongue" aria-hidden />
            <h2 className="text-2xl font-bold">{t("title")}</h2>
            <p className="text-sm text-muted-foreground">{t("next")}</p>
        </div>
    );
}

export function ErrorView({ code, autoRetry, onRetry }: {
    code: string,
    autoRetry: boolean,
    onRetry: () => void,
}) {
    const t = useTranslations("isletme.error");
    const errorMessage = useErrorMessage();
    return (
        <div role="alert" className="flex w-full flex-col items-center gap-4 py-8 text-center">
            <TriangleAlert className="h-16 w-16 text-bite-tongue" aria-hidden />
            <h2 className="text-2xl font-bold">{t("title")}</h2>
            <p>{errorMessage(code)}</p>
            <Button className="h-12 w-full text-base" onClick={onRetry}>{t("retry")}</Button>
            {autoRetry && <p className="text-sm text-muted-foreground">{t("auto_retry")}</p>}
        </div>
    );
}
