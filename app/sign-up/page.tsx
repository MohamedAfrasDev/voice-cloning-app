import { Suspense } from "react";
import { AuthForm } from "@/app/auth/auth-form";

export default function SignUpPage() {
  // The form reads a flag from the address bar.
  return (
    <Suspense>
      <AuthForm mode="sign-up" />
    </Suspense>
  );
}
