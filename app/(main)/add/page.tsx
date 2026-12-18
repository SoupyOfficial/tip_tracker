"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import TipEntryForm from "@/components/tips/TipEntryForm";
import { useTipMutations } from "@/hooks/useTips";
import type { TipEntryFormValues } from "@/lib/validations";

function AddTipForm() {
  const router = useRouter();
  const { addTip } = useTipMutations();
  // The header toggle only changes ?mode=, which doesn't remount this page, so read it reactively.
  const defaultQuickAdd = useSearchParams().get("mode") !== "full";

  const handleSubmit = async (values: TipEntryFormValues) => {
    await addTip(values);
    router.push("/tips");
  };

  return <TipEntryForm onSubmit={handleSubmit} defaultQuickAdd={defaultQuickAdd} />;
}

export default function AddTipPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 pb-8">
      <h1 className="mb-6 text-2xl font-bold">Add Tip</h1>
      <Suspense fallback={null}>
        <AddTipForm />
      </Suspense>
    </div>
  );
}
