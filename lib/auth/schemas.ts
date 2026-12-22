import { z } from "zod";

export const emailSchema = z
    .string()
    .trim()
    .email({ message: "Please enter a valid email address." })
    .max(254);

export const loginSchema = z.object({
    email: emailSchema,
    password: z.string().min(1, { message: "Password must be filled." }).max(72),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const resendSchema = z.object({ email: emailSchema });

export const confirmSchema = z.object({
    token_hash: z.string().min(1).max(500),
    type: z.literal("email"),
});

// Kayıt uygulamasındaki şemanın aynısı + üst sınırlar + normalleştirme.
export const registerSchema = z
    .object({
        fullName: z
            .string()
            .trim()
            .regex(/^([a-zA-ZığüşöçİĞÜŞÖÇ]+ )+[a-zA-ZğıüşöçİĞÜŞÖÇ]+$/, {
                message: "Full name must contain your surname.",
            })
            .min(2, { message: "Full name must be at least 2 characters." })
            .max(100),
        isStudent: z.boolean(),
        schoolNumber: z.string().trim().max(20).optional(),
        department: z.string().trim().max(100).optional(),
        fromIZTECH: z.boolean(),
        place: z.string().trim().max(100).optional(),
        phone: z
            .string()
            .trim()
            .regex(/^((\+)?\d+)$/, {
                message:
                    "Please enter a valid phone number. (+1 5** *** **** / 05*********)",
            })
            .max(20),
        email: emailSchema,
        password: z
            .string()
            .min(6, {
                message:
                    "Please enter a valid password, minimum 6 characters.",
            })
            .max(72),
    })
    .superRefine((data, ctx) => {
        if (data.isStudent) {
            if (!data.schoolNumber || data.schoolNumber.trim().length < 1) {
                ctx.addIssue({
                    path: ["schoolNumber"],
                    message: "School number must be filled.",
                    code: z.ZodIssueCode.custom,
                });
            }
            if (!data.department || data.department.trim().length < 1) {
                ctx.addIssue({
                    path: ["department"],
                    message: "Department must be filled.",
                    code: z.ZodIssueCode.custom,
                });
            }
        }

        const fromIZTECH = data.isStudent ? data.fromIZTECH : false;
        if (!fromIZTECH && (!data.place || data.place.trim().length < 5)) {
            ctx.addIssue({
                path: ["place"],
                message: "Place must be at least 5 characters.",
                code: z.ZodIssueCode.custom,
            });
        }
    })
    .transform((d) => {
        const fromIZTECH = d.isStudent ? d.fromIZTECH : false;
        return {
            fullName: d.fullName,
            isStudent: d.isStudent,
            fromIZTECH,
            schoolNumber: d.isStudent ? d.schoolNumber : undefined,
            department: d.isStudent ? d.department : undefined,
            place: fromIZTECH ? undefined : d.place,
            phone: d.phone,
            email: d.email,
            password: d.password,
        };
    });

export type RegisterInput = z.input<typeof registerSchema>;
export type RegisterData = z.output<typeof registerSchema>;

export const AUTH_ERRORS = {
    invalid_input: "Please check the form and try again.",
    invalid_credentials: "Email or password is incorrect.",
    email_not_confirmed:
        "Please confirm your email address first. Check your inbox.",
    user_already_exists: "This email is already registered.",
    rate_limited:
        "Too many attempts. Please wait a few minutes and try again.",
    confirm_failed: "The confirmation link is invalid or has expired.",
    unknown: "Something went wrong. Please try again.",
} as const;

export type AuthErrorCode = keyof typeof AUTH_ERRORS;

export type AuthResult =
    | { ok: true; next: "home" | "check_email" }
    | { ok: false; error: string; code: AuthErrorCode };
