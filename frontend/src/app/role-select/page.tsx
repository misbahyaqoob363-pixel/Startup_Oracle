"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Role selection now lives in the onboarding wizard. */
export default function RoleSelectPage() {
  const router = useRouter();
  useEffect(() => router.replace("/onboarding"), [router]);
  return null;
}
