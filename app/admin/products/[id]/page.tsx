import { Suspense } from "react";
import type { Metadata } from "next";
import AdminProductEditor from "@/components/AdminProductEditor";
import { MENU_ITEMS } from "@/data/menu";

export const metadata: Metadata = {
  title: "Edit Product | Admin",
  robots: {
    index: false,
    follow: false,
  },
};

export function generateStaticParams() {
  return MENU_ITEMS.map((item) => ({ id: item.id }));
}

async function EditorResolver({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <AdminProductEditor productId={id} />;
}

export default function AdminEditProductPage(
  props: PageProps<"/admin/products/[id]">
) {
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
