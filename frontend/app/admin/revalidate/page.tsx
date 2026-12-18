import type { Metadata } from "next";
import RevalidateForm from "./RevalidateForm";

export const metadata: Metadata = {
  title: "Cache Revalidation Admin | KnowYourMLA",
  description: "Internal cache revalidation tool.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminRevalidatePage() {
  return (
    <main className="min-h-screen bg-slate-50 py-14 px-4">
      <div className="mx-auto max-w-xl space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Cache Revalidation
          </h1>
          <p className="text-sm text-slate-600">
            Purge specific ISR paths, cache tags, or global datasets on demand.
          </p>
        </div>
        <RevalidateForm />
      </div>
    </main>
  );
}
