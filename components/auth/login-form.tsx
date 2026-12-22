"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { Heart } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import Login from "@/app/server/login";
import ResendConfirmation from "@/app/server/resend-confirmation";
import {
    AUTH_ERRORS,
    loginSchema,
    type AuthErrorCode,
    type LoginInput,
} from "@/lib/auth/schemas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@/components/ui/form";

export default function LoginForm({ reload }: { reload: boolean }) {
    const form = useForm<LoginInput>({
        resolver: zodResolver(loginSchema),
        defaultValues: {
            email: "",
            password: "",
        },
    });

    const [submitting, setSubmitting] = useState(false);
    const [resending, setResending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [errorCode, setErrorCode] = useState<AuthErrorCode | null>(null);
    const [resendMessage, setResendMessage] = useState<string | null>(null);

    useEffect(() => {
        if (reload)
            window.location.replace("/login");
    }, [reload]);

    const onSubmit = async (values: LoginInput) => {
        setError(null);
        setResendMessage(null);
        setSubmitting(true);
        try {
            const result = await Login(values);
            if (result.ok) {
                window.location.href = "/";
                return;
            }
            setError(result.error);
            setErrorCode(result.code);
        } catch {
            setError(AUTH_ERRORS.unknown);
            setErrorCode(null);
        } finally {
            setSubmitting(false);
        }
    };

    const onResend = async () => {
        setResendMessage(null);
        setError(null);
        setResending(true);
        try {
            const result = await ResendConfirmation({
                email: form.getValues("email"),
            });
            if (result.ok) {
                setResendMessage(
                    "If this email address is registered and not confirmed yet, we sent a new confirmation link."
                );
            } else {
                setError(result.error);
            }
        } catch {
            setError(AUTH_ERRORS.unknown);
        } finally {
            setResending(false);
        }
    };

    return (
        <div className="flex min-h-screen pt-20">
            <div className="hidden relative w-2/3 bg-background overflow-hidden md:block">
                <Image
                    src="/images/auth-back.jpg"
                    width={2560}
                    height={1700}
                    className="w-full h-full object-cover"
                    alt="background"
                />
                <div className="fade-right absolute top-0 right-0 h-full w-1/4 pointer-events-none" />
            </div>
            <div className="flex-1 flex items-center justify-center p-6">
                <motion.div
                    initial={{ opacity: 0, y: -50 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -50 }}
                    transition={{ duration: 0.5 }}
                    className="w-full flex flex-col items-center justify-center"
                >
                    <Form {...form}>
                        <motion.form
                            layout
                            onSubmit={form.handleSubmit(onSubmit)}
                            className="w-full p-6 bg-card text-card-foreground border rounded-xl lg:max-w-2/3 flex flex-col gap-y-3"
                        >
                            {error && (
                                <p className="text-sm text-destructive text-center">
                                    {error}
                                </p>
                            )}
                            {resendMessage && (
                                <p className="text-sm text-muted-foreground text-center">
                                    {resendMessage}
                                </p>
                            )}
                            <FormField
                                control={form.control}
                                name="email"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>E-Mail</FormLabel>
                                        <FormControl>
                                            <Input
                                                type="email"
                                                placeholder="abc@kamil.com"
                                                {...field}
                                            />
                                        </FormControl>
                                        <FormMessage className="text-muted-foreground" />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="password"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Password</FormLabel>
                                        <FormControl>
                                            <Input
                                                type="password"
                                                {...field}
                                            />
                                        </FormControl>
                                        <FormMessage className="text-muted-foreground" />
                                    </FormItem>
                                )}
                            />
                            {errorCode === "email_not_confirmed" && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={onResend}
                                    disabled={resending}
                                    className="w-full cursor-pointer"
                                >
                                    Resend confirmation email
                                </Button>
                            )}
                            <motion.div
                                whileHover={{ scale: 1.01 }}
                                whileTap={{ scale: 0.99 }}
                            >
                                <Button
                                    type="submit"
                                    disabled={submitting}
                                    className="w-full cursor-pointer"
                                >
                                    <span className="flex items-center gap-2">
                                        Sign In
                                        <Heart className="h-4 w-4" />
                                    </span>
                                </Button>
                            </motion.div>
                        </motion.form>
                    </Form>
                    <Link
                        className="mt-3 text-sm text-muted-foreground"
                        href="/register"
                    >
                        Haven&#39;t you registered?
                    </Link>
                </motion.div>
            </div>
        </div>
    );
}
