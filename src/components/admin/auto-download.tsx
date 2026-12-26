"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

/** Starts a file download once (e.g. the booking PDF right after saving), then drops the query flag so a refresh doesn't repeat it. */
export function AutoDownload({ href }: { href: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const a = document.createElement("a");
    a.href = href;
    a.download = "";
    document.body.appendChild(a);
    a.click();
    a.remove();
    router.replace(pathname, { scroll: false });
  }, [href, pathname, router]);
  return null;
}
