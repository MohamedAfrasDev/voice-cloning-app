import { Suspense } from "react";
import { AuthForm } from "@/app/auth/auth-form";

export default function SignInPage() {
  // The form reads a flag from the address bar.
  return (
    <Suspense>
      <AuthForm mode="sign-in" />
    </Suspense>
  );
}
