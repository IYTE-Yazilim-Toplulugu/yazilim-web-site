"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { LandPlot } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import Register from "@/app/server/register";
import {
    AUTH_ERRORS,
    registerSchema,
    type RegisterInput,
} from "@/lib/auth/schemas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@/components/ui/form";

type DepartmentOption = {
    name: string;
    slug: string;
};

export default function RegisterForm({
    departments,
    departmentsError,
}: {
    departments: DepartmentOption[];
    departmentsError: boolean;
}) {
    const form = useForm<RegisterInput>({
        resolver: zodResolver(registerSchema),
        defaultValues: {
            fullName: "",
            isStudent: true,
            fromIZTECH: true,
            place: "",
            schoolNumber: "",
            department: "",
            phone: "",
            email: "",
            password: "",
        },
    });

    const isStudent = form.watch("isStudent");
    const fromIZTECH = form.watch("fromIZTECH");

    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [checkEmail, setCheckEmail] = useState(false);

    const onSubmit = async (values: RegisterInput) => {
        setError(null);
        setSubmitting(true);
        try {
            const result = await Register(values);
            if (!result.ok) {
                setError(result.error);
                return;
            }
            if (result.next === "home") {
                window.location.href = "/";
                return;
            }
            setCheckEmail(true);
        } catch {
            setError(AUTH_ERRORS.unknown);
        } finally {
            setSubmitting(false);
        }
    };

    if (checkEmail) {
        return (
            <div className="min-h-screen flex items-center justify-center pt-20 px-4 bg-background text-foreground">
                <p className="text-center max-w-md">
                    If this email address is not registered yet, we sent a
                    confirmation link to{" "}
                    <span className="font-medium">
                        {form.getValues("email")}
                    </span>
                    . Please check your inbox (and spam folder).
                </p>
            </div>
        );
    }

    return (
        <div className="flex min-h-screen pt-20">
            <div className="hidden relative w-2/3 overflow-hidden md:block">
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
                            {departmentsError && (
                                <p className="text-sm text-destructive text-center">
                                    Departments could not be loaded. Please
                                    refresh the page.
                                </p>
                            )}
                            {error && (
                                <p className="text-sm text-destructive text-center">
                                    {error}
                                </p>
                            )}
                            <FormField
                                control={form.control}
                                name="fullName"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Full Name</FormLabel>
                                        <FormControl>
                                            <Input
                                                placeholder="Abuzer Kömürcü"
                                                {...field}
                                            />
                                        </FormControl>
                                        <FormMessage className="text-muted-foreground" />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="isStudent"
                                render={({ field }) => (
                                    <FormItem className="flex flex-row items-center gap-x-2 space-y-0">
                                        <FormControl>
                                            <Checkbox
                                                checked={field.value}
                                                onCheckedChange={(checked) => {
                                                    const value =
                                                        checked === true;
                                                    field.onChange(value);
                                                    if (!value) {
                                                        form.setValue(
                                                            "fromIZTECH",
                                                            false
                                                        );
                                                    }
                                                }}
                                            />
                                        </FormControl>
                                        <FormLabel className="cursor-pointer">
                                            I&#39;m Student
                                        </FormLabel>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            {isStudent && (
                                <motion.div
                                    layout
                                    initial={{ scaleY: 0, originY: 0 }}
                                    animate={{ scaleY: 1, originY: 0 }}
                                    transition={{ duration: 0.2 }}
                                    exit={{ scaleY: 0, originY: 0 }}
                                >
                                    <div className="flex flex-col gap-y-3">
                                        <FormField
                                            control={form.control}
                                            name="schoolNumber"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>
                                                        School Number
                                                    </FormLabel>
                                                    <FormControl>
                                                        <Input
                                                            placeholder="3293293289"
                                                            {...field}
                                                        />
                                                    </FormControl>
                                                    <FormMessage className="text-muted-foreground" />
                                                </FormItem>
                                            )}
                                        />
                                        <FormField
                                            control={form.control}
                                            name="department"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>
                                                        Department
                                                    </FormLabel>
                                                    <Select
                                                        value={
                                                            field.value ??
                                                            ""
                                                        }
                                                        onValueChange={(
                                                            value
                                                        ) => {
                                                            form.clearErrors(
                                                                "department"
                                                            );
                                                            field.onChange(
                                                                value
                                                            );
                                                        }}
                                                    >
                                                        <FormControl>
                                                            <SelectTrigger className="w-[180px]">
                                                                <SelectValue placeholder="Select a department" />
                                                            </SelectTrigger>
                                                        </FormControl>
                                                        <SelectContent>
                                                            {departments.map(
                                                                (
                                                                    d
                                                                ) => (
                                                                    <SelectItem
                                                                        key={
                                                                            d.slug
                                                                        }
                                                                        value={
                                                                            d.slug
                                                                        }
                                                                    >
                                                                        {
                                                                            d.name
                                                                        }
                                                                    </SelectItem>
                                                                )
                                                            )}
                                                        </SelectContent>
                                                    </Select>
                                                    <FormMessage className="text-muted-foreground" />
                                                </FormItem>
                                            )}
                                        />
                                        <FormField
                                            control={form.control}
                                            name="fromIZTECH"
                                            render={({ field }) => (
                                                <FormItem className="flex flex-row items-center gap-x-2 space-y-0">
                                                    <FormControl>
                                                        <Checkbox
                                                            checked={
                                                                field.value
                                                            }
                                                            onCheckedChange={(
                                                                checked
                                                            ) => {
                                                                const value =
                                                                    checked ===
                                                                    true;
                                                                field.onChange(
                                                                    value
                                                                );
                                                                if (value) {
                                                                    form.setValue(
                                                                        "isStudent",
                                                                        true
                                                                    );
                                                                    form.setValue(
                                                                        "place",
                                                                        ""
                                                                    );
                                                                }
                                                            }}
                                                        />
                                                    </FormControl>
                                                    <FormLabel className="cursor-pointer">
                                                        I&#39;m From IZTECH
                                                    </FormLabel>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                    </div>
                                </motion.div>
                            )}

                            {!fromIZTECH && (
                                <FormField
                                    control={form.control}
                                    name="place"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Place</FormLabel>
                                            <FormControl>
                                                <Input
                                                    placeholder="Amasya Uni"
                                                    {...field}
                                                />
                                            </FormControl>
                                            <FormMessage className="text-muted-foreground" />
                                        </FormItem>
                                    )}
                                />
                            )}

                            <FormField
                                control={form.control}
                                name="phone"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Phone Number</FormLabel>
                                        <FormControl>
                                            <Input
                                                placeholder="05*********"
                                                {...field}
                                            />
                                        </FormControl>
                                        <FormMessage className="text-muted-foreground" />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="email"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Email Address</FormLabel>
                                        <FormControl>
                                            <Input
                                                placeholder="email@iztech.com.tr"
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
                                                placeholder="********"
                                                {...field}
                                            />
                                        </FormControl>
                                        <FormMessage className="text-muted-foreground" />
                                    </FormItem>
                                )}
                            />
                            <motion.div
                                whileHover={{ scale: 1.01 }}
                                whileTap={{ scale: 0.99 }}
                            >
                                <Button
                                    type="submit"
                                    className="w-full cursor-pointer"
                                    disabled={submitting}
                                >
                                    <span className="flex items-center gap-2">
                                        Sign Up
                                        <LandPlot className="h-4 w-4" />
                                    </span>
                                </Button>
                            </motion.div>
                        </motion.form>
                    </Form>
                    <div className="mt-3 w-full flex justify-center">
                        <Link
                            className="text-sm text-muted-foreground"
                            href="/login"
                        >
                            Have you registered?
                        </Link>
                    </div>
                </motion.div>
            </div>
        </div>
    );
}
