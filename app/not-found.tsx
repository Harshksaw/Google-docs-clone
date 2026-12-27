import Link from "next/link";

export default function NotFound() {
  return (
    <p className="page-message">
      This document does not exist, or you do not have access to it. <Link href="/">Go to your documents</Link>
    </p>
  );
}
