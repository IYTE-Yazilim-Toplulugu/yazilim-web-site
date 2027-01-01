import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { SectionHeader } from "@/components/ui/section-container";
import QrSessionScreen from "@/components/isletme/qr-session-screen";

export default async function IsletmePage() {
    // Bayrak yalnızca tam olarak "true" ise sayfa açılır; tanımsızsa da kapalıdır.
    if (process.env.NEXT_PUBLIC_QR_ENABLED !== "true") notFound();

    const t = await getTranslations("isletme");

    return (
        <main className="min-h-screen px-4 pt-20 pb-8">
            <SectionHeader title={t("title")} subtitle={t("subtitle")} />
            <QrSessionScreen />
        </main>
    );
}
