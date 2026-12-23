import { Suspense } from "react";
import type { Metadata } from "next";
import AdminCustomerEditor from "@/components/AdminCustomerEditor";

export const instant = false;

export const metadata: Metadata = {
  title: "Edit Customer | Admin",
  robots: {
    index: false,
    follow: false,
  },
};

async function EditorResolver({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <AdminCustomerEditor customerId={id} />;
}

export default function AdminEditCustomerPage(props: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background p-8">
          <div className="h-64 w-full max-w-md animate-pulse bg-queen-blush/60" />
        </div>
      }
    >
      <EditorResolver params={props.params} />
    </Suspense>
  );
}
